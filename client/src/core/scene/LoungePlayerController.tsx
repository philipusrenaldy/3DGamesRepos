import React, { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { AvatarConfig, LobbyPlayerState, RoomId } from '@3dgames/shared';
import { soundManager } from '../audio/SoundManager';
import { ToonAvatar3D } from '../avatar/ToonAvatar3D';
import { FloatingNameTag } from '../components/FloatingNameTag';
import { SpeechBubble3D } from '../components/SpeechBubble3D';
import { TeleportTarget, usePlatformStore } from '../usePlatformStore';
import {
  detectZoneAtPosition,
  findNearestInteractable,
  getRoomStaticObstacles,
  getRoomWalkBounds,
  GRAND_HALL_BOX_OBSTACLES,
  isInsideVipCasinoWing,
  NearbyInteractable,
  TablePlacement,
  VIP_GATE_X,
} from './loungeLayout';
import { virtualWASD } from './virtualInput';

const WALK_SPEED = 5.8;
const PLAYER_RADIUS = 0.42;
const SYNC_INTERVAL_MS = 55; // ~18 Hz

export interface LocalLobbyPlayerProps {
  active: boolean;
  locked: boolean;
  currentRoom: RoomId;
  casinoChips: number;
  hideAvatarMesh?: boolean;
  nickname: string;
  avatarConfig: AvatarConfig;
  playerPositionRef: React.MutableRefObject<THREE.Vector3>;
  placements: TablePlacement[];
  teleportTarget: TeleportTarget | null;
  onMoveSync: (x: number, z: number, rotationY: number, isMoving: boolean, roomId: RoomId) => void;
  onZoneWalkChange?: (zoneId: RoomId) => void;
  onVipSecurityBlock?: () => void;
  onNearbyInteractableChange: (target: NearbyInteractable | null) => void;
}

function interactableKey(target: NearbyInteractable | null): string {
  if (!target) return '';
  if (target.kind === 'table') return `table:${target.tableId}`;
  if (target.kind === 'portal') return `portal:${target.portalId}`;
  return 'cashier';
}

export const LocalLobbyPlayer: React.FC<LocalLobbyPlayerProps> = ({
  active,
  locked,
  currentRoom,
  casinoChips,
  hideAvatarMesh = false,
  nickname,
  avatarConfig,
  playerPositionRef,
  placements,
  teleportTarget,
  onMoveSync,
  onZoneWalkChange,
  onVipSecurityBlock,
  onNearbyInteractableChange,
}) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const keysRef = useRef({ w: false, a: false, s: false, d: false });
  const rotationYRef = useRef(Math.PI);
  const [isMoving, setIsMoving] = useState(false);
  const [hovered, setHovered] = useState(false);
  const isMovingRef = useRef(false);
  const lastSyncTimeRef = useRef(0);
  const lastVipBlockAtRef = useRef(0);
  const lastZoneRef = useRef<RoomId>(currentRoom);
  const lastSentRef = useRef<{
    x: number;
    z: number;
    rotationY: number;
    isMoving: boolean;
    roomId: RoomId;
  } | null>(null);
  const footstepTimerRef = useRef(0);
  const lastTeleportNonceRef = useRef<number | null>(null);
  const lastNearbyKeyRef = useRef<string>('');

  const localPlayerId = usePlatformStore((s) => s.player?.playerId ?? 'local');
  const localEmote = usePlatformStore((s) => s.activeEmotes[localPlayerId] ?? null);

  const camForward = useRef(new THREE.Vector3());
  const camRight = useRef(new THREE.Vector3());
  const moveDir = useRef(new THREE.Vector3());

  const emitMoveIfChanged = (
    rawX: number,
    rawZ: number,
    rawRotY: number,
    moving: boolean,
    roomId: RoomId,
    force = false
  ): boolean => {
    const x = Math.round(rawX * 1000) / 1000;
    const z = Math.round(rawZ * 1000) / 1000;
    const rotationY = Math.round(rawRotY * 1000) / 1000;
    const prev = lastSentRef.current;

    if (!force && prev) {
      const dx = x - prev.x;
      const dz = z - prev.z;
      let dRot = rotationY - prev.rotationY;
      while (dRot > Math.PI) dRot -= Math.PI * 2;
      while (dRot < -Math.PI) dRot += Math.PI * 2;
      const movedEnough = dx * dx + dz * dz >= 0.000225;
      const rotatedEnough = Math.abs(dRot) >= 0.025;
      if (!movedEnough && !rotatedEnough && prev.isMoving === moving && prev.roomId === roomId) {
        return false;
      }
    }

    lastSentRef.current = { x, z, rotationY, isMoving: moving, roomId };
    onMoveSync(x, z, rotationY, moving, roomId);
    return true;
  };

  // Handle quick zone teleport requests
  useEffect(() => {
    if (!teleportTarget) return;
    if (lastTeleportNonceRef.current === teleportTarget.nonce) return;
    lastTeleportNonceRef.current = teleportTarget.nonce;

    playerPositionRef.current.set(teleportTarget.x, 0, teleportTarget.z);
    if (teleportTarget.rotationY !== undefined) {
      rotationYRef.current = teleportTarget.rotationY;
    }
    if (groupRef.current) {
      groupRef.current.position.set(teleportTarget.x, 0, teleportTarget.z);
      groupRef.current.rotation.y = rotationYRef.current;
    }
    const zId = detectZoneAtPosition(teleportTarget.x, teleportTarget.z);
    lastZoneRef.current = zId;
    lastNearbyKeyRef.current = '';
    emitMoveIfChanged(teleportTarget.x, teleportTarget.z, rotationYRef.current, false, zId, true);
  }, [teleportTarget, playerPositionRef, onMoveSync]);

  // WASD / Arrow keyboard listener
  useEffect(() => {
    if (!active) {
      keysRef.current = { w: false, a: false, s: false, d: false };
      if (isMovingRef.current) {
        isMovingRef.current = false;
        setIsMoving(false);
      }
      return;
    }

    const isEditable = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return (
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keysRef.current.w = true;
      if (k === 's' || e.key === 'ArrowDown') keysRef.current.s = true;
      if (k === 'a' || e.key === 'ArrowLeft') keysRef.current.a = true;
      if (k === 'd' || e.key === 'ArrowRight') keysRef.current.d = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keysRef.current.w = false;
      if (k === 's' || e.key === 'ArrowDown') keysRef.current.s = false;
      if (k === 'a' || e.key === 'ArrowLeft') keysRef.current.a = false;
      if (k === 'd' || e.key === 'ArrowRight') keysRef.current.d = false;
    };

    const onBlur = () => {
      keysRef.current = { w: false, a: false, s: false, d: false };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [active]);

  useFrame((_state, delta) => {
    if (!active) return;

    const dt = Math.min(delta, 0.08);
    const walkBounds = getRoomWalkBounds(currentRoom);
    const staticObstacles = getRoomStaticObstacles(currentRoom);

    const keys = keysRef.current;
    const wActive = keys.w || virtualWASD.w;
    const sActive = keys.s || virtualWASD.s;
    const aActive = keys.a || virtualWASD.a;
    const dActive = keys.d || virtualWASD.d;
    const inputForward = locked ? 0 : (wActive ? 1 : 0) - (sActive ? 1 : 0);
    const inputRight = locked ? 0 : (dActive ? 1 : 0) - (aActive ? 1 : 0);

    const movingNow = inputForward !== 0 || inputRight !== 0;

    if (movingNow) {
      footstepTimerRef.current += dt;
      if (footstepTimerRef.current >= 0.34) {
        footstepTimerRef.current = 0;
        soundManager.playFootstep();
      }

      camera.getWorldDirection(camForward.current);
      camForward.current.y = 0;
      if (camForward.current.lengthSq() < 1e-5) {
        camForward.current.set(0, 0, -1);
      } else {
        camForward.current.normalize();
      }

      camRight.current.set(-camForward.current.z, 0, camForward.current.x);

      moveDir.current
        .set(0, 0, 0)
        .addScaledVector(camForward.current, inputForward)
        .addScaledVector(camRight.current, inputRight);

      if (moveDir.current.lengthSq() > 1e-5) {
        moveDir.current.normalize();

        let nextX = playerPositionRef.current.x + moveDir.current.x * WALK_SPEED * dt;
        let nextZ = playerPositionRef.current.z + moveDir.current.z * WALK_SPEED * dt;

        // Open Velvet-Rope VIP Casino Guard Gate: block entry if chips <= $0!
        if (casinoChips <= 0 && isInsideVipCasinoWing(nextX, nextZ)) {
          nextX = Math.min(nextX, VIP_GATE_X - 0.55);
          const now = performance.now();
          if (now - lastVipBlockAtRef.current > 1800) {
            lastVipBlockAtRef.current = now;
            onVipSecurityBlock?.();
          }
        }

        nextX = THREE.MathUtils.clamp(nextX, walkBounds.minX, walkBounds.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, walkBounds.minZ, walkBounds.maxZ);

        // 1. Circle collision with all 16 game tables
        for (const p of placements) {
          const minDist = p.collisionRadius + PLAYER_RADIUS;
          const dx = nextX - p.position[0];
          const dz = nextZ - p.position[2];
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            nextX = p.position[0] + (dx / dist) * minDist;
            nextZ = p.position[2] + (dz / dist) * minDist;
          }
        }

        // 2. Circle collision with marble columns, cashier desk, sofas & potted plants
        for (const obs of staticObstacles) {
          const minDist = obs.radius + PLAYER_RADIUS;
          const dx = nextX - obs.x;
          const dz = nextZ - obs.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            nextX = obs.x + (dx / dist) * minDist;
            nextZ = obs.z + (dz / dist) * minDist;
          }
        }

        // 3. AABB box collision with low wood dividers & VIP velvet-rope stanchions
        for (const box of GRAND_HALL_BOX_OBSTACLES) {
          const closestX = THREE.MathUtils.clamp(nextX, box.minX, box.maxX);
          const closestZ = THREE.MathUtils.clamp(nextZ, box.minZ, box.maxZ);
          const dx = nextX - closestX;
          const dz = nextZ - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
            if (distSq > 1e-6) {
              const dist = Math.sqrt(distSq);
              nextX = closestX + (dx / dist) * PLAYER_RADIUS;
              nextZ = closestZ + (dz / dist) * PLAYER_RADIUS;
            } else {
              // Inside box fallback: push out along nearest edge
              const dLeft = Math.abs(nextX - box.minX);
              const dRight = Math.abs(box.maxX - nextX);
              const dTop = Math.abs(nextZ - box.minZ);
              const dBot = Math.abs(box.maxZ - nextZ);
              const m = Math.min(dLeft, dRight, dTop, dBot);
              if (m === dLeft) nextX = box.minX - PLAYER_RADIUS;
              else if (m === dRight) nextX = box.maxX + PLAYER_RADIUS;
              else if (m === dTop) nextZ = box.minZ - PLAYER_RADIUS;
              else nextZ = box.maxZ + PLAYER_RADIUS;
            }
          }
        }

        nextX = THREE.MathUtils.clamp(nextX, walkBounds.minX, walkBounds.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, walkBounds.minZ, walkBounds.maxZ);

        playerPositionRef.current.set(nextX, 0, nextZ);

        const targetRot = Math.atan2(moveDir.current.x, moveDir.current.z);
        let diff = targetRot - rotationYRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rotationYRef.current += diff * (1 - Math.exp(-dt * 14));

        // Update active open zone badge dynamically as player walks between wings
        const nextZone = detectZoneAtPosition(nextX, nextZ);
        if (nextZone !== lastZoneRef.current) {
          lastZoneRef.current = nextZone;
          onZoneWalkChange?.(nextZone);
        }
      }
    } else {
      footstepTimerRef.current = 0.25;
    }

    if (groupRef.current) {
      groupRef.current.position.copy(playerPositionRef.current);
      groupRef.current.rotation.y = rotationYRef.current;
    }

    const activeZone = lastZoneRef.current;
    if (isMovingRef.current !== movingNow) {
      isMovingRef.current = movingNow;
      setIsMoving(movingNow);
      emitMoveIfChanged(
        playerPositionRef.current.x,
        playerPositionRef.current.z,
        rotationYRef.current,
        movingNow,
        activeZone,
        true
      );
      lastSyncTimeRef.current = performance.now();
    } else if (movingNow) {
      const now = performance.now();
      if (now - lastSyncTimeRef.current >= SYNC_INTERVAL_MS) {
        if (
          emitMoveIfChanged(
            playerPositionRef.current.x,
            playerPositionRef.current.z,
            rotationYRef.current,
            true,
            activeZone
          )
        ) {
          lastSyncTimeRef.current = now;
        }
      }
    }

    // Detect nearest interactable table or Cashier desk
    const nearest = findNearestInteractable(
      playerPositionRef.current.x,
      playerPositionRef.current.z,
      activeZone,
      placements
    );
    const key = interactableKey(nearest);
    if (key !== lastNearbyKeyRef.current) {
      lastNearbyKeyRef.current = key;
      onNearbyInteractableChange(nearest);
    }
  });

  if (!active) return null;

  return (
    <group
      ref={groupRef}
      position={[playerPositionRef.current.x, 0, playerPositionRef.current.z]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {!hideAvatarMesh && (
        <ToonAvatar3D
          config={avatarConfig}
          pose="standing"
          isMoving={isMoving}
          scale={0.96}
          reaction={localEmote?.reaction ?? null}
          reactionNonce={localEmote?.timestamp ?? 0}
          renderHeadOverlay={(headTopY) => (
            <>
              <FloatingNameTag
                name={nickname}
                role="self"
                position={[0, headTopY + 0.18, 0]}
                hovered={hovered}
                distanceFactor={9.6}
                zIndexRange={[10, 0]}
              />
              {localEmote && (
                <SpeechBubble3D
                  key={localEmote.id}
                  text={localEmote.bubbleText}
                  kind={localEmote.kind}
                  position={[0, headTopY + 0.52, 0]}
                  distanceFactor={8.8}
                />
              )}
            </>
          )}
        />
      )}

      {/* Gold floor ring under local player */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
        <ringGeometry args={[0.34, 0.41, 20]} />
        <meshBasicMaterial
          color="#D4AF37"
          transparent
          opacity={0.68}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
    </group>
  );
};

interface RemoteLobbyAvatarProps {
  player: LobbyPlayerState;
}

const REMOTE_TELEPORT_SNAP_DIST_SQ = 36;
const WALK_TO_IDLE_HYSTERESIS_MS = 220;

const RemoteLobbyAvatar: React.FC<RemoteLobbyAvatarProps> = ({ player }) => {
  const groupRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const currentRotY = useRef(player.rotationY);
  const targetPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const targetRotY = useRef(player.rotationY);
  const serverMovingRef = useRef<boolean>(player.isMoving);
  const lastMovePacketAtRef = useRef<number>(player.isMoving ? performance.now() : 0);
  const displayMovingRef = useRef<boolean>(player.isMoving);
  const [displayMoving, setDisplayMoving] = useState<boolean>(player.isMoving);
  const [hovered, setHovered] = useState(false);

  const remoteEmote = usePlatformStore((s) => s.activeEmotes[player.playerId] ?? null);

  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.copy(currentPos.current);
      groupRef.current.rotation.y = currentRotY.current;
    }
  }, []);

  useEffect(() => {
    const dx = player.x - currentPos.current.x;
    const dz = player.z - currentPos.current.z;
    const distSq = dx * dx + dz * dz;
    serverMovingRef.current = player.isMoving;

    const prevTargetDx = player.x - targetPos.current.x;
    const prevTargetDz = player.z - targetPos.current.z;
    const targetMoved = prevTargetDx * prevTargetDx + prevTargetDz * prevTargetDz > 0.000225;

    targetPos.current.set(player.x, 0, player.z);
    targetRotY.current = player.rotationY;

    if (distSq > REMOTE_TELEPORT_SNAP_DIST_SQ) {
      currentPos.current.set(player.x, 0, player.z);
      currentRotY.current = player.rotationY;
      if (groupRef.current) {
        groupRef.current.position.copy(currentPos.current);
        groupRef.current.rotation.y = currentRotY.current;
      }
      if (!player.isMoving) {
        lastMovePacketAtRef.current = 0;
        if (displayMovingRef.current) {
          displayMovingRef.current = false;
          setDisplayMoving(false);
        }
      }
      return;
    }

    if (player.isMoving || targetMoved) {
      lastMovePacketAtRef.current = performance.now();
    }
  }, [player.x, player.z, player.rotationY, player.isMoving]);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-12 * dt);

    currentPos.current.x = THREE.MathUtils.lerp(currentPos.current.x, targetPos.current.x, alpha);
    currentPos.current.z = THREE.MathUtils.lerp(currentPos.current.z, targetPos.current.z, alpha);

    let diff = targetRotY.current - currentRotY.current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    currentRotY.current += diff * alpha;

    if (groupRef.current) {
      groupRef.current.position.set(currentPos.current.x, 0, currentPos.current.z);
      groupRef.current.rotation.y = currentRotY.current;
    }

    const remX = targetPos.current.x - currentPos.current.x;
    const remZ = targetPos.current.z - currentPos.current.z;
    const remainingDistSq = remX * remX + remZ * remZ;
    const withinHysteresis =
      lastMovePacketAtRef.current > 0 &&
      performance.now() - lastMovePacketAtRef.current < WALK_TO_IDLE_HYSTERESIS_MS;
    const nextDisplayMoving =
      serverMovingRef.current || remainingDistSq > 0.0049 || withinHysteresis;

    if (displayMovingRef.current !== nextDisplayMoving) {
      displayMovingRef.current = nextDisplayMoving;
      setDisplayMoving(nextDisplayMoving);
    }
  });

  return (
    <group
      ref={groupRef}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <ToonAvatar3D
        config={player.avatarConfig}
        pose="standing"
        isMoving={displayMoving}
        scale={0.96}
        reaction={remoteEmote?.reaction ?? null}
        reactionNonce={remoteEmote?.timestamp ?? 0}
        renderHeadOverlay={(headTopY) => (
          <>
            <FloatingNameTag
              name={player.nickname}
              role="player"
              position={[0, headTopY + 0.18, 0]}
              hovered={hovered}
              distanceFactor={9.6}
              zIndexRange={[9, 0]}
            />
            {remoteEmote && (
              <SpeechBubble3D
                key={remoteEmote.id}
                text={remoteEmote.bubbleText}
                kind={remoteEmote.kind}
                position={[0, headTopY + 0.52, 0]}
                distanceFactor={8.8}
              />
            )}
          </>
        )}
      />
    </group>
  );
};

export interface RemoteLobbyPlayersProps {
  players: LobbyPlayerState[];
  localPlayerId: string | null;
  currentRoom: RoomId;
}

/** In the Grand Open-Plan Hall, every standing online player is visible across all wings! */
export const RemoteLobbyPlayers: React.FC<RemoteLobbyPlayersProps> = ({
  players,
  localPlayerId,
}) => {
  return (
    <group>
      {players
        .filter((p) => p.playerId !== localPlayerId && !p.inTable)
        .map((p) => (
          <RemoteLobbyAvatar key={p.playerId} player={p} />
        ))}
    </group>
  );
};
