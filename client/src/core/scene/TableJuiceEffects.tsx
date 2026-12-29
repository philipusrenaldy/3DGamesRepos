import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Compute subtle head yaw offset (radians) so a seated avatar looks slightly toward
 * the seat currently taking a turn.
 */
export function computeSeatLookAtYaw(
  myPos: [number, number],
  myForwardAngle: number,
  targetPos: [number, number] | null
): number {
  if (!targetPos) return 0;
  const dx = targetPos[0] - myPos[0];
  const dz = targetPos[1] - myPos[1];
  if (dx * dx + dz * dz < 0.05) return 0;

  const angleToTarget = Math.atan2(dx, dz);
  let diff = angleToTarget - myForwardAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return THREE.MathUtils.clamp(diff * 0.42, -0.44, 0.44);
}

/**
 * Warm golden turn spotlight cone + softly pulsing luminous ring on the tabletop
 * aimed smoothly toward the active player's seat.
 */
export const TurnSpotlight3D: React.FC<{
  /** Local tabletop coordinate [x, y, z] toward the active player's seat */
  targetPosition: [number, number, number] | null;
  tableY: number;
  ringRadius?: number;
  color?: string;
}> = ({ targetPosition, tableY, ringRadius = 0.34, color = '#FACC15' }) => {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const coneRef = useRef<THREE.Mesh>(null);
  const curPos = useRef(new THREE.Vector3(0, tableY + 0.014, 0));
  const goalPos = useRef(new THREE.Vector3(0, tableY + 0.014, 0));

  useEffect(() => {
    if (targetPosition) {
      goalPos.current.set(targetPosition[0], tableY + 0.014, targetPosition[2]);
    }
  }, [targetPosition, tableY]);

  useFrame((state, delta) => {
    if (!targetPosition || !groupRef.current) return;
    const alpha = 1 - Math.exp(-Math.min(delta, 0.08) * 10);
    curPos.current.lerp(goalPos.current, alpha);
    groupRef.current.position.copy(curPos.current);

    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 4.2);
    if (ringRef.current) {
      const s = 1 + pulse * 0.08;
      ringRef.current.scale.set(s, s, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.45 + pulse * 0.3;
    }
    if (coneRef.current) {
      const mat = coneRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.07 + pulse * 0.05;
    }
  });

  if (!targetPosition) return null;

  return (
    <group ref={groupRef} position={[targetPosition[0], tableY + 0.014, targetPosition[2]]}>
      {/* Glowing warm ring on the table felt */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ringRadius * 0.78, ringRadius, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.62}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
      {/* Soft warm inner disc glow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <circleGeometry args={[ringRadius * 0.78, 24]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.14}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* Subtle warm volumetric spotlight beam descending from overhead */}
      <mesh ref={coneRef} position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.08, ringRadius * 1.15, 1.9, 18, 1, true]} />
        <meshBasicMaterial
          color="#FDE68A"
          transparent
          opacity={0.09}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
};

interface SparkleParticle {
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  scale: number;
  color: THREE.Color;
}

const PARTICLE_COUNT = 38;
const DUMMY_OBJ = new THREE.Object3D();

/**
 * Lightweight instanced golden sparkle burst for climax tabletop moments
 * (Hu, Capsa Bomb, Checkmate, Blackjack 21, Poker All-In Win).
 */
export const ClimaxGoldenBurst3D: React.FC<{
  burstNonce: number;
  position?: [number, number, number];
  durationSec?: number;
}> = ({ burstNonce, position = [0, 1.0, 0], durationSec = 1.65 }) => {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const elapsedRef = useRef(999);
  const lastNonceRef = useRef(0);

  const particles = useMemo<SparkleParticle[]>(() => {
    const palette = ['#FACC15', '#FEF08A', '#F59E0B', '#FFFBEB'];
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const angle = (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = 0.85 + Math.random() * 1.65;
      return {
        vx: Math.cos(angle) * speed,
        vy: 1.55 + Math.random() * 1.85,
        vz: Math.sin(angle) * speed,
        rotSpeed: (Math.random() - 0.5) * 12,
        scale: 0.028 + Math.random() * 0.032,
        color: new THREE.Color(palette[i % palette.length]),
      };
    });
  }, []);

  useEffect(() => {
    if (burstNonce <= 0 || burstNonce === lastNonceRef.current) return;
    lastNonceRef.current = burstNonce;
    elapsedRef.current = 0;

    if (instRef.current) {
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        instRef.current.setColorAt(i, particles[i].color);
      }
      if (instRef.current.instanceColor) {
        instRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [burstNonce, particles]);

  useFrame((_state, delta) => {
    const mesh = instRef.current;
    if (!mesh) return;

    if (elapsedRef.current >= durationSec) {
      if (mesh.visible) mesh.visible = false;
      return;
    }

    if (!mesh.visible) mesh.visible = true;
    elapsedRef.current += Math.min(delta, 0.06);
    const t = elapsedRef.current;
    const norm = Math.min(1, t / durationSec);
    const fade = 1 - norm * norm;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particles[i];
      const drag = Math.exp(-t * 1.15);
      const px = p.vx * t * drag;
      const py = Math.max(0.02, p.vy * t - 2.3 * t * t);
      const pz = p.vz * t * drag;

      DUMMY_OBJ.position.set(px, py, pz);
      DUMMY_OBJ.rotation.set(t * p.rotSpeed, t * p.rotSpeed * 0.8, 0);
      const s = p.scale * fade * (0.7 + 0.3 * Math.sin(t * 18 + i));
      DUMMY_OBJ.scale.set(s, s * 1.35, s);
      DUMMY_OBJ.updateMatrix();
      mesh.setMatrixAt(i, DUMMY_OBJ.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (burstNonce <= 0) return null;

  return (
    <group position={position}>
      <instancedMesh
        ref={instRef}
        args={[undefined, undefined, PARTICLE_COUNT]}
        visible={false}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color="#FFE680"
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
};

export interface FlyingArcItem {
  id: string;
  kind: 'tile' | 'card' | 'chip';
  from: [number, number, number];
  to: [number, number, number];
  arcHeight?: number;
  durationSec?: number;
  color?: string;
}

const SingleFlyingArc: React.FC<{
  item: FlyingArcItem;
  onDone: (id: string) => void;
}> = ({ item, onDone }) => {
  const ref = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);
  const doneRef = useRef(false);
  const duration = item.durationSec ?? 0.36;
  const arcH = item.arcHeight ?? 0.42;

  useFrame((_state, delta) => {
    if (doneRef.current || !ref.current) return;
    elapsedRef.current += Math.min(delta, 0.06);
    const t = Math.min(1, elapsedRef.current / duration);
    // Ease-out cubic for snappy landing
    const ease = 1 - Math.pow(1 - t, 3);

    const x = THREE.MathUtils.lerp(item.from[0], item.to[0], ease);
    const baseY = THREE.MathUtils.lerp(item.from[1], item.to[1], ease);
    const y = baseY + Math.sin(t * Math.PI) * arcH;
    const z = THREE.MathUtils.lerp(item.from[2], item.to[2], ease);

    ref.current.position.set(x, y, z);
    ref.current.rotation.y = ease * Math.PI * 1.5;
    ref.current.rotation.x = Math.sin(t * Math.PI) * 0.45;

    if (t >= 1) {
      doneRef.current = true;
      onDone(item.id);
    }
  });

  return (
    <group ref={ref} position={item.from}>
      {item.kind === 'tile' && (
        <mesh castShadow>
          <boxGeometry args={[0.105, 0.062, 0.145]} />
          <meshStandardMaterial color={item.color ?? '#FBF7EE'} roughness={0.35} />
        </mesh>
      )}
      {item.kind === 'card' && (
        <mesh castShadow>
          <boxGeometry args={[0.16, 0.008, 0.23]} />
          <meshStandardMaterial color={item.color ?? '#FFFDF7'} roughness={0.4} />
        </mesh>
      )}
      {item.kind === 'chip' && (
        <mesh castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.016, 14]} />
          <meshStandardMaterial
            color={item.color ?? '#D97706'}
            metalness={0.35}
            roughness={0.32}
          />
        </mesh>
      )}
    </group>
  );
};

/**
 * Renders parabolic arc flight animations for tiles, cards, and chips moving from hand to table center.
 */
export const TableFlyingArcs3D: React.FC<{
  items: FlyingArcItem[];
  onComplete: (id: string) => void;
}> = ({ items, onComplete }) => {
  if (items.length === 0) return null;
  return (
    <group>
      {items.map((item) => (
        <SingleFlyingArc key={item.id} item={item} onDone={onComplete} />
      ))}
    </group>
  );
};
