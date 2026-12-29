import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';

export const SNAKES_LADDERS_GAME_ID = 'snakes-ladders' as const;

export const SNAKES_BOARD_SIZE = 10;
export const SNAKES_MIN_SQUARE = 1;
export const SNAKES_MAX_SQUARE = 100;
export const SNAKES_START_SQUARE = 0;

export const SNAKES_TURN_TIME_MS = 15_000;
export const SNAKES_MAX_BONUS_ROLLS = 2;
export const SNAKES_INITIAL_REROLL_CARDS = 2;
/** Batas penurunan minimal agar ular dikategorikan "ular besar" (dipakai CPU Medium) */
export const SNAKES_BIG_SNAKE_DROP_THRESHOLD = 25;

export type SnakesColor = 'red' | 'green' | 'yellow' | 'blue';

export const SNAKES_SEAT_COLORS: Record<SeatIndex, SnakesColor> = {
  0: 'red',
  1: 'green',
  2: 'yellow',
  3: 'blue',
};

export const SNAKES_COLOR_LABELS_ID: Record<SnakesColor, string> = {
  red: 'Merah',
  green: 'Hijau',
  yellow: 'Kuning',
  blue: 'Biru',
};

export const SNAKES_SEAT_LABELS_ID = [
  'Merah',
  'Hijau',
  'Kuning',
  'Biru',
] as const;

export const SNAKES_COLOR_HEX: Record<
  SnakesColor,
  { main: string; light: string; dark: string; glow: string; text: string }
> = {
  red: {
    main: '#E53935',
    light: '#FFCDD2',
    dark: '#B71C1C',
    glow: '#FF6B6B',
    text: '#FCA5A5',
  },
  green: {
    main: '#2E9E5B',
    light: '#C8E6C9',
    dark: '#1B5E20',
    glow: '#4ADE80',
    text: '#86EFAC',
  },
  yellow: {
    main: '#EAB308',
    light: '#FEF08A',
    dark: '#A16207',
    glow: '#FDE047',
    text: '#FDE047',
  },
  blue: {
    main: '#2563EB',
    light: '#BFDBFE',
    dark: '#1E3A8A',
    glow: '#60A5FA',
    text: '#93C5FD',
  },
};

export interface SnakesBoardPortal {
  id: string;
  type: 'ladder' | 'snake';
  /** Petak pemicu (bawah tangga atau kepala ular) */
  from: number;
  /** Petak tujuan (atas tangga atau ekor ular) */
  to: number;
  /** Warna utama 3D (kayu hangat untuk tangga / warna kontras untuk ular) */
  color: string;
  /** Warna aksen/corak ular atau anak tangga */
  accentColor: string;
  /** Arah lengkungan S-curve ular (-1 atau +1) agar tidak saling tumpang tindih */
  curveSign?: 1 | -1;
}

/**
 * 8 Tangga Kayu 3D seimbang (naik cepat dari petak bawah ke atas).
 * Seluruh titik awal & akhir dijamin unik terhadap semua tangga & ular.
 */
export const SNAKES_LADDERS_LADDERS: readonly SnakesBoardPortal[] = [
  { id: 'L1', type: 'ladder', from: 4, to: 25, color: '#B87333', accentColor: '#E6B88A' },
  { id: 'L2', type: 'ladder', from: 9, to: 31, color: '#A4642C', accentColor: '#DEB27C' },
  { id: 'L3', type: 'ladder', from: 20, to: 38, color: '#9C5E28', accentColor: '#D9A76C' },
  { id: 'L4', type: 'ladder', from: 28, to: 55, color: '#C27D38', accentColor: '#F1C690' },
  { id: 'L5', type: 'ladder', from: 40, to: 59, color: '#A8672D', accentColor: '#E2B47D' },
  { id: 'L6', type: 'ladder', from: 51, to: 67, color: '#B57234', accentColor: '#E9BC84' },
  { id: 'L7', type: 'ladder', from: 63, to: 81, color: '#9F6129', accentColor: '#DDB079' },
  { id: 'L8', type: 'ladder', from: 72, to: 91, color: '#C68239', accentColor: '#F3C992' },
] as const;

/**
 * 8 Ular 3D melengkung (turun dari kepala ke ekor) dengan warna kontras cerah.
 * Mencakup ular kecil, sedang, dan 4 ular besar (penurunan >= 25 petak) termasuk zona 70–99.
 */
export const SNAKES_LADDERS_SNAKES: readonly SnakesBoardPortal[] = [
  { id: 'S1', type: 'snake', from: 17, to: 7, color: '#10B981', accentColor: '#FEF08A', curveSign: 1 },
  { id: 'S2', type: 'snake', from: 47, to: 26, color: '#EC4899', accentColor: '#FCE7F3', curveSign: -1 },
  { id: 'S3', type: 'snake', from: 62, to: 19, color: '#7C3AED', accentColor: '#DDD6FE', curveSign: 1 },
  { id: 'S4', type: 'snake', from: 64, to: 43, color: '#06B6D4', accentColor: '#CFFAFE', curveSign: -1 },
  { id: 'S5', type: 'snake', from: 76, to: 48, color: '#F97316', accentColor: '#FFEDD5', curveSign: 1 },
  { id: 'S6', type: 'snake', from: 87, to: 36, color: '#DC2626', accentColor: '#FDE047', curveSign: -1 },
  { id: 'S7', type: 'snake', from: 93, to: 73, color: '#2563EB', accentColor: '#BAE6FD', curveSign: 1 },
  { id: 'S8', type: 'snake', from: 98, to: 65, color: '#9333EA', accentColor: '#FDE047', curveSign: -1 },
] as const;

export const SNAKES_LADDERS_ALL_PORTALS: readonly SnakesBoardPortal[] = [
  ...SNAKES_LADDERS_LADDERS,
  ...SNAKES_LADDERS_SNAKES,
];

export const SNAKES_PORTAL_BY_START: Readonly<Record<number, SnakesBoardPortal>> =
  SNAKES_LADDERS_ALL_PORTALS.reduce<Record<number, SnakesBoardPortal>>((acc, p) => {
    acc[p.from] = p;
    return acc;
  }, {});

export function getSnakesPortalAt(square: number): SnakesBoardPortal | null {
  return SNAKES_PORTAL_BY_START[square] ?? null;
}

export function isBigSnakePortal(portal: SnakesBoardPortal | null): boolean {
  if (!portal || portal.type !== 'snake') return false;
  return portal.from - portal.to >= SNAKES_BIG_SNAKE_DROP_THRESHOLD;
}

/**
 * Konversi nomor petak 1..100 ke koordinat grid 10x10 [row, col] dengan jalur zig-zag (boustrophedon):
 * - Baris paling bawah (row = 9, band = 0): Petak 1 (kiri) -> 10 (kanan)
 * - Baris di atasnya (row = 8, band = 1): Petak 11 (kanan) -> 20 (kiri)
 * - ...
 * - Baris paling atas (row = 0, band = 9): Petak 91 (kanan) -> 100 (kiri)
 */
export function snakesSquareToGrid(square: number): [number, number] {
  const clamped = Math.max(SNAKES_MIN_SQUARE, Math.min(SNAKES_MAX_SQUARE, Math.floor(square)));
  const idx = clamped - 1;
  const band = Math.floor(idx / SNAKES_BOARD_SIZE);
  const offset = idx % SNAKES_BOARD_SIZE;
  const row = SNAKES_BOARD_SIZE - 1 - band;
  const col = band % 2 === 0 ? offset : SNAKES_BOARD_SIZE - 1 - offset;
  return [row, col];
}

/**
 * Kebalikan snakesSquareToGrid: konversi [row, col] (0..9) ke nomor petak 1..100.
 */
export function snakesGridToSquare(row: number, col: number): number {
  const r = Math.max(0, Math.min(SNAKES_BOARD_SIZE - 1, Math.floor(row)));
  const c = Math.max(0, Math.min(SNAKES_BOARD_SIZE - 1, Math.floor(col)));
  const band = SNAKES_BOARD_SIZE - 1 - r;
  const offset = band % 2 === 0 ? c : SNAKES_BOARD_SIZE - 1 - c;
  return band * SNAKES_BOARD_SIZE + offset + 1;
}

export interface SnakesRollSimulation {
  fromSquare: number;
  diceValue: number;
  rawTarget: number;
  /** Petak pendaratan sebelum naik tangga / turun ular (sudah termasuk pantulan >100) */
  landingSquare: number;
  bounced: boolean;
  /** Urutan petak langkah-demi-langkah untuk animasi melompat (termasuk pantulan balik) */
  pathSteps: number[];
  portal: SnakesBoardPortal | null;
  /** Petak akhir setelah efek tangga atau ular diterapkan */
  finalSquare: number;
}

/**
 * Simulasi deterministik 1 lemparan dadu Ular Tangga (dipakai Server Engine, CPU AI, dan Client preview).
 * Aturan:
 * - Bergerak maju dari `fromSquare` sebanyak `diceValue` (1..6).
 * - Jika melebihi 100, pion melangkah sampai 100 lalu memantul mundur sejumlah sisa langkah.
 * - Setelah mendarat di `landingSquare`, cek apakah ada kaki Tangga atau kepala Ular.
 */
export function simulateSnakesRoll(fromSquare: number, diceValue: number): SnakesRollSimulation {
  const start = Math.max(SNAKES_START_SQUARE, Math.min(SNAKES_MAX_SQUARE, Math.floor(fromSquare)));
  const roll = Math.max(1, Math.min(6, Math.floor(diceValue)));
  const rawTarget = start + roll;

  const pathSteps: number[] = [];
  let bounced = false;
  let landingSquare = rawTarget;

  if (rawTarget <= SNAKES_MAX_SQUARE) {
    for (let sq = start + 1; sq <= rawTarget; sq += 1) {
      pathSteps.push(sq);
    }
  } else {
    bounced = true;
    const overflow = rawTarget - SNAKES_MAX_SQUARE;
    for (let sq = start + 1; sq <= SNAKES_MAX_SQUARE; sq += 1) {
      pathSteps.push(sq);
    }
    for (let step = 1; step <= overflow; step += 1) {
      pathSteps.push(SNAKES_MAX_SQUARE - step);
    }
    landingSquare = SNAKES_MAX_SQUARE - overflow;
  }

  const portal = getSnakesPortalAt(landingSquare);
  const finalSquare = portal ? portal.to : landingSquare;

  return {
    fromSquare: start,
    diceValue: roll,
    rawTarget,
    landingSquare,
    bounced,
    pathSteps,
    portal,
    finalSquare,
  };
}

export const SNAKES_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Santai: memakai Kartu Reroll secara acak tanpa mempedulikan posisi ular atau tangga.',
  medium: 'Seimbang: memakai Kartu Reroll hanya saat mendarat tepat di kepala ular besar (turun ≥25 petak).',
  hard: 'Taktis (EV): menghitung Expected Value (EV) lemparan ulang 1–6 — menghindari semua ular & mengejar tangga dekat.',
  unbeatable:
    'Optimal (Markov EV + Posisi Lawan): menyimpan Kartu Reroll untuk zona kritis 70–99 & mencegah lawan menyalip ke 100.',
};
