import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  POKER_CHIP_DENOMINATIONS,
  PokerChipDenomination,
} from '@3dgames/shared';

export const POKER_CHIP_RADIUS = 0.062;
export const POKER_CHIP_HEIGHT = 0.015;

export interface PokerChipStyle {
  value: PokerChipDenomination;
  baseColor: string;
  stripeColor: string;
  inlayBg: string;
  textColor: string;
  label: string;
}

export const POKER_CHIP_STYLES: Record<PokerChipDenomination, PokerChipStyle> = {
  1: {
    value: 1,
    baseColor: '#e2e8f0',
    stripeColor: '#1e3a8a',
    inlayBg: '#ffffff',
    textColor: '#0f172a',
    label: '$1',
  },
  2: {
    value: 2,
    baseColor: '#0284c7',
    stripeColor: '#fef9c3',
    inlayBg: '#f0f9ff',
    textColor: '#0c4a6e',
    label: '$2',
  },
  5: {
    value: 5,
    baseColor: '#b91c1c',
    stripeColor: '#fef3c7',
    inlayBg: '#fef2f2',
    textColor: '#7f1d1d',
    label: '$5',
  },
  10: {
    value: 10,
    baseColor: '#1d4ed8',
    stripeColor: '#f8fafc',
    inlayBg: '#eff6ff',
    textColor: '#1e3a8a',
    label: '$10',
  },
  20: {
    value: 20,
    baseColor: '#047857',
    stripeColor: '#fde68a',
    inlayBg: '#ecfdf5',
    textColor: '#064e3b',
    label: '$20',
  },
};

const topTexCache = new Map<PokerChipDenomination, THREE.CanvasTexture>();
const sideTexCache = new Map<PokerChipDenomination, THREE.CanvasTexture>();
let dealerBtnTextureCache: THREE.CanvasTexture | null = null;

function getPokerChipTopTex(value: PokerChipDenomination): THREE.CanvasTexture {
  const existing = topTexCache.get(value);
  if (existing) return existing;

  const style = POKER_CHIP_STYLES[value];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = style.baseColor;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate((Math.PI * 2) / 8);
    ctx.fillStyle = style.stripeColor;
    ctx.fillRect(-13, -128, 26, 30);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.strokeStyle = style.stripeColor;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fillStyle = style.inlayBg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#d4a13e';
  ctx.stroke();

  ctx.fillStyle = style.textColor;
  ctx.font = '900 58px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.label, cx, cy + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  topTexCache.set(value, tex);
  return tex;
}

function getPokerChipSideTex(value: PokerChipDenomination): THREE.CanvasTexture {
  const existing = sideTexCache.get(value);
  if (existing) return existing;

  const style = POKER_CHIP_STYLES[value];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = style.baseColor;
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = style.stripeColor;
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 32 + 8, 0, 12, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  sideTexCache.set(value, tex);
  return tex;
}

function getDealerButtonTexture(): THREE.CanvasTexture {
  if (dealerBtnTextureCache) return dealerBtnTextureCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fillStyle = '#faf6e8';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#d4af37';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 92, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '900 112px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D', cx, cy - 4);

  ctx.fillStyle = '#854d0e';
  ctx.font = '800 22px "Trebuchet MS", sans-serif';
  ctx.fillText('DEALER', cx, cy + 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  dealerBtnTextureCache = tex;
  return tex;
}

export function decomposePokerChips(
  amount: number,
  maxVisualChips = 18
): PokerChipDenomination[] {
  const result: PokerChipDenomination[] = [];
  let rem = Math.max(0, Math.floor(amount));
  const sorted = [...POKER_CHIP_DENOMINATIONS].sort((a, b) => b - a);
  for (const denom of sorted) {
    while (rem >= denom && result.length < maxVisualChips) {
      result.push(denom);
      rem -= denom;
    }
  }
  return result;
}

export const SinglePokerChip3D: React.FC<{
  value: PokerChipDenomination;
  position?: [number, number, number];
  scale?: number;
  glowing?: boolean;
}> = ({ value, position = [0, 0, 0], scale = 1, glowing = false }) => {
  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: getPokerChipSideTex(value),
      roughness: 0.42,
      metalness: 0.12,
      emissive: glowing ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
      emissiveIntensity: glowing ? 0.35 : 0,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: getPokerChipTopTex(value),
      roughness: 0.34,
      metalness: 0.08,
      emissive: glowing ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
      emissiveIntensity: glowing ? 0.25 : 0,
    });
    return [sideMat, topMat, topMat];
  }, [value, glowing]);

  useEffect(() => {
    const sideMat = materials[0];
    const topMat = materials[1];
    return () => {
      sideMat.dispose();
      topMat.dispose();
    };
  }, [materials]);

  return (
    <mesh position={position} scale={scale} castShadow receiveShadow material={materials}>
      <cylinderGeometry args={[POKER_CHIP_RADIUS, POKER_CHIP_RADIUS, POKER_CHIP_HEIGHT, 24]} />
    </mesh>
  );
};

export const PokerChipStack3D: React.FC<{
  amount: number;
  position: [number, number, number];
  maxChipsPerColumn?: number;
  maxVisualChips?: number;
  scale?: number;
}> = ({ amount, position, maxChipsPerColumn = 7, maxVisualChips = 18, scale = 1 }) => {
  const chips = useMemo(
    () => decomposePokerChips(amount, maxVisualChips),
    [amount, maxVisualChips]
  );
  if (chips.length === 0) return null;

  return (
    <group position={position} scale={scale}>
      {chips.map((denom, idx) => {
        const col = Math.floor(idx / maxChipsPerColumn);
        const row = idx % maxChipsPerColumn;
        const offsetX =
          col === 0 ? 0 : col === 1 ? POKER_CHIP_RADIUS * 2.1 : -POKER_CHIP_RADIUS * 2.1;
        const offsetZ = col > 0 ? 0.018 : 0;
        const jitterX = (((idx * 37) % 5) - 2) * 0.0012;
        const jitterZ = (((idx * 19) % 5) - 2) * 0.0012;
        return (
          <SinglePokerChip3D
            key={`${denom}-${idx}`}
            value={denom}
            position={[
              offsetX + jitterX,
              POKER_CHIP_HEIGHT * (row + 0.5),
              offsetZ + jitterZ,
            ]}
          />
        );
      })}
    </group>
  );
};

/**
 * Tombol Dealer (D) 3D yang bergerak mulus di meja felt mengikuti rotasi tombol Dealer setiap ronde.
 */
export const DealerButton3D: React.FC<{
  targetPosition: [number, number, number];
}> = ({ targetPosition }) => {
  const groupRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);

  const materials = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.6,
      roughness: 0.3,
    });
    const top = new THREE.MeshStandardMaterial({
      map: getDealerButtonTexture(),
      roughness: 0.28,
      metalness: 0.1,
    });
    return [side, top, top];
  }, []);

  useEffect(() => {
    const side = materials[0];
    const top = materials[1];
    return () => {
      side.dispose();
      top.dispose();
    };
  }, [materials]);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    if (!initializedRef.current) {
      grp.position.set(targetPosition[0], targetPosition[1], targetPosition[2]);
      initializedRef.current = true;
      return;
    }
    const alpha = 1 - Math.exp(-Math.min(delta, 0.08) * 10);
    grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetPosition[0], alpha);
    grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetPosition[1], alpha);
    grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetPosition[2], alpha);
  });

  return (
    <group ref={groupRef}>
      <mesh castShadow receiveShadow material={materials}>
        <cylinderGeometry args={[0.072, 0.075, 0.018, 28]} />
      </mesh>
    </group>
  );
};

/**
 * Tumpukan chip 3D interaktif yang dapat diseret (drag-and-drop) ke tengah meja untuk Call/Raise,
 * atau diklik 1x sebagai pintasan taruhan cepat.
 */
export const DraggablePokerChipPile3D: React.FC<{
  value: PokerChipDenomination;
  position: [number, number, number];
  enabled: boolean;
  onPointerDown: (e: ThreeEvent<PointerEvent>, value: PokerChipDenomination) => void;
}> = ({ value, position, enabled, onPointerDown }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <group
      position={[position[0], position[1] + (enabled && hovered ? 0.022 : 0), position[2]]}
      onPointerOver={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onPointerDown={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        onPointerDown(e, value);
      }}
    >
      {[0, 1, 2].map((layer) => (
        <SinglePokerChip3D
          key={layer}
          value={value}
          position={[0, POKER_CHIP_HEIGHT * (layer + 0.5), 0]}
          glowing={enabled && hovered}
        />
      ))}
      {enabled && (
        <mesh position={[0, POKER_CHIP_HEIGHT * 2.2, 0]}>
          <cylinderGeometry
            args={[POKER_CHIP_RADIUS * 1.25, POKER_CHIP_RADIUS * 1.25, POKER_CHIP_HEIGHT * 4.8, 16]}
          />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
      {enabled && hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <ringGeometry args={[POKER_CHIP_RADIUS * 1.1, POKER_CHIP_RADIUS * 1.38, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
