import React, { useEffect, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { AvatarConfig, LobbyPlayerState } from '@3dgames/shared';
import { ToonAvatar3D } from '../avatar/ToonAvatar3D';
import type { TeleportTarget } from '../usePlatformStore';
import {
  findNearestTablePlacement,
  LOUNGE_WALK_BOUNDS,
  TablePlacement,
} from './loungeLayout';
import { virtualWASD } from './virtualInput';

const WALK_SPEED = 5.4;
const PLAYER_RADIUS = 0.42;
const SYNC_INTERVAL_MS = 55; // ~18 Hz

export interface LocalLobbyPlayerProps {
  active: boolean;
  locked: boolean;
  hideAvatarMesh?: boolean;
  nickname: string;
  avatarConfig: AvatarConfig;
  playerPositionRef: React.MutableRefObject<THREE.Vector3>;
  placements: TablePlacement[];
  teleportTarget: TeleportTarget | null;
  onMoveSync: (x: number, z: number, rotationY: number, isMoving: boolean) => void;
  onNearbyTableChange: (tableId: string | null) => void;
}

export const LocalLobbyPlayer: React.FC<LocalLobbyPlayerProps> = ({
  active,
  locked,
  hideAvatarMesh = false,
  nickname,
  avatarConfig,
  playerPositionRef,
  placements,
  teleportTarget,
  onMoveSync,
  onNearbyTableChange,
}) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const keysRef = useRef({ w: false, a: false, s: false, d: false });
  const rotationYRef = useRef(0);
  const [isMoving, setIsMoving] = useState(false);
  const isMovingRef = useRef(false);
  const lastSyncTimeRef = useRef(0);
  const lastTeleportNonceRef = useRef<number | null>(null);
  const lastNearbyIdRef = useRef<string | null>(null);

  const camForward = useRef(new THREE.Vector3());
  const camRight = useRef(new THREE.Vector3());
  const moveDir = useRef(new THREE.Vector3());

  // Handle teleport requests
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
    onMoveSync(teleportTarget.x, teleportTarget.z, rotationYRef.current, false);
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
    const keys = keysRef.current;
    const wActive = keys.w || virtualWASD.w;
    const sActive = keys.s || virtualWASD.s;
    const aActive = keys.a || virtualWASD.a;
    const dActive = keys.d || virtualWASD.d;
    const inputForward = locked ? 0 : (wActive ? 1 : 0) - (sActive ? 1 : 0);
    const inputRight = locked ? 0 : (dActive ? 1 : 0) - (aActive ? 1 : 0);

    const movingNow = inputForward !== 0 || inputRight !== 0;

    if (movingNow) {
      // Hitung arah relatif terhadap orientasi kamera saat ini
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

        // Clamp terhadap dinding ruangan
        nextX = THREE.MathUtils.clamp(nextX, LOUNGE_WALK_BOUNDS.minX, LOUNGE_WALK_BOUNDS.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, LOUNGE_WALK_BOUNDS.minZ, LOUNGE_WALK_BOUNDS.maxZ);

        // Collision circle dengan setiap meja agar karakter meluncur mulus di sekeliling meja
        for (const p of placements) {
          const minDist = p.collisionRadius + PLAYER_RADIUS;
          const dx = nextX - p.position[0];
          const dz = nextZ - p.position[2];
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const nz = dz / dist;
            nextX = p.position[0] + nx * minDist;
            nextZ = p.position[2] + nz * minDist;
          }
        }

        // Re-clamp setelah push-out meja
        nextX = THREE.MathUtils.clamp(nextX, LOUNGE_WALK_BOUNDS.minX, LOUNGE_WALK_BOUNDS.maxX);
        nextZ = THREE.MathUtils.clamp(nextZ, LOUNGE_WALK_BOUNDS.minZ, LOUNGE_WALK_BOUNDS.maxZ);

        playerPositionRef.current.set(nextX, 0, nextZ);

        // Putar karakter mulus menghadap arah jalan
        const targetRot = Math.atan2(moveDir.current.x, moveDir.current.z);
        let diff = targetRot - rotationYRef.current;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rotationYRef.current += diff * (1 - Math.exp(-dt * 14));
      }
    }

    if (groupRef.current) {
      groupRef.current.position.copy(playerPositionRef.current);
      groupRef.current.rotation.y = rotationYRef.current;
    }

    if (isMovingRef.current !== movingNow) {
      isMovingRef.current = movingNow;
      setIsMoving(movingNow);
      // Kirim update segera saat mulai / berhenti bergerak
      onMoveSync(
        playerPositionRef.current.x,
        playerPositionRef.current.z,
        rotationYRef.current,
        movingNow
      );
      lastSyncTimeRef.current = performance.now();
    } else if (movingNow) {
      const now = performance.now();
      if (now - lastSyncTimeRef.current >= SYNC_INTERVAL_MS) {
        lastSyncTimeRef.current = now;
        onMoveSync(
          playerPositionRef.current.x,
          playerPositionRef.current.z,
          rotationYRef.current,
          true
        );
      }
    }

    // Deteksi meja terdekat untuk prompt interaksi [E]
    const nearest = findNearestTablePlacement(
      playerPositionRef.current.x,
      playerPositionRef.current.z,
      placements
    );
    const nearestId = nearest?.table.tableId ?? null;
    if (nearestId !== lastNearbyIdRef.current) {
      lastNearbyIdRef.current = nearestId;
      onNearbyTableChange(nearestId);
    }
  });

  if (!active) return null;

  return (
    <group
      ref={groupRef}
      position={[playerPositionRef.current.x, 0, playerPositionRef.current.z]}
    >
      {!hideAvatarMesh && (
        <ToonAvatar3D config={avatarConfig} pose="standing" isMoving={isMoving} scale={0.96} />
      )}

      {/* Ring pijak halus untuk menandai karakter sendiri */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]}>
        <ringGeometry args={[0.36, 0.43, 28]} />
        <meshBasicMaterial
          color="#D4AF37"
          transparent
          opacity={0.7}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {!hideAvatarMesh && (
        <Html position={[0, 1.94, 0]} center distanceFactor={10} zIndexRange={[10, 0]}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-full bg-[#241D15]/95 border-2 border-[#D4AF37]/80 px-3.5 py-1 text-[13px] font-extrabold text-[#FFFDF8] shadow-lg">
            {nickname}
          </div>
        </Html>
      )}
    </group>
  );
};

interface RemoteLobbyAvatarProps {
  player: LobbyPlayerState;
}

const RemoteLobbyAvatar: React.FC<RemoteLobbyAvatarProps> = ({ player }) => {
  const groupRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const currentRotY = useRef(player.rotationY);
  const targetPos = useRef(new THREE.Vector3(player.x, 0, player.z));
  const targetRotY = useRef(player.rotationY);

  useEffect(() => {
    targetPos.current.set(player.x, 0, player.z);
    targetRotY.current = player.rotationY;
  }, [player.x, player.z, player.rotationY]);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-dt * 12);
    currentPos.current.lerp(targetPos.current, alpha);

    let diff = targetRotY.current - currentRotY.current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    currentRotY.current += diff * alpha;

    if (groupRef.current) {
      groupRef.current.position.copy(currentPos.current);
      groupRef.current.rotation.y = currentRotY.current;
    }
  });

  return (
    <group ref={groupRef} position={[player.x, 0, player.z]}>
      <ToonAvatar3D
        config={player.avatarConfig}
        pose="standing"
        isMoving={player.isMoving}
        scale={0.96}
      />
      <Html position={[0, 1.94, 0]} center distanceFactor={10} zIndexRange={[9, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded-full bg-[#FFFDF9]/95 border-2 border-[#C8A27A] px-3.5 py-1 text-[13px] font-extrabold text-[#241D15] shadow-lg">
          {player.nickname}
        </div>
      </Html>
    </group>
  );
};

export interface RemoteLobbyPlayersProps {
  players: LobbyPlayerState[];
  localPlayerId: string | null;
}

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
