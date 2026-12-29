import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';
import { OthelloDisc } from './types';

export const OTHELLO_GAME_ID = 'othello';
export const OTHELLO_BOARD_SIZE = 8;
export const OTHELLO_CELL_COUNT = 64;

/** Timer giliran 20 detik per langkah */
export const OTHELLO_TURN_TIME_MS = 20_000;

/** 8 arah pencarian langkah & pembalikan keping (dRow, dCol) */
export const OTHELLO_DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1], // Barat Laut
  [-1, 0],  // Utara
  [-1, 1],  // Timur Laut
  [0, -1],  // Barat
  [0, 1],   // Timur
  [1, -1],  // Barat Daya
  [1, 0],   // Selatan
  [1, 1],   // Timur Daya
] as const;

export const OTHELLO_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
export const OTHELLO_ROWS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

/** Kursi 0 = Hitam (jalan pertama), Kursi 1 = Putih */
export const OTHELLO_SEAT_COLOR: Record<0 | 1, OthelloDisc> = {
  0: 'B',
  1: 'W',
};

export const OTHELLO_COLOR_SEAT: Record<OthelloDisc, 0 | 1> = {
  B: 0,
  W: 1,
};

export const OTHELLO_COLOR_LABELS_ID: Record<OthelloDisc, string> = {
  B: 'Hitam',
  W: 'Putih',
};

export const OTHELLO_SEAT_LABELS_ID: Record<SeatIndex, string> = {
  0: '● Hitam (Jalan Pertama)',
  1: '○ Putih',
  2: 'Penonton',
  3: 'Penonton',
};

export const OTHELLO_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Memilih langkah legal secara acak. Cocok untuk belajar pola jebakan dasar Othello.',
  medium: 'Strategi serakah (greedy) — selalu membalik keping lawan sebanyak mungkin di tiap giliran.',
  hard: 'Alpha-Beta Pruning depth 4 dengan Positional Weight Matrix: agresif merebut 4 sudut dan menghindari X/C-square berbahaya.',
  unbeatable:
    'Iterative Deepening Alpha-Beta depth 6+ (corner control, mobility, stability) + Endgame Exact Solver (≤10 kotak kosong sempurna hingga akhir).',
};

export function othelloCoordsToIndex(row: number, col: number): number {
  return row * OTHELLO_BOARD_SIZE + col;
}

export function othelloIndexToCoords(index: number): { row: number; col: number } {
  return {
    row: Math.floor(index / OTHELLO_BOARD_SIZE),
    col: index % OTHELLO_BOARD_SIZE,
  };
}

export function othelloIndexToLabel(index: number): string {
  const { row, col } = othelloIndexToCoords(index);
  if (row < 0 || row >= 8 || col < 0 || col >= 8) return '--';
  return `${OTHELLO_COLS[col]}${OTHELLO_ROWS[row]}`;
}

export function othelloOpponent(disc: OthelloDisc): OthelloDisc {
  return disc === 'B' ? 'W' : 'B';
}
