import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';
import { ConnectFourColor } from './types';

export const CONNECT_FOUR_GAME_ID = 'connect_four';
export const CONNECT_FOUR_COLS = 7;
export const CONNECT_FOUR_ROWS = 6;
export const CONNECT_FOUR_CELL_COUNT = CONNECT_FOUR_COLS * CONNECT_FOUR_ROWS; // 42
export const CONNECT_FOUR_WIN_LENGTH = 4;

/** Timer giliran 20 detik per langkah */
export const CONNECT_FOUR_TURN_TIME_MS = 20_000;

/** Label kolom 1-7 pada bingkai papan */
export const CONNECT_FOUR_COL_LABELS = ['1', '2', '3', '4', '5', '6', '7'] as const;

/** Kursi 0 = Merah Metalik (jalan pertama), Kursi 1 = Kuning Emas */
export const CONNECT_FOUR_SEAT_COLOR: Record<0 | 1, ConnectFourColor> = {
  0: 'R',
  1: 'Y',
};

export const CONNECT_FOUR_COLOR_SEAT: Record<ConnectFourColor, 0 | 1> = {
  R: 0,
  Y: 1,
};

export const CONNECT_FOUR_COLOR_LABELS_ID: Record<ConnectFourColor, string> = {
  R: 'Merah',
  Y: 'Kuning',
};

export const CONNECT_FOUR_SEAT_LABELS_ID: Record<SeatIndex, string> = {
  0: '🔴 Merah (Jalan Pertama)',
  1: '🟡 Kuning Emas',
  2: 'Penonton',
  3: 'Penonton',
};

export const CONNECT_FOUR_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Memilih kolom valid secara acak dan sesekali memblokir ancaman 3-berderet. Cocok untuk pemula.',
  medium:
    'Minimax depth 2 — selalu mengambil kemenangan langsung dan sigap memblokir ancaman 3-berderet lawan.',
  hard: 'Minimax + Alpha-Beta Pruning depth 5 dengan heuristik kontrol kolom tengah dan deteksi jebakan ganda.',
  unbeatable:
    'Minimax + Alpha-Beta Pruning depth 8 (move ordering kolom tengah-ke-luar + transposition cache cepat < 150ms).',
};

export function connectFourCoordsToIndex(row: number, col: number): number {
  return row * CONNECT_FOUR_COLS + col;
}

export function connectFourIndexToCoords(index: number): { row: number; col: number } {
  return {
    row: Math.floor(index / CONNECT_FOUR_COLS),
    col: index % CONNECT_FOUR_COLS,
  };
}

export function connectFourOpponent(color: ConnectFourColor): ConnectFourColor {
  return color === 'R' ? 'Y' : 'R';
}
