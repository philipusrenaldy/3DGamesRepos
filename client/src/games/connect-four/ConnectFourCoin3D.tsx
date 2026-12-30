import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ConnectFourColor } from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import {
  C4_COIN_RADIUS,
  C4_COIN_THICKNESS,
  C4_DROP_START_Y,
  C4_GHOST_COIN_Y,
  c4ColToLocalX,
  c4RowToLocalY,
} from './connectFourLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

let cachedCoinGeometry: THREE.LatheGeometry | null = null;
let cachedInnerRingGeometry: THREE.TorusGeometry | null = null;

/**
 * Geometri koin 3D tebal dengan bevel halus + cekungan cincin bergaya koin turnamen.
 * Dibangun sekali dengan LatheGeometry dan diputar agar permukaan koin menghadap +Z / -Z.
 */
function getCoinGeometry(): THREE.LatheGeometry {
  if (cachedCoinGeometry) return cachedCoinGeometry;

  const r = C4_COIN_RADIUS;
  const h = C4_COIN_THICKNESS / 2;
  const bevel = 0.0045;
  const recessY = h * 0.68;
  const innerR = r * 0.72;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -recessY),
    new THREE.Vector2(innerR * 0.92, -recessY),
    new THREE.Vector2(innerR, -h),
    new THREE.Vector2(r - bevel, -h),
    new THREE.Vector2(r, -h + bevel),
    new THREE.Vector2(r, h - bevel),
    new THREE.Vector2(r - bevel, h),
    new THREE.Vector2(innerR, h),
    new THREE.Vector2(innerR * 0.92, recessY),
    new THREE.Vector2(0, recessY),
  ];

  const geom = new THREE.LatheGeometry(pts, 32);
  // Putar agar sumbu Y Lathe sejajar sumbu Z (koin berdiri vertikal di dalam papan)
  geom.rotateX(Math.PI / 2);
  geom.computeVertexNormals();
  cachedCoinGeometry = geom;
  return geom;
}

function getInnerRingGeometry(): THREE.TorusGeometry {
  if (cachedInnerRingGeometry) return cachedInnerRingGeometry;
  cachedInnerRingGeometry = new THREE.TorusGeometry(C4_COIN_RADIUS * 0.74, 0.0032, 10, 28);
  return cachedInnerRingGeometry;
}

export const COIN_PALETTE: Record<
  ConnectFourColor,
  { main: string; rim: string; emissive: string; metalness: number; roughness: number }
> = {
  R: {
    main: '#DC2626',
    rim: '#F87171',
    emissive: '#7F1D1D',
    metalness: 0.6,
    roughness: 0.24,
  },
  Y: {
    main: '#F5B81A',
    rim: '#FDE047',
    emissive: '#78350F',
    metalness: 0.68,
    roughness: 0.2,
  },
};

/** Mesh koin statis reusable (untuk baki cadangan, drag preview, maupun koin di papan) */
export const ConnectFourCoinMesh: React.FC<{
  color: ConnectFourColor;
  flat?: boolean;
  scale?: number;
  transparent?: boolean;
  opacity?: number;
  disableRaycast?: boolean;
}> = ({
  color,
  flat = false,
  scale = 1,
  transparent = false,
  opacity = 1,
  disableRaycast = false,
}) => {
  const coinGeom = useMemo(() => getCoinGeometry(), []);
  const ringGeom = useMemo(() => getInnerRingGeometry(), []);
  const pal = COIN_PALETTE[color];
  const raycastProp = disableRaycast ? NOOP_RAYCAST : undefined;

  return (
    <group
      rotation={flat ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
      scale={[scale, scale, scale]}
    >
      <mesh geometry={coinGeom} castShadow={!transparent} receiveShadow raycast={raycastProp}>
        <meshStandardMaterial
          color={pal.main}
          emissive={pal.emissive}
          emissiveIntensity={transparent ? 0.45 : 0.14}
          metalness={pal.metalness}
          roughness={pal.roughness}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      {/* Cincin bevel metalik halus di kedua sisi koin */}
      <mesh
        geometry={ringGeom}
        position={[0, 0, C4_COIN_THICKNESS * 0.43]}
        raycast={raycastProp}
      >
        <meshStandardMaterial
          color={pal.rim}
          metalness={0.78}
          roughness={0.18}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
      <mesh
        geometry={ringGeom}
        position={[0, 0, -C4_COIN_THICKNESS * 0.43]}
        raycast={raycastProp}
      >
        <meshStandardMaterial
          color={pal.rim}
          metalness={0.78}
          roughness={0.18}
          transparent={transparent}
          opacity={opacity}
        />
      </mesh>
    </group>
  );
};

/**
 * Koin 3D di dalam papan Connect Four dengan:
 * - Animasi gravitasi jatuh + 2 pantulan realistis beserta efek suara clack ringan
 * - Efek menyala & berdenyut emas saat termasuk 4 koin pemenang
 */
export const ConnectFourCoin3D: React.FC<{
  color: ConnectFourColor;
  row: number;
  col: number;
  isNewlyDropped: boolean;
  isWinningCoin: boolean;
  isLastMove: boolean;
  moveSeq: number;
  playAudio: boolean;
}> = ({
  color,
  row,
  col,
  isNewlyDropped,
  isWinningCoin,
  isLastMove,
  moveSeq,
  playAudio,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const frontHaloRef = useRef<THREE.Mesh>(null);
  const backHaloRef = useRef<THREE.Mesh>(null);

  const targetX = c4ColToLocalX(col);
  const targetY = c4RowToLocalY(row);

  // State fisika gravitasi + pantulan untuk koin yang baru dijatuhkan
  const physRef = useRef<{
    falling: boolean;
    y: number;
    vy: number;
    bounces: number;
    animSeq: number;
  }>({
    falling: false,
    y: targetY,
    vy: 0,
    bounces: 0,
    animSeq: -1,
  });

  useEffect(() => {
    if (isNewlyDropped && moveSeq > 0 && physRef.current.animSeq !== moveSeq) {
      physRef.current = {
        falling: true,
        y: C4_DROP_START_Y,
        vy: -0.65,
        bounces: 0,
        animSeq: moveSeq,
      };
      if (groupRef.current) {
        groupRef.current.position.set(targetX, C4_DROP_START_Y, 0);
      }
    } else if (!physRef.current.falling) {
      physRef.current.y = targetY;
      if (groupRef.current) {
        groupRef.current.position.set(targetX, targetY, 0);
      }
    }
  }, [isNewlyDropped, moveSeq, targetX, targetY]);

  const coinGeom = useMemo(() => getCoinGeometry(), []);
  const ringGeom = useMemo(() => getInnerRingGeometry(), []);
  const pal = COIN_PALETTE[color];

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.045);
    const phys = physRef.current;

    if (phys.falling && groupRef.current) {
      const gravity = 19.5; // m/s^2 — jatuh cepat & mantap
      phys.vy -= gravity * dt;
      phys.y += phys.vy * dt;

      if (phys.y <= targetY) {
        phys.y = targetY;
        phys.bounces += 1;

        if (phys.bounces === 1) {
          // Pantulan 1 + suara clack utama
          if (playAudio) soundManager.playConnectFourClack(0);
          phys.vy = Math.abs(phys.vy) * 0.28;
          if (phys.vy < 0.45) {
            phys.falling = false;
            phys.vy = 0;
          }
        } else if (phys.bounces === 2) {
          // Pantulan 2 lebih lembut + suara clack ringan
          if (playAudio) soundManager.playConnectFourClack(1);
          phys.vy = Math.abs(phys.vy) * 0.18;
          if (phys.vy < 0.24) {
            phys.falling = false;
            phys.vy = 0;
          }
        } else {
          phys.falling = false;
          phys.vy = 0;
        }
      }

      groupRef.current.position.set(targetX, phys.y, 0);
    }

    // Efek menyala & berdenyut emas untuk 4 koin pemenang
    if (isWinningCoin) {
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 7.2);
      if (groupRef.current) {
        const s = 1.02 + pulse * 0.065;
        groupRef.current.scale.set(s, s, 1.06 + pulse * 0.08);
      }
      if (bodyMatRef.current) {
        bodyMatRef.current.emissive.set('#FACC15');
        bodyMatRef.current.emissiveIntensity = 0.68 + pulse * 0.92;
      }
      const haloOpacity = 0.55 + pulse * 0.4;
      if (frontHaloRef.current) {
        (frontHaloRef.current.material as THREE.MeshBasicMaterial).opacity = haloOpacity;
      }
      if (backHaloRef.current) {
        (backHaloRef.current.material as THREE.MeshBasicMaterial).opacity = haloOpacity;
      }
    } else {
      if (groupRef.current) {
        groupRef.current.scale.set(1, 1, 1);
      }
      if (bodyMatRef.current) {
        bodyMatRef.current.emissive.set(pal.emissive);
        bodyMatRef.current.emissiveIntensity = isLastMove ? 0.34 : 0.14;
      }
    }
  });

  return (
    <group ref={groupRef} position={[targetX, targetY, 0]}>
      <mesh geometry={coinGeom} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <meshStandardMaterial
          ref={bodyMatRef}
          color={pal.main}
          emissive={pal.emissive}
          emissiveIntensity={0.14}
          metalness={pal.metalness}
          roughness={pal.roughness}
        />
      </mesh>
      <mesh
        geometry={ringGeom}
        position={[0, 0, C4_COIN_THICKNESS * 0.43]}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color={isWinningCoin ? '#FEF08A' : pal.rim}
          emissive={isWinningCoin ? '#FACC15' : '#000000'}
          emissiveIntensity={isWinningCoin ? 0.9 : 0}
          metalness={0.82}
          roughness={0.16}
        />
      </mesh>
      <mesh
        geometry={ringGeom}
        position={[0, 0, -C4_COIN_THICKNESS * 0.43]}
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color={isWinningCoin ? '#FEF08A' : pal.rim}
          emissive={isWinningCoin ? '#FACC15' : '#000000'}
          emissiveIntensity={isWinningCoin ? 0.9 : 0}
          metalness={0.82}
          roughness={0.16}
        />
      </mesh>

      {/* Halo emas berdenyut di kedua sisi untuk 4 koin pemenang */}
      {isWinningCoin && (
        <>
          <mesh
            ref={frontHaloRef}
            position={[0, 0, 0.036]}
            raycast={NOOP_RAYCAST}
          >
            <ringGeometry args={[C4_COIN_RADIUS * 0.88, C4_COIN_RADIUS * 1.24, 32]} />
            <meshBasicMaterial
              color="#FDE047"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <mesh
            ref={backHaloRef}
            position={[0, 0, -0.036]}
            raycast={NOOP_RAYCAST}
          >
            <ringGeometry args={[C4_COIN_RADIUS * 0.88, C4_COIN_RADIUS * 1.24, 32]} />
            <meshBasicMaterial
              color="#FDE047"
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </>
      )}
    </group>
  );
};

/**
 * Ghost coin preview mengambang di atas kolom yang di-hover / disentuh / di-drag,
 * lengkap dengan cincin target pendaratan di baris kosong terbawah kolom tersebut.
 */
export const ConnectFourGhostCoin3D: React.FC<{
  col: number;
  landingRow: number;
  color: ConnectFourColor;
}> = ({ col, landingRow, color }) => {
  const ghostRef = useRef<THREE.Group>(null);
  const targetRingFrontRef = useRef<THREE.Mesh>(null);
  const targetRingBackRef = useRef<THREE.Mesh>(null);

  const x = c4ColToLocalX(col);
  const landingY = c4RowToLocalY(landingRow);
  const curXRef = useRef(x);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    curXRef.current = THREE.MathUtils.lerp(curXRef.current, x, 1 - Math.exp(-dt * 18));
    const bob = Math.sin(state.clock.elapsedTime * 5.2) * 0.016;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.0);

    if (ghostRef.current) {
      ghostRef.current.position.set(curXRef.current, C4_GHOST_COIN_Y + bob, 0);
      ghostRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 2.4) * 0.14;
    }
    const ringOp = 0.48 + pulse * 0.42;
    if (targetRingFrontRef.current) {
      (targetRingFrontRef.current.material as THREE.MeshBasicMaterial).opacity = ringOp;
    }
    if (targetRingBackRef.current) {
      (targetRingBackRef.current.material as THREE.MeshBasicMaterial).opacity = ringOp;
    }
  });

  const accent = color === 'R' ? '#F87171' : '#FDE047';

  return (
    <group>
      {/* Koin ghost mengambang di atas kolom */}
      <group ref={ghostRef} position={[x, C4_GHOST_COIN_Y, 0]}>
        <ConnectFourCoinMesh color={color} scale={1.04} transparent opacity={0.82} disableRaycast />
        {/* Panah penunjuk ke bawah */}
        <mesh position={[0, -0.078, 0]} rotation={[0, 0, Math.PI]} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[0.022, 0.038, 12]} />
          <meshBasicMaterial color={accent} transparent opacity={0.9} />
        </mesh>
      </group>

      {/* Cincin preview di slot pendaratan terbawah pada kolom tersebut */}
      {landingRow >= 0 && landingRow < 6 && (
        <group position={[x, landingY, 0]}>
          <mesh ref={targetRingFrontRef} position={[0, 0, 0.036]} raycast={NOOP_RAYCAST}>
            <ringGeometry args={[C4_COIN_RADIUS * 0.72, C4_COIN_RADIUS * 0.98, 28]} />
            <meshBasicMaterial
              color={accent}
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh ref={targetRingBackRef} position={[0, 0, -0.036]} raycast={NOOP_RAYCAST}>
            <ringGeometry args={[C4_COIN_RADIUS * 0.72, C4_COIN_RADIUS * 0.98, 28]} />
            <meshBasicMaterial
              color={accent}
              transparent
              opacity={0.75}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
