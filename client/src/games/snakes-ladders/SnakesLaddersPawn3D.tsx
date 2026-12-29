import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SNAKES_COLOR_HEX,
  SnakesBoardPortal,
  SnakesColor,
  SnakesMoveRecord,
  SeatIndex,
} from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import {
  getCachedSnakeCurve,
  sampleLadderCenterPoint,
  SNAKES_BOARD_TOP_Y,
  SNAKES_TABLE_Y,
  snakesSquareToLocalXZ,
} from './snakesLaddersLayout';

export interface SnakesLaddersPawn3DProps {
  seatIndex: SeatIndex;
  color: SnakesColor;
  /** Petak saat ini: 0 = Start Pad, 1..100 = papan */
  square: number;
  /** Rekor gerakan terbaru bila gerakan ini milik seatIndex ini */
  activeMove: SnakesMoveRecord | null;
  /** Offset kluster [dx, dz] dan skala saat beberapa pion berbagi petak yang sama */
  stackOffset: [number, number];
  stackScale: number;
  /** True bila giliran pemain ini sedang berjalan */
  isTurn: boolean;
  /** Callback saat pion mulai memanjat tangga atau meluncur di badan ular 3D */
  onPortalTraverse?: (portal: SnakesBoardPortal, seatIndex: SeatIndex) => void;
}

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

type PawnAnimPhase = 'idle' | 'hopping' | 'climbing_ladder' | 'sliding_snake';

/**
 * Pion 3D Ular Tangga dengan animasi lengkap 3 fase:
 * 1. Melompat petak demi petak (termasuk pantulan mundur >100) + SFX hop
 * 2. Memanjat mengikuti jalur rel Tangga Kayu 3D (`sampleLadderCenterPoint`)
 * 3. Meluncur mengikuti lekukan badan Ular 3D (`getCachedSnakeCurve`) dengan goyangan lucu
 */
export const SnakesLaddersPawn3D: React.FC<SnakesLaddersPawn3DProps> = ({
  seatIndex,
  color,
  square,
  activeMove,
  stackOffset,
  stackScale,
  isTurn,
  onPortalTraverse,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const targetScaleVecRef = useRef(new THREE.Vector3(1, 1, 1));
  const palette = SNAKES_COLOR_HEX[color];

  const restPos = useMemo<[number, number, number]>(() => {
    const [bx, bz] = snakesSquareToLocalXZ(square, seatIndex);
    const y = square <= 0 ? SNAKES_TABLE_Y + 0.01 : SNAKES_BOARD_TOP_Y;
    return [bx + stackOffset[0], y, bz + stackOffset[1]];
  }, [square, seatIndex, stackOffset]);

  const animRef = useRef<{
    initialized: boolean;
    phase: PawnAnimPhase;
    x: number;
    y: number;
    z: number;
    lastMoveSeq: number;
    hopQueue: Array<{ x: number; y: number; z: number }>;
    segFrom: { x: number; y: number; z: number };
    segTo: { x: number; y: number; z: number };
    segElapsed: number;
    segDuration: number;
    stepIndex: number;
    pendingPortal: SnakesBoardPortal | null;
    portalElapsed: number;
    portalDuration: number;
  }>({
    initialized: false,
    phase: 'idle',
    x: restPos[0],
    y: restPos[1],
    z: restPos[2],
    lastMoveSeq: activeMove?.seq ?? 0,
    hopQueue: [],
    segFrom: { x: restPos[0], y: restPos[1], z: restPos[2] },
    segTo: { x: restPos[0], y: restPos[1], z: restPos[2] },
    segElapsed: 0,
    segDuration: 0.16,
    stepIndex: 0,
    pendingPortal: null,
    portalElapsed: 0,
    portalDuration: 0.72,
  });

  const onPortalTraverseRef = useRef(onPortalTraverse);
  onPortalTraverseRef.current = onPortalTraverse;

  useEffect(() => {
    if (!animRef.current.initialized) {
      animRef.current.x = restPos[0];
      animRef.current.y = restPos[1];
      animRef.current.z = restPos[2];
      animRef.current.segFrom = { x: restPos[0], y: restPos[1], z: restPos[2] };
      animRef.current.segTo = { x: restPos[0], y: restPos[1], z: restPos[2] };
      animRef.current.initialized = true;
    }
  }, [restPos]);

  // Trigger antrean hop -> portal climb/slide setiap kali activeMove baru diterima
  useEffect(() => {
    if (!activeMove || activeMove.seatIndex !== seatIndex) return;
    if (activeMove.seq <= 0 || activeMove.seq === animRef.current.lastMoveSeq) return;
    animRef.current.lastMoveSeq = activeMove.seq;

    const steps = activeMove.pathSteps;
    if (!steps || steps.length === 0) return;

    const hasPortal = activeMove.portal !== null;
    const waypoints = steps.map((sq, idx) => {
      const [wx, wz] = snakesSquareToLocalXZ(sq, seatIndex);
      const applyStack = !hasPortal && idx === steps.length - 1;
      return {
        x: wx + (applyStack ? stackOffset[0] : 0),
        y: SNAKES_BOARD_TOP_Y,
        z: wz + (applyStack ? stackOffset[1] : 0),
      };
    });

    const anim = animRef.current;
    anim.hopQueue = waypoints;
    anim.segFrom = { x: anim.x, y: anim.y, z: anim.z };
    anim.segTo = waypoints.shift()!;
    anim.segElapsed = 0;
    anim.segDuration = steps.length > 5 ? 0.135 : 0.165;
    anim.stepIndex = 0;
    anim.pendingPortal = activeMove.portal;
    anim.portalElapsed = 0;
    anim.portalDuration = activeMove.portal?.type === 'snake' ? 0.84 : 0.72;
    anim.phase = 'hopping';
    soundManager.playPawnHop(0);
  }, [activeMove, seatIndex, stackOffset]);

  useFrame((state, delta) => {
    const grp = groupRef.current;
    const body = bodyRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.05);
    const anim = animRef.current;

    let tiltX = 0;
    let tiltZ = 0;
    let extraHopY = 0;

    if (anim.phase === 'hopping') {
      anim.segElapsed += dt;
      const t = Math.min(1, anim.segElapsed / anim.segDuration);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      anim.x = THREE.MathUtils.lerp(anim.segFrom.x, anim.segTo.x, ease);
      anim.y = THREE.MathUtils.lerp(anim.segFrom.y, anim.segTo.y, ease);
      anim.z = THREE.MathUtils.lerp(anim.segFrom.z, anim.segTo.z, ease);
      extraHopY = Math.sin(t * Math.PI) * 0.14;

      if (t >= 1) {
        anim.x = anim.segTo.x;
        anim.y = anim.segTo.y;
        anim.z = anim.segTo.z;

        if (anim.hopQueue.length > 0) {
          anim.segFrom = { x: anim.x, y: anim.y, z: anim.z };
          anim.segTo = anim.hopQueue.shift()!;
          anim.segElapsed = 0;
          anim.stepIndex += 1;
          soundManager.playPawnHop(anim.stepIndex);
        } else if (anim.pendingPortal) {
          const portal = anim.pendingPortal;
          anim.portalElapsed = 0;
          anim.phase = portal.type === 'ladder' ? 'climbing_ladder' : 'sliding_snake';
          onPortalTraverseRef.current?.(portal, seatIndex);
        } else {
          anim.phase = 'idle';
        }
      }
    } else if (anim.phase === 'climbing_ladder' && anim.pendingPortal) {
      anim.portalElapsed += dt;
      const t = Math.min(1, anim.portalElapsed / anim.portalDuration);
      // Gerakan memanjat tangga dengan langkah kaki anak-tangga ritmis
      const smoothT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const pt = sampleLadderCenterPoint(anim.pendingPortal, smoothT);
      const rungBounce = Math.abs(Math.sin(t * Math.PI * 6)) * 0.032;

      anim.x = pt.x;
      anim.y = pt.y + 0.014;
      anim.z = pt.z;
      extraHopY = rungBounce;
      tiltZ = Math.sin(t * Math.PI * 6) * 0.16;

      if (t >= 1) {
        anim.pendingPortal = null;
        anim.phase = 'idle';
      }
    } else if (anim.phase === 'sliding_snake' && anim.pendingPortal) {
      anim.portalElapsed += dt;
      const t = Math.min(1, anim.portalElapsed / anim.portalDuration);
      // Meluncur mulus mengikuti kurva badan ular 3D (`CatmullRomCurve3`)
      const easeInOut = t * t * (3 - 2 * t);
      const curve = getCachedSnakeCurve(anim.pendingPortal);
      const pt = curve.getPoint(easeInOut);

      anim.x = pt.x;
      anim.y = pt.y + 0.022;
      anim.z = pt.z;
      // Goyangan lucu saat meluncur turun badan ular
      tiltX = Math.sin(t * Math.PI * 5) * 0.28;
      tiltZ = Math.cos(t * Math.PI * 5) * 0.28;

      if (t >= 1) {
        anim.pendingPortal = null;
        anim.phase = 'idle';
      }
    } else {
      // Idle: smooth settle ke posisi target + stackOffset
      const alpha = 1 - Math.exp(-dt * 12);
      anim.x = THREE.MathUtils.lerp(anim.x, restPos[0], alpha);
      anim.y = THREE.MathUtils.lerp(anim.y, restPos[1], alpha);
      anim.z = THREE.MathUtils.lerp(anim.z, restPos[2], alpha);
    }

    const turnBob =
      isTurn && anim.phase === 'idle'
        ? 0.012 + Math.sin(state.clock.elapsedTime * 5.4 + seatIndex) * 0.01
        : 0;

    grp.position.set(anim.x, anim.y + extraHopY + turnBob, anim.z);

    if (body) {
      body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, tiltX, 0.25);
      body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, tiltZ, 0.25);
    }

    const targetScale = stackScale * (isTurn ? 1.07 : 1);
    targetScaleVecRef.current.set(targetScale, targetScale, targetScale);
    grp.scale.lerp(targetScaleVecRef.current, 0.2);

    if (ringRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.0 + seatIndex);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.5 + pulse * 0.45;
      const sc = 0.94 + pulse * 0.16;
      ringRef.current.scale.set(sc, sc, 1);
    }
  });

  return (
    <group ref={groupRef} position={restPos}>
      {/* Cincin sorot bercahaya di bawah pion milik pemain yang sedang giliran */}
      {isTurn && (
        <mesh
          ref={ringRef}
          raycast={NOOP_RAYCAST}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.005, 0]}
        >
          <ringGeometry args={[0.056, 0.078, 24]} />
          <meshBasicMaterial
            color="#FACC15"
            transparent
            opacity={0.85}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-4}
          />
        </mesh>
      )}

      <group ref={bodyRef}>
        {/* Bayangan kontak lembut */}
        <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <circleGeometry args={[0.056, 18]} />
          <meshBasicMaterial color="#1E1810" transparent opacity={0.26} depthWrite={false} />
        </mesh>

        {/* Alas pion glossy */}
        <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.044, 0.056, 0.028, 20]} />
          <meshStandardMaterial color={palette.dark} roughness={0.28} metalness={0.14} />
        </mesh>

        {/* Badan kerucut ramping */}
        <mesh position={[0, 0.072, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.021, 0.043, 0.095, 20]} />
          <meshStandardMaterial color={palette.main} roughness={0.22} metalness={0.08} />
        </mesh>

        {/* Kerah putih/emas halus */}
        <mesh position={[0, 0.118, 0]} castShadow>
          <torusGeometry args={[0.024, 0.006, 10, 20]} />
          <meshStandardMaterial color={palette.light} roughness={0.25} metalness={0.2} />
        </mesh>

        {/* Kepala bola glossy */}
        <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.036, 20, 16]} />
          <meshStandardMaterial
            color={palette.main}
            roughness={0.18}
            metalness={0.1}
            emissive={isTurn ? palette.glow : '#000000'}
            emissiveIntensity={isTurn ? 0.25 : 0}
          />
        </mesh>

        {/* Kilau aksen puncak */}
        <mesh position={[0, 0.186, 0]} castShadow>
          <sphereGeometry args={[0.011, 10, 10]} />
          <meshStandardMaterial color="#FFFDF7" roughness={0.2} metalness={0.35} />
        </mesh>
      </group>
    </group>
  );
};
