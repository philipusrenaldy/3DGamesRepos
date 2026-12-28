import * as THREE from 'three';
import type { CardRank, CardSuit } from '@3dgames/shared';

const CARD_W = 512;
const CARD_H = 720;

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
const backTextureCache = new Map<string, THREE.CanvasTexture>();
const dataUrlCache = new Map<string, string>();

export type CardBackTheme = 'crimson' | 'emerald' | 'navy';

const SUIT_COLORS: Record<CardSuit, string> = {
  spades: '#121826',
  clubs: '#121826',
  hearts: '#c81e2b',
  diamonds: '#c81e2b',
};

const SUIT_GLYPHS: Record<CardSuit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

/**
 * Tata letak pip klasik untuk kartu angka 2–10.
 * [xNorm, yNorm, inverted] pada area tengah kartu.
 */
const PIP_LAYOUTS: Record<string, Array<[number, number, boolean]>> = {
  '2': [
    [0.5, 0.24, false],
    [0.5, 0.76, true],
  ],
  '3': [
    [0.5, 0.22, false],
    [0.5, 0.5, false],
    [0.5, 0.78, true],
  ],
  '4': [
    [0.34, 0.24, false],
    [0.66, 0.24, false],
    [0.34, 0.76, true],
    [0.66, 0.76, true],
  ],
  '5': [
    [0.34, 0.24, false],
    [0.66, 0.24, false],
    [0.5, 0.5, false],
    [0.34, 0.76, true],
    [0.66, 0.76, true],
  ],
  '6': [
    [0.34, 0.23, false],
    [0.66, 0.23, false],
    [0.34, 0.5, false],
    [0.66, 0.5, false],
    [0.34, 0.77, true],
    [0.66, 0.77, true],
  ],
  '7': [
    [0.34, 0.22, false],
    [0.66, 0.22, false],
    [0.5, 0.36, false],
    [0.34, 0.5, false],
    [0.66, 0.5, false],
    [0.34, 0.78, true],
    [0.66, 0.78, true],
  ],
  '8': [
    [0.34, 0.22, false],
    [0.66, 0.22, false],
    [0.5, 0.36, false],
    [0.34, 0.5, false],
    [0.66, 0.5, false],
    [0.5, 0.64, true],
    [0.34, 0.78, true],
    [0.66, 0.78, true],
  ],
  '9': [
    [0.34, 0.2, false],
    [0.66, 0.2, false],
    [0.34, 0.4, false],
    [0.66, 0.4, false],
    [0.5, 0.5, false],
    [0.34, 0.6, true],
    [0.66, 0.6, true],
    [0.34, 0.8, true],
    [0.66, 0.8, true],
  ],
  '10': [
    [0.34, 0.2, false],
    [0.66, 0.2, false],
    [0.5, 0.31, false],
    [0.34, 0.41, false],
    [0.66, 0.41, false],
    [0.34, 0.59, true],
    [0.66, 0.59, true],
    [0.5, 0.69, true],
    [0.34, 0.8, true],
    [0.66, 0.8, true],
  ],
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSuitSymbol(
  ctx: CanvasRenderingContext2D,
  suit: CardSuit,
  x: number,
  y: number,
  size: number,
  inverted = false
): void {
  ctx.save();
  ctx.translate(x, y);
  if (inverted) ctx.rotate(Math.PI);
  ctx.fillStyle = SUIT_COLORS[suit];
  ctx.font = `bold ${Math.round(size)}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(SUIT_GLYPHS[suit], 0, size * 0.04);
  ctx.restore();
}

function drawCornerIndex(
  ctx: CanvasRenderingContext2D,
  suit: CardSuit,
  rank: CardRank,
  inverted: boolean
): void {
  ctx.save();
  if (inverted) {
    ctx.translate(CARD_W, CARD_H);
    ctx.rotate(Math.PI);
  }

  const color = SUIT_COLORS[suit];
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fontSize = rank === '10' ? 56 : 64;
  ctx.font = `800 ${fontSize}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(rank, 54, 68);

  ctx.font = 'bold 48px Georgia, "Times New Roman", serif';
  ctx.fillText(SUIT_GLYPHS[suit], 54, 122);
  ctx.restore();
}

function drawCourtCardCenter(
  ctx: CanvasRenderingContext2D,
  suit: CardSuit,
  rank: 'J' | 'Q' | 'K'
): void {
  const color = SUIT_COLORS[suit];
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const frameX = 104;
  const frameY = 122;
  const frameW = CARD_W - frameX * 2;
  const frameH = CARD_H - frameY * 2;

  // Latar kotak bangsawan
  const bgGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
  bgGrad.addColorStop(0, isRed ? '#fff6f6' : '#f4f6fb');
  bgGrad.addColorStop(0.5, '#fdfaf1');
  bgGrad.addColorStop(1, isRed ? '#fdecec' : '#eef1f8');

  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 18);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Bingkai emas ganda
  ctx.strokeStyle = '#c59b43';
  ctx.lineWidth = 5;
  ctx.stroke();

  drawRoundedRectPath(ctx, frameX + 10, frameY + 10, frameW - 20, frameH - 20, 12);
  ctx.strokeStyle = isRed ? 'rgba(200,30,43,0.28)' : 'rgba(18,24,38,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Selempang diagonal dekoratif
  ctx.save();
  drawRoundedRectPath(ctx, frameX + 12, frameY + 12, frameW - 24, frameH - 24, 10);
  ctx.clip();
  ctx.fillStyle = isRed ? 'rgba(200,30,43,0.08)' : 'rgba(18,24,38,0.08)';
  ctx.beginPath();
  ctx.moveTo(frameX, frameY + frameH * 0.25);
  ctx.lineTo(frameX + frameW, frameY + frameH * 0.65);
  ctx.lineTo(frameX + frameW, frameY + frameH * 0.85);
  ctx.lineTo(frameX, frameY + frameH * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Emblem mahkota di tengah atas & bawah
  const drawCrown = (cy: number, flip: boolean) => {
    ctx.save();
    ctx.translate(CARD_W / 2, cy);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = '#d4a13e';
    ctx.strokeStyle = '#8b6318';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-42, 16);
    ctx.lineTo(-48, -16);
    ctx.lineTo(-20, 2);
    ctx.lineTo(0, -24);
    ctx.lineTo(20, 2);
    ctx.lineTo(48, -16);
    ctx.lineTo(42, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Permata mahkota
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawCrown(frameY + 72, false);
  drawCrown(frameY + frameH - 72, true);

  // Medallion tengah dengan huruf besar J/Q/K dan suit
  ctx.save();
  ctx.beginPath();
  ctx.arc(CARD_W / 2, CARD_H / 2, 82, 0, Math.PI * 2);
  ctx.fillStyle = '#fffdf8';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#c59b43';
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = '800 112px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rank, CARD_W / 2, CARD_H / 2 + 4);
  ctx.restore();

  // Suit kecil di sudut dalam frame
  drawSuitSymbol(ctx, suit, frameX + 44, frameY + 46, 46, false);
  drawSuitSymbol(ctx, suit, frameX + frameW - 44, frameY + frameH - 46, 46, true);

  // Label gelar tipis
  const title = rank === 'K' ? 'KING' : rank === 'Q' ? 'QUEEN' : 'JACK';
  ctx.fillStyle = '#9a7428';
  ctx.font = '700 20px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, CARD_W / 2, frameY + 114);
}

function drawAceCenter(ctx: CanvasRenderingContext2D, suit: CardSuit): void {
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;

  // Lingkaran ornamen tipis di belakang As
  ctx.save();
  ctx.strokeStyle = suit === 'spades' ? 'rgba(197,155,67,0.55)' : 'rgba(197,155,67,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawSuitSymbol(ctx, suit, cx, cy, suit === 'spades' ? 215 : 196, false);

  if (suit === 'spades') {
    // Aksen emas khas Ace of Spades
    ctx.fillStyle = '#d4a13e';
    ctx.beginPath();
    ctx.arc(cx, cy - 8, 12, 0, Math.PI * 2);
    ctx.fill();
  }
}

function createCardFaceCanvas(suit: CardSuit, rank: CardRank): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  // Dasar kartu gading-putih premium dengan sudut halus
  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const grad = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, '#fcfaf4');
  grad.addColorStop(1, '#f0eadb');
  drawRoundedRectPath(ctx, 10, 10, CARD_W - 20, CARD_H - 20, 26);
  ctx.fillStyle = grad;
  ctx.fill();

  // Garis tepi halus
  ctx.strokeStyle = '#d7ccb6';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Indeks sudut kiri-atas & kanan-bawah
  drawCornerIndex(ctx, suit, rank, false);
  drawCornerIndex(ctx, suit, rank, true);

  // Isi utama kartu
  if (rank === 'A') {
    drawAceCenter(ctx, suit);
  } else if (rank === 'J' || rank === 'Q' || rank === 'K') {
    drawCourtCardCenter(ctx, suit, rank);
  } else {
    const pips = PIP_LAYOUTS[rank] ?? [];
    const pipSize = pips.length >= 9 ? 76 : pips.length >= 6 ? 84 : 96;
    for (const [nx, ny, inverted] of pips) {
      drawSuitSymbol(ctx, suit, nx * CARD_W, ny * CARD_H, pipSize, inverted);
    }
  }

  return canvas;
}

function createCardBackCanvas(theme: CardBackTheme = 'crimson'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  const palette =
    theme === 'emerald'
      ? { primary: '#0c4a35', dark: '#06281d', accent: '#d8b15c', highlight: '#157454' }
      : theme === 'navy'
      ? { primary: '#132a57', dark: '#09152f', accent: '#d8b15c', highlight: '#1d4185' }
      : { primary: '#7f1224', dark: '#450712', accent: '#e2bd6b', highlight: '#a51c33' };

  // Pinggiran putih kasino klasik
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Panel isi punggung kartu
  const pad = 26;
  const iw = CARD_W - pad * 2;
  const ih = CARD_H - pad * 2;

  const grad = ctx.createRadialGradient(
    CARD_W / 2,
    CARD_H / 2,
    30,
    CARD_W / 2,
    CARD_H / 2,
    CARD_H * 0.65
  );
  grad.addColorStop(0, palette.highlight);
  grad.addColorStop(0.55, palette.primary);
  grad.addColorStop(1, palette.dark);

  drawRoundedRectPath(ctx, pad, pad, iw, ih, 20);
  ctx.fillStyle = grad;
  ctx.fill();

  // Clip pola kisi belah ketupat di dalam panel
  ctx.save();
  drawRoundedRectPath(ctx, pad + 14, pad + 14, iw - 28, ih - 28, 12);
  ctx.clip();

  ctx.strokeStyle = 'rgba(226, 189, 107, 0.28)';
  ctx.lineWidth = 2;
  const step = 32;
  for (let x = -CARD_H; x < CARD_W + CARD_H; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + CARD_H, CARD_H);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + CARD_H, 0);
    ctx.lineTo(x, CARD_H);
    ctx.stroke();
  }

  // Titik emas kecil di pertemuan kisi
  ctx.fillStyle = 'rgba(226, 189, 107, 0.32)';
  for (let y = pad + 24; y < CARD_H - pad - 16; y += step) {
    for (let x = pad + 24; x < CARD_W - pad - 16; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Bingkai emas ganda
  drawRoundedRectPath(ctx, pad + 6, pad + 6, iw - 12, ih - 12, 16);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 5;
  ctx.stroke();

  drawRoundedRectPath(ctx, pad + 18, pad + 18, iw - 36, ih - 36, 10);
  ctx.strokeStyle = 'rgba(226, 189, 107, 0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Medallion tengah kasino
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  drawRoundedRectPath(ctx, -74, -74, 148, 148, 18);
  ctx.fillStyle = palette.dark;
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fillStyle = palette.primary;
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.font = 'bold 54px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♠', cx, cy + 3);

  return canvas;
}

/**
 * Ambil THREE.CanvasTexture resolusi tinggi (ter-cache) untuk salah satu dari 52 kartu remi.
 * Dapat digunakan bersama oleh 3D Blackjack, 3D Poker, dan game kartu lain di platform.
 */
export function getPlayingCardFaceTexture(suit: CardSuit, rank: CardRank): THREE.CanvasTexture {
  const key = `${suit}:${rank}`;
  const existing = faceTextureCache.get(key);
  if (existing) return existing;

  const canvas = createCardFaceCanvas(suit, rank);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Ambil THREE.CanvasTexture punggung kartu remi kasino (ter-cache).
 */
export function getPlayingCardBackTexture(theme: CardBackTheme = 'crimson'): THREE.CanvasTexture {
  const existing = backTextureCache.get(theme);
  if (existing) return existing;

  const canvas = createCardBackCanvas(theme);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  backTextureCache.set(theme, tex);
  return tex;
}

/**
 * Ambil Data URL PNG untuk preview kartu di HUD 2D jika diperlukan.
 */
export function getPlayingCardDataUrl(suit: CardSuit, rank: CardRank): string {
  const key = `face:${suit}:${rank}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  const url = createCardFaceCanvas(suit, rank).toDataURL('image/png');
  dataUrlCache.set(key, url);
  return url;
}

export function getPlayingCardBackDataUrl(theme: CardBackTheme = 'crimson'): string {
  const key = `back:${theme}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  const url = createCardBackCanvas(theme).toDataURL('image/png');
  dataUrlCache.set(key, url);
  return url;
}
