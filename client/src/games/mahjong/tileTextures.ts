import * as THREE from 'three';
import type { TileCode } from '@3dgames/shared';

const textureCache = new Map<string, THREE.CanvasTexture>();
const dataUrlCache = new Map<string, string>();

const CHINESE_NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

const WIND_META: Record<string, { char: string; short: string; color: string }> = {
  east: { char: '東', short: 'E', color: '#111827' },
  south: { char: '南', short: 'S', color: '#111827' },
  west: { char: '西', short: 'W', color: '#111827' },
  north: { char: '北', short: 'N', color: '#111827' },
};

const PIN_LAYOUTS: Record<number, [number, number][]> = {
  1: [[0.5, 0.54]],
  2: [
    [0.5, 0.34],
    [0.5, 0.72],
  ],
  3: [
    [0.28, 0.3],
    [0.5, 0.53],
    [0.72, 0.76],
  ],
  4: [
    [0.32, 0.34],
    [0.68, 0.34],
    [0.32, 0.72],
    [0.68, 0.72],
  ],
  5: [
    [0.3, 0.31],
    [0.7, 0.31],
    [0.5, 0.53],
    [0.3, 0.75],
    [0.7, 0.75],
  ],
  6: [
    [0.32, 0.3],
    [0.68, 0.3],
    [0.32, 0.53],
    [0.68, 0.53],
    [0.32, 0.76],
    [0.68, 0.76],
  ],
  7: [
    [0.28, 0.25],
    [0.5, 0.32],
    [0.72, 0.39],
    [0.32, 0.59],
    [0.68, 0.59],
    [0.32, 0.79],
    [0.68, 0.79],
  ],
  8: [
    [0.32, 0.25],
    [0.68, 0.25],
    [0.32, 0.44],
    [0.68, 0.44],
    [0.32, 0.63],
    [0.68, 0.63],
    [0.32, 0.82],
    [0.68, 0.82],
  ],
  9: [
    [0.25, 0.3],
    [0.5, 0.3],
    [0.75, 0.3],
    [0.25, 0.53],
    [0.5, 0.53],
    [0.75, 0.53],
    [0.25, 0.76],
    [0.5, 0.76],
    [0.75, 0.76],
  ],
};

function drawBambooStick(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, w / 2);
  ctx.fill();

  // Ruas tengah bambu
  ctx.fillStyle = '#faf7f0';
  ctx.fillRect(x - w * 0.28, y - 3, w * 0.56, 6);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - h * 0.26, w * 0.16, 0, Math.PI * 2);
  ctx.arc(x, y + h * 0.26, w * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function drawTileCanvas(code: TileCode): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 340;
  const ctx = canvas.getContext('2d')!;

  const W = canvas.width;
  const H = canvas.height;

  // Latar gading hangat
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#fffdf7');
  grad.addColorStop(1, '#efe7d5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Bingkai dalam tipis
  ctx.strokeStyle = '#d7cab0';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  const [suit, rawVal] = code.split('-');

  // Badge indeks kecil di sudut kiri atas agar mudah dibaca pemain baru
  const shortLabel =
    suit === 'man'
      ? `${rawVal}M`
      : suit === 'sou'
      ? `${rawVal}S`
      : suit === 'pin'
      ? `${rawVal}P`
      : suit === 'wind'
      ? WIND_META[rawVal].short
      : rawVal === 'red'
      ? '中'
      : rawVal === 'green'
      ? '發'
      : '白';

  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillStyle =
    suit === 'man' || rawVal === 'red'
      ? '#b91c1c'
      : suit === 'sou' || rawVal === 'green'
      ? '#15803d'
      : suit === 'pin' || rawVal === 'white'
      ? '#1d4ed8'
      : '#334155';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(shortLabel, 24, 20);

  if (suit === 'man') {
    const n = Number(rawVal);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 124px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.fillText(CHINESE_NUMERALS[n], W / 2, H * 0.38);

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 116px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.fillText('萬', W / 2, H * 0.72);
  } else if (suit === 'sou') {
    const n = Number(rawVal);
    if (n === 1) {
      // Emblem Burung / 1 Bambu stylized
      ctx.save();
      ctx.translate(W / 2, H * 0.56);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.arc(0, 0, 50, 0, Math.PI * 2);
      ctx.fill();
      drawBambooStick(ctx, 0, 0, 26, 86, '#b91c1c');
      ctx.restore();
    } else {
      const coords = PIN_LAYOUTS[n];
      const stickW = n >= 7 ? 24 : 28;
      const stickH = n >= 7 ? 56 : n >= 4 ? 72 : 84;
      coords.forEach(([nx, ny], idx) => {
        const isRed = n === 5 && idx === 2;
        const isBlue = n === 8 && idx < 4;
        const color = isRed ? '#b91c1c' : isBlue ? '#1d4ed8' : '#15803d';
        drawBambooStick(ctx, nx * W, ny * H, stickW, stickH, color);
      });
    }
  } else if (suit === 'pin') {
    const n = Number(rawVal);
    const coords = PIN_LAYOUTS[n];
    coords.forEach(([nx, ny], idx) => {
      const r = n === 1 ? 74 : n >= 7 ? 27 : n >= 4 ? 32 : 38;
      const cx = nx * W;
      const cy = ny * H;
      const color =
        n === 1
          ? '#b91c1c'
          : idx % 3 === 0
          ? '#1d4ed8'
          : idx % 3 === 1
          ? '#15803d'
          : '#b91c1c';

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = n === 1 ? '#15803d' : color;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (suit === 'wind') {
    const meta = WIND_META[rawVal];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = meta.color;
    ctx.font = 'bold 170px "Noto Serif SC", "Microsoft YaHei", serif';
    ctx.fillText(meta.char, W / 2, H * 0.56);
  } else if (suit === 'dragon') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (rawVal === 'red') {
      ctx.fillStyle = '#b91c1c';
      ctx.font = 'bold 172px "Noto Serif SC", "Microsoft YaHei", serif';
      ctx.fillText('中', W / 2, H * 0.56);
    } else if (rawVal === 'green') {
      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 165px "Noto Serif SC", "Microsoft YaHei", serif';
      ctx.fillText('發', W / 2, H * 0.56);
    } else {
      // Naga Putih (Haku) — bingkai biru klasik
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 14;
      ctx.strokeRect(48, 80, W - 96, H - 140);
      ctx.strokeStyle = '#93c5fd';
      ctx.lineWidth = 4;
      ctx.strokeRect(64, 96, W - 128, H - 172);
    }
  }

  return canvas;
}

export function getTileFrontTexture(code: TileCode): THREE.CanvasTexture {
  const cached = textureCache.get(code);
  if (cached) return cached;

  const canvas = drawTileCanvas(code);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textureCache.set(code, texture);
  return texture;
}

export function getTileFaceDataUrl(code: TileCode): string {
  const cached = dataUrlCache.get(code);
  if (cached) return cached;
  const canvas = drawTileCanvas(code);
  const url = canvas.toDataURL('image/png');
  dataUrlCache.set(code, url);
  return url;
}

export function getTileBackTexture(): THREE.CanvasTexture {
  const key = '__back__';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 170;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 128, 170);
  grad.addColorStop(0, '#0e7a56');
  grad.addColorStop(1, '#064e3b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 170);

  ctx.strokeStyle = '#34d399';
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 104, 146);

  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.arc(64, 85, 28, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}
