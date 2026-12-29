import * as THREE from 'three';
import {
  SNAKES_BOARD_SIZE,
  SNAKES_LADDERS_LADDERS,
  SNAKES_LADDERS_SNAKES,
  snakesGridToSquare,
} from '@3dgames/shared';

/** Palet pastel cerah bergaya Family Board Game Cafe (kontras tinggi dengan angka gelap) */
const TILE_PALETTE = [
  '#FFFDF2', // Krem gading cerah
  '#FEF0C7', // Kuning mentega hangat
  '#D9F9E6', // Mint segar
  '#DFF3FF', // Biru langit pastel
  '#FFE4EC', // Coral pink lembut
];

/**
 * Membuat tekstur Canvas 1024×1024 resolusi tinggi untuk papan 10×10 Ular Tangga:
 * - Penomoran zig-zag (boustrophedon) 1–100 yang tajam & bebas Z-fighting
 * - Panah arah halus pada petak belokan (10→11, 20→21, ..., 90→91)
 * - Lencana khusus petak 1 (START) dan petak 100 (FINISH mahkota emas)
 * - Penanda petak awal & tujuan tangga/ular agar sangat mudah dibaca dari segala sudut kamera
 */
export function createSnakesBoardTexture(): THREE.CanvasTexture {
  const S = 1024;
  const cell = S / SNAKES_BOARD_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Latar belakang papan hangat
  ctx.fillStyle = '#FDF6E7';
  ctx.fillRect(0, 0, S, S);

  const ladderStartMap = new Map(SNAKES_LADDERS_LADDERS.map((l) => [l.from, l]));
  const ladderEndMap = new Map(SNAKES_LADDERS_LADDERS.map((l) => [l.to, l]));
  const snakeStartMap = new Map(SNAKES_LADDERS_SNAKES.map((s) => [s.from, s]));
  const snakeEndMap = new Map(SNAKES_LADDERS_SNAKES.map((s) => [s.to, s]));

  for (let row = 0; row < SNAKES_BOARD_SIZE; row += 1) {
    for (let col = 0; col < SNAKES_BOARD_SIZE; col += 1) {
      const sq = snakesGridToSquare(row, col);
      const x = col * cell;
      const y = row * cell;
      const band = SNAKES_BOARD_SIZE - 1 - row;

      // Warna petak harmonis warna-warni cerah
      const colorIdx = (sq - 1 + row * 2) % TILE_PALETTE.length;
      let fill = TILE_PALETTE[colorIdx];

      if (sq === 1) {
        fill = '#BBF7D0';
      } else if (sq === 100) {
        fill = '#FDE68A';
      } else if (ladderStartMap.has(sq)) {
        fill = '#FEF9C3';
      } else if (snakeStartMap.has(sq)) {
        fill = '#FFE4E6';
      }

      ctx.fillStyle = fill;
      ctx.fillRect(x, y, cell, cell);

      // Efek kilau lembut untuk Petak 100 (FINISH)
      if (sq === 100) {
        const grad = ctx.createRadialGradient(
          x + cell * 0.5,
          y + cell * 0.5,
          6,
          x + cell * 0.5,
          y + cell * 0.5,
          cell * 0.58
        );
        grad.addColorStop(0, '#FFFBEB');
        grad.addColorStop(0.55, '#FCD34D');
        grad.addColorStop(1, '#F59E0B');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, cell, cell);
      }

      // Garis batas sel bersih
      ctx.strokeStyle = '#C9B596';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);

      // Penanda arah zig-zag (boustrophedon) halus di sudut kanan bawah
      if (sq < 100) {
        const isRowTurn = sq % 10 === 0;
        const goingRight = band % 2 === 0;
        ctx.save();
        ctx.fillStyle = isRowTurn ? 'rgba(180, 83, 9, 0.52)' : 'rgba(100, 116, 139, 0.32)';
        ctx.font = 'bold 17px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        const arrow = isRowTurn ? '↑' : goingRight ? '→' : '←';
        ctx.fillText(arrow, x + cell - 7, y + cell - 5);
        ctx.restore();
      }

      // Lingkaran landasan halus pada kaki/ujung tangga dan kepala/ekor ular
      const ladderStart = ladderStartMap.get(sq);
      const ladderEnd = ladderEndMap.get(sq);
      const snakeStart = snakeStartMap.get(sq);
      const snakeEnd = snakeEndMap.get(sq);

      if (ladderStart) {
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.58, cell * 0.27, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#059669';
        ctx.stroke();

        ctx.fillStyle = '#065F46';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`↑${ladderStart.to}`, x + cell * 0.5, y + cell * 0.78);
      } else if (ladderEnd) {
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.56, cell * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
        ctx.fill();
      } else if (snakeStart) {
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.58, cell * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#DC2626';
        ctx.stroke();

        ctx.fillStyle = '#991B1B';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`↓${snakeStart.to}`, x + cell * 0.5, y + cell * 0.78);
      } else if (snakeEnd) {
        ctx.beginPath();
        ctx.arc(x + cell * 0.5, y + cell * 0.56, cell * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.13)';
        ctx.fill();
      }

      // Nomor petak 1..100 tajam di pojok kiri atas (selalu terbaca meski ada pion/tangga/ular)
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = sq === 100 || sq === 1 ? '900 26px system-ui, sans-serif' : '800 24px system-ui, sans-serif';
      ctx.fillStyle =
        sq === 100
          ? '#78350F'
          : sq === 1
          ? '#065F46'
          : snakeStart
          ? '#991B1B'
          : ladderStart
          ? '#065F46'
          : '#1E293B';
      ctx.fillText(String(sq), x + 8, y + 7);
      ctx.restore();

      // Label spesial START (1) & FINISH (100)
      if (sq === 1) {
        ctx.save();
        ctx.fillStyle = '#047857';
        ctx.font = '900 17px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('START', x + cell * 0.52, y + cell * 0.65);
        ctx.restore();
      } else if (sq === 100) {
        ctx.save();
        ctx.fillStyle = '#78350F';
        ctx.font = '900 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★ WIN', x + cell * 0.52, y + cell * 0.68);
        ctx.restore();
      }
    }
  }

  // Bingkai dalam papan emas hangat
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, S - 6, S - 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
