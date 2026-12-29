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

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

let cachedSoftRadialGlowTex: THREE.CanvasTexture | null = null;
function getSoftRadialGlowTexture(): THREE.CanvasTexture {
  if (cachedSoftRadialGlowTex) return cachedSoftRadialGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 224, 130, 0.42)');
  grad.addColorStop(0.45, 'rgba(250, 204, 21, 0.24)');
  grad.addColorStop(0.74, 'rgba(245, 158, 11, 0.14)');
  grad.addColorStop(0.84, 'rgba(253, 224, 71, 0.34)');
  grad.addColorStop(0.92, 'rgba(245, 158, 11, 0.08)');
  grad.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSoftRadialGlowTex = tex;
  return tex;
}

/**
 * Realistic active-turn highlight (replaces overhead volumetric spotlight cone):
 * 1. Softly pulsing warm-gold emissive LED accent strip along the table edge in front of the active player.
 * 2. Soft radial floor glow ring beneath the active player's chair.
 * 3. Low-intensity short-range warm pointLight gently illuminating the active player's area.
 */
export const TurnSpotlight3D: React.FC<{
  /** Local tabletop coordinate [x, y, z] toward the active player's seat */
  targetPosition: [number, number, number] | null;
  tableY: number;
  ringRadius?: number;
  color?: string;
  /** Optional explicit table-edge LED strip position [x, y, z] */
  edgePosition?: [number, number, number] | null;
  /** Optional explicit yaw (radians) aligning the LED strip parallel to the table edge */
  edgeYaw?: number;
  /** Optional explicit floor position [x, y, z] beneath the active player's chair */
  chairPosition?: [number, number, number] | null;
  /** Optional LED strip width along the table edge */
  stripLength?: number;
}> = ({
  targetPosition,
  tableY,
  ringRadius = 0.36,
  color = '#F59E0B',
  edgePosition = null,
  edgeYaw,
  chairPosition = null,
  stripLength = 0.78,
}) => {
  const edgeGroupRef = useRef<THREE.Group>(null);
  const floorGroupRef = useRef<THREE.Group>(null);
  const stripMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const floorMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const radialGlowTex = useMemo(() => getSoftRadialGlowTexture(), []);

  // Derive realistic edge & chair positions cleanly even if caller only supplies targetPosition
  const computed = useMemo(() => {
    if (!targetPosition) return null;
    const [tx, , tz] = targetPosition;
    const len = Math.hypot(tx, tz) || 1;
    const ux = tx / len;
    const uz = tz / len;

    const ex = edgePosition ? edgePosition[0] : tx;
    const ey = edgePosition ? edgePosition[1] : tableY + 0.012;
    const ez = edgePosition ? edgePosition[2] : tz;

    const yaw = edgeYaw !== undefined ? edgeYaw : Math.atan2(ux, uz);

    const cx = chairPosition ? chairPosition[0] : tx + ux * 0.75;
    const cz = chairPosition ? chairPosition[2] : tz + uz * 0.75;

    return {
      edge: new THREE.Vector3(ex, ey, ez),
      chair: new THREE.Vector3(cx, 0.055, cz),
      yaw,
    };
  }, [targetPosition, tableY, edgePosition, edgeYaw, chairPosition]);

  const curEdgePos = useRef(new THREE.Vector3(0, tableY + 0.012, 0));
  const curChairPos = useRef(new THREE.Vector3(0, 0.055, 0));
  const curYawRef = useRef(0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!computed) {
      initializedRef.current = false;
      return;
    }
    if (!initializedRef.current) {
      curEdgePos.current.copy(computed.edge);
      curChairPos.current.copy(computed.chair);
      curYawRef.current = computed.yaw;
      initializedRef.current = true;
    }
  }, [computed]);

  useFrame((state, delta) => {
    if (!computed) return;
    const dt = Math.min(delta, 0.08);
    const alpha = 1 - Math.exp(-dt * 11);

    curEdgePos.current.lerp(computed.edge, alpha);
    curChairPos.current.lerp(computed.chair, alpha);

    let yawDiff = computed.yaw - curYawRef.current;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    curYawRef.current += yawDiff * alpha;

    if (edgeGroupRef.current) {
      edgeGroupRef.current.position.copy(curEdgePos.current);
      edgeGroupRef.current.rotation.y = curYawRef.current;
    }
    if (floorGroupRef.current) {
      floorGroupRef.current.position.copy(curChairPos.current);
    }

    // Gentle warm breathing pulse
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 3.1);
    if (stripMatRef.current) {
      stripMatRef.current.emissiveIntensity = 0.72 + pulse * 0.68;
    }
    if (haloMatRef.current) {
      haloMatRef.current.opacity = 0.16 + pulse * 0.14;
    }
    if (floorMatRef.current) {
      floorMatRef.current.opacity = 0.56 + pulse * 0.24;
    }
    if (lightRef.current) {
      lightRef.current.intensity = 0.9 + pulse * 0.45;
    }
  });

  if (!computed) return null;

  const floorGlowSize = Math.max(1.25, ringRadius * 3.8);

  return (
    <group>
      {/* 1. Softly pulsing warm-gold LED accent strip along the table edge in front of active player */}
      <group
        ref={edgeGroupRef}
        position={[computed.edge.x, computed.edge.y, computed.edge.z]}
        rotation={[0, computed.yaw, 0]}
      >
        {/* Brushed gold slim housing */}
        <mesh raycast={NOOP_RAYCAST} position={[0, -0.004, 0]}>
          <boxGeometry args={[stripLength + 0.04, 0.012, 0.056]} />
          <meshStandardMaterial color="#8A6820" metalness={0.78} roughness={0.3} />
        </mesh>
        {/* Emissive warm-gold LED diffuser bar */}
        <mesh raycast={NOOP_RAYCAST} position={[0, 0.005, 0]}>
          <boxGeometry args={[stripLength, 0.01, 0.032]} />
          <meshStandardMaterial
            ref={stripMatRef}
            color="#FEF3C7"
            emissive={color}
            emissiveIntensity={1.0}
            roughness={0.22}
            metalness={0.1}
            toneMapped={false}
          />
        </mesh>
        {/* Soft diffuse light spill immediately along the table edge */}
        <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, -0.05]}>
          <planeGeometry args={[stripLength * 1.18, 0.22]} />
          <meshBasicMaterial
            ref={haloMatRef}
            color="#FDE68A"
            transparent
            opacity={0.22}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            polygonOffset
            polygonOffsetFactor={-4}
          />
        </mesh>
        {/* 3. Subtle low-intensity warm short-range pointLight gently lighting the active player */}
        <pointLight
          ref={lightRef}
          position={[0, 0.52, 0.22]}
          color="#FFE6B0"
          intensity={1.1}
          distance={2.6}
          decay={2}
        />
      </group>

      {/* 2. Soft radial warm glow ring on the floor beneath the active player's chair */}
      <group
        ref={floorGroupRef}
        position={[computed.chair.x, computed.chair.y, computed.chair.z]}
      >
        <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[floorGlowSize, floorGlowSize]} />
          <meshBasicMaterial
            ref={floorMatRef}
            map={radialGlowTex}
            transparent
            opacity={0.68}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      </group>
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
