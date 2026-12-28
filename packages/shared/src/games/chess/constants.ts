import type { CpuDifficulty } from '../../core/bot';

export const CHESS_GAME_ID = 'chess-3d' as const;

export const CHESS_INITIAL_TIME_MS = 10 * 60 * 1000; // 10 menit per pemain

export const CHESS_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const CHESS_RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessPromotionPiece = 'q' | 'r' | 'b' | 'n';

export const CHESS_COLOR_LABELS_ID: Record<ChessColor, string> = {
  w: 'Putih',
  b: 'Hitam',
};

export const CHESS_PIECE_NAMES_ID: Record<ChessPieceType, string> = {
  p: 'Pion',
  n: 'Kuda',
  b: 'Gajah',
  r: 'Benteng',
  q: 'Menteri',
  k: 'Raja',
};

export const CHESS_PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const CHESS_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Langkah legal acak dengan kecenderungan blunder ringan — cocok untuk pemula.',
  medium: 'Minimax depth 2 dengan evaluasi nilai material dasar — permainan seimbang.',
  hard: 'Alpha-Beta Pruning depth 4 + Piece-Square Tables + Move Ordering — tajam & taktis.',
  unbeatable:
    'Iterative Deepening (depth 6+ / 1.5d) + Zobrist Transposition Table + Quiescence Search + Opening Book.',
};

export function squareIndexToAlgebraic(index: number): string {
  const file = index & 7;
  const rank = index >> 3;
  return `${CHESS_FILES[file]}${CHESS_RANKS[rank]}`;
}

export function algebraicToSquareIndex(square: string): number {
  if (typeof square !== 'string' || square.length !== 2) return -1;
  const file = square.charCodeAt(0) - 97; // 'a' = 97
  const rank = square.charCodeAt(1) - 49; // '1' = 49
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
  return (rank << 3) | file;
}
