import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getLudoPawnGridCoord,
  LUDO_COLOR_HEX,
  LudoColor,
  SeatIndex,
} from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import { LUDO_BOARD_TOP_Y, ludoGridToLocalXZ } from './ludoLayout';

export interface LudoPawn3DProps {
  seatIndex: SeatIndex;
  pawnIndex: 0 | 1 | 2 | 3;
  color: LudoColor;
  progress: number;
  /** Jalur lompatan petak demi petak terbaru jika pion ini baru saja bergerak */
  hopPath: number[] | null;
  hopSeq: number;
  /** True bila pion ini baru saja ditendang balik ke markas */
  kickedSeq: number;
  /** Posisi asal tendangan [x, z] agar animasi terbang balik ke markas terlihat dramatis */
  kickedFromXZ?: [number, number] | null;
  /** Offset kluster [dx, dz] dan skala saat beberapa pion berbagi petak yang sama */
  stackOffset: [number, number];
  stackScale: number;
  /** True jika pion ini legal untuk digerakkan pemain lokal saat ini */
  isLegal: boolean;
  /** True jika pion sedang diseret / dipilih */
  isSelected: boolean;
  /** Posisi drag override [x, z] jika sedang diseret */
  dragXZ?: [number, number] | null;
  onPointerDownPawn?: (e: ThreeEvent<PointerEvent>, pawnIndex: 0 | 1 | 2 | 3) => void;
  onHoverChange?: (pawnIndex: 0 | 1 | 2 | 3, hovering: boolean) => void;
}

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/**
 * Pion 3D Ludo prosedural (gaya bidak papan keluarga glossy) dengan:
 * - Animasi melompat petak demi petak (hop) lengkap dengan SFX langkah
 * - Animasi melambung balik ke markas saat ditendang lawan
 * - Cincin sorot bercahaya + bobbing ramah ketika legal dipilih
 */
export const LudoPawn3D: React.FC<LudoPawn3DProps> = ({
  seatIndex,
  pawnIndex,
  color,
  progress,
  hopPath,
  hopSeq,
  kickedSeq,
  kickedFromXZ,
  stackOffset,
  stackScale,
  isLegal,
  isSelected,
  dragXZ = null,
  onPointerDownPawn,
  onHoverChange,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const targetScaleVecRef = useRef(new THREE.Vector3(1, 1, 1));
  const [hovered, setHovered] = useState(false);

  const palette = LUDO_COLOR_HEX[color];

  const targetXZ = useMemo<[number, number]>(() => {
    const [r, c] = getLudoPawnGridCoord(seatIndex, pawnIndex, progress);
    const [bx, bz] = ludoGridToLocalXZ(r, c);
    return [bx + stackOffset[0], bz + stackOffset[1]];
  }, [seatIndex, pawnIndex, progress, stackOffset]);

  // State animasi hop petak-demi-petak
  const animRef = useRef<{
    x: number;
    z: number;
    initialized: boolean;
    queue: Array<[number, number]>;
    segFrom: [number, number];
    segTo: [number, number];
    segElapsed: number;
    segDuration: number;
    stepIndex: number;
    isKickArc: boolean;
    lastHopSeq: number;
    lastKickSeq: number;
  }>({
    x: targetXZ[0],
    z: targetXZ[1],
    initialized: false,
    queue: [],
    segFrom: [targetXZ[0], targetXZ[1]],
    segTo: [targetXZ[0], targetXZ[1]],
    segElapsed: 0,
    segDuration: 0.16,
    stepIndex: 0,
    isKickArc: false,
    lastHopSeq: hopSeq,
    lastKickSeq: kickedSeq,
  });

  // Inisialisasi posisi awal tanpa loncatan
  useEffect(() => {
    if (!animRef.current.initialized) {
      animRef.current.x = targetXZ[0];
      animRef.current.z = targetXZ[1];
      animRef.current.segFrom = [targetXZ[0], targetXZ[1]];
      animRef.current.segTo = [targetXZ[0], targetXZ[1]];
      animRef.current.initialized = true;
    }
  }, [targetXZ]);

  // Antrekan langkah petak-demi-petak saat hopSeq berubah
  useEffect(() => {
    if (hopSeq <= 0 || hopSeq === animRef.current.lastHopSeq || !hopPath || hopPath.length === 0) {
      return;
    }
    animRef.current.lastHopSeq = hopSeq;
    const waypoints: Array<[number, number]> = hopPath.map((prog, idx) => {
      const [r, c] = getLudoPawnGridCoord(seatIndex, pawnIndex, prog);
      const [wx, wz] = ludoGridToLocalXZ(r, c);
      // Terapkan stackOffset hanya di titik akhir
      if (idx === hopPath.length - 1) {
        return [wx + stackOffset[0], wz + stackOffset[1]];
      }
      return [wx, wz];
    });
    animRef.current.queue = waypoints;
    animRef.current.segFrom = [animRef.current.x, animRef.current.z];
    animRef.current.segTo = waypoints.shift()!;
    animRef.current.segElapsed = 0;
    animRef.current.segDuration = hopPath.length > 4 ? 0.135 : 0.16;
    animRef.current.stepIndex = 0;
    animRef.current.isKickArc = false;
    soundManager.playPawnHop(0);
  }, [hopSeq, hopPath, seatIndex, pawnIndex, stackOffset]);

  // Trigger animasi terlempar tinggi kembali ke markas saat ditendang
  useEffect(() => {
    if (kickedSeq <= 0 || kickedSeq === animRef.current.lastKickSeq) return;
    animRef.current.lastKickSeq = kickedSeq;
    const startXZ: [number, number] = kickedFromXZ ?? [animRef.current.x, animRef.current.z];
    animRef.current.x = startXZ[0];
    animRef.current.z = startXZ[1];
    animRef.current.queue = [];
    animRef.current.segFrom = startXZ;
    animRef.current.segTo = [targetXZ[0], targetXZ[1]];
    animRef.current.segElapsed = 0;
    animRef.current.segDuration = 0.52;
    animRef.current.stepIndex = 0;
    animRef.current.isKickArc = true;
  }, [kickedSeq, kickedFromXZ, targetXZ]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.05);
    const anim = animRef.current;

    // Jika sedang di-drag oleh pemain, ikuti pointer langsung dengan lift tinggi
    if (dragXZ) {
      grp.position.set(dragXZ[0], LUDO_BOARD_TOP_Y + 0.14, dragXZ[1]);
      grp.scale.setScalar(stackScale * 1.12);
      return;
    }

    let hopY = 0;
    if (anim.segElapsed < anim.segDuration) {
      anim.segElapsed += dt;
      const t = Math.min(1, anim.segElapsed / anim.segDuration);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      anim.x = THREE.MathUtils.lerp(anim.segFrom[0], anim.segTo[0], ease);
      anim.z = THREE.MathUtils.lerp(anim.segFrom[1], anim.segTo[1], ease);
      const arcH = anim.isKickArc ? 0.42 : 0.135;
      hopY = Math.sin(t * Math.PI) * arcH;

      if (t >= 1) {
        anim.x = anim.segTo[0];
        anim.z = anim.segTo[1];
        if (anim.queue.length > 0) {
          anim.segFrom = [anim.x, anim.z];
          anim.segTo = anim.queue.shift()!;
          anim.segElapsed = 0;
          anim.stepIndex += 1;
          soundManager.playPawnHop(anim.stepIndex);
        } else {
          anim.isKickArc = false;
        }
      }
    } else {
      // Smooth settle jika stackOffset berubah (mis. ada pion lain masuk/keluar petak yang sama)
      const settleAlpha = 1 - Math.exp(-dt * 12);
      anim.x = THREE.MathUtils.lerp(anim.x, targetXZ[0], settleAlpha);
      anim.z = THREE.MathUtils.lerp(anim.z, targetXZ[1], settleAlpha);
    }

    const legalBob =
      isLegal && hopY === 0
        ? (hovered || isSelected ? 0.042 : 0.018) +
          Math.sin(state.clock.elapsedTime * 6.2 + pawnIndex * 1.1) * 0.014
        : 0;

    grp.position.set(anim.x, LUDO_BOARD_TOP_Y + hopY + legalBob, anim.z);

    const targetScale = stackScale * (isLegal && (hovered || isSelected) ? 1.1 : 1);
    targetScaleVecRef.current.set(targetScale, targetScale, targetScale);
    grp.scale.lerp(targetScaleVecRef.current, 0.22);

    if (ringRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.4 + pawnIndex);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.58 + pulse * 0.4;
      const rScale = 0.94 + pulse * 0.16;
      ringRef.current.scale.set(rScale, rScale, 1);
    }
  });

  return (
    <group
      ref={groupRef}
      position={[targetXZ[0], LUDO_BOARD_TOP_Y, targetXZ[1]]}
      onPointerDown={(e) => {
        if (!isLegal || e.button !== 0) return;
        e.stopPropagation();
        onPointerDownPawn?.(e, pawnIndex);
      }}
      onPointerOver={(e) => {
        if (!isLegal) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'grab';
        onHoverChange?.(pawnIndex, true);
      }}
      onPointerOut={() => {
        if (!hovered) return;
        setHovered(false);
        document.body.style.cursor = 'auto';
        onHoverChange?.(pawnIndex, false);
      }}
    >
      {/* Cincin sorot bercahaya di bawah pion yang legal melangkah */}
      {isLegal && (
        <mesh
          ref={ringRef}
          raycast={NOOP_RAYCAST}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.005, 0]}
        >
          <ringGeometry args={[0.048, 0.072, 24]} />
          <meshBasicMaterial
            color="#FACC15"
            transparent
            opacity={0.9}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-4}
          />
        </mesh>
      )}

      {/* Alas pion bulat kokoh */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.044, 0.052, 0.028, 18]} />
        <meshStandardMaterial
          color={palette.dark}
          roughness={0.32}
          metalness={0.14}
        />
      </mesh>

      {/* Cincin aksen putih/emas pemisah */}
      <mesh position={[0, 0.031, 0]}>
        <cylinderGeometry args={[0.04, 0.042, 0.008, 16]} />
        <meshStandardMaterial color="#FFFDF7" roughness={0.35} metalness={0.1} />
      </mesh>

      {/* Badan pion meruncing glossy */}
      <mesh position={[0, 0.088, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.02, 0.04, 0.106, 18]} />
        <meshStandardMaterial
          color={palette.main}
          emissive={isLegal ? palette.glow : '#000000'}
          emissiveIntensity={isLegal ? (hovered || isSelected ? 0.45 : 0.24) : 0}
          roughness={0.26}
          metalness={0.08}
        />
      </mesh>

      {/* Kerah leher tipis */}
      <mesh position={[0, 0.138, 0]}>
        <torusGeometry args={[0.023, 0.0055, 8, 16]} />
        <meshStandardMaterial color="#FDE68A" metalness={0.55} roughness={0.3} />
      </mesh>

      {/* Kepala bola glossy khas bidak Ludo */}
      <mesh position={[0, 0.166, 0]} castShadow>
        <sphereGeometry args={[0.032, 16, 16]} />
        <meshStandardMaterial
          color={palette.main}
          emissive={isLegal ? palette.glow : '#000000'}
          emissiveIntensity={isLegal ? (hovered || isSelected ? 0.5 : 0.26) : 0}
          roughness={0.22}
          metalness={0.1}
        />
      </mesh>

      {/* Hitbox klik/sentuh ekstra besar untuk pion yang legal (ramah HP Landscape) */}
      {isLegal && (
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.085, 0.085, 0.24, 10]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
