import type { SeatIndex } from '@3dgames/shared';

/**
 * Sudut kursi meja Capsa Banting (searah jarum jam / clockwise dari atas):
 * Kursi 0 (+Z, Bawah) -> Kursi 1 (-X, Kiri) -> Kursi 2 (-Z, Atas) -> Kursi 3 (+X, Kanan)
 */
export const CAPSA_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: -Math.PI / 2,
  2: Math.PI,
  3: Math.PI / 2,
};

export const CAPSA_TABLE_Y = 0.83;
export const CAPSA_DROP_ZONE_RADIUS = 0.86;
