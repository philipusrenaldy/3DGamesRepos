import React, { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export type FloatingNameRole = 'self' | 'player' | 'bot' | 'security' | 'npc';

export interface FloatingNameTagProps {
  name: string;
  role?: FloatingNameRole;
  /** Subtitle opsional sangat ringkas (mis. "$40", "CPU Hard", "🃏 13") — tetap anti-bold & transparan */
  subtext?: string | null;
  /** Posisi lokal di atas kepala karakter */
  position?: [number, number, number];
  /** Apakah kursor sedang di-hover ke karakter */
  hovered?: boolean;
  /** Penanda giliran aktif (memberikan aksen titik emas halus tanpa kotak tebal) */
  isTurn?: boolean;
  /** Jarak mulai fade-out (default 14 unit) */
  fadeStartDist?: number;
  /** Jarak fade-out penuh (default 24 unit) */
  fadeEndDist?: number;
  distanceFactor?: number;
  zIndexRange?: [number, number];
}

const ROLE_COLORS: Record<FloatingNameRole, { name: string; sub: string; dot?: string }> = {
  self: {
    name: '#FDE68A', // Emas tipis lembut
    sub: '#FEF3C7',
    dot: '#F59E0B',
  },
  player: {
    name: '#F8FAFC', // Putih lembut
    sub: '#E2E8F0',
  },
  bot: {
    name: '#BAE6FD', // Biru muda / abu lembut
    sub: '#CBD5E1',
  },
  security: {
    name: '#FCA5A5', // Merah / oranye tipis
    sub: '#FDBA74',
    dot: '#F87171',
  },
  npc: {
    name: '#D1FAE5', // Emerald lembut untuk Kasir / Dealer
    sub: '#FEF3C7',
  },
};

/**
 * Label nama mengambang transparan bergaya Dota 2 / MMO (Anti-Bold):
 * - font-weight 400/500 (tanpa bold), ukuran 12px–13px, letter-spacing lega
 * - Tanpa kotak pil solid / border tebal, gradasi bayangan sangat tipis + text-shadow tajam
 * - Opacity dinamis: 0.8 default, 1.0 saat hover atau dekat, fade-out halus saat terlalu jauh
 */
export const FloatingNameTag: React.FC<FloatingNameTagProps> = ({
  name,
  role = 'player',
  subtext,
  position = [0, 1.56, 0],
  hovered = false,
  isTurn = false,
  fadeStartDist = 14,
  fadeEndDist = 24,
  distanceFactor = 9.5,
  zIndexRange = [10, 0],
}) => {
  const { camera } = useThree();
  const anchorRef = useRef<THREE.Group>(null);
  const labelDivRef = useRef<HTMLDivElement>(null);
  const worldPos = useRef(new THREE.Vector3());
  const currentOpacity = useRef(0.8);

  useFrame((_state, delta) => {
    const anchor = anchorRef.current;
    const el = labelDivRef.current;
    if (!anchor || !el) return;

    anchor.getWorldPosition(worldPos.current);
    const dist = camera.position.distanceTo(worldPos.current);

    let targetOpacity: number;
    if (hovered || dist <= 5.2) {
      targetOpacity = 1;
    } else if (dist <= fadeStartDist) {
      targetOpacity = 0.8;
    } else if (dist >= fadeEndDist) {
      targetOpacity = 0;
    } else {
      const t = (dist - fadeStartDist) / Math.max(0.001, fadeEndDist - fadeStartDist);
      targetOpacity = 0.8 * (1 - t);
    }

    const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 10);
    currentOpacity.current += (targetOpacity - currentOpacity.current) * alpha;
    const clamped = currentOpacity.current < 0.02 ? 0 : currentOpacity.current;
    el.style.opacity = clamped.toFixed(3);
  });

  const palette = ROLE_COLORS[role];

  return (
    <group ref={anchorRef} position={position}>
      <Html
        className="scene-3d-html"
        center
        distanceFactor={distanceFactor}
        zIndexRange={zIndexRange}
      >
        <div
          ref={labelDivRef}
          className="pointer-events-none select-none whitespace-nowrap text-center"
          style={{
            opacity: hovered ? 1 : 0.8,
            padding: '2px 8px',
            borderRadius: '6px',
            background:
              'linear-gradient(90deg, rgba(15, 23, 42, 0) 0%, rgba(15, 23, 42, 0.25) 22%, rgba(15, 23, 42, 0.25) 78%, rgba(15, 23, 42, 0) 100%)',
            textShadow: '0 1px 4px rgba(0, 0, 0, 0.78), 0 0 2px rgba(0, 0, 0, 0.55)',
            transition: 'transform 140ms ease',
            transform: hovered ? 'scale(1.04)' : 'scale(1)',
          }}
        >
          <div
            className="inline-flex items-center justify-center gap-1.5"
            style={{
              fontWeight: 500,
              fontSize: '12.5px',
              lineHeight: 1.25,
              letterSpacing: '0.04em',
              color: isTurn ? '#FDE68A' : palette.name,
            }}
          >
            {isTurn && (
              <span
                style={{
                  display: 'inline-block',
                  width: '6px',
                  height: '6px',
                  borderRadius: '9999px',
                  backgroundColor: '#FACC15',
                  boxShadow: '0 0 6px rgba(250, 204, 21, 0.85)',
                }}
              />
            )}
            <span>{name}</span>
          </div>
          {subtext && (
            <div
              style={{
                fontWeight: 400,
                fontSize: '11px',
                lineHeight: 1.2,
                letterSpacing: '0.03em',
                color: palette.sub,
                marginTop: '1px',
              }}
            >
              {subtext}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
};
