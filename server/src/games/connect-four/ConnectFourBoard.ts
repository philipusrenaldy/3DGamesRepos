import {
  CONNECT_FOUR_CELL_COUNT,
  CONNECT_FOUR_COLS,
  CONNECT_FOUR_ROWS,
  CONNECT_FOUR_WIN_LENGTH,
  ConnectFourCell,
  ConnectFourColor,
  ConnectFourCoord,
} from '@3dgames/shared';

/** Representasi numerik cepat: 0 = kosong, 1 = Merah ('R'), 2 = Kuning ('Y') */
export type FastSide = 1 | 2;
export type FastCell = 0 | 1 | 2;

/** Urutan kolom tengah-ke-luar untuk Alpha-Beta move ordering optimal */
export const CENTER_OUT_COLS: readonly number[] = [3, 2, 4, 1, 5, 0, 6];

/** 4 sumbu arah cek 4-berderet (dRow, dCol) */
const LINE_AXES: readonly (readonly [number, number])[] = [
  [0, 1],  // Horizontal
  [1, 0],  // Vertikal
  [1, 1],  // Diagonal naik-kanan (/)
  [1, -1], // Diagonal naik-kiri (\)
];

// Deterministic PRNG (Mulberry32) untuk tabel Zobrist 53-bit bebas alokasi string
function createZobristTables(): {
  lo: Uint32Array;
  hi: Uint32Array;
  turnLo: number;
  turnHi: number;
} {
  let seed = 0x5f3759df;
  const nextU32 = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };

  // Index = (cellIndex * 2) + (side - 1) -> 84 entries
  const lo = new Uint32Array(CONNECT_FOUR_CELL_COUNT * 2);
  const hi = new Uint32Array(CONNECT_FOUR_CELL_COUNT * 2);
  for (let i = 0; i < lo.length; i++) {
    lo[i] = nextU32();
    hi[i] = nextU32() & 0x001fffff; // 21 bit + 32 bit = 53-bit JS safe integer!
  }
  return {
    lo,
    hi,
    turnLo: nextU32(),
    turnHi: nextU32() & 0x001fffff,
  };
}

const ZOBRIST = createZobristTables();

export function colorToFastSide(color: ConnectFourColor): FastSide {
  return color === 'R' ? 1 : 2;
}

export function fastSideToColor(side: FastSide): ConnectFourColor {
  return side === 1 ? 'R' : 'Y';
}

export function opponentFastSide(side: FastSide): FastSide {
  return side === 1 ? 2 : 1;
}

/**
 * Papan Connect Four 7×6 berkecepatan tinggi dengan tinggi kolom O(1) dan Zobrist hash inkremental.
 * Indeks sel: row * 7 + col, di mana row = 0 adalah baris terbawah dan row = 5 adalah baris teratas.
 */
export class ConnectFourBoard {
  readonly cells: Uint8Array;
  readonly heights: Uint8Array;
  moveCount: number;
  private hashLo: number;
  private hashHi: number;

  constructor() {
    this.cells = new Uint8Array(CONNECT_FOUR_CELL_COUNT);
    this.heights = new Uint8Array(CONNECT_FOUR_COLS);
    this.moveCount = 0;
    this.hashLo = 0;
    this.hashHi = 0;
  }

  clone(): ConnectFourBoard {
    const copy = new ConnectFourBoard();
    copy.cells.set(this.cells);
    copy.heights.set(this.heights);
    copy.moveCount = this.moveCount;
    copy.hashLo = this.hashLo;
    copy.hashHi = this.hashHi;
    return copy;
  }

  reset(): void {
    this.cells.fill(0);
    this.heights.fill(0);
    this.moveCount = 0;
    this.hashLo = 0;
    this.hashHi = 0;
  }

  /** Kunci hash 53-bit numerik (zero allocation) termasuk giliran sisi aktif */
  getHashKey(sideToMove: FastSide): number {
    const lo = (sideToMove === 2 ? this.hashLo ^ ZOBRIST.turnLo : this.hashLo) >>> 0;
    const hi = (sideToMove === 2 ? this.hashHi ^ ZOBRIST.turnHi : this.hashHi) & 0x001fffff;
    return hi * 4294967296 + lo;
  }

  canDrop(col: number): boolean {
    return (
      col >= 0 &&
      col < CONNECT_FOUR_COLS &&
      this.heights[col] < CONNECT_FOUR_ROWS
    );
  }

  /** Menjatuhkan koin ke kolom `col`; mengembalikan baris pendaratan (0..5) atau -1 jika penuh/tidak valid */
  drop(col: number, side: FastSide): number {
    if (!this.canDrop(col)) return -1;
    const row = this.heights[col];
    const idx = row * CONNECT_FOUR_COLS + col;
    this.cells[idx] = side;
    this.heights[col] = row + 1;
    this.moveCount += 1;

    const zIdx = idx * 2 + (side - 1);
    this.hashLo = (this.hashLo ^ ZOBRIST.lo[zIdx]) >>> 0;
    this.hashHi = (this.hashHi ^ ZOBRIST.hi[zIdx]) & 0x001fffff;
    return row;
  }

  /** Membatalkan koin paling atas di kolom `col` (untuk tree search in-place tanpa alokasi) */
  undo(col: number): void {
    const h = this.heights[col];
    if (h <= 0) return;
    const row = h - 1;
    const idx = row * CONNECT_FOUR_COLS + col;
    const side = this.cells[idx];
    if (side === 1 || side === 2) {
      const zIdx = idx * 2 + (side - 1);
      this.hashLo = (this.hashLo ^ ZOBRIST.lo[zIdx]) >>> 0;
      this.hashHi = (this.hashHi ^ ZOBRIST.hi[zIdx]) & 0x001fffff;
    }
    this.cells[idx] = 0;
    this.heights[col] = row;
    this.moveCount -= 1;
  }

  isFull(): boolean {
    return this.moveCount >= CONNECT_FOUR_CELL_COUNT;
  }

  getValidColumns(): number[] {
    const cols: number[] = [];
    for (let col = 0; col < CONNECT_FOUR_COLS; col++) {
      if (this.heights[col] < CONNECT_FOUR_ROWS) {
        cols.push(col);
      }
    }
    return cols;
  }

  /** Cek cepat O(1) apakah koin yang baru mendarat di (row, col) membentuk >= 4 berderet */
  checkWinAt(row: number, col: number, side: FastSide): boolean {
    const cells = this.cells;
    for (let a = 0; a < LINE_AXES.length; a++) {
      const dr = LINE_AXES[a][0];
      const dc = LINE_AXES[a][1];
      let count = 1;

      let r = row + dr;
      let c = col + dc;
      while (
        r >= 0 &&
        r < CONNECT_FOUR_ROWS &&
        c >= 0 &&
        c < CONNECT_FOUR_COLS &&
        cells[r * CONNECT_FOUR_COLS + c] === side
      ) {
        count += 1;
        r += dr;
        c += dc;
      }

      r = row - dr;
      c = col - dc;
      while (
        r >= 0 &&
        r < CONNECT_FOUR_ROWS &&
        c >= 0 &&
        c < CONNECT_FOUR_COLS &&
        cells[r * CONNECT_FOUR_COLS + c] === side
      ) {
        count += 1;
        r -= dr;
        c -= dc;
      }

      if (count >= CONNECT_FOUR_WIN_LENGTH) {
        return true;
      }
    }
    return false;
  }

  /** Mengembalikan seluruh koordinat sel pembentuk 4+ berderet yang melewati (row, col) */
  getWinningCellsAt(row: number, col: number, side: FastSide): ConnectFourCoord[] {
    const resultMap = new Map<number, ConnectFourCoord>();
    const cells = this.cells;

    for (let a = 0; a < LINE_AXES.length; a++) {
      const dr = LINE_AXES[a][0];
      const dc = LINE_AXES[a][1];
      const line: ConnectFourCoord[] = [
        { row, col, index: row * CONNECT_FOUR_COLS + col },
      ];

      let r = row + dr;
      let c = col + dc;
      while (
        r >= 0 &&
        r < CONNECT_FOUR_ROWS &&
        c >= 0 &&
        c < CONNECT_FOUR_COLS &&
        cells[r * CONNECT_FOUR_COLS + c] === side
      ) {
        line.push({ row: r, col: c, index: r * CONNECT_FOUR_COLS + c });
        r += dr;
        c += dc;
      }

      r = row - dr;
      c = col - dc;
      while (
        r >= 0 &&
        r < CONNECT_FOUR_ROWS &&
        c >= 0 &&
        c < CONNECT_FOUR_COLS &&
        cells[r * CONNECT_FOUR_COLS + c] === side
      ) {
        line.push({ row: r, col: c, index: r * CONNECT_FOUR_COLS + c });
        r -= dr;
        c -= dc;
      }

      if (line.length >= CONNECT_FOUR_WIN_LENGTH) {
        for (const coord of line) {
          resultMap.set(coord.index, coord);
        }
      }
    }

    return Array.from(resultMap.values()).sort((a, b) => a.col - b.col || a.row - b.row);
  }

  /** Cari apakah `col` adalah langkah kemenangan langsung bagi `side` */
  isWinningMove(col: number, side: FastSide): boolean {
    const row = this.drop(col, side);
    if (row < 0) return false;
    const won = this.checkWinAt(row, col, side);
    this.undo(col);
    return won;
  }

  /** Kembalikan semua kolom yang langsung menghasilkan kemenangan 1-langkah untuk `side` */
  findImmediateWinningCols(side: FastSide): number[] {
    const wins: number[] = [];
    for (let i = 0; i < CENTER_OUT_COLS.length; i++) {
      const col = CENTER_OUT_COLS[i];
      if (this.canDrop(col) && this.isWinningMove(col, side)) {
        wins.push(col);
      }
    }
    return wins;
  }

  toClientCells(): ConnectFourCell[] {
    const out: ConnectFourCell[] = new Array(CONNECT_FOUR_CELL_COUNT);
    for (let i = 0; i < CONNECT_FOUR_CELL_COUNT; i++) {
      const v = this.cells[i];
      out[i] = v === 1 ? 'R' : v === 2 ? 'Y' : null;
    }
    return out;
  }

  getColumnHeightsArray(): number[] {
    return Array.from(this.heights);
  }

  countSide(side: FastSide): number {
    let total = 0;
    for (let i = 0; i < CONNECT_FOUR_CELL_COUNT; i++) {
      if (this.cells[i] === side) total += 1;
    }
    return total;
  }

  /** Muat kondisi papan dari array ConnectFourCell[] (untuk unit test & skenario deterministik) */
  static fromClientCells(cells: readonly ConnectFourCell[]): ConnectFourBoard {
    const board = new ConnectFourBoard();
    for (let col = 0; col < CONNECT_FOUR_COLS; col++) {
      for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
        const val = cells[row * CONNECT_FOUR_COLS + col];
        if (val === 'R' || val === 'Y') {
          const side: FastSide = val === 'R' ? 1 : 2;
          const idx = row * CONNECT_FOUR_COLS + col;
          board.cells[idx] = side;
          board.moveCount += 1;
          if (row + 1 > board.heights[col]) {
            board.heights[col] = row + 1;
          }
          const zIdx = idx * 2 + (side - 1);
          board.hashLo = (board.hashLo ^ ZOBRIST.lo[zIdx]) >>> 0;
          board.hashHi = (board.hashHi ^ ZOBRIST.hi[zIdx]) & 0x001fffff;
        }
      }
    }
    return board;
  }
}
