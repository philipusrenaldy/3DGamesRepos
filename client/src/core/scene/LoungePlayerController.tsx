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
  findNearestInteractable,
  getRoomStaticObstacles,
  getRoomWalkBounds,
  NearbyInteractable,
  TablePlacement,
} from './loungeLayout';
import { virtualWASD } from './virtualInput';

const WALK_SPEED = 5.4;
const PLAYER_RADIUS = 0.42;
const SYNC_INTERVAL_MS = 55; // ~18 Hz

export interface LocalLobbyPlayerProps {
  active: boolean;
  locked: boolean;
  currentRoom: RoomId;
  hideAvatarMesh?: boolean;
  nickname: string;
  avatarConfig: AvatarConfig;
  playerPositionRef: React.MutableRefObject<THREE.Vector3>;
  placements: TablePlacement[];
  teleportTarget: TeleportTarget | null;
  onMoveSync: (x: number, z: number, rotationY: number, isMoving: boolean, roomId: RoomId) => void;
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
  hideAvatarMesh = false,
  nickname,
  avatarConfig,
  playerPositionRef,
  placements,
  teleportTarget,
  onMoveSync,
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
      const movedEnough = dx * dx + dz * dz >= 0.000225; // >= 1.5 cm
      const rotatedEnough = Math.abs(dRot) >= 0.025;
      if (!movedEnough && !rotatedEnough && prev.isMoving === moving && prev.roomId === roomId) {
        return false;
      }
    }

    lastSentRef.current = { x, z, rotationY, isMoving: moving, roomId };
    onMoveSync(x, z, rotationY, moving, roomId);
    return true;
  };

  // Handle teleport / room transition requests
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
    lastNearbyKeyRef.current = '';
    emitMoveIfChanged(teleportTarget.x, teleportTarget.z, rotationYRef.current, false, currentRoom, true);
  }, [teleportTarget, currentRoom, playerPositionRef, onMoveSync]);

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

        nextX = THREE.MathUtils.clamp(nextX, walkBounds.minX, walkBounds.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, walkBounds.minZ, walkBounds.maxZ);

        // Collision circle dengan meja permainan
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

        // Collision circle dengan Cashier Desk, signpost, dan meja Poker showcase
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

        nextX = THREE.MathUtils.clamp(nextX, walkBounds.minX, walkBounds.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, walkBounds.minZ, walkBounds.maxZ);

        playerPositionRef.current.set(nextX, 0, nextZ);

        const targetRot = Math.atan2(moveDir.current.x, moveDir.current.z);
        let diff = targetRot - rotationYRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rotationYRef.current += diff * (1 - Math.exp(-dt * 14));
      }
    } else {
      footstepTimerRef.current = 0.25;
    }

    if (groupRef.current) {
      groupRef.current.position.copy(playerPositionRef.current);
      groupRef.current.rotation.y = rotationYRef.current;
    }

    if (isMovingRef.current !== movingNow) {
      isMovingRef.current = movingNow;
      setIsMoving(movingNow);
      emitMoveIfChanged(
        playerPositionRef.current.x,
        playerPositionRef.current.z,
        rotationYRef.current,
        movingNow,
        currentRoom,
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
            currentRoom
          )
        ) {
          lastSyncTimeRef.current = now;
        }
      }
    }

    // Deteksi objek interaktif terdekat (Meja / Portal Ruangan / Counter Top Up)
    const nearest = findNearestInteractable(
      playerPositionRef.current.x,
      playerPositionRef.current.z,
      currentRoom,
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

      {/* Ring pijak halus penanda karakter lokal */}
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

const REMOTE_TELEPORT_SNAP_DIST_SQ = 25; // > 5 unit -> snap langsung tanpa meluncur menembus dinding
const WALK_TO_IDLE_HYSTERESIS_MS = 220;

const RemoteLobbyAvatar: React.FC<RemoteLobbyAvatarProps> = ({ player }) => {
  const groupRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const currentRotY = useRef(player.rotationY);
  const targetPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const targetRotY = useRef(player.rotationY);
  const lastRoomRef = useRef<RoomId>(player.roomId);
  const serverMovingRef = useRef<boolean>(player.isMoving);
  const lastMovePacketAtRef = useRef<number>(player.isMoving ? performance.now() : 0);
  const displayMovingRef = useRef<boolean>(player.isMoving);
  const [displayMoving, setDisplayMoving] = useState<boolean>(player.isMoving);
  const [hovered, setHovered] = useState(false);

  const remoteEmote = usePlatformStore((s) => s.activeEmotes[player.playerId] ?? null);

  // Set initial transform once on mount (NEVER bind reactive [player.x, 0, player.z] to <group> position!)
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.copy(currentPos.current);
      groupRef.current.rotation.y = currentRotY.current;
    }
  }, []);

  // Buffer incoming network target without overwriting rendered position directly
  useEffect(() => {
    const dx = player.x - currentPos.current.x;
    const dz = player.z - currentPos.current.z;
    const distSq = dx * dx + dz * dz;
    const roomChanged = lastRoomRef.current !== player.roomId;
    lastRoomRef.current = player.roomId;
    serverMovingRef.current = player.isMoving;

    const prevTargetDx = player.x - targetPos.current.x;
    const prevTargetDz = player.z - targetPos.current.z;
    const targetMoved = prevTargetDx * prevTargetDx + prevTargetDz * prevTargetDz > 0.000225;

    targetPos.current.set(player.x, 0, player.z);
    targetRotY.current = player.rotationY;

    if (roomChanged || distSq > REMOTE_TELEPORT_SNAP_DIST_SQ) {
      // Teleport / pindah ruangan: snap langsung agar tidak meluncur menembus dinding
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
  }, [player.x, player.z, player.rotationY, player.isMoving, player.roomId]);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-12 * dt);

    // Exponential damping untuk X & Z
    currentPos.current.x = THREE.MathUtils.lerp(currentPos.current.x, targetPos.current.x, alpha);
    currentPos.current.z = THREE.MathUtils.lerp(currentPos.current.z, targetPos.current.z, alpha);

    // Shortest-angle interpolation untuk rotationY
    let diff = targetRotY.current - currentRotY.current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    currentRotY.current += diff * alpha;

    if (groupRef.current) {
      groupRef.current.position.set(currentPos.current.x, 0, currentPos.current.z);
      groupRef.current.rotation.y = currentRotY.current;
    }

    // Hysteresis animasi Walk -> Idle (~220ms) agar karakter teman tidak berkedip saat ping fluktuatif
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

export const RemoteLobbyPlayers: React.FC<RemoteLobbyPlayersProps> = ({
  players,
  localPlayerId,
  currentRoom,
}) => {
  return (
    <group>
      {players
        .filter((p) => p.playerId !== localPlayerId && !p.inTable && p.roomId === currentRoom)
        .map((p) => (
          <RemoteLobbyAvatar key={p.playerId} player={p} />
        ))}
    </group>
  );
};
