import React, { useEffect, useMemo, useState } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BLACKJACK_CHIP_DENOMINATIONS,
  BlackjackChipDenomination,
} from '@3dgames/shared';

export const CHIP_RADIUS = 0.068;
export const CHIP_HEIGHT = 0.015;

export interface ChipStyleMeta {
  value: BlackjackChipDenomination;
  baseColor: string;
  stripeColor: string;
  inlayBg: string;
  textColor: string;
  label: string;
}

export const CHIP_STYLES: Record<BlackjackChipDenomination, ChipStyleMeta> = {
  5: {
    value: 5,
    baseColor: '#d97706',
    stripeColor: '#fef9c3',
    inlayBg: '#fffbeb',
    textColor: '#92400e',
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
    baseColor: '#b91c1c',
    stripeColor: '#fef3c7',
    inlayBg: '#fef2f2',
    textColor: '#7f1d1d',
    label: '$20',
  },
  50: {
    value: 50,
    baseColor: '#047857',
    stripeColor: '#fde68a',
    inlayBg: '#ecfdf5',
    textColor: '#064e3b',
    label: '$50',
  },
  100: {
    value: 100,
    baseColor: '#18181b',
    stripeColor: '#eab308',
    inlayBg: '#fafaf9',
    textColor: '#18181b',
    label: '$100',
  },
};

const chipTopTextureCache = new Map<BlackjackChipDenomination, THREE.CanvasTexture>();
const chipSideTextureCache = new Map<BlackjackChipDenomination, THREE.CanvasTexture>();

function getChipTopTexture(value: BlackjackChipDenomination): THREE.CanvasTexture {
  const existing = chipTopTextureCache.get(value);
  if (existing) return existing;

  const style = CHIP_STYLES[value];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = style.baseColor;
  ctx.fillRect(0, 0, size, size);

  // 8 strip tepi khas chip kasino
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate((Math.PI * 2) / 8);
    ctx.fillStyle = style.stripeColor;
    ctx.fillRect(-13, -128, 26, 30);
  }
  ctx.restore();

  // Lingkaran garis putus-putus dalam
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.strokeStyle = style.stripeColor;
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inlay tengah putih/krem
  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, Math.PI * 2);
  ctx.fillStyle = style.inlayBg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#d4a13e';
  ctx.stroke();

  // Angka nominal chip
  ctx.fillStyle = style.textColor;
  ctx.font = `900 ${value >= 100 ? 48 : 56}px "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.label, cx, cy + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  chipTopTextureCache.set(value, tex);
  return tex;
}

function getChipSideTexture(value: BlackjackChipDenomination): THREE.CanvasTexture {
  const existing = chipSideTextureCache.get(value);
  if (existing) return existing;

  const style = CHIP_STYLES[value];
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
  chipSideTextureCache.set(value, tex);
  return tex;
}

export function decomposeAmountToChips(amount: number, maxVisualChips = 18): BlackjackChipDenomination[] {
  const result: BlackjackChipDenomination[] = [];
  let rem = Math.max(0, Math.floor(amount));
  const sorted = [...BLACKJACK_CHIP_DENOMINATIONS].sort((a, b) => b - a);
  for (const denom of sorted) {
    while (rem >= denom && result.length < maxVisualChips) {
      result.push(denom);
      rem -= denom;
    }
  }
  return result;
}

export const SingleCasinoChip3D: React.FC<{
  value: BlackjackChipDenomination;
  position?: [number, number, number];
  scale?: number;
  glowing?: boolean;
}> = ({ value, position = [0, 0, 0], scale = 1, glowing = false }) => {
  const materials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({
      map: getChipSideTexture(value),
      roughness: 0.42,
      metalness: 0.1,
      emissive: glowing ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
      emissiveIntensity: glowing ? 0.35 : 0,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: getChipTopTexture(value),
      roughness: 0.36,
      metalness: 0.08,
      emissive: glowing ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
      emissiveIntensity: glowing ? 0.25 : 0,
    });
    // CylinderGeometry material order: [side, topCap, bottomCap]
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
      <cylinderGeometry args={[CHIP_RADIUS, CHIP_RADIUS, CHIP_HEIGHT, 24]} />
    </mesh>
  );
};

/**
 * Tumpukan chip 3D realistis untuk menampilkan taruhan di Betting Circle atau bankroll di meja.
 */
export const CasinoChipStack3D: React.FC<{
  amount: number;
  position: [number, number, number];
  maxChipsPerColumn?: number;
}> = ({ amount, position, maxChipsPerColumn = 8 }) => {
  const chips = useMemo(() => decomposeAmountToChips(amount, 20), [amount]);
  if (chips.length === 0) return null;

  return (
    <group position={position}>
      {chips.map((denom, idx) => {
        const col = Math.floor(idx / maxChipsPerColumn);
        const row = idx % maxChipsPerColumn;
        const offsetX = col === 0 ? 0 : col === 1 ? CHIP_RADIUS * 2.05 : -CHIP_RADIUS * 2.05;
        const offsetZ = col > 0 ? 0.02 : 0;
        const jitterX = ((idx * 37) % 5 - 2) * 0.0014;
        const jitterZ = ((idx * 19) % 5 - 2) * 0.0014;
        return (
          <SingleCasinoChip3D
            key={`${denom}-${idx}`}
            value={denom}
            position={[offsetX + jitterX, CHIP_HEIGHT * (row + 0.5), offsetZ + jitterZ]}
          />
        );
      })}
    </group>
  );
};

/**
 * Tumpukan chip 3D yang bisa diseret (drag-and-drop) atau diklik 1x ke Betting Circle pada fase taruhan.
 */
export const DraggableChipPile3D: React.FC<{
  value: BlackjackChipDenomination;
  position: [number, number, number];
  enabled: boolean;
  onPointerDown: (e: ThreeEvent<PointerEvent>, value: BlackjackChipDenomination) => void;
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
        <SingleCasinoChip3D
          key={layer}
          value={value}
          position={[0, CHIP_HEIGHT * (layer + 0.5), 0]}
          glowing={enabled && hovered}
        />
      ))}
      {/* Area sentuh (hit-box) ekstra agar mudah di-tap / diseret dengan jari di HP */}
      {enabled && (
        <mesh position={[0, CHIP_HEIGHT * 2.2, 0]}>
          <cylinderGeometry args={[CHIP_RADIUS * 1.15, CHIP_RADIUS * 1.15, CHIP_HEIGHT * 4.5, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
      {enabled && hovered && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
          <ringGeometry args={[CHIP_RADIUS * 1.08, CHIP_RADIUS * 1.32, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.85} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
