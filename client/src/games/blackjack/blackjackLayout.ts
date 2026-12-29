import type { SeatIndex } from '@3dgames/shared';

export const BJ_TABLE_Y = 0.84;
export const BJ_ARC_CENTER_Z = -0.55;
export const BJ_FELT_RADIUS = 1.66;
export const BJ_RAIL_OUTER_RADIUS = 1.84;

/**
 * Sudut kursi 4 pemain di sepanjang lengkungan meja Blackjack (dari kiri ke kanan menghadap Dealer di -Z).
 * angle = 0 berarti lurus di +Z.
 */
export const BJ_SEAT_ANGLES: Record<SeatIndex, number> = {
  0: -0.78, // ~ -45 deg (kiri)
  1: -0.26, // ~ -15 deg (tengah-kiri)
  2: 0.26,  // ~ +15 deg (tengah-kanan)
  3: 0.78,  // ~ +45 deg (kanan)
};

export const BJ_BET_CIRCLE_RADIUS = 1.32;
export const BJ_CARD_ZONE_RADIUS = 0.94;
export const BJ_CHIP_RACK_RADIUS = 1.56;
export const BJ_CHAIR_RADIUS = 2.22;

export const BJ_SHOE_POS: [number, number, number] = [1.14, BJ_TABLE_Y + 0.08, -0.54];
export const BJ_DISCARD_POS: [number, number, number] = [-1.14, BJ_TABLE_Y + 0.06, -0.54];

export function seatArcPoint(seatIndex: SeatIndex, radius: number): [number, number] {
  const angle = BJ_SEAT_ANGLES[seatIndex];
  const x = Math.sin(angle) * radius;
  const z = BJ_ARC_CENTER_Z + Math.cos(angle) * radius;
  return [x, z];
}
