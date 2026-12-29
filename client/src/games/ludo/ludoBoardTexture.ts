import * as THREE from 'three';
import {
  LUDO_BASE_SLOT_COORDS,
  LUDO_COLOR_HEX,
  LUDO_HOME_STRETCH_COORDS,
  LUDO_MAIN_TRACK_COORDS,
  LUDO_SEAT_COLORS,
  LUDO_STAR_TRACK_INDICES,
  LUDO_START_TRACK_INDEX,
  SeatIndex,
} from '@3dgames/shared';

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke?: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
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

function drawArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  angleRad: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, size * 0.55);
  ctx.lineTo(0, size * 0.22);
  ctx.lineTo(-size * 0.72, size * 0.55);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Menghasilkan tekstur Canvas 1536x1536 ultra-tajam untuk papan 3D Ludo 15x15 cerah.
 * - 4 Markas sudut warna cerah (Merah, Hijau, Kuning, Biru) + 4 pad lingkaran pion
 * - 52 petak lintasan luar bernuansa gading bersih
 * - 8 petak Safe Zone (4 start berwarna + 4 bintang emas)
 * - 4 jalur rumah (Home Stretch) + 4 segitiga Finish di kotak tengah 3x3
 */
export function createLudoBoardTexture(): THREE.CanvasTexture {
  const SIZE = 1536;
  const CELL = SIZE / 15;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  // 1. Dasar papan gading terang hangat
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // 2. Gambar grid 15x15 lintasan luar yang bersih
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFDF8' : '#F8F2E6';
      ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
      ctx.strokeStyle = '#D6C6AD';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(c * CELL, r * CELL, CELL, CELL);
    }
  }

  // 3. Jalur Rumah (Home Stretch) 5 petak per warna
  ([0, 1, 2, 3] as SeatIndex[]).forEach((seat) => {
    const colorHex = LUDO_COLOR_HEX[LUDO_SEAT_COLORS[seat]];
    const coords = LUDO_HOME_STRETCH_COORDS[seat];
    coords.forEach(([r, c]) => {
      ctx.fillStyle = colorHex.main;
      ctx.fillRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(c * CELL + 8, r * CELL + 8, CELL - 16, CELL - 16);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
    });
  });

  // 4. Petak Start berwarna (Safe Zone) + panah arah
  const startArrowAngles: Record<SeatIndex, number> = {
    0: 0, // Merah naik (-row)
    1: Math.PI / 2, // Hijau ke kanan (+col)
    2: Math.PI, // Kuning turun (+row)
    3: -Math.PI / 2, // Biru ke kiri (-col)
  };
  ([0, 1, 2, 3] as SeatIndex[]).forEach((seat) => {
    const trackIdx = LUDO_START_TRACK_INDEX[seat];
    const [r, c] = LUDO_MAIN_TRACK_COORDS[trackIdx];
    const colorHex = LUDO_COLOR_HEX[LUDO_SEAT_COLORS[seat]];
    ctx.fillStyle = colorHex.main;
    ctx.fillRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeRect(c * CELL + 5, r * CELL + 5, CELL - 10, CELL - 10);

    // Bintang putih kecil + panah arah
    drawStar(
      ctx,
      (c + 0.5) * CELL,
      (r + 0.5) * CELL,
      CELL * 0.34,
      CELL * 0.15,
      '#FFFDF7',
      colorHex.dark
    );
    // Panah kecil penunjuk pintu masuk Home Stretch di petak pintu masuk (idx 50, 11, 24, 37)
    const entryTrackIdx = (trackIdx + 50) % 52;
    const [er, ec] = LUDO_MAIN_TRACK_COORDS[entryTrackIdx];
    drawArrow(
      ctx,
      (ec + 0.5) * CELL,
      (er + 0.5) * CELL,
      CELL * 0.24,
      startArrowAngles[seat],
      colorHex.main
    );
  });

  // 5. 4 Petak Bintang Safe Zone (indeks 8, 21, 34, 47)
  LUDO_STAR_TRACK_INDICES.forEach((trackIdx) => {
    const [r, c] = LUDO_MAIN_TRACK_COORDS[trackIdx];
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3;
    ctx.strokeRect(c * CELL + 4, r * CELL + 4, CELL - 8, CELL - 8);
    drawStar(
      ctx,
      (c + 0.5) * CELL,
      (r + 0.5) * CELL,
      CELL * 0.36,
      CELL * 0.16,
      '#F59E0B',
      '#92400E'
    );
  });

  // 6. 4 Markas Sudut (Base 6x6) warna cerah + kotak putih dalam + 4 pad pion
  const baseRects: Record<SeatIndex, [number, number]> = {
    0: [9, 0], // Merah: Bottom-Left
    1: [0, 0], // Hijau: Top-Left
    2: [0, 9], // Kuning: Top-Right
    3: [9, 9], // Biru: Bottom-Right
  };

  ([0, 1, 2, 3] as SeatIndex[]).forEach((seat) => {
    const [startRow, startCol] = baseRects[seat];
    const colorHex = LUDO_COLOR_HEX[LUDO_SEAT_COLORS[seat]];
    const x = startCol * CELL;
    const y = startRow * CELL;
    const w = CELL * 6;
    const h = CELL * 6;

    // Bidang warna utama
    ctx.fillStyle = colorHex.main;
    ctx.fillRect(x, y, w, h);

    // Bingkai luar markas
    ctx.strokeStyle = colorHex.dark;
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // Kotak dalam putih bersih (rounded)
    const pad = CELL * 0.72;
    drawRoundedRect(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, CELL * 0.45);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();

    // 4 lingkaran pad tempat duduk pion
    LUDO_BASE_SLOT_COORDS[seat].forEach(([pr, pc]) => {
      const cx = (pc + 0.5) * CELL;
      const cy = (pr + 0.5) * CELL;

      ctx.beginPath();
      ctx.arc(cx, cy, CELL * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = colorHex.light;
      ctx.fill();
      ctx.strokeStyle = colorHex.main;
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, CELL * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    });
  });

  // 7. Kotak Tengah 3x3 (Finish House): 4 Segitiga Warna Cerah bertemu di titik tengah
  const x0 = 6 * CELL;
  const y0 = 6 * CELL;
  const x1 = 9 * CELL;
  const y1 = 9 * CELL;
  const cx = 7.5 * CELL;
  const cy = 7.5 * CELL;

  const drawTriangle = (
    p1: [number, number],
    p2: [number, number],
    fill: string,
    stroke: string
  ) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
  };

  // Selatan = Merah (Seat 0)
  drawTriangle([x0, y1], [x1, y1], LUDO_COLOR_HEX.red.main, '#FFFDF7');
  // Barat = Hijau (Seat 1)
  drawTriangle([x0, y0], [x0, y1], LUDO_COLOR_HEX.green.main, '#FFFDF7');
  // Utara = Kuning (Seat 2)
  drawTriangle([x0, y0], [x1, y0], LUDO_COLOR_HEX.yellow.main, '#FFFDF7');
  // Timur = Biru (Seat 3)
  drawTriangle([x1, y0], [x1, y1], LUDO_COLOR_HEX.blue.main, '#FFFDF7');

  // Bingkai emas Finish House
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 9;
  ctx.strokeRect(x0, y0, CELL * 3, CELL * 3);

  // Medali bintang emas di tengah-tengah Finish
  ctx.beginPath();
  ctx.arc(cx, cy, CELL * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.stroke();
  drawStar(ctx, cx, cy, CELL * 0.34, CELL * 0.16, '#F59E0B', '#92400E');

  // 8. Bingkai luar tipis papan
  ctx.strokeStyle = '#9C7346';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, SIZE - 10, SIZE - 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
