import React, { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Mic } from 'lucide-react';
import * as THREE from 'three';
import { useVoiceStore } from '../voice/useVoiceStore';

export type FloatingNameRole = 'self' | 'player' | 'bot' | 'security' | 'npc' | 'guest';

export interface FloatingNameTagProps {
  name: string;
  role?: FloatingNameRole;
  /** ID pemain opsional untuk otomatis menampilkan indikator mic/gelombang suara saat berbicara */
  playerId?: string;
  /** Override manual status berbicara */
  isSpeaking?: boolean;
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
  guest: {
    name: '#EFE7D8', // Krem lembut transparan halus untuk Ambient NPC Pengunjung / Tamu VIP
    sub: '#D6CAB6',
  },
};

/**
 * Label nama mengambang transparan bergaya Dota 2 / MMO (Anti-Bold):
 * - font-weight 400/500 (tanpa bold), ukuran 12px–13px, letter-spacing lega
 * - Tanpa kotak pil solid / border tebal, gradasi bayangan sangat tipis + text-shadow tajam
 * - Opacity dinamis: 0.8 default (0.62 untuk guest), 1.0 saat hover/berbicara/dekat, fade-out halus saat jauh
 * - Indikator gelombang suara & ikon mic menyala otomatis di atas nama saat pemain berbicara
 */
export const FloatingNameTag: React.FC<FloatingNameTagProps> = ({
  name,
  role = 'player',
  playerId,
  isSpeaking: isSpeakingProp,
  subtext,
  position = [0, 1.56, 0],
  hovered = false,
  isTurn = false,
  fadeStartDist = 14,
  fadeEndDist = 24,
  zIndexRange = [10, 0],
}) => {
  const { camera } = useThree();
  const anchorRef = useRef<THREE.Group>(null);
  const labelDivRef = useRef<HTMLDivElement>(null);
  const worldPos = useRef(new THREE.Vector3());
  const baseOpacity = role === 'guest' ? 0.64 : 0.8;
  const currentOpacity = useRef(baseOpacity);

  const storeSpeaking = useVoiceStore((s) =>
    playerId ? Boolean(s.speakingPlayers[playerId]) : false
  );
  const speaking = Boolean(isSpeakingProp ?? storeSpeaking);

  useFrame((_state, delta) => {
    const anchor = anchorRef.current;
    const el = labelDivRef.current;
    if (!anchor || !el) return;

    anchor.getWorldPosition(worldPos.current);
    const dist = camera.position.distanceTo(worldPos.current);

    let targetOpacity: number;
    if (speaking || hovered || dist <= 5.2) {
      targetOpacity = role === 'guest' && !hovered && !speaking ? 0.78 : 1;
    } else if (dist <= fadeStartDist) {
      targetOpacity = baseOpacity;
    } else if (dist >= fadeEndDist) {
      targetOpacity = 0;
    } else {
      const t = (dist - fadeStartDist) / Math.max(0.001, fadeEndDist - fadeStartDist);
      targetOpacity = baseOpacity * (1 - t);
    }

    const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 10);
    currentOpacity.current += (targetOpacity - currentOpacity.current) * alpha;
    const clamped = currentOpacity.current < 0.02 ? 0 : currentOpacity.current;
    el.style.opacity = clamped.toFixed(3);
  });

  const palette = ROLE_COLORS[role];

  return (
    <group ref={anchorRef} position={position}>
      <Html className="scene-3d-html" center zIndexRange={zIndexRange}>
        <div
          ref={labelDivRef}
          className="pointer-events-none select-none whitespace-nowrap text-center flex flex-col items-center"
          style={{
            opacity: speaking || hovered ? 1 : baseOpacity,
            transition: 'transform 140ms ease',
            transform: speaking || hovered ? 'scale(1.04)' : 'scale(1)',
          }}
        >
          {/* Indikator gelombang suara & ikon mic menyala di atas hover name saat berbicara */}
          {speaking && (
            <div
              className="mb-0.5 inline-flex items-center gap-1 rounded-full border border-emerald-300/90 bg-emerald-600/90 px-1.5 py-0.5 text-white shadow-lg"
              style={{
                boxShadow: '0 0 10px rgba(16, 185, 129, 0.85)',
              }}
            >
              <Mic className="w-2.5 h-2.5 text-emerald-100" />
              <span className="inline-flex items-end gap-[2px] h-2">
                <span
                  className="w-[2px] rounded-full bg-white"
                  style={{ height: '45%', animation: 'voiceWaveBar 520ms ease-in-out infinite' }}
                />
                <span
                  className="w-[2px] rounded-full bg-emerald-100"
                  style={{
                    height: '100%',
                    animation: 'voiceWaveBar 520ms ease-in-out 130ms infinite',
                  }}
                />
                <span
                  className="w-[2px] rounded-full bg-white"
                  style={{
                    height: '65%',
                    animation: 'voiceWaveBar 520ms ease-in-out 260ms infinite',
                  }}
                />
              </span>
            </div>
          )}

          <div
            style={{
              padding: '2px 8px',
              borderRadius: '6px',
              background:
                'linear-gradient(90deg, rgba(15, 23, 42, 0.12) 0%, rgba(15, 23, 42, 0.62) 20%, rgba(15, 23, 42, 0.62) 80%, rgba(15, 23, 42, 0.12) 100%)',
              textShadow: '0 1px 3px rgba(0, 0, 0, 0.9), 0 0 2px rgba(0, 0, 0, 0.7)',
            }}
          >
            <div
              className="inline-flex items-center justify-center gap-1"
              style={{
                fontWeight: role === 'guest' ? 400 : 500,
                fontSize:
                  role === 'guest'
                    ? 'clamp(8.5px, 2.1vh, 11px)'
                    : 'clamp(9px, 2.4vh, 12px)',
                lineHeight: 1.2,
                letterSpacing: '0.03em',
                color: speaking ? '#A7F3D0' : isTurn ? '#FDE68A' : palette.name,
              }}
            >
              {isTurn && (
                <span
                  style={{
                    display: 'inline-block',
                    width: '5px',
                    height: '5px',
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
                  fontSize: 'clamp(8px, 1.9vh, 10.5px)',
                  lineHeight: 1.15,
                  letterSpacing: '0.02em',
                  color: palette.sub,
                  marginTop: '1px',
                }}
              >
                {subtext}
              </div>
            )}
          </div>
        </div>
      </Html>
    </group>
  );
};
