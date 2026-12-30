import type { SeatIndex } from '@3dgames/shared';

/**
 * Sudut kursi meja 3D Kartu Warna (searah jarum jam / clockwise dilihat dari atas):
 * Kursi 0 (+Z, Bawah) -> Kursi 1 (-X, Kiri) -> Kursi 2 (-Z, Atas) -> Kursi 3 (+X, Kanan)
 */
export const CC_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: -Math.PI / 2,
  2: Math.PI,
  3: Math.PI / 2,
};

/**
 * Elevasi Y tegas bertingkat untuk 0% Z-fighting di permukaan meja:
 * - Felt top             : 0.842 (CC_TABLE_Y + 0.012)
 * - Brass trim           : 0.846 (CC_TABLE_Y + 0.016)
 * - Active Color Ring    : 0.852 (CC_TABLE_Y + 0.022)
 * - Direction Arrows     : 0.860 (CC_TABLE_Y + 0.030)
 * - Turn Pointer Chevron : 0.866 (CC_TABLE_Y + 0.036)
 * - Drag Drop Zone       : 0.870 (CC_TABLE_Y + 0.040)
 * - Draw & Discard Piles : 0.876+ (CC_TABLE_Y + 0.046)
 */
export const CC_TABLE_Y = 0.83;
export const CC_FELT_TOP_Y = CC_TABLE_Y + 0.012;
export const CC_TRIM_Y = CC_TABLE_Y + 0.016;
export const CC_COLOR_RING_Y = CC_TABLE_Y + 0.022;
export const CC_ARROW_Y = CC_TABLE_Y + 0.030;
export const CC_POINTER_Y = CC_TABLE_Y + 0.036;
export const CC_DROP_ZONE_Y = CC_TABLE_Y + 0.040;
export const CC_PILE_BASE_Y = CC_TABLE_Y + 0.046;

export const CC_DRAW_PILE_POS: [number, number, number] = [-0.28, CC_PILE_BASE_Y, 0];
export const CC_DISCARD_PILE_POS: [number, number, number] = [0.24, CC_PILE_BASE_Y, 0];
export const CC_DROP_ZONE_RADIUS = 0.72;
