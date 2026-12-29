import {
  OTHELLO_BOARD_SIZE,
  OTHELLO_CELL_COUNT,
  OTHELLO_DIRECTIONS,
  othelloIndexToCoords,
  othelloIndexToLabel,
} from '@3dgames/shared';
import type { OthelloCell, OthelloDisc, OthelloLegalMove } from '@3dgames/shared';

/** Representasi papan cepat untuk AI & engine: 0 = kosong, 1 = Hitam ('B'), -1 = Putih ('W') */
export type FastBoard = Int8Array;
export type FastSide = 1 | -1;

export const FAST_EMPTY = 0;
export const FAST_BLACK: FastSide = 1;
export const FAST_WHITE: FastSide = -1;

export function discToFastSide(disc: OthelloDisc): FastSide {
  return disc === 'B' ? FAST_BLACK : FAST_WHITE;
}

export function fastSideToDisc(side: FastSide): OthelloDisc {
  return side === FAST_BLACK ? 'B' : 'W';
}

export function createInitialFastBoard(): FastBoard {
  const board = new Int8Array(OTHELLO_CELL_COUNT);
  // Posisi awal standar Othello (4 keping bersilang di tengah):
  // D4 (3,3) = W, E4 (3,4) = B, D5 (4,3) = B, E5 (4,4) = W
  board[3 * 8 + 3] = FAST_WHITE;
  board[3 * 8 + 4] = FAST_BLACK;
  board[4 * 8 + 3] = FAST_BLACK;
  board[4 * 8 + 4] = FAST_WHITE;
  return board;
}

export function fastBoardToCells(board: FastBoard): OthelloCell[] {
  const cells: OthelloCell[] = new Array(OTHELLO_CELL_COUNT);
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    const v = board[i];
    cells[i] = v === FAST_BLACK ? 'B' : v === FAST_WHITE ? 'W' : null;
  }
  return cells;
}

export function cellsToFastBoard(cells: readonly OthelloCell[]): FastBoard {
  const board = new Int8Array(OTHELLO_CELL_COUNT);
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    const c = cells[i];
    board[i] = c === 'B' ? FAST_BLACK : c === 'W' ? FAST_WHITE : FAST_EMPTY;
  }
  return board;
}

export function countDiscs(board: FastBoard): {
  black: number;
  white: number;
  empty: number;
} {
  let black = 0;
  let white = 0;
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    const v = board[i];
    if (v === FAST_BLACK) black++;
    else if (v === FAST_WHITE) white++;
  }
  return { black, white, empty: OTHELLO_CELL_COUNT - black - white };
}

/**
 * Menghitung seluruh keping lawan yang terjepit di 8 arah saat `side` menaruh keping di `index`.
 * Hasil diurutkan berdasarkan jarak step (1, 2, 3...) dari kotak asal untuk animasi wave-flip 180°.
 */
export function getFlipsWithSteps(
  board: FastBoard,
  index: number,
  side: FastSide
): { flippedIndices: number[]; flippedSteps: number[] } {
  if (index < 0 || index >= OTHELLO_CELL_COUNT || board[index] !== FAST_EMPTY) {
    return { flippedIndices: [], flippedSteps: [] };
  }

  const row = index >> 3;
  const col = index & 7;
  const opp = -side;

  const pairs: Array<{ idx: number; step: number }> = [];

  for (let d = 0; d < OTHELLO_DIRECTIONS.length; d++) {
    const dr = OTHELLO_DIRECTIONS[d][0];
    const dc = OTHELLO_DIRECTIONS[d][1];
    let r = row + dr;
    let c = col + dc;
    let step = 1;
    const line: Array<{ idx: number; step: number }> = [];

    while (r >= 0 && r < OTHELLO_BOARD_SIZE && c >= 0 && c < OTHELLO_BOARD_SIZE) {
      const idx = (r << 3) | c;
      const cell = board[idx];
      if (cell === opp) {
        line.push({ idx, step });
        r += dr;
        c += dc;
        step++;
      } else if (cell === side) {
        if (line.length > 0) {
          for (let k = 0; k < line.length; k++) {
            pairs.push(line[k]);
          }
        }
        break;
      } else {
        break;
      }
    }
  }

  // Urutkan berdasarkan step menaik agar keping berbalik berurutan layaknya gelombang (wave flip)
  pairs.sort((a, b) => a.step - b.step || a.idx - b.idx);

  return {
    flippedIndices: pairs.map((p) => p.idx),
    flippedSteps: pairs.map((p) => p.step),
  };
}

/** Cek cepat apakah sebuah kotak merupakan langkah legal untuk `side` */
export function isLegalMoveFast(board: FastBoard, index: number, side: FastSide): boolean {
  if (board[index] !== FAST_EMPTY) return false;
  const row = index >> 3;
  const col = index & 7;
  const opp = -side;

  for (let d = 0; d < 8; d++) {
    const dr = OTHELLO_DIRECTIONS[d][0];
    const dc = OTHELLO_DIRECTIONS[d][1];
    let r = row + dr;
    let c = col + dc;
    if (r < 0 || r >= 8 || c < 0 || c >= 8) continue;
    if (board[(r << 3) | c] !== opp) continue;

    r += dr;
    c += dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const cell = board[(r << 3) | c];
      if (cell === side) return true;
      if (cell === FAST_EMPTY) break;
      r += dr;
      c += dc;
    }
  }
  return false;
}

/** Daftar cepat indeks langkah legal untuk AI search */
export function getLegalMoveIndicesFast(board: FastBoard, side: FastSide): number[] {
  const moves: number[] = [];
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    if (board[i] === FAST_EMPTY && isLegalMoveFast(board, i, side)) {
      moves.push(i);
    }
  }
  return moves;
}

/** Hitung jumlah langkah legal tanpa alokasi array (untuk evaluasi mobility super cepat) */
export function countLegalMovesFast(board: FastBoard, side: FastSide): number {
  let count = 0;
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    if (board[i] === FAST_EMPTY && isLegalMoveFast(board, i, side)) {
      count++;
    }
  }
  return count;
}

/** Daftar lengkap langkah legal beserta daftar flip (untuk client & validasi engine) */
export function getLegalMovesDetailed(board: FastBoard, side: FastSide): OthelloLegalMove[] {
  const moves: OthelloLegalMove[] = [];
  for (let i = 0; i < OTHELLO_CELL_COUNT; i++) {
    if (board[i] !== FAST_EMPTY) continue;
    const { flippedIndices } = getFlipsWithSteps(board, i, side);
    if (flippedIndices.length > 0) {
      const { row, col } = othelloIndexToCoords(i);
      moves.push({
        index: i,
        row,
        col,
        label: othelloIndexToLabel(i),
        flips: flippedIndices,
        flipCount: flippedIndices.length,
      });
    }
  }
  return moves;
}

/**
 * Menerapkan langkah di papan secara in-place dan mengembalikan daftar indeks yang dibalik
 * (untuk undo cepat di Alpha-Beta search).
 */
export function applyMoveFast(board: FastBoard, index: number, side: FastSide): number[] {
  const row = index >> 3;
  const col = index & 7;
  const opp = -side;
  const flipped: number[] = [];

  board[index] = side;

  for (let d = 0; d < 8; d++) {
    const dr = OTHELLO_DIRECTIONS[d][0];
    const dc = OTHELLO_DIRECTIONS[d][1];
    let r = row + dr;
    let c = col + dc;
    let count = 0;

    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const idx = (r << 3) | c;
      const cell = board[idx];
      if (cell === opp) {
        count++;
        r += dr;
        c += dc;
      } else if (cell === side) {
        if (count > 0) {
          let fr = row + dr;
          let fc = col + dc;
          for (let k = 0; k < count; k++) {
            const fIdx = (fr << 3) | fc;
            board[fIdx] = side;
            flipped.push(fIdx);
            fr += dr;
            fc += dc;
          }
        }
        break;
      } else {
        break;
      }
    }
  }

  return flipped;
}

/** Mengembalikan papan ke kondisi sebelum `applyMoveFast` */
export function undoMoveFast(
  board: FastBoard,
  index: number,
  side: FastSide,
  flipped: readonly number[]
): void {
  const opp = -side;
  board[index] = FAST_EMPTY;
  for (let i = 0; i < flipped.length; i++) {
    board[flipped[i]] = opp;
  }
}
