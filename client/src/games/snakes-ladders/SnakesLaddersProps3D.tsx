import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SNAKES_LADDERS_LADDERS,
  SNAKES_LADDERS_SNAKES,
} from '@3dgames/shared';
import type { SnakesBoardPortal } from '@3dgames/shared';
import {
  getCachedSnakeCurve,
  sampleLadderCenterPoint,
} from './snakesLaddersLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** Tekstur sisik belang warna kontras untuk badan ular 3D (TubeGeometry) */
function createSnakeSkinTexture(
  primaryColor: string,
  accentColor: string
): THREE.CanvasTexture {
  const W = 256;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, W, H);

  // Corak belang & berlian kontras sepanjang tubuh ular
  const stripeCount = 16;
  const stripeW = W / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    if (i % 2 === 0) {
      ctx.fillStyle = accentColor;
      ctx.fillRect(i * stripeW + stripeW * 0.18, 0, stripeW * 0.44, H);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.beginPath();
      ctx.ellipse(
        i * stripeW + stripeW * 0.5,
        H * 0.5,
        stripeW * 0.25,
        H * 0.28,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  // Garis perut terang
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

/** 1 Tangga Kayu 3D (2 rel samping + anak tangga melengkung halus mengikuti sampleLadderCenterPoint) */
const WoodenLadder3D: React.FC<{
  portal: SnakesBoardPortal;
  highlighted: boolean;
}> = ({ portal, highlighted }) => {
  const { leftRailGeo, rightRailGeo, rungs } = useMemo(() => {
    const samples = 14;
    const pStart = sampleLadderCenterPoint(portal, 0);
    const pEnd = sampleLadderCenterPoint(portal, 1);
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const horizLen = Math.hypot(dir.x, dir.z) || 0.01;
    // Vektor lateral tegak lurus rel tangga pada bidang XZ
    const side = new THREE.Vector3(-dir.z / horizLen, 0, dir.x / horizLen);
    const halfWidth = 0.044;

    const leftPts: THREE.Vector3[] = [];
    const rightPts: THREE.Vector3[] = [];
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const c = sampleLadderCenterPoint(portal, t);
      leftPts.push(c.clone().addScaledVector(side, -halfWidth));
      rightPts.push(c.clone().addScaledVector(side, halfWidth));
    }

    const lCurve = new THREE.CatmullRomCurve3(leftPts);
    const rCurve = new THREE.CatmullRomCurve3(rightPts);
    const lGeo = new THREE.TubeGeometry(lCurve, 20, 0.012, 8, false);
    const rGeo = new THREE.TubeGeometry(rCurve, 20, 0.012, 8, false);

    // Hitung jumlah anak tangga proporsional terhadap panjang tangga
    const rungCount = Math.max(4, Math.min(11, Math.round(horizLen / 0.1)));
    const rungQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      side.clone().normalize()
    );
    const rungList: Array<{ pos: [number, number, number]; quat: THREE.Quaternion }> = [];
    for (let i = 1; i <= rungCount; i += 1) {
      const t = i / (rungCount + 1);
      const center = sampleLadderCenterPoint(portal, t);
      rungList.push({
        pos: [center.x, center.y, center.z],
        quat: rungQuat,
      });
    }

    return {
      leftRailGeo: lGeo,
      rightRailGeo: rGeo,
      rungs: rungList,
      halfWidth,
    };
  }, [portal]);

  useEffect(() => {
    return () => {
      leftRailGeo.dispose();
      rightRailGeo.dispose();
    };
  }, [leftRailGeo, rightRailGeo]);

  return (
    <group>
      {/* Rel Kiri & Kanan */}
      <mesh geometry={leftRailGeo} raycast={NOOP_RAYCAST} castShadow>
        <meshStandardMaterial
          color={portal.color}
          roughness={0.48}
          metalness={0.05}
          emissive={highlighted ? '#10B981' : '#000000'}
          emissiveIntensity={highlighted ? 0.35 : 0}
        />
      </mesh>
      <mesh geometry={rightRailGeo} raycast={NOOP_RAYCAST} castShadow>
        <meshStandardMaterial
          color={portal.color}
          roughness={0.48}
          metalness={0.05}
          emissive={highlighted ? '#10B981' : '#000000'}
          emissiveIntensity={highlighted ? 0.35 : 0}
        />
      </mesh>

      {/* Anak Tangga Kayu */}
      {rungs.map((r, idx) => (
        <mesh
          key={idx}
          position={r.pos}
          quaternion={r.quat}
          raycast={NOOP_RAYCAST}
          castShadow
        >
          <cylinderGeometry args={[0.0085, 0.0085, 0.092, 8]} />
          <meshStandardMaterial
            color={portal.accentColor}
            roughness={0.45}
            emissive={highlighted ? '#34D399' : '#000000'}
            emissiveIntensity={highlighted ? 0.35 : 0}
          />
        </mesh>
      ))}
    </group>
  );
};

/** 1 Ular 3D Melengkung (`TubeGeometry`) dari Kepala ke Ekor + mata ekspresif & lidah bercabang */
const CurvedSnake3D: React.FC<{
  portal: SnakesBoardPortal;
  highlighted: boolean;
}> = ({ portal, highlighted }) => {
  const headGroupRef = useRef<THREE.Group>(null);

  const { tubeGeo, skinTex, headPos, headQuat, tailPos, tailQuat } = useMemo(() => {
    const curve = getCachedSnakeCurve(portal);
    const geo = new THREE.TubeGeometry(curve, 44, 0.024, 10, false);
    const tex = createSnakeSkinTexture(portal.color, portal.accentColor);

    const hPos = curve.getPoint(0);
    const hTangent = curve.getTangent(0).normalize();
    // Kepala ular menghadap arah keluar (-tangent) agar terlihat menyapa pion
    const headForward = new THREE.Vector3(-hTangent.x, 0, -hTangent.z).normalize();
    const hQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      headForward.lengthSq() > 0.001 ? headForward : new THREE.Vector3(0, 0, 1)
    );

    const tPos = curve.getPoint(1);
    const tTangent = curve.getTangent(1).normalize();
    const tQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      tTangent.lengthSq() > 0.001 ? tTangent : new THREE.Vector3(0, 1, 0)
    );

    return {
      tubeGeo: geo,
      skinTex: tex,
      headPos: [hPos.x, hPos.y, hPos.z] as [number, number, number],
      headQuat: hQuat,
      tailPos: [tPos.x, tPos.y, tPos.z] as [number, number, number],
      tailQuat: tQuat,
    };
  }, [portal]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      skinTex.dispose();
    };
  }, [tubeGeo, skinTex]);

  // Animasi kepala ular mengangguk/bergoyang halus agar papan terasa hidup
  useFrame((state) => {
    if (!headGroupRef.current) return;
    const phase = portal.from * 0.37;
    const speed = highlighted ? 8.5 : 2.6;
    const amp = highlighted ? 0.014 : 0.004;
    headGroupRef.current.position.y =
      headPos[1] + Math.sin(state.clock.elapsedTime * speed + phase) * amp;
  });

  return (
    <group>
      {/* Badan Ular 3D Melengkung (TubeGeometry) */}
      <mesh geometry={tubeGeo} raycast={NOOP_RAYCAST} castShadow>
        <meshStandardMaterial
          map={skinTex}
          roughness={0.34}
          metalness={0.08}
          emissive={highlighted ? '#EF4444' : '#000000'}
          emissiveIntensity={highlighted ? 0.35 : 0}
        />
      </mesh>

      {/* Kepala Ular 3D + Mata & Lidah */}
      <group ref={headGroupRef} position={headPos} quaternion={headQuat}>
        {/* Moncong & kepala */}
        <mesh scale={[1.15, 0.82, 1.42]} raycast={NOOP_RAYCAST} castShadow>
          <sphereGeometry args={[0.036, 14, 12]} />
          <meshStandardMaterial
            color={portal.color}
            roughness={0.3}
            metalness={0.06}
            emissive={highlighted ? '#EF4444' : '#000000'}
            emissiveIntensity={highlighted ? 0.35 : 0}
          />
        </mesh>

        {/* Mata Kiri & Kanan */}
        {[-0.02, 0.02].map((ex, i) => (
          <group key={i} position={[ex, 0.018, 0.016]}>
            <mesh raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.012, 10, 10]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.002, 0.0085]} raycast={NOOP_RAYCAST}>
              <sphereGeometry args={[0.0065, 8, 8]} />
              <meshStandardMaterial color="#0F172A" roughness={0.1} />
            </mesh>
          </group>
        ))}

        {/* Lidah merah mungil */}
        <mesh position={[0, -0.004, 0.056]} rotation={[Math.PI / 2, 0, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[0.008, 0.03, 0.003]} />
          <meshStandardMaterial color="#EF4444" roughness={0.35} />
        </mesh>
      </group>

      {/* Ujung Ekor Meruncing */}
      <mesh position={tailPos} quaternion={tailQuat} raycast={NOOP_RAYCAST} castShadow>
        <coneGeometry args={[0.023, 0.075, 10]} />
        <meshStandardMaterial color={portal.color} roughness={0.36} />
      </mesh>
    </group>
  );
};

export interface SnakesLaddersProps3DProps {
  /** ID portal yang sedang disorot (mis. pemicu ular/tangga pada pendingRoll atau lastMove) */
  highlightedPortalId?: string | null;
}

export const SnakesLaddersProps3D: React.FC<SnakesLaddersProps3DProps> = ({
  highlightedPortalId = null,
}) => {
  return (
    <group>
      {SNAKES_LADDERS_LADDERS.map((ladder) => (
        <WoodenLadder3D
          key={ladder.id}
          portal={ladder}
          highlighted={highlightedPortalId === ladder.id}
        />
      ))}
      {SNAKES_LADDERS_SNAKES.map((snake) => (
        <CurvedSnake3D
          key={snake.id}
          portal={snake}
          highlighted={highlightedPortalId === snake.id}
        />
      ))}
    </group>
  );
};
