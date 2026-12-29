import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  LUDO_GAME_ID,
  MAHJONG_GAME_ID,
  OTHELLO_GAME_ID,
  POKER_GAME_ID,
  SNAKES_LADDERS_GAME_ID,
} from '@3dgames/shared';
import type { ResortAnnouncement } from '@3dgames/shared';

const GAME_SHORT_BADGE: Record<string, { label: string; color: string }> = {
  [POKER_GAME_ID]: { label: 'POKER', color: '#F59E0B' },
  [BLACKJACK_GAME_ID]: { label: 'BLACKJACK', color: '#38BDF8' },
  [MAHJONG_GAME_ID]: { label: 'MAHJONG', color: '#34D399' },
  [CHESS_GAME_ID]: { label: 'CATUR', color: '#FBBF24' },
  [CAPSA_BANTING_GAME_ID]: { label: 'CAPSA', color: '#FB7185' },
  [LUDO_GAME_ID]: { label: 'LUDO', color: '#2DD4BF' },
  [SNAKES_LADDERS_GAME_ID]: { label: 'ULAR TANGGA', color: '#F59E0B' },
  [OTHELLO_GAME_ID]: { label: 'OTHELLO', color: '#10B981' },
};

const STANDBY_ROWS: readonly { badge: string; color: string; text: string }[] = [
  {
    badge: 'LIVE',
    color: '#F59E0B',
    text: 'Menunggu pemenang berikutnya di 8 arena Grand Bright Resort...',
  },
  {
    badge: 'BOARD GAMES',
    color: '#10B981',
    text: 'BARU! 3D Othello (Reversi), Ular Tangga & Ludo buka 100% gratis di Selatan!',
  },
  {
    badge: 'VIP CASINO',
    color: '#38BDF8',
    text: "Meja Blackjack & Texas Hold'em Poker 3D siap dimainkan di Utara!",
  },
  {
    badge: 'BOARD',
    color: '#34D399',
    text: 'Classic Board Lounge (Catur & Mahjong) buka 100% gratis di Barat.',
  },
  {
    badge: 'CARD CLUB',
    color: '#FB7185',
    text: 'Card Club Room (Capsa Banting) buka 100% gratis di Timur.',
  },
];

function formatRelativeAge(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return 'BARU';
  if (diffSec < 60) return `${diffSec}d`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}j`;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function paintTickerCanvas(
  canvas: HTMLCanvasElement,
  announcements: ResortAnnouncement[],
  highlightTop: boolean
): void {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep obsidian-emerald luxury LED background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#13100C');
  bgGrad.addColorStop(0.5, '#19140E');
  bgGrad.addColorStop(1, '#100D09');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle LED scanline texture
  ctx.fillStyle = 'rgba(255, 240, 200, 0.022)';
  for (let y = 0; y < H; y += 6) {
    ctx.fillRect(0, y, W, 2);
  }

  // Outer gold LED frame
  ctx.strokeStyle = highlightTop ? '#FDE047' : '#D4AF37';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Header bar
  const headerH = 66;
  const headerGrad = ctx.createLinearGradient(0, 12, W, 12);
  headerGrad.addColorStop(0, '#2A2013');
  headerGrad.addColorStop(0.5, '#3E2D14');
  headerGrad.addColorStop(1, '#2A2013');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(14, 14, W - 28, headerH);

  // LIVE pulsing badge on left
  drawRoundedRect(ctx, 30, 29, 98, 36, 18);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
  ctx.fill();
  ctx.strokeStyle = '#F87171';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(52, 47, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FEE2E2';
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', 68, 48);

  // Center header title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 30px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('★  GRAND BRIGHT RESORT · LIVE BIG WIN TICKER  ★', W / 2 + 12, 48);

  // Gold divider under header
  ctx.fillStyle = '#D4AF37';
  ctx.fillRect(16, headerH + 14, W - 32, 3);

  // 5 live rows
  const rowStartY = headerH + 24;
  const rowH = 54;
  const rowGap = 6;
  const items = announcements.slice(0, 5);

  for (let i = 0; i < 5; i++) {
    const ry = rowStartY + i * (rowH + rowGap);
    const liveItem = items[i];
    const isNewest = i === 0 && Boolean(liveItem);

    drawRoundedRect(ctx, 24, ry, W - 48, rowH, 10);
    if (isNewest && highlightTop) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
    } else if (isNewest) {
      ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
    } else {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 240, 0.045)' : 'rgba(255, 250, 240, 0.025)';
    }
    ctx.fill();

    if (isNewest) {
      ctx.strokeStyle = highlightTop ? 'rgba(253, 224, 71, 0.9)' : 'rgba(212, 175, 55, 0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (liveItem) {
      const badgeMeta = GAME_SHORT_BADGE[liveItem.gameId] ?? {
        label: 'RESORT',
        color: liveItem.accentColor || '#D4AF37',
      };

      // Game badge pill
      drawRoundedRect(ctx, 36, ry + 11, 134, 32, 8);
      ctx.fillStyle = `${badgeMeta.color}30`;
      ctx.fill();
      ctx.strokeStyle = badgeMeta.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = badgeMeta.color;
      ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeMeta.label, 36 + 67, ry + 27);

      // Headline text
      ctx.textAlign = 'left';
      ctx.fillStyle = isNewest ? '#FFFBEB' : '#F3E8D2';
      ctx.font = isNewest
        ? '700 22px "Plus Jakarta Sans", system-ui, sans-serif'
        : '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
      const clipped = truncateText(ctx, liveItem.headline, W - 305);
      ctx.fillText(clipped, 188, ry + 28);

      // Relative time tag on right
      ctx.textAlign = 'right';
      ctx.fillStyle = isNewest ? '#FDE047' : '#A8977D';
      ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(formatRelativeAge(liveItem.timestamp), W - 40, ry + 28);
    } else {
      const fallback = STANDBY_ROWS[i] ?? STANDBY_ROWS[0];
      drawRoundedRect(ctx, 36, ry + 11, 134, 32, 8);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = fallback.color;
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallback.badge, 36 + 67, ry + 27);

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(235, 224, 205, 0.65)';
      ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, fallback.text, W - 250), 188, ry + 28);
    }
  }
}

export interface LiveWinTickerBoard3DProps {
  announcements: ResortAnnouncement[];
  position?: [number, number, number];
}

/**
 * Large 3D Gold-Framed LED Big Win Ticker Board mounted on the upper North wall of Grand Atrium.
 * Displays the 5 most recent winners across all 5 resort games in real time.
 */
export const LiveWinTickerBoard3D: React.FC<LiveWinTickerBoard3DProps> = ({
  announcements,
  position = [0, 6.72, -11.74],
}) => {
  const glowBarRef = useRef<THREE.Mesh>(null);
  const flashUntilRef = useRef(0);
  const prevTopIdRef = useRef<string | null>(null);

  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1152;
    c.height = 392;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, texture: tex };
  }, []);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  // Repaint whenever announcements change (and refresh relative ages every 20s)
  useEffect(() => {
    const topId = announcements[0]?.id ?? null;
    const isFreshWin = Boolean(topId && topId !== prevTopIdRef.current);
    if (isFreshWin) {
      prevTopIdRef.current = topId;
      flashUntilRef.current = performance.now() + 3600;
    }

    paintTickerCanvas(canvas, announcements, isFreshWin);
    texture.needsUpdate = true;

    let flashClearTimer: number | null = null;
    if (isFreshWin) {
      flashClearTimer = window.setTimeout(() => {
        paintTickerCanvas(canvas, announcements, false);
        texture.needsUpdate = true;
      }, 3600);
    }

    const ageTimer = window.setInterval(() => {
      paintTickerCanvas(canvas, announcements, performance.now() < flashUntilRef.current);
      texture.needsUpdate = true;
    }, 20000);

    return () => {
      if (flashClearTimer !== null) window.clearTimeout(flashClearTimer);
      window.clearInterval(ageTimer);
    };
  }, [announcements, canvas, texture]);

  // Subtle gold LED trim pulse (faster celebratory shimmer right after a new win!)
  useFrame((state) => {
    if (!glowBarRef.current) return;
    const mat = glowBarRef.current.material as THREE.MeshBasicMaterial;
    const flashing = performance.now() < flashUntilRef.current;
    const speed = flashing ? 9 : 2.2;
    mat.opacity = (flashing ? 0.85 : 0.45) + Math.sin(state.clock.elapsedTime * speed) * 0.14;
  });

  return (
    <group position={position}>
      {/* Brushed-gold beveled outer cabinet */}
      <mesh castShadow>
        <boxGeometry args={[9.4, 2.55, 0.2]} />
        <meshStandardMaterial color="#C89B2E" metalness={0.78} roughness={0.28} />
      </mesh>
      {/* Inner obsidian bezel */}
      <mesh position={[0, 0, 0.08]}>
        <boxGeometry args={[9.12, 2.32, 0.08]} />
        <meshStandardMaterial color="#18130E" roughness={0.45} metalness={0.2} />
      </mesh>
      {/* Live Canvas LED screen */}
      <mesh position={[0, 0, 0.13]}>
        <planeGeometry args={[8.96, 2.22]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      {/* Subtle animated bottom gold accent LED strip */}
      <mesh ref={glowBarRef} position={[0, -1.26, 0.12]}>
        <planeGeometry args={[8.9, 0.07]} />
        <meshBasicMaterial color="#FDE047" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      {/* Brass mounting brackets to North wall */}
      {([-3.6, 3.6] as const).map((bx) => (
        <mesh key={bx} position={[bx, 0, -0.16]}>
          <boxGeometry args={[0.28, 1.5, 0.22]} />
          <meshStandardMaterial color="#8A6A28" metalness={0.72} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
};
