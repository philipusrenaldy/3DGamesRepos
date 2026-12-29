import type { SeatIndex } from '@3dgames/shared';

export const LUDO_TABLE_Y = 0.84;
export const LUDO_TABLE_TOP_SIZE = 2.86;
export const LUDO_BOARD_FRAME_THICKNESS = 0.036;
export const LUDO_BOARD_SURFACE_THICKNESS = 0.022;
/** Permukaan atas papan Ludo tegas di atas rangka meja agar 0 Z-fighting */
export const LUDO_BOARD_TOP_Y =
  LUDO_TABLE_Y + LUDO_BOARD_FRAME_THICKNESS + LUDO_BOARD_SURFACE_THICKNESS; // 0.898

export const LUDO_BOARD_PLAY_SIZE = 2.16; // 15 petak * 0.144
export const LUDO_CELL_SIZE = LUDO_BOARD_PLAY_SIZE / 15; // 0.144
export const LUDO_BOARD_FRAME_SIZE = 2.38;

/**
 * Sudut kursi mengelilingi meja Ludo searah jarum jam (dilihat dari atas):
 * Seat 0 (Merah)  : Selatan (+Z) -> angle 0
 * Seat 1 (Hijau)  : Barat   (-X) -> angle -PI/2
 * Seat 2 (Kuning) : Utara   (-Z) -> angle PI
 * Seat 3 (Biru)   : Timur   (+X) -> angle +PI/2
 */
export const LUDO_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: -Math.PI / 2,
  2: Math.PI,
  3: Math.PI / 2,
};

export const LUDO_CHAIR_RADIUS = 1.98;

/**
 * Konversi koordinat grid 15x15 (row 0..14 Utara->Selatan, col 0..14 Barat->Timur)
 * ke koordinat lokal meja [x, z].
 */
export function ludoGridToLocalXZ(row: number, col: number): [number, number] {
  const x = (col - 7) * LUDO_CELL_SIZE;
  const z = (row - 7) * LUDO_CELL_SIZE;
  return [x, z];
}

/**
 * Konversi koordinat lokal meja [x, z] ke sel grid [row, col] terdekat (untuk drag & drop pion).
 */
export function ludoLocalXZToGrid(localX: number, localZ: number): [number, number] | null {
  const col = Math.round(localX / LUDO_CELL_SIZE + 7);
  const row = Math.round(localZ / LUDO_CELL_SIZE + 7);
  if (row < 0 || row > 14 || col < 0 || col > 14) return null;
  return [row, col];
}
