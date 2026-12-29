import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';

export const LUDO_GAME_ID = 'ludo-3d' as const;

export const LUDO_TURN_TIME_MS = 15_000;
export const LUDO_PAWNS_PER_PLAYER = 4;
export const LUDO_TRACK_LENGTH = 52;
export const LUDO_HOME_STRETCH_LENGTH = 5;

/**
 * Progress setiap pion:
 * -1      : Di markas (base), butuh angka 6 untuk keluar ke progress 0.
 * 0..50   : Di lintasan luar 52 petak (51 petak yang dilalui sebelum belok ke jalur rumah).
 * 51..55  : Di jalur rumah berwarna (home stretch, 5 petak aman).
 * 56      : Finish di segitiga tengah papan!
 */
export const LUDO_BASE_PROGRESS = -1;
export const LUDO_TRACK_EXIT_PROGRESS = 50;
export const LUDO_HOME_START_PROGRESS = 51;
export const LUDO_FINISH_PROGRESS = 56;

export const LUDO_MAX_CONSECUTIVE_SIXES = 3;

export type LudoColor = 'red' | 'green' | 'yellow' | 'blue';

export const LUDO_SEAT_COLORS: Record<SeatIndex, LudoColor> = {
  0: 'red',
  1: 'green',
  2: 'yellow',
  3: 'blue',
};

export const LUDO_COLOR_LABELS_ID: Record<LudoColor, string> = {
  red: 'Merah',
  green: 'Hijau',
  yellow: 'Kuning',
  blue: 'Biru',
};

export const LUDO_SEAT_LABELS_ID = [
  'Merah',
  'Hijau',
  'Kuning',
  'Biru',
] as const;

export const LUDO_COLOR_HEX: Record<
  LudoColor,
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

/**
 * Indeks start (progress === 0) pada lintasan luar 52 petak (searah jarum jam) untuk tiap kursi.
 * Seat 0 (Merah)  = 0  -> (row 13, col 6)
 * Seat 1 (Hijau)  = 13 -> (row 6, col 1)
 * Seat 2 (Kuning) = 26 -> (row 1, col 8)
 * Seat 3 (Biru)   = 39 -> (row 8, col 13)
 */
export const LUDO_START_TRACK_INDEX: Record<SeatIndex, number> = {
  0: 0,
  1: 13,
  2: 26,
  3: 39,
};

/**
 * 8 Petak Safe Zone (4 petak start warna + 4 petak bintang standar Ludo).
 * Pion yang berdiri di petak ini kebal dari tendangan lawan.
 */
export const LUDO_SAFE_TRACK_INDICES: readonly number[] = [
  0, 8, 13, 21, 26, 34, 39, 47,
] as const;

export const LUDO_STAR_TRACK_INDICES: readonly number[] = [8, 21, 34, 47] as const;

export const LUDO_SAFE_TRACK_SET = new Set<number>(LUDO_SAFE_TRACK_INDICES);

/**
 * Pemetaan koordinat grid 15x15 (row 0..14 utara->selatan, col 0..14 barat->timur)
 * untuk seluruh 52 petak lintasan luar searah jarum jam.
 */
export const LUDO_MAIN_TRACK_COORDS: readonly [number, number][] = [
  // Seat 0 (Merah) lengan bawah sisi kiri naik (idx 0..4)
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  // Lengan kiri sisi bawah ke barat (idx 5..10)
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2], // idx 8: Bintang Safe Zone
  [8, 1],
  [8, 0],
  // Belokan barat (idx 11)
  [7, 0],
  // Lengan kiri sisi atas ke timur (idx 12..17)
  [6, 0],
  [6, 1], // idx 13: Start Hijau (Safe)
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  // Lengan atas sisi kiri naik (idx 18..23)
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6], // idx 21: Bintang Safe Zone
  [1, 6],
  [0, 6],
  // Belokan utara (idx 24)
  [0, 7],
  // Lengan atas sisi kanan turun (idx 25..30)
  [0, 8],
  [1, 8], // idx 26: Start Kuning (Safe)
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  // Lengan kanan sisi atas ke timur (idx 31..36)
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12], // idx 34: Bintang Safe Zone
  [6, 13],
  [6, 14],
  // Belokan timur (idx 37)
  [7, 14],
  // Lengan kanan sisi bawah ke barat (idx 38..43)
  [8, 14],
  [8, 13], // idx 39: Start Biru (Safe)
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  // Lengan bawah sisi kanan turun (idx 44..49)
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8], // idx 47: Bintang Safe Zone
  [13, 8],
  [14, 8],
  // Belokan selatan (idx 50..51)
  [14, 7], // idx 50: Pintu masuk jalur rumah Merah
  [14, 6],
] as const;

/**
 * Jalur rumah (Home Stretch) 5 petak (progress 51..55) untuk setiap warna.
 */
export const LUDO_HOME_STRETCH_COORDS: Record<SeatIndex, readonly [number, number][]> = {
  // Merah (Selatan -> Utara)
  0: [
    [13, 7],
    [12, 7],
    [11, 7],
    [10, 7],
    [9, 7],
  ],
  // Hijau (Barat -> Timur)
  1: [
    [7, 1],
    [7, 2],
    [7, 3],
    [7, 4],
    [7, 5],
  ],
  // Kuning (Utara -> Selatan)
  2: [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
  ],
  // Biru (Timur -> Barat)
  3: [
    [7, 13],
    [7, 12],
    [7, 11],
    [7, 10],
    [7, 9],
  ],
};

/**
 * Posisi 4 slot pion di dalam markas (base) tiap warna dalam koordinat grid (row, col) pecahan.
 */
export const LUDO_BASE_SLOT_COORDS: Record<SeatIndex, readonly [number, number][]> = {
  // Merah: Bottom-Left (rows 9..14, cols 0..5)
  0: [
    [10.65, 1.65],
    [10.65, 3.35],
    [12.35, 1.65],
    [12.35, 3.35],
  ],
  // Hijau: Top-Left (rows 0..5, cols 0..5)
  1: [
    [1.65, 1.65],
    [1.65, 3.35],
    [3.35, 1.65],
    [3.35, 3.35],
  ],
  // Kuning: Top-Right (rows 0..5, cols 9..14)
  2: [
    [1.65, 10.65],
    [1.65, 12.35],
    [3.35, 10.65],
    [3.35, 12.35],
  ],
  // Biru: Bottom-Right (rows 9..14, cols 9..14)
  3: [
    [10.65, 10.65],
    [10.65, 12.35],
    [12.35, 10.65],
    [12.35, 12.35],
  ],
};

/**
 * Posisi 4 slot Finish di segitiga tengah (rows 6..8, cols 6..8) untuk tiap warna.
 */
export const LUDO_FINISH_SLOT_COORDS: Record<SeatIndex, readonly [number, number][]> = {
  // Merah: Segitiga Selatan
  0: [
    [7.85, 6.45],
    [7.85, 6.82],
    [7.85, 7.18],
    [7.85, 7.55],
  ],
  // Hijau: Segitiga Barat
  1: [
    [6.45, 6.15],
    [6.82, 6.15],
    [7.18, 6.15],
    [7.55, 6.15],
  ],
  // Kuning: Segitiga Utara
  2: [
    [6.15, 6.45],
    [6.15, 6.82],
    [6.15, 7.18],
    [6.15, 7.55],
  ],
  // Biru: Segitiga Timur
  3: [
    [6.45, 7.85],
    [6.82, 7.85],
    [7.18, 7.85],
    [7.55, 7.85],
  ],
};

export const LUDO_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Santai — melempar dadu & memilih pion legal secara acak.',
  medium: 'Seimbang — memprioritaskan keluar markas saat dapat 6, lalu memajukan pion terdepan.',
  hard: 'Taktis — mengevaluasi prioritas Finish > Tendang Lawan > Safe Zone > Keluar Markas > Hindari Kejaran.',
  unbeatable:
    'Master — heuristik penuh dengan simulasi probabilitas ancaman dadu 1–6 seluruh lawan, optimasi Safe Zone, blokir pion lawan terdepan, & efisiensi Finish.',
};

/**
 * Konversi (seatIndex, progress 0..50) ke indeks lintasan global 0..51.
 * Mengembalikan null jika pion di markas (-1), jalur rumah (51..55), atau Finish (56).
 */
export function ludoProgressToTrackIndex(seatIndex: SeatIndex, progress: number): number | null {
  if (progress < 0 || progress > LUDO_TRACK_EXIT_PROGRESS) return null;
  return (LUDO_START_TRACK_INDEX[seatIndex] + progress) % LUDO_TRACK_LENGTH;
}

export function isLudoSafeTrackIndex(trackIndex: number | null): boolean {
  return trackIndex !== null && LUDO_SAFE_TRACK_SET.has(trackIndex);
}

/**
 * Mengembalikan koordinat grid 15x15 [row, col] untuk sebuah pion pada status progress tertentu.
 */
export function getLudoPawnGridCoord(
  seatIndex: SeatIndex,
  pawnIndex: number,
  progress: number
): [number, number] {
  const safeIdx = Math.max(0, Math.min(LUDO_PAWNS_PER_PLAYER - 1, pawnIndex));
  if (progress < 0) {
    return LUDO_BASE_SLOT_COORDS[seatIndex][safeIdx];
  }
  if (progress <= LUDO_TRACK_EXIT_PROGRESS) {
    const trackIdx = (LUDO_START_TRACK_INDEX[seatIndex] + progress) % LUDO_TRACK_LENGTH;
    return LUDO_MAIN_TRACK_COORDS[trackIdx];
  }
  if (progress < LUDO_FINISH_PROGRESS) {
    const homeIdx = progress - LUDO_HOME_START_PROGRESS;
    return LUDO_HOME_STRETCH_COORDS[seatIndex][homeIdx];
  }
  return LUDO_FINISH_SLOT_COORDS[seatIndex][safeIdx];
}

/**
 * Jarak langkah searah jarum jam dari trackIndex A ke trackIndex B (1..52).
 */
export function ludoTrackForwardDistance(fromTrack: number, toTrack: number): number {
  const diff = (toTrack - fromTrack + LUDO_TRACK_LENGTH) % LUDO_TRACK_LENGTH;
  return diff === 0 ? LUDO_TRACK_LENGTH : diff;
}
