import type { SeatIndex } from '@3dgames/shared';

/** Hierarki ketinggian Y tegas — 0 Z-fighting! */
export const OTHELLO_TABLE_Y = 0.85;
export const OTHELLO_FRAME_HEIGHT = 0.044;
export const OTHELLO_FRAME_TOP_Y = OTHELLO_TABLE_Y + OTHELLO_FRAME_HEIGHT; // 0.894
export const OTHELLO_BOARD_THICKNESS = 0.02;
export const OTHELLO_BOARD_TOP_Y = OTHELLO_FRAME_TOP_Y + OTHELLO_BOARD_THICKNESS; // 0.914
export const OTHELLO_GRID_Y = OTHELLO_BOARD_TOP_Y + 0.004; // 0.918
export const OTHELLO_HIGHLIGHT_Y = OTHELLO_BOARD_TOP_Y + 0.009; // 0.923
export const OTHELLO_DISC_HEIGHT = 0.042;
export const OTHELLO_DISC_RADIUS = 0.096;
export const OTHELLO_DISC_REST_Y = OTHELLO_BOARD_TOP_Y + OTHELLO_DISC_HEIGHT / 2 + 0.003; // 0.938

export const OTHELLO_CELL_SIZE = 0.244;
export const OTHELLO_BOARD_PLAY_SIZE = OTHELLO_CELL_SIZE * 8; // 1.952
export const OTHELLO_BOARD_FRAME_SIZE = 2.26;
export const OTHELLO_TABLE_TOP_SIZE = 2.86;

/** Arah rotasi kursi 2 pemain Othello: Seat 0 Hitam (+Z), Seat 1 Putih (-Z) */
export const OTHELLO_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI,
  2: Math.PI,
  3: 0,
};

/** Posisi baki keping cadangan di pinggir meja kayu untuk masing-masing pemain (drag-to-board) */
export const OTHELLO_SPARE_TRAY_POS: Record<0 | 1, [number, number, number]> = {
  0: [1.26, OTHELLO_TABLE_Y, 0.42],
  1: [-1.26, OTHELLO_TABLE_Y, -0.42],
};

/** Konversi (row 0..7, col 0..7) -> koordinat lokal meja (X, Z) */
export function othelloCellToLocalXZ(row: number, col: number): [number, number] {
  const x = (col - 3.5) * OTHELLO_CELL_SIZE;
  const z = (row - 3.5) * OTHELLO_CELL_SIZE;
  return [x, z];
}

/** Konversi koordinat lokal meja (X, Z) -> { row, col, index } atau null bila di luar papan */
export function localXZToOthelloCell(
  localX: number,
  localZ: number
): { row: number; col: number; index: number } | null {
  const col = Math.floor(localX / OTHELLO_CELL_SIZE + 4);
  const row = Math.floor(localZ / OTHELLO_CELL_SIZE + 4);
  if (row < 0 || row > 7 || col < 0 || col > 7) return null;
  return { row, col, index: row * 8 + col };
}
