import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_CARD_GLOW_HEX } from '@3dgames/shared';
import type { CardColor, ColorCard } from '@3dgames/shared';
import {
  getColorCardBackTexture,
  getColorCardFaceTextureForCard,
} from './colorCardTextures';

export const CC_HAND_CARD_W = 0.255;
export const CC_HAND_CARD_H = 0.36;
export const CC_HAND_CARD_T = 0.008;

export const CC_TABLE_CARD_W = 0.235;
export const CC_TABLE_CARD_H = 0.332;
export const CC_TABLE_CARD_T = 0.007;

const whiteEdgeMat = new THREE.MeshStandardMaterial({
  color: '#F5F2EB',
  roughness: 0.45,
  metalness: 0.05,
});

const playableEdgeMat = new THREE.MeshStandardMaterial({
  color: '#34D399',
  emissive: '#10B981',
  emissiveIntensity: 0.5,
  roughness: 0.3,
});

const selectedEdgeMat = new THREE.MeshStandardMaterial({
  color: '#FBBF24',
  emissive: '#F59E0B',
  emissiveIntensity: 0.72,
  roughness: 0.25,
});

interface ColorHandCard3DProps {
  card: ColorCard;
  basePosition: [number, number, number];
  baseRotation: [number, number, number];
  isPlayable: boolean;
  isSelected: boolean;
  isDrawnHighlight: boolean;
  isDragging: boolean;
  dragPosition?: [number, number, number];
  isOverDropZone?: boolean;
  interactive: boolean;
  touchEnlarged?: boolean;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}

/**
 * Kartu Warna 3D di tangan pemain lokal dengan lift saat playable/hover/selected,
 * dukungan Drag-and-Drop 3D mulus, dan hit-box sentuh ekstra untuk HP Landscape.
 */
export const ColorHandCard3D: React.FC<ColorHandCard3DProps> = ({
  card,
  basePosition,
  baseRotation,
  isPlayable,
  isSelected,
  isDrawnHighlight,
  isDragging,
  dragPosition,
  isOverDropZone = false,
  interactive,
  touchEnlarged = false,
  onPointerDown,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const materials = useMemo(() => {
    const faceTex = getColorCardFaceTextureForCard(card);
    const backTex = getColorCardBackTexture();

    const emissiveHex = isDragging
      ? isOverDropZone
        ? '#10B981'
        : '#F59E0B'
      : isSelected
      ? '#F59E0B'
      : isDrawnHighlight
      ? '#38BDF8'
      : isPlayable
      ? '#10B981'
      : '#000000';

    const emissiveIntensity = isDragging
      ? 0.24
      : isSelected
      ? 0.18
      : isDrawnHighlight
      ? 0.16
      : isPlayable
      ? 0.08
      : 0;

    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      color: isPlayable || !interactive ? '#FFFFFF' : '#9AA3B2',
      roughness: 0.26,
      metalness: 0.04,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity,
    });

    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.34,
      metalness: 0.08,
    });

    const side =
      isSelected || isDragging
        ? selectedEdgeMat
        : isPlayable && interactive
        ? playableEdgeMat
        : whiteEdgeMat;

    // BoxGeometry material order: [+X, -X, +Y (face), -Y (back), +Z, -Z]
    return [side, side, faceMat, backMat, side, side];
  }, [
    card,
    interactive,
    isDragging,
    isDrawnHighlight,
    isOverDropZone,
    isPlayable,
    isSelected,
  ]);

  useEffect(() => {
    const faceMat = materials[2];
    const backMat = materials[3];
    return () => {
      faceMat.dispose();
      backMat.dispose();
    };
  }, [materials]);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.08);
    const lerpSpeed = isDragging ? 24 : 15;
    const alpha = 1 - Math.exp(-dt * lerpSpeed);

    let tx = basePosition[0];
    let ty = basePosition[1];
    let tz = basePosition[2];
    let rx = baseRotation[0];
    let ry = baseRotation[1];
    let rz = baseRotation[2];
    const baseScale = touchEnlarged ? 1.07 : 1;
    let scale = baseScale;

    if (isDragging && dragPosition) {
      tx = dragPosition[0];
      ty = dragPosition[1];
      tz = dragPosition[2];
      rx = isOverDropZone ? 0.14 : 0.4;
      ry = 0;
      rz = 0;
      scale = isOverDropZone ? 1.05 : 1.08;
    } else {
      if (isSelected) {
        ty += touchEnlarged ? 0.13 : 0.115;
        tz += 0.036;
        scale = baseScale * 1.05;
      } else if (isDrawnHighlight) {
        ty += 0.075;
        tz += 0.024;
        scale = baseScale * 1.03;
      } else if (hovered && interactive && isPlayable) {
        ty += 0.058;
        tz += 0.018;
      } else if (isPlayable && interactive) {
        ty += 0.024;
      }
    }

    grp.position.x = THREE.MathUtils.lerp(grp.position.x, tx, alpha);
    grp.position.y = THREE.MathUtils.lerp(grp.position.y, ty, alpha);
    grp.position.z = THREE.MathUtils.lerp(grp.position.z, tz, alpha);

    grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, rx, alpha);
    grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, ry, alpha);
    grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, rz, alpha);

    const nextScale = THREE.MathUtils.lerp(grp.scale.x, scale, alpha);
    grp.scale.setScalar(nextScale);
  });

  return (
    <group
      ref={groupRef}
      position={basePosition}
      rotation={baseRotation}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        onPointerDown(e);
      }}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        setHovered(true);
        if (!isDragging) {
          document.body.style.cursor = isPlayable ? 'grab' : 'not-allowed';
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!isDragging) document.body.style.cursor = 'auto';
      }}
    >
      <mesh castShadow receiveShadow material={materials}>
        <boxGeometry args={[CC_HAND_CARD_W, CC_HAND_CARD_T, CC_HAND_CARD_H]} />
      </mesh>
      {touchEnlarged && interactive && (
        <mesh position={[0, 0.008, -0.02]}>
          <boxGeometry args={[CC_HAND_CARD_W * 1.04, 0.036, CC_HAND_CARD_H * 1.18]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
    </group>
  );
};

interface ColorDiscardCard3DProps {
  card: ColorCard;
  spawnPosition: [number, number, number];
  targetPosition: [number, number, number];
  targetRotationY: number;
  isLatest: boolean;
  isHeavyImpact: boolean;
}

/**
 * Kartu 3D yang meluncur & terbanting ke tumpukan Discard Pile tengah meja.
 */
export const ColorDiscardCard3D: React.FC<ColorDiscardCard3DProps> = ({
  card,
  spawnPosition,
  targetPosition,
  targetRotationY,
  isLatest,
  isHeavyImpact,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const progressRef = useRef(isLatest ? 0 : 1);

  const materials = useMemo(() => {
    const faceTex = getColorCardFaceTextureForCard(card);
    const backTex = getColorCardBackTexture();
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.25,
      metalness: 0.04,
      emissive: isLatest && isHeavyImpact ? new THREE.Color('#FACC15') : new THREE.Color('#000000'),
      emissiveIntensity: isLatest && isHeavyImpact ? 0.14 : 0,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.35,
      metalness: 0.08,
    });
    return [whiteEdgeMat, whiteEdgeMat, faceMat, backMat, whiteEdgeMat, whiteEdgeMat];
  }, [card, isHeavyImpact, isLatest]);

  useEffect(() => {
    const faceMat = materials[2];
    const backMat = materials[3];
    return () => {
      faceMat.dispose();
      backMat.dispose();
    };
  }, [materials]);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.08);
    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + dt * (isHeavyImpact ? 3.8 : 4.6));
    }
    const t = progressRef.current;
    const ease = 1 - Math.pow(1 - t, 3);
    const arcY = Math.sin(t * Math.PI) * (isHeavyImpact ? 0.34 : 0.2);

    grp.position.set(
      THREE.MathUtils.lerp(spawnPosition[0], targetPosition[0], ease),
      THREE.MathUtils.lerp(spawnPosition[1], targetPosition[1], ease) + arcY,
      THREE.MathUtils.lerp(spawnPosition[2], targetPosition[2], ease)
    );

    const spinOffset = (1 - ease) * (isHeavyImpact ? 0.65 : 0.28);
    grp.rotation.set(0, targetRotationY + spinOffset, 0);

    const punch =
      t > 0.72 && t < 1
        ? 1 + Math.sin(((t - 0.72) / 0.28) * Math.PI) * (isHeavyImpact ? 0.18 : 0.08)
        : 1;
    grp.scale.setScalar(punch);
  });

  return (
    <group
      ref={groupRef}
      position={isLatest ? spawnPosition : targetPosition}
      rotation={[0, targetRotationY, 0]}
    >
      <mesh castShadow receiveShadow material={materials}>
        <boxGeometry args={[CC_TABLE_CARD_W, CC_TABLE_CARD_T, CC_TABLE_CARD_H]} />
      </mesh>
    </group>
  );
};

interface ColorDrawPile3DProps {
  position: [number, number, number];
  count: number;
  canDraw: boolean;
  pendingDrawStack: number;
  rotationY: number;
  onDraw: () => void;
}

/**
 * Tumpukan Draw Pile 3D interaktif di tengah meja (ketebalan dinamis sesuai jumlah kartu).
 * Klik / Tap langsung untuk mengambil kartu (atau menyerap stack +2).
 */
export const ColorDrawPile3D: React.FC<ColorDrawPile3DProps> = ({
  position,
  count,
  canDraw,
  pendingDrawStack,
  rotationY,
  onDraw,
}) => {
  const [hovered, setHovered] = useState(false);
  const topCardRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const stackHeight = Math.max(0.018, Math.min(0.145, 0.018 + (count / 80) * 0.125));

  const materials = useMemo(() => {
    const backTex = getColorCardBackTexture();
    const topMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.3,
      metalness: 0.08,
      emissive: new THREE.Color(pendingDrawStack > 0 ? '#F43F5E' : '#FACC15'),
      emissiveIntensity: canDraw && hovered ? 0.24 : canDraw ? 0.09 : 0,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#E7E0D3',
      roughness: 0.55,
      metalness: 0.04,
    });
    return [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
  }, [canDraw, hovered, pendingDrawStack]);

  useEffect(() => {
    return () => {
      materials[0].dispose();
      materials[2].dispose();
    };
  }, [materials]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (topCardRef.current) {
      const targetY =
        stackHeight / 2 +
        (canDraw ? (hovered ? 0.022 : 0.008 + Math.sin(t * 4) * 0.004) : 0);
      topCardRef.current.position.y = THREE.MathUtils.lerp(
        topCardRef.current.position.y,
        targetY,
        0.18
      );
    }
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = canDraw ? 0.52 + 0.32 * Math.sin(t * 5.2) : 0.14;
    }
  });

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={(e) => {
        if (e.button !== 0 || !canDraw) return;
        e.stopPropagation();
        onDraw();
      }}
      onPointerOver={(e) => {
        if (!canDraw) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Ring klik halus di bawah Draw Pile */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.003, 0]}>
        <ringGeometry args={[0.205, 0.238, 36]} />
        <meshBasicMaterial
          color={pendingDrawStack > 0 ? '#FB7185' : canDraw ? '#34D399' : '#94A3B8'}
          transparent
          opacity={0.35}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Blok tumpukan kartu */}
      <mesh ref={topCardRef} position={[0, stackHeight / 2, 0]} castShadow receiveShadow material={materials}>
        <boxGeometry args={[CC_TABLE_CARD_W, stackHeight, CC_TABLE_CARD_H]} />
      </mesh>

      {/* Label jumlah kartu + petunjuk ambil */}
      <Html
        className="scene-3d-html"
        position={[0, stackHeight + 0.085, 0]}
        center
        zIndexRange={[11, 0]}
      >
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-full px-2 py-0.5 text-[clamp(8.5px,2vh,10.5px)] font-extrabold border shadow-md leading-tight ${
            pendingDrawStack > 0 && canDraw
              ? 'bg-rose-600/95 border-amber-300 text-white animate-pulse'
              : canDraw
              ? 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200'
              : 'bg-slate-950/75 border-white/20 text-slate-200'
          }`}
        >
          {pendingDrawStack > 0 && canDraw
            ? `Ambil +${pendingDrawStack}`
            : canDraw
            ? `Ambil (${count})`
            : `Dek ${count}`}
        </div>
      </Html>
    </group>
  );
};

/**
 * Kipas kartu face-down di depan kursi lawan.
 */
export const ColorOpponentFan3D: React.FC<{
  count: number;
  isUno: boolean;
}> = ({ count, isUno }) => {
  const visibleCount = Math.min(11, Math.max(0, count));

  const materials = useMemo(() => {
    const backTex = getColorCardBackTexture();
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.34,
      metalness: 0.08,
      emissive: isUno ? new THREE.Color('#EF4444') : new THREE.Color('#000000'),
      emissiveIntensity: isUno ? 0.25 : 0,
    });
    return [whiteEdgeMat, whiteEdgeMat, backMat, backMat, whiteEdgeMat, whiteEdgeMat];
  }, [isUno]);

  useEffect(() => {
    const mat = materials[2];
    return () => {
      mat.dispose();
    };
  }, [materials]);

  if (visibleCount === 0) return null;

  return (
    <group position={[0, 0.96, 1.38]}>
      {Array.from({ length: visibleCount }, (_, i) => {
        const offset = i - (visibleCount - 1) / 2;
        const spreadX = offset * 0.056;
        const arcZ = -Math.abs(offset) * 0.008;
        const rotZ = -offset * 0.065;
        return (
          <mesh
            key={i}
            position={[spreadX, i * 0.0018, arcZ]}
            rotation={[1.18, 0, rotZ]}
            castShadow
            material={materials}
          >
            <boxGeometry args={[0.175, 0.006, 0.248]} />
          </mesh>
        );
      })}
    </group>
  );
};

const BURST_COLORS = ['#FF5252', '#38BDF8', '#4ADE80', '#FACC15'];

interface WildBurstParticles3DProps {
  burstNonce: number;
  mode: 'wild4' | 'draw2' | 'uno' | 'none';
  activeColor: CardColor;
  position: [number, number, number];
}

/**
 * Efek ledakan partikel 3D meriah di atas Discard Pile saat Wild +4, Stack +2, atau UNO!
 */
export const WildBurstParticles3D: React.FC<WildBurstParticles3DProps> = ({
  burstNonce,
  mode,
  activeColor,
  position,
}) => {
  const count = 28;
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const progressRef = useRef(1);
  const lastNonceRef = useRef(burstNonce);

  const particleSeeds = useMemo(
    () =>
      Array.from({ length: count }, (_, idx) => {
        const angle = (idx / count) * Math.PI * 2 + (idx % 3) * 0.21;
        const speed = 0.85 + ((idx * 17) % 10) * 0.14;
        const up = 0.8 + ((idx * 13) % 7) * 0.18;
        const size = 0.032 + ((idx * 7) % 4) * 0.01;
        const colorHex = BURST_COLORS[idx % BURST_COLORS.length];
        return { angle, speed, up, size, colorHex };
      }),
    []
  );

  if (lastNonceRef.current !== burstNonce && burstNonce > 0 && mode !== 'none') {
    lastNonceRef.current = burstNonce;
    progressRef.current = 0;
  }

  useFrame((_state, delta) => {
    if (progressRef.current >= 1) {
      meshRefs.current.forEach((m) => {
        if (m) m.visible = false;
      });
      return;
    }

    const dt = Math.min(delta, 0.08);
    progressRef.current = Math.min(1, progressRef.current + dt * (mode === 'wild4' ? 1.15 : 1.5));
    const t = progressRef.current;

    particleSeeds.forEach((seed, idx) => {
      const m = meshRefs.current[idx];
      if (!m) return;
      m.visible = true;
      const dist = seed.speed * t * (mode === 'wild4' ? 1.18 : 0.78);
      const y = seed.up * t - 1.35 * t * t;
      m.position.set(Math.cos(seed.angle) * dist, Math.max(0.02, y), Math.sin(seed.angle) * dist);
      m.rotation.set(t * 7 + idx, t * 5, t * 4);
      const s = seed.size * (1 - t * 0.82) * (mode === 'wild4' ? 1.35 : 1.0);
      m.scale.setScalar(Math.max(0.001, s / seed.size));

      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - t);
      mat.color.set(
        mode === 'wild4'
          ? seed.colorHex
          : mode === 'uno'
          ? idx % 2 === 0
            ? '#FACC15'
            : '#FB7185'
          : COLOR_CARD_GLOW_HEX[activeColor]
      );
    });
  });

  return (
    <group position={position}>
      {particleSeeds.map((seed, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          visible={false}
        >
          <octahedronGeometry args={[seed.size, 0]} />
          <meshBasicMaterial color={seed.colorHex} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
};
