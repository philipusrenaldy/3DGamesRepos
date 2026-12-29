import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { RoomId } from '@3dgames/shared';
import { ATRIUM_MINI_BAR_POS, ATRIUM_SOFA_LOUNGES } from './loungeLayout';

/**
 * Instanced low-poly tropical potted plants for lush Bright Luxury Resort corners.
 * Uses InstancedMesh so all pots + fronds render in a tiny handful of draw calls (mobile 60fps friendly).
 */
export const InstancedTropicalPlants: React.FC<{
  positions: readonly [number, number, number][];
  castShadow?: boolean;
}> = ({ positions, castShadow = true }) => {
  const potRef = useRef<THREE.InstancedMesh>(null);
  const rimRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const frondRef = useRef<THREE.InstancedMesh>(null);

  const count = positions.length;
  const frondsPerPlant = 6;

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const [x, y, z] = positions[i];
      const scaleVar = 0.92 + ((i * 37) % 10) * 0.02;

      // Ceramic pot
      dummy.position.set(x, y + 0.34 * scaleVar, z);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.scale.set(scaleVar, scaleVar, scaleVar);
      dummy.updateMatrix();
      potRef.current?.setMatrixAt(i, dummy.matrix);

      // Brushed gold rim
      dummy.position.set(x, y + 0.66 * scaleVar, z);
      dummy.scale.set(scaleVar, scaleVar, scaleVar);
      dummy.updateMatrix();
      rimRef.current?.setMatrixAt(i, dummy.matrix);

      // Woody stem
      dummy.position.set(x, y + 0.92 * scaleVar, z);
      dummy.scale.set(scaleVar, scaleVar, scaleVar);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, dummy.matrix);

      // 6 tropical fronds fanning outward
      for (let f = 0; f < frondsPerPlant; f++) {
        const idx = i * frondsPerPlant + f;
        const angle = (f / frondsPerPlant) * Math.PI * 2 + i * 0.45;
        const tier = f % 2 === 0 ? 1 : 0.84;
        const r = 0.31 * scaleVar * tier;
        dummy.position.set(
          x + Math.sin(angle) * r,
          y + (1.28 + (f % 2) * 0.16) * scaleVar,
          z + Math.cos(angle) * r
        );
        dummy.rotation.set(0.55 * Math.cos(angle), angle, -0.55 * Math.sin(angle));
        dummy.scale.set(scaleVar * tier, scaleVar * (0.95 + (f % 3) * 0.12), scaleVar * tier);
        dummy.updateMatrix();
        frondRef.current?.setMatrixAt(idx, dummy.matrix);
        color.set(f % 2 === 0 ? '#2A8A5E' : '#3CA872');
        frondRef.current?.setColorAt(idx, color);
      }
    }

    if (potRef.current) {
      potRef.current.instanceMatrix.needsUpdate = true;
      potRef.current.computeBoundingSphere();
    }
    if (rimRef.current) {
      rimRef.current.instanceMatrix.needsUpdate = true;
      rimRef.current.computeBoundingSphere();
    }
    if (trunkRef.current) {
      trunkRef.current.instanceMatrix.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (frondRef.current) {
      frondRef.current.instanceMatrix.needsUpdate = true;
      if (frondRef.current.instanceColor) frondRef.current.instanceColor.needsUpdate = true;
      frondRef.current.computeBoundingSphere();
    }
  }, [positions, count]);

  if (count === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={potRef}
        args={[undefined, undefined, count]}
        castShadow={castShadow}
        receiveShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.36, 0.25, 0.68, 7]} />
        <meshStandardMaterial color="#EFE4D2" flatShading roughness={0.68} />
      </instancedMesh>
      <instancedMesh ref={rimRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <cylinderGeometry args={[0.39, 0.37, 0.08, 7]} />
        <meshStandardMaterial color="#D4AF37" flatShading metalness={0.62} roughness={0.32} />
      </instancedMesh>
      <instancedMesh
        ref={trunkRef}
        args={[undefined, undefined, count]}
        castShadow={castShadow}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.065, 0.1, 0.56, 6]} />
        <meshStandardMaterial color="#7C5332" flatShading roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={frondRef}
        args={[undefined, undefined, count * frondsPerPlant]}
        castShadow={castShadow}
        frustumCulled={false}
      >
        <coneGeometry args={[0.21, 0.78, 5]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.72} />
      </instancedMesh>
    </group>
  );
};

/** Grand multi-tier warm crystal & gold chandelier for the Grand Atrium centerpiece */
export const GrandAtriumChandelier: React.FC<{
  position: [number, number, number];
  ceilingY: number;
}> = ({ position, ceilingY }) => {
  const dropY = Math.min(ceilingY - 1.95, 6.25);
  const rodLen = Math.max(0.5, ceilingY - dropY - 0.1);

  const outerOrbs = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return [Math.cos(a) * 1.15, dropY - 0.18, Math.sin(a) * 1.15] as [number, number, number];
      }),
    [dropY]
  );

  const innerOrbs = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        return [Math.cos(a) * 0.64, dropY - 0.52, Math.sin(a) * 0.64] as [number, number, number];
      }),
    [dropY]
  );

  return (
    <group position={[position[0], 0, position[2]]}>
      {/* Ceiling brass medallion */}
      <mesh position={[0, ceilingY - 0.06, 0]}>
        <cylinderGeometry args={[0.42, 0.34, 0.12, 12]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.8} roughness={0.26} />
      </mesh>
      {/* Suspension rod */}
      <mesh position={[0, dropY + rodLen / 2, 0]}>
        <cylinderGeometry args={[0.032, 0.032, rodLen, 8]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.82} roughness={0.24} />
      </mesh>
      {/* Upper gold ring */}
      <mesh position={[0, dropY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.15, 0.042, 8, 28]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.84} roughness={0.22} />
      </mesh>
      {/* Lower gold ring */}
      <mesh position={[0, dropY - 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.64, 0.035, 8, 22]} />
        <meshStandardMaterial color="#E5C158" metalness={0.84} roughness={0.22} />
      </mesh>
      {/* Center crystal finial */}
      <mesh position={[0, dropY - 0.65, 0]}>
        <octahedronGeometry args={[0.2, 0]} />
        <meshStandardMaterial
          color="#FFF7DC"
          emissive="#FFE4A1"
          emissiveIntensity={0.65}
          roughness={0.18}
          metalness={0.1}
        />
      </mesh>
      {/* Warm glowing glass globes */}
      {outerOrbs.map((p, idx) => (
        <mesh key={`outer-orb-${idx}`} position={p}>
          <sphereGeometry args={[0.11, 8, 8]} />
          <meshBasicMaterial color="#FFF7E0" />
        </mesh>
      ))}
      {innerOrbs.map((p, idx) => (
        <mesh key={`inner-orb-${idx}`} position={p}>
          <sphereGeometry args={[0.095, 8, 8]} />
          <meshBasicMaterial color="#FFEDC2" />
        </mesh>
      ))}
      {/* Single warm centerpiece point light (replaces central pendant light — zero extra light cost) */}
      <pointLight
        position={[0, dropY - 0.8, 0]}
        intensity={9.5}
        distance={18}
        decay={2}
        color="#FFF0CF"
      />
    </group>
  );
};

/** Plush Bright Luxury Resort Sofa Lounge Set with low marble coffee table & woven rug */
const LuxuryLoungeSofaSet: React.FC<{
  position: [number, number, number];
  rotationY: number;
  castShadow?: boolean;
}> = ({ position, rotationY, castShadow = true }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    {/* Soft resort area rug */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.026, -0.55]} receiveShadow>
      <planeGeometry args={[3.6, 2.7]} />
      <meshStandardMaterial color="#DFD1BC" roughness={0.95} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -0.55]}>
      <ringGeometry args={[1.25, 1.33, 4]} />
      <meshStandardMaterial color="#D4AF37" metalness={0.45} roughness={0.45} />
    </mesh>

    {/* Sofa base frame (walnut + brushed gold legs) */}
    <mesh position={[0, 0.2, 0.35]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={[2.55, 0.2, 0.96]} />
      <meshStandardMaterial color="#6D4B30" flatShading roughness={0.6} />
    </mesh>
    {([
      [-1.12, 0.06, 0.72],
      [1.12, 0.06, 0.72],
      [-1.12, 0.06, -0.02],
      [1.12, 0.06, -0.02],
    ] as const).map((leg, i) => (
      <mesh key={i} position={leg}>
        <cylinderGeometry args={[0.035, 0.025, 0.14, 6]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.26} />
      </mesh>
    ))}

    {/* Plush cream-ivory velvet cushions */}
    <mesh position={[0, 0.4, 0.32]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={[2.32, 0.24, 0.86]} />
      <meshStandardMaterial color="#F7EFE2" roughness={0.82} />
    </mesh>
    {/* Backrest facing -Z (so seated NPC sits looking forward toward -Z / center of Atrium) */}
    <mesh position={[0, 0.76, 0.68]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={[2.52, 0.62, 0.24]} />
      <meshStandardMaterial color="#EFE3CE" roughness={0.84} />
    </mesh>
    {/* Armrests */}
    {([-1.18, 1.18] as const).map((ax) => (
      <mesh key={ax} position={[ax, 0.56, 0.35]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[0.2, 0.52, 0.94]} />
        <meshStandardMaterial color="#EFE3CE" roughness={0.84} />
      </mesh>
    ))}
    {/* Decorative emerald & gold throw pillows */}
    <mesh position={[-0.86, 0.6, 0.48]} rotation={[0.15, 0.35, 0.1]} castShadow={castShadow}>
      <boxGeometry args={[0.34, 0.32, 0.14]} />
      <meshStandardMaterial color="#1E6B52" flatShading roughness={0.8} />
    </mesh>
    <mesh position={[0.86, 0.6, 0.48]} rotation={[0.15, -0.35, -0.1]} castShadow={castShadow}>
      <boxGeometry args={[0.34, 0.32, 0.14]} />
      <meshStandardMaterial color="#C89328" flatShading roughness={0.75} />
    </mesh>

    {/* Marble & gold coffee table in front of sofa */}
    <group position={[0, 0, -0.95]}>
      <mesh position={[0, 0.42, 0]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[1.45, 0.08, 0.76]} />
        <meshStandardMaterial color="#FBF7EF" roughness={0.28} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <boxGeometry args={[1.48, 0.03, 0.79]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.26} />
      </mesh>
      {([
        [-0.6, 0.19, -0.28],
        [0.6, 0.19, -0.28],
        [-0.6, 0.19, 0.28],
        [0.6, 0.19, 0.28],
      ] as const).map((leg, i) => (
        <mesh key={i} position={leg}>
          <cylinderGeometry args={[0.025, 0.022, 0.38, 6]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.26} />
        </mesh>
      ))}
      {/* Tropical mocktail glasses & small golden tray */}
      <mesh position={[-0.28, 0.48, 0.05]}>
        <cylinderGeometry args={[0.19, 0.19, 0.025, 10]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.28} />
      </mesh>
      <mesh position={[-0.34, 0.56, 0.02]}>
        <cylinderGeometry args={[0.04, 0.032, 0.14, 8]} />
        <meshStandardMaterial color="#F59E0B" transparent opacity={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[-0.2, 0.55, 0.08]}>
        <cylinderGeometry args={[0.04, 0.032, 0.12, 8]} />
        <meshStandardMaterial color="#10B981" transparent opacity={0.85} roughness={0.2} />
      </mesh>
      {/* Decorative resort art book */}
      <mesh position={[0.32, 0.48, -0.04]} rotation={[0, 0.18, 0]}>
        <boxGeometry args={[0.34, 0.045, 0.25]} />
        <meshStandardMaterial color="#1D4E89" roughness={0.65} />
      </mesh>
    </group>
  </group>
);

/** Elegant Resort Mini Beverage Bar (East-North Grand Atrium, balancing Cashier Desk) */
const ResortMiniBar3D: React.FC<{
  position: [number, number, number];
  castShadow?: boolean;
}> = ({ position, castShadow = true }) => {
  const barSignTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#241A12';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 34px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOUNGE MINI BAR', 256, 48);
    ctx.fillStyle = '#E5D3B3';
    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Tropical Mocktails · Espresso · Refreshments', 256, 90);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => barSignTex.dispose(), [barSignTex]);

  const bottles: readonly [number, number, string, number][] = [
    [-0.85, 1.54, '#10B981', 0.28],
    [-0.62, 1.52, '#F59E0B', 0.24],
    [-0.4, 1.55, '#E11D48', 0.3],
    [-0.18, 1.53, '#38BDF8', 0.26],
    [0.12, 1.55, '#D97706', 0.3],
    [0.36, 1.52, '#8B5CF6', 0.24],
    [0.6, 1.54, '#14B8A6', 0.28],
    [0.82, 1.53, '#F43F5E', 0.26],
  ];

  return (
    <group position={position}>
      {/* Main teak wood bar counter */}
      <mesh position={[0, 0.54, 0.2]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[2.9, 1.08, 0.95]} />
        <meshStandardMaterial color="#5C3D26" flatShading roughness={0.62} />
      </mesh>
      {/* Brass trim accents */}
      <mesh position={[0, 0.9, 0.69]}>
        <boxGeometry args={[2.8, 0.06, 0.04]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.26} />
      </mesh>
      {/* Brass foot rail */}
      <mesh position={[0, 0.2, 0.8]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.024, 2.75, 8]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.8} roughness={0.25} />
      </mesh>
      {/* Bright marble bar top */}
      <mesh position={[0, 1.12, 0.22]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[3.1, 0.1, 1.12]} />
        <meshStandardMaterial color="#FBF6ED" roughness={0.28} />
      </mesh>

      {/* Back display cabinet & glowing amber shelf */}
      <mesh position={[0, 1.4, -0.88]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[2.6, 2.6, 0.42]} />
        <meshStandardMaterial color="#3A281B" flatShading roughness={0.68} />
      </mesh>
      <mesh position={[0, 1.55, -0.65]}>
        <planeGeometry args={[2.3, 0.92]} />
        <meshBasicMaterial color="#FFF1D0" />
      </mesh>
      {/* Display shelves */}
      <mesh position={[0, 1.38, -0.66]}>
        <boxGeometry args={[2.35, 0.05, 0.28]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.84, -0.66]}>
        <boxGeometry args={[2.35, 0.05, 0.28]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.3} />
      </mesh>
      {/* Colorful low-poly mocktail bottles */}
      {bottles.map(([bx, by, col, h], idx) => (
        <mesh key={idx} position={[bx, by, -0.62]}>
          <cylinderGeometry args={[0.042, 0.055, h, 7]} />
          <meshStandardMaterial color={col} roughness={0.25} metalness={0.12} />
        </mesh>
      ))}
      {/* Espresso / beverage machine on counter */}
      <mesh position={[-0.95, 1.38, 0.08]} castShadow={castShadow}>
        <boxGeometry args={[0.46, 0.42, 0.36]} />
        <meshStandardMaterial color="#272D38" metalness={0.62} roughness={0.34} />
      </mesh>
      <mesh position={[-0.95, 1.48, 0.27]}>
        <boxGeometry args={[0.36, 0.08, 0.04]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.8} roughness={0.22} />
      </mesh>
      {/* Glasses on counter */}
      {([0.35, 0.56, 0.8] as const).map((gx, i) => (
        <mesh key={i} position={[gx, 1.25, 0.32]}>
          <cylinderGeometry args={[0.048, 0.036, 0.16, 8]} />
          <meshStandardMaterial
            color={i === 1 ? '#FB7185' : '#FDE047'}
            transparent
            opacity={0.82}
            roughness={0.18}
          />
        </mesh>
      ))}

      {/* Bar header plaque */}
      <group position={[0, 2.48, -0.63]}>
        <mesh>
          <boxGeometry args={[2.55, 0.64, 0.08]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.048]}>
          <planeGeometry args={[2.44, 0.56]} />
          <meshBasicMaterial map={barSignTex} />
        </mesh>
      </group>

      {/* 2 Plush gold-legged bar stools in front */}
      {([-0.75, 0.75] as const).map((sx) => (
        <group key={sx} position={[sx, 0, 1.18]}>
          <mesh position={[0, 0.38, 0]}>
            <cylinderGeometry args={[0.035, 0.045, 0.76, 8]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.24, 0.26, 0.06, 10]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.76} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.79, 0]} castShadow={castShadow}>
            <cylinderGeometry args={[0.24, 0.22, 0.1, 10]} />
            <meshStandardMaterial color="#1E6B52" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/** Small VIP velvet lounge bench / cocktail side table for non-Atrium rooms */
const CompactSideLounge: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  fabricColor?: string;
}> = ({ position, rotationY = 0, fabricColor = '#1E3A63' }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, 0.26, 0]} receiveShadow>
      <boxGeometry args={[2.1, 0.18, 0.74]} />
      <meshStandardMaterial color="#5C3D26" flatShading roughness={0.62} />
    </mesh>
    <mesh position={[0, 0.44, 0]} receiveShadow>
      <boxGeometry args={[2.0, 0.2, 0.68]} />
      <meshStandardMaterial color={fabricColor} roughness={0.84} />
    </mesh>
    <mesh position={[0, 0.72, -0.27]}>
      <boxGeometry args={[2.02, 0.44, 0.16]} />
      <meshStandardMaterial color={fabricColor} roughness={0.84} />
    </mesh>
  </group>
);

/** Rak kayu cerah berisi kotak papan permainan dekoratif untuk Bright Family Board Game Cafe */
const BoardGameDisplayShelf3D: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  castShadow?: boolean;
}> = ({ position, rotationY = 0, castShadow = true }) => {
  const boxes: readonly [number, number, number, number, number, number, string][] = [
    // [x, y, z, w, h, d, color]
    // Rak bawah (y = 0.56)
    [-0.65, 0.56, 0.04, 0.42, 0.28, 0.3, '#E53935'], // Ludo Red
    [-0.12, 0.54, 0.04, 0.44, 0.24, 0.3, '#2563EB'], // Blue board box
    [0.44, 0.56, 0.04, 0.46, 0.28, 0.3, '#EAB308'], // Yellow box
    [0.88, 0.52, 0.04, 0.22, 0.2, 0.24, '#2E9E5B'], // Green box
    // Rak tengah (y = 1.16)
    [-0.74, 1.15, 0.04, 0.36, 0.26, 0.28, '#0D9488'], // Teal box
    [-0.24, 1.13, 0.04, 0.46, 0.22, 0.28, '#F97316'], // Snakes & Ladders Orange
    [0.34, 1.15, 0.04, 0.44, 0.26, 0.28, '#15803D'], // Othello Green
    [0.8, 1.12, 0.04, 0.26, 0.2, 0.24, '#9333EA'], // Purple box
    // Rak atas (y = 1.76)
    [-0.62, 1.74, 0.04, 0.44, 0.24, 0.28, '#DC2626'],
    [-0.08, 1.76, 0.04, 0.42, 0.28, 0.28, '#0EA5E9'],
    [0.52, 1.73, 0.04, 0.5, 0.22, 0.28, '#CA8A04'],
  ];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Papan belakang kayu birch terang */}
      <mesh position={[0, 1.28, -0.18]} castShadow={castShadow} receiveShadow>
        <boxGeometry args={[2.28, 2.56, 0.06]} />
        <meshStandardMaterial color="#DFC39D" flatShading roughness={0.68} />
      </mesh>
      {/* Dinding samping kiri & kanan */}
      {([-1.11, 1.11] as const).map((sx) => (
        <mesh key={sx} position={[sx, 1.28, 0]} castShadow={castShadow} receiveShadow>
          <boxGeometry args={[0.08, 2.56, 0.42]} />
          <meshStandardMaterial color="#B98452" flatShading roughness={0.6} />
        </mesh>
      ))}
      {/* 5 papan rak horizontal */}
      {[0.08, 0.4, 1.0, 1.6, 2.2, 2.52].map((sy, idx) => (
        <mesh key={idx} position={[0, sy, 0]} castShadow={castShadow} receiveShadow>
          <boxGeometry args={[2.26, 0.06, 0.42]} />
          <meshStandardMaterial color="#C5915F" flatShading roughness={0.58} />
        </mesh>
      ))}
      {/* Kotak-kotak papan permainan warna cerah */}
      {boxes.map(([bx, by, bz, bw, bh, bd, col], i) => (
        <mesh key={i} position={[bx, by, bz]} castShadow={castShadow}>
          <boxGeometry args={[bw, bh, bd]} />
          <meshStandardMaterial color={col} flatShading roughness={0.48} />
        </mesh>
      ))}
      {/* Dekorasi dadu kayu raksasa di rak teratas */}
      <mesh position={[-0.55, 2.35, 0.04]} rotation={[0, 0.32, 0]} castShadow={castShadow}>
        <boxGeometry args={[0.24, 0.24, 0.24]} />
        <meshStandardMaterial color="#FFFDF7" roughness={0.35} />
      </mesh>
      <mesh position={[0.05, 2.34, 0.04]} rotation={[0, -0.24, 0]} castShadow={castShadow}>
        <boxGeometry args={[0.22, 0.22, 0.22]} />
        <meshStandardMaterial color="#FDE68A" roughness={0.35} />
      </mesh>
      {/* Trofi board game mini */}
      <mesh position={[0.62, 2.37, 0.04]}>
        <cylinderGeometry args={[0.08, 0.045, 0.26, 10]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.25} />
      </mesh>
    </group>
  );
};

const ROOM_PLANT_POSITIONS: Record<RoomId, readonly [number, number, number][]> = {
  grand_atrium: [
    [-12.2, 0, -10.2],
    [12.2, 0, -10.2],
    [-12.2, 0, 10.2],
    [12.2, 0, 10.2],
    [-3.6, 0, -10.4],
    [4.4, 0, -10.4],
  ],
  classic_board_lounge: [
    [-13.4, 0, -9.8],
    [13.4, 0, -9.8],
    [-13.4, 0, 9.8],
    [13.4, 0, 9.8],
    [0, 0, -9.9],
  ],
  card_club_room: [
    [-11.4, 0, -8.8],
    [11.4, 0, -8.8],
    [-11.4, 0, 8.8],
    [11.4, 0, 8.8],
  ],
  board_games_room: [
    [-16.4, 0, 10.6],
    [16.4, 0, 10.6],
    [-14.2, 0, -10.8],
    [14.2, 0, -10.8],
    [-3.2, 0, 10.8],
    [3.2, 0, 10.8],
  ],
  vip_casino_room: [
    [-14.4, 0, -10.8],
    [14.4, 0, -10.8],
    [-14.4, 0, 10.8],
    [14.4, 0, 10.8],
    [-3.4, 0, -11.0],
    [3.4, 0, -11.0],
  ],
};

export interface ResortLuxuryDecorProps {
  currentRoom: RoomId;
  isSoloRoom: boolean;
  isMobileGPU?: boolean;
}

export const ResortLuxuryDecor: React.FC<ResortLuxuryDecorProps> = ({
  currentRoom,
  isSoloRoom,
  isMobileGPU = false,
}) => {
  if (isSoloRoom) {
    return (
      <InstancedTropicalPlants
        positions={[
          [-10.2, 0, -10.2],
          [10.2, 0, -10.2],
          [-10.2, 0, 10.2],
          [10.2, 0, 10.2],
        ]}
        castShadow={!isMobileGPU}
      />
    );
  }

  return (
    <group>
      {/* Instanced tropical potted plants across corners & entrances */}
      <InstancedTropicalPlants
        positions={ROOM_PLANT_POSITIONS[currentRoom]}
        castShadow={!isMobileGPU}
      />

      {/* Grand Atrium bespoke resort furnishings: 2 Sofa Lounge sets + Mini Beverage Bar */}
      {currentRoom === 'grand_atrium' && (
        <group>
          {ATRIUM_SOFA_LOUNGES.map((sofa) => (
            <LuxuryLoungeSofaSet
              key={sofa.id}
              position={sofa.position}
              rotationY={sofa.rotationY}
              castShadow={!isMobileGPU}
            />
          ))}
          <ResortMiniBar3D position={ATRIUM_MINI_BAR_POS} castShadow={!isMobileGPU} />
        </group>
      )}

      {/* VIP Casino decorative north lounge bench */}
      {currentRoom === 'vip_casino_room' && (
        <CompactSideLounge position={[0, 0, -10.8]} rotationY={0} fabricColor="#7A1D2C" />
      )}

      {/* Classic Board Lounge warm emerald bench */}
      {currentRoom === 'classic_board_lounge' && (
        <CompactSideLounge position={[0, 0, -10.1]} rotationY={0} fabricColor="#1E6B52" />
      )}

      {/* Card Club warm burgundy bench */}
      {currentRoom === 'card_club_room' && (
        <CompactSideLounge position={[0, 0, -9.1]} rotationY={0} fabricColor="#8C262B" />
      )}

      {/* Board Games Room: Rak Display Papan Permainan Bright Family Cafe */}
      {currentRoom === 'board_games_room' && (
        <group>
          <BoardGameDisplayShelf3D
            position={[-5.4, 0, -12.1]}
            rotationY={0}
            castShadow={!isMobileGPU}
          />
          <BoardGameDisplayShelf3D
            position={[5.4, 0, -12.1]}
            rotationY={0}
            castShadow={!isMobileGPU}
          />
          <BoardGameDisplayShelf3D
            position={[-17.6, 0, -10.2]}
            rotationY={Math.PI / 2}
            castShadow={!isMobileGPU}
          />
          <BoardGameDisplayShelf3D
            position={[17.6, 0, -10.2]}
            rotationY={-Math.PI / 2}
            castShadow={!isMobileGPU}
          />
        </group>
      )}
    </group>
  );
};
