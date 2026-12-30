import * as THREE from 'three';
import type { CardColor, CardValue, ColorCard } from '@3dgames/shared';

const TEX_W = 512;
const TEX_H = 720;

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
let backTextureCache: THREE.CanvasTexture | null = null;

interface ColorPalette {
  main: string;
  light: string;
  dark: string;
  accent: string;
}

const PALETTES: Record<CardColor | 'wild', ColorPalette> = {
  red: {
    main: '#E53935',
    light: '#FF5A52',
    dark: '#B71C1C',
    accent: '#FF8A80',
  },
  blue: {
    main: '#1976D2',
    light: '#3B9EFF',
    dark: '#0D47A1',
    accent: '#82B1FF',
  },
  green: {
    main: '#2E9E47',
    light: '#4CCB66',
    dark: '#1B5E20',
    accent: '#A5D6A7',
  },
  yellow: {
    main: '#F4B400',
    light: '#FFD54F',
    dark: '#C67F00',
    accent: '#FFF59D',
  },
  wild: {
    main: '#171B24',
    light: '#2A3142',
    dark: '#0B0E14',
    accent: '#E2E8F0',
  },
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

function drawSkipIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  const d = radius * 0.72;
  ctx.beginPath();
  ctx.moveTo(-d, d);
  ctx.lineTo(d, -d);
  ctx.stroke();
  ctx.restore();
}

function drawReverseIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  const drawSingleArrow = (flip: number) => {
    ctx.save();
    ctx.scale(flip, flip);
    ctx.beginPath();
    ctx.moveTo(-58, -12);
    ctx.quadraticCurveTo(-52, -56, 2, -56);
    ctx.lineTo(20, -56);
    ctx.lineTo(20, -78);
    ctx.lineTo(68, -40);
    ctx.lineTo(20, -2);
    ctx.lineTo(20, -24);
    ctx.lineTo(2, -24);
    ctx.quadraticCurveTo(-24, -24, -28, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawSingleArrow(1);
  drawSingleArrow(-1);
  ctx.restore();
}

function drawMiniCardFan(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  colors: string[],
  scale = 1
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const count = colors.length;
  const cw = 78;
  const ch = 114;

  colors.forEach((hex, idx) => {
    const offset = idx - (count - 1) / 2;
    ctx.save();
    ctx.translate(offset * 34, Math.abs(offset) * 14 - (count === 2 ? 4 : 8));
    ctx.rotate(offset * 0.14);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    drawRoundedRectPath(ctx, -cw / 2 + 5, -ch / 2 + 7, cw, ch, 12);
    ctx.fill();

    // White border
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 12);
    ctx.fill();

    // Color interior
    ctx.fillStyle = hex;
    drawRoundedRectPath(ctx, -cw / 2 + 6, -ch / 2 + 6, cw - 12, ch - 12, 8);
    ctx.fill();

    // Inner shine oval
    ctx.save();
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  });

  ctx.restore();
}

function drawWildQuadOval(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.44);

  const rx = 152;
  const ry = 228;

  // Clip ke oval miring
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // 4 kuadran warna cerah
  ctx.fillStyle = PALETTES.red.main;
  ctx.fillRect(-rx - 20, -ry - 20, rx + 20, ry + 20);
  ctx.fillStyle = PALETTES.blue.main;
  ctx.fillRect(0, -ry - 20, rx + 20, ry + 20);
  ctx.fillStyle = PALETTES.yellow.main;
  ctx.fillRect(-rx - 20, 0, rx + 20, ry + 20);
  ctx.fillStyle = PALETTES.green.main;
  ctx.fillRect(0, 0, rx + 20, ry + 20);

  // Garis silang putih tipis antar kuadran
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, -ry - 10);
  ctx.lineTo(0, ry + 10);
  ctx.moveTo(-rx - 10, 0);
  ctx.lineTo(rx + 10, 0);
  ctx.stroke();
  ctx.restore();

  // Ring luar putih tajam
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCornerGlyph(
  ctx: CanvasRenderingContext2D,
  value: CardValue,
  isTopLeft: boolean
): void {
  ctx.save();
  if (!isTopLeft) {
    ctx.translate(TEX_W, TEX_H);
    ctx.rotate(Math.PI);
  }

  const x = 66;
  const y = 78;

  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 3;

  if (value === 'skip') {
    drawSkipIcon(ctx, x + 6, y - 4, 24, '#FFFFFF', 8);
  } else if (value === 'reverse') {
    drawReverseIcon(ctx, x + 8, y - 2, 0.42, '#FFFFFF');
  } else if (value === 'wild') {
    // 4-dot mini wild badge
    const cols = [PALETTES.red.main, PALETTES.blue.main, PALETTES.yellow.main, PALETTES.green.main];
    const pts = [
      [-12, -12],
      [12, -12],
      [-12, 12],
      [12, 12],
    ];
    pts.forEach(([dx, dy], i) => {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.arc(x + 8 + dx, y - 4 + dy, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });
  } else {
    const label = value === 'draw2' ? '+2' : value === 'wild4' ? '+4' : value;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 7;
    ctx.font =
      label.length > 1
        ? '900 58px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif'
        : '900 68px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(label, x + 8, y);
    ctx.fillText(label, x + 8, y);

    // Garis bawah wajib untuk angka 6 dan 9 agar tidak tertukar saat terbalik
    if (value === '6' || value === '9') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x - 10, y + 32, 36, 6);
    }
  }

  ctx.restore();
}

/**
 * Bangun dan cache CanvasTexture tajam 512×720 untuk kartu Color Cards (gaya UNO).
 * 100% prosedural, cerah, dan sangat mudah terbaca di desktop maupun HP Landscape.
 */
export function getColorCardFaceTexture(
  color: CardColor | 'wild',
  value: CardValue
): THREE.CanvasTexture {
  const key = `${color}_${value}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;
  const palette = PALETTES[color];

  // 1. Kartu putih penuh dengan sudut melengkung bersih
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // 2. Bidang warna utama dengan gradasi halus
  const margin = 22;
  const grad = ctx.createLinearGradient(margin, margin, TEX_W - margin, TEX_H - margin);
  grad.addColorStop(0, palette.light);
  grad.addColorStop(0.52, palette.main);
  grad.addColorStop(1, palette.dark);

  ctx.fillStyle = grad;
  drawRoundedRectPath(ctx, margin, margin, TEX_W - margin * 2, TEX_H - margin * 2, 34);
  ctx.fill();

  // Garis aksen dalam lembut
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  drawRoundedRectPath(
    ctx,
    margin + 10,
    margin + 10,
    TEX_W - (margin + 10) * 2,
    TEX_H - (margin + 10) * 2,
    26
  );
  ctx.stroke();

  // 3. Oval miring ikonik di tengah
  const cx = TEX_W / 2;
  const cy = TEX_H / 2;

  if (value === 'wild') {
    drawWildQuadOval(ctx, cx, cy);
    // Label WILD elegan melintang di tengah
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.18);
    ctx.font = '900 76px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#0F172A';
    ctx.strokeText('WILD', 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('WILD', 0, 0);
    ctx.restore();
  } else {
    // Oval putih miring cerah
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.44);
    ctx.fillStyle = color === 'wild' ? '#FFFFFF' : '#FFFDF9';
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 152, 232, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Isi pusat di dalam oval miring
    if (value === 'skip') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.26)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 8;
      drawSkipIcon(ctx, cx, cy, 94, palette.main, 30);
      ctx.restore();
    } else if (value === 'reverse') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 8;
      drawReverseIcon(ctx, cx, cy, 1.48, palette.main);
      ctx.restore();
    } else if (value === 'draw2') {
      drawMiniCardFan(ctx, cx, cy - 16, [palette.main, palette.light], 1.15);
      // Badge +2 tajam di bawah kipas kartu
      ctx.save();
      ctx.font = '900 84px "Outfit", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText('+2', cx, cy + 126);
      ctx.fillStyle = palette.dark;
      ctx.fillText('+2', cx, cy + 126);
      ctx.restore();
    } else if (value === 'wild4') {
      drawMiniCardFan(
        ctx,
        cx,
        cy - 18,
        [PALETTES.red.main, PALETTES.blue.main, PALETTES.yellow.main, PALETTES.green.main],
        0.96
      );
      ctx.save();
      ctx.font = '900 88px "Outfit", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 15;
      ctx.strokeStyle = '#0F172A';
      ctx.strokeText('+4', cx, cy + 130);
      ctx.fillStyle = '#FACC15';
      ctx.fillText('+4', cx, cy + 130);
      ctx.restore();
    } else {
      // Angka 0–9 besar dengan bayangan keras + outline gelap agar super kontras (termasuk Kuning!)
      ctx.save();
      ctx.font = '900 264px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Drop shadow tebal bergaya kartu klasik
      ctx.fillStyle = '#111827';
      ctx.fillText(value, cx + 12, cy + 14);

      ctx.lineWidth = 14;
      ctx.strokeStyle = '#111827';
      ctx.strokeText(value, cx, cy + 2);

      ctx.fillStyle = palette.main;
      ctx.fillText(value, cx, cy + 2);

      // Garis bawah tegas untuk 6 dan 9
      if (value === '6' || value === '9') {
        ctx.fillStyle = '#111827';
        ctx.fillRect(cx - 58, cy + 128, 120, 18);
        ctx.fillStyle = palette.main;
        ctx.fillRect(cx - 60, cy + 124, 120, 16);
      }
      ctx.restore();
    }
  }

  // 4. Indeks sudut kiri-atas & kanan-bawah
  drawCornerGlyph(ctx, value, true);
  drawCornerGlyph(ctx, value, false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Tekstur belakang kartu Color Cards (hitam elegan, oval merah-emas miring, simbol UNO-style "COLOR!").
 */
export function getColorCardBackTexture(): THREE.CanvasTexture {
  if (backTextureCache) return backTextureCache;

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;

  // White border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Dark obsidian card body
  const margin = 22;
  const bgGrad = ctx.createLinearGradient(margin, margin, TEX_W - margin, TEX_H - margin);
  bgGrad.addColorStop(0, '#232735');
  bgGrad.addColorStop(0.5, '#131620');
  bgGrad.addColorStop(1, '#0A0C12');
  ctx.fillStyle = bgGrad;
  drawRoundedRectPath(ctx, margin, margin, TEX_W - margin * 2, TEX_H - margin * 2, 34);
  ctx.fill();

  // Inner gold trim
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  drawRoundedRectPath(
    ctx,
    margin + 14,
    margin + 14,
    TEX_W - (margin + 14) * 2,
    TEX_H - (margin + 14) * 2,
    24
  );
  ctx.stroke();

  // Vibrant tilted crimson oval
  const cx = TEX_W / 2;
  const cy = TEX_H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.44);
  const ovalGrad = ctx.createLinearGradient(-150, -210, 150, 210);
  ovalGrad.addColorStop(0, '#EF4444');
  ovalGrad.addColorStop(0.55, '#DC2626');
  ovalGrad.addColorStop(1, '#991B1B');
  ctx.fillStyle = ovalGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 150, 224, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();

  // Four corner color accents
  const cornerColors = [
    { x: 76, y: 76, c: PALETTES.red.main },
    { x: TEX_W - 76, y: 76, c: PALETTES.blue.main },
    { x: 76, y: TEX_H - 76, c: PALETTES.yellow.main },
    { x: TEX_W - 76, y: TEX_H - 76, c: PALETTES.green.main },
  ];
  cornerColors.forEach(({ x, y, c }) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  // Emblem text "UNO!" / "COLOR"
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.22);
  ctx.font = '900 102px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0B0E14';
  ctx.fillText('COLOR', 8, 10);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#111827';
  ctx.strokeText('COLOR', 0, 0);
  ctx.fillStyle = '#FDE047';
  ctx.fillText('COLOR', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  backTextureCache = tex;
  return tex;
}

export function getColorCardFaceTextureForCard(card: Pick<ColorCard, 'color' | 'value'>): THREE.CanvasTexture {
  return getColorCardFaceTexture(card.color, card.value);
}
