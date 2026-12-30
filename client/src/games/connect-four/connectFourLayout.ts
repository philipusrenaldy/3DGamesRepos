import { CONNECT_FOUR_COLS, CONNECT_FOUR_ROWS } from '@3dgames/shared';
import type { SeatIndex } from '@3dgames/shared';

/**
 * Hierarki ketinggian Y tegas (setiap lapisan terpisah >= 0.02 m — 100% bebas Z-fighting!)
 */
export const C4_TABLE_Y = 0.82;
export const C4_MAT_OFFSET_Y = 0.024; // >= 0.02 m di atas permukaan meja
export const C4_MAT_TOP_Y = C4_TABLE_Y + C4_MAT_OFFSET_Y; // 0.844

export const C4_BASE_HEIGHT = 0.042;
export const C4_BASE_TOP_Y = C4_MAT_TOP_Y + C4_BASE_HEIGHT; // 0.886

export const C4_CELL_SPACING = 0.145;
export const C4_HOLE_RADIUS = 0.056;
export const C4_COIN_RADIUS = 0.0545;
export const C4_COIN_THICKNESS = 0.026;

/** Pusat baris terbawah (row 0) dan baris teratas (row 5) */
export const C4_GRID_BOTTOM_Y = C4_BASE_TOP_Y + 0.092; // 0.978
export const C4_GRID_TOP_Y = C4_GRID_BOTTOM_Y + (CONNECT_FOUR_ROWS - 1) * C4_CELL_SPACING; // 1.703
export const C4_GRID_CENTER_Y = (C4_GRID_BOTTOM_Y + C4_GRID_TOP_Y) / 2; // 1.3405

export const C4_FRAME_TOP_Y = C4_GRID_TOP_Y + 0.094; // 1.797
export const C4_FRAME_HEIGHT = C4_FRAME_TOP_Y - C4_BASE_TOP_Y; // 0.911
export const C4_FRAME_WIDTH = CONNECT_FOUR_COLS * C4_CELL_SPACING + 0.13; // 1.145

/** Ketinggian koin ghost preview mengambang di atas kolom & titik awal jatuh gravitasi */
export const C4_GHOST_COIN_Y = C4_FRAME_TOP_Y + 0.115; // 1.912
export const C4_DROP_START_Y = C4_GHOST_COIN_Y + 0.018; // 1.930

/** Tebal celah kanal koin di dalam bingkai vertikal */
export const C4_CHANNEL_HALF_Z = 0.017;
export const C4_PLATE_THICKNESS = 0.016;

/** Ukuran meja kayu mewah Connect Four (2 pemain) */
export const C4_TABLE_WIDTH = 2.24;
export const C4_TABLE_DEPTH = 1.62;
export const C4_CHAIR_Z = 1.68;

/** Arah rotasi kursi 2 pemain: Seat 0 Merah (+Z), Seat 1 Kuning (-Z) */
export const C4_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI,
  2: Math.PI,
  3: 0,
};

/** Posisi baki koin cadangan di samping meja (untuk Drag-and-Drop 3D ke kolom papan) */
export const C4_SPARE_TRAY_POS: Record<0 | 1, [number, number, number]> = {
  0: [0.84, C4_TABLE_Y, 0.42],
  1: [-0.84, C4_TABLE_Y, -0.42],
};

/** Konversi kolom (0..6) -> koordinat lokal X papan */
export function c4ColToLocalX(col: number): number {
  return (col - (CONNECT_FOUR_COLS - 1) / 2) * C4_CELL_SPACING;
}

/** Konversi baris (0=bawah..5=atas) -> koordinat lokal Y papan */
export function c4RowToLocalY(row: number): number {
  return C4_GRID_BOTTOM_Y + row * C4_CELL_SPACING;
}

/** Konversi koordinat lokal X di bidang papan -> indeks kolom (0..6) atau null jika di luar */
export function localXToC4Col(localX: number): number | null {
  const halfSpan = (CONNECT_FOUR_COLS * C4_CELL_SPACING) / 2;
  if (localX < -halfSpan - 0.06 || localX > halfSpan + 0.06) {
    return null;
  }
  const raw = Math.floor(localX / C4_CELL_SPACING + CONNECT_FOUR_COLS / 2);
  if (raw < 0) return 0;
  if (raw >= CONNECT_FOUR_COLS) return CONNECT_FOUR_COLS - 1;
  return raw;
}
