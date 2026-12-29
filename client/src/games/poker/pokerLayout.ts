import type { SeatIndex } from '@3dgames/shared';

/** Dimensi vertikal tegas (anti Z-fighting) untuk Meja Poker Oval 3D (bed 0.860m, racetrack 0.876m) */
export const POKER_TABLE_Y = 0.86;
export const POKER_FELT_Y = 0.862;
export const POKER_MARKINGS_Y = 0.864;
export const POKER_CHIP_Y = 0.866;
export const POKER_DROP_ZONE_Y = 0.867;
export const POKER_DEALER_BTN_Y = 0.868;
export const POKER_CARD_Y = 0.87;

/** Semi-sumbu oval meja Poker 3D (melebar di X, kompak di Z) */
export const POKER_OUTER_RX = 2.02;
export const POKER_OUTER_RZ = 1.28;
export const POKER_FELT_RX = 1.72;
export const POKER_FELT_RZ = 0.98;

/** Semi-sumbu posisi kursi 4 pemain mengelilingi oval */
export const POKER_CHAIR_RX = 2.42;
export const POKER_CHAIR_RZ = 1.72;

/**
 * Sudut kursi 4 pemain mengelilingi meja oval (counter-clockwise dari +Z):
 * 0: Selatan (+Z), 1: Timur (+X), 2: Utara (-Z), 3: Barat (-X)
 */
export const POKER_SEAT_ANGLES: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

/** Posisi [x, z] pada elips berjari-jari (rx, rz) untuk kursi tertentu */
export function pokerEllipsePoint(
  seatIndex: SeatIndex,
  rx: number,
  rz: number
): [number, number] {
  const angle = POKER_SEAT_ANGLES[seatIndex];
  return [Math.sin(angle) * rx, Math.cos(angle) * rz];
}

export function getPokerSeatChairXZ(seatIndex: SeatIndex): [number, number] {
  return pokerEllipsePoint(seatIndex, POKER_CHAIR_RX, POKER_CHAIR_RZ);
}

/** Posisi 5 slot Community Cards di tengah meja (Flop 3, Turn 1, River 1) */
export const POKER_COMMUNITY_SLOT_XS = [-0.56, -0.28, 0, 0.28, 0.56] as const;
export const POKER_COMMUNITY_Z = -0.14;

/** Posisi area Pot utama & drop-zone chip di tengah meja */
export const POKER_POT_POS: [number, number, number] = [0, POKER_CHIP_Y, 0.22];
export const POKER_DROP_ZONE_RADIUS = 0.44;
