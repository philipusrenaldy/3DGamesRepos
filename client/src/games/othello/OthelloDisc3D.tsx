import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { OthelloDisc } from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import {
  OTHELLO_DISC_HEIGHT,
  OTHELLO_DISC_RADIUS,
  OTHELLO_DISC_REST_Y,
} from './othelloLayout';

const HALF_H = OTHELLO_DISC_HEIGHT / 2;
const FLIP_STEP_DELAY_SEC = 0.088;
const FLIP_DURATION_SEC = 0.34;
const PLACE_DROP_DURATION_SEC = 0.18;

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/**
 * Mesh keping Othello dua sisi:
 * - Sisi atas (+Y, rotX = 0): Hitam ebony mengilap dengan cincin bevel halus
 * - Sisi bawah (-Y, rotX = PI): Putih gading mutiara dengan cincin bevel halus
 * - Garis tengah tipis agar transisi 180° terlihat tajam saat membalik di udara
 */
export const OthelloDiscMesh: React.FC<{
  radius?: number;
  castShadow?: boolean;
  disableRaycast?: boolean;
}> = ({ radius = OTHELLO_DISC_RADIUS, castShadow = true, disableRaycast = false }) => {
  const rc = disableRaycast ? NOOP_RAYCAST : undefined;
  return (
    <group>
      {/* Belahan Atas: HITAM (+Y) */}
      <mesh
        position={[0, HALF_H / 2, 0]}
        castShadow={castShadow}
        receiveShadow
        raycast={rc}
      >
        <cylinderGeometry args={[radius * 0.96, radius, HALF_H, 28]} />
        <meshStandardMaterial color="#181B22" roughness={0.26} metalness={0.18} />
      </mesh>
      {/* Cincin bevel atas Hitam */}
      <mesh
        position={[0, HALF_H + 0.0008, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={rc}
      >
        <ringGeometry args={[radius * 0.64, radius * 0.78, 28]} />
        <meshStandardMaterial color="#2D3340" roughness={0.35} metalness={0.28} />
      </mesh>

      {/* Belahan Bawah: PUTIH (-Y) */}
      <mesh
        position={[0, -HALF_H / 2, 0]}
        castShadow={castShadow}
        receiveShadow
        raycast={rc}
      >
        <cylinderGeometry args={[radius, radius * 0.96, HALF_H, 28]} />
        <meshStandardMaterial color="#F7F4EB" roughness={0.28} metalness={0.08} />
      </mesh>
      {/* Cincin bevel bawah Putih */}
      <mesh
        position={[0, -HALF_H - 0.0008, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={rc}
      >
        <ringGeometry args={[radius * 0.64, radius * 0.78, 28]} />
        <meshStandardMaterial color="#DED7C5" roughness={0.36} metalness={0.12} />
      </mesh>

      {/* Garis jahitan tengah halus antara sisi Hitam & Putih */}
      <mesh raycast={rc}>
        <cylinderGeometry args={[radius * 1.005, radius * 1.005, 0.0032, 28]} />
        <meshStandardMaterial color="#9CA3AF" roughness={0.4} metalness={0.45} />
      </mesh>
    </group>
  );
};

interface OthelloDisc3DProps {
  disc: OthelloDisc;
  x: number;
  z: number;
  /** Urutan gelombang (1..7) jika keping ini baru saja dibalik pada langkah terakhir */
  flipWaveStep: number | null;
  /** Nomor urut langkah terakhir untuk memicu animasi baru */
  moveSeq: number;
  /** True jika keping ini baru saja diletakkan di langkah terakhir */
  isNewlyPlaced: boolean;
  /** True jika keping lawan ini akan ikut terbalik bila pemain memilih kotak hover saat ini */
  isPreviewFlipTarget: boolean;
}

export const OthelloDisc3D: React.FC<OthelloDisc3DProps> = ({
  disc,
  x,
  z,
  flipWaveStep,
  moveSeq,
  isNewlyPlaced,
  isPreviewFlipTarget,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const previewRingRef = useRef<THREE.Mesh>(null);

  const targetRotX = disc === 'B' ? 0 : Math.PI;

  const animRef = useRef<{
    mode: 'idle' | 'place' | 'flip';
    elapsed: number;
    delay: number;
    startRotX: number;
    endRotX: number;
    waveStep: number;
    playedFlipSfx: boolean;
  }>({
    mode: 'idle',
    elapsed: 0,
    delay: 0,
    startRotX: targetRotX,
    endRotX: targetRotX,
    waveStep: 1,
    playedFlipSfx: false,
  });

  const lastSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (lastSeqRef.current === moveSeq) return;
    const isInitialMount = lastSeqRef.current === -1;
    lastSeqRef.current = moveSeq;

    if (isInitialMount && !isNewlyPlaced && flipWaveStep === null) {
      if (groupRef.current) {
        groupRef.current.position.set(x, OTHELLO_DISC_REST_Y, z);
        groupRef.current.rotation.set(targetRotX, 0, 0);
        groupRef.current.scale.set(1, 1, 1);
      }
      animRef.current.mode = 'idle';
      return;
    }

    if (isNewlyPlaced) {
      animRef.current = {
        mode: 'place',
        elapsed: 0,
        delay: 0,
        startRotX: targetRotX,
        endRotX: targetRotX,
        waveStep: 0,
        playedFlipSfx: true,
      };
      if (groupRef.current) {
        groupRef.current.position.set(x, OTHELLO_DISC_REST_Y + 0.28, z);
        groupRef.current.rotation.set(targetRotX, 0, 0);
      }
    } else if (flipWaveStep !== null) {
      // Mulai dari warna sebelumnya lalu berputar 180° penuh secara berurutan (wave flip)
      const prevRotX = disc === 'B' ? Math.PI : 0;
      const delay = 0.08 + Math.max(0, flipWaveStep - 1) * FLIP_STEP_DELAY_SEC;
      animRef.current = {
        mode: 'flip',
        elapsed: 0,
        delay,
        startRotX: prevRotX,
        endRotX: targetRotX,
        waveStep: flipWaveStep,
        playedFlipSfx: false,
      };
      if (groupRef.current) {
        groupRef.current.rotation.set(prevRotX, 0, 0);
        groupRef.current.position.set(x, OTHELLO_DISC_REST_Y, z);
      }
    } else {
      animRef.current.mode = 'idle';
      if (groupRef.current) {
        groupRef.current.rotation.set(targetRotX, 0, 0);
        groupRef.current.position.set(x, OTHELLO_DISC_REST_Y, z);
      }
    }
  }, [disc, flipWaveStep, isNewlyPlaced, moveSeq, targetRotX, x, z]);

  useFrame((state, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const anim = animRef.current;

    if (anim.mode === 'place') {
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / PLACE_DROP_DURATION_SEC);
      // Ease out cubic + sedikit pantulan mendarat
      const ease = 1 - Math.pow(1 - t, 3);
      const y = OTHELLO_DISC_REST_Y + (1 - ease) * 0.28;
      const squash = t > 0.8 ? 1 + Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.06 : 1;
      g.position.set(x, y, z);
      g.rotation.set(targetRotX, 0, 0);
      g.scale.set(squash, 1 / squash, squash);
      if (t >= 1) {
        anim.mode = 'idle';
        g.position.set(x, OTHELLO_DISC_REST_Y, z);
        g.scale.set(1, 1, 1);
      }
    } else if (anim.mode === 'flip') {
      anim.elapsed += dt;
      if (anim.elapsed < anim.delay) {
        g.position.set(x, OTHELLO_DISC_REST_Y, z);
        g.rotation.set(anim.startRotX, 0, 0);
      } else {
        const activeTime = anim.elapsed - anim.delay;
        const t = Math.min(1, activeTime / FLIP_DURATION_SEC);

        // Mainkan ketukan keping beruntun tepat saat keping mulai membalik
        if (!anim.playedFlipSfx && t >= 0.12) {
          anim.playedFlipSfx = true;
          soundManager.playOthelloFlip(anim.waveStep);
        }

        // Smoothstep ease-in-out untuk putaran 180° yang sinematik
        const easeRot = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const rotX = THREE.MathUtils.lerp(anim.startRotX, anim.endRotX, easeRot);
        // Lengkungan lompatan parabolik tinggi di tengah putaran 90° agar tidak menembus papan!
        const jumpY = Math.sin(t * Math.PI) * 0.23;
        const tiltZ = Math.sin(t * Math.PI) * 0.12;

        g.position.set(x, OTHELLO_DISC_REST_Y + jumpY, z);
        g.rotation.set(rotX, 0, tiltZ);
        g.scale.set(1, 1, 1);

        if (t >= 1) {
          anim.mode = 'idle';
          g.position.set(x, OTHELLO_DISC_REST_Y, z);
          g.rotation.set(targetRotX, 0, 0);
        }
      }
    } else {
      // Idle: angkat halus jika keping termasuk target flip saat hover/drag kotak legal
      const targetY = isPreviewFlipTarget
        ? OTHELLO_DISC_REST_Y + 0.024 + Math.sin(state.clock.elapsedTime * 7) * 0.006
        : OTHELLO_DISC_REST_Y;
      g.position.x = x;
      g.position.z = z;
      g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, Math.min(1, dt * 14));
      g.rotation.x = targetRotX;
      g.rotation.z = 0;
      g.scale.set(1, 1, 1);
    }

    if (previewRingRef.current) {
      const pulse = 0.55 + 0.45 * Math.sin(state.clock.elapsedTime * 6.5);
      const mat = previewRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + pulse * 0.38;
    }
  });

  return (
    <group>
      <group ref={groupRef} position={[x, OTHELLO_DISC_REST_Y, z]} rotation={[targetRotX, 0, 0]}>
        <OthelloDiscMesh disableRaycast />
      </group>
      {/* Cincin preview emas di bawah keping lawan yang akan terbalik saat hover kotak legal */}
      {isPreviewFlipTarget && (
        <mesh
          ref={previewRingRef}
          position={[x, OTHELLO_DISC_REST_Y - HALF_H - 0.002, z]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <ringGeometry args={[OTHELLO_DISC_RADIUS * 1.02, OTHELLO_DISC_RADIUS * 1.2, 28]} />
          <meshBasicMaterial
            color="#FDE047"
            transparent
            opacity={0.75}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}
    </group>
  );
};
