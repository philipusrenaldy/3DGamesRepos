import type { CpuDifficulty } from '../../core/bot';

export const POKER_GAME_ID = 'poker-3d' as const;

export const POKER_SMALL_BLIND = 1;
export const POKER_BIG_BLIND = 2;
export const POKER_TURN_TIME_MS = 20_000;
export const POKER_DEFAULT_BOT_CHIPS = 40;

/** Denominasi chip kasino untuk Texas Hold'em Poker dengan wallet default $40 */
export const POKER_CHIP_DENOMINATIONS = [1, 2, 5, 10, 20] as const;
export type PokerChipDenomination = (typeof POKER_CHIP_DENOMINATIONS)[number];

export const POKER_SEAT_LABELS_ID = [
  'Kursi 1',
  'Kursi 2',
  'Kursi 3',
  'Kursi 4',
] as const;

export type PokerHandCategory =
  | 'high_card'
  | 'pair'
  | 'two_pair'
  | 'three_of_a_kind'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_of_a_kind'
  | 'straight_flush'
  | 'royal_flush';

export const POKER_HAND_CATEGORY_RANK: Record<PokerHandCategory, number> = {
  high_card: 0,
  pair: 1,
  two_pair: 2,
  three_of_a_kind: 3,
  straight: 4,
  flush: 5,
  full_house: 6,
  four_of_a_kind: 7,
  straight_flush: 8,
  royal_flush: 9,
};

export const POKER_HAND_CATEGORY_LABELS_ID: Record<PokerHandCategory, string> = {
  high_card: 'High Card',
  pair: 'One Pair',
  two_pair: 'Two Pair',
  three_of_a_kind: 'Three of a Kind',
  straight: 'Straight',
  flush: 'Flush',
  full_house: 'Full House',
  four_of_a_kind: 'Four of a Kind',
  straight_flush: 'Straight Flush',
  royal_flush: 'Royal Flush',
};

export const POKER_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Sering call dengan kartu lemah, jarang menghitung peluang, dan sesekali melakukan bluff acak.',
  medium:
    'Menilai kekuatan kartu awal (tier Chen) & kombinasi di Flop/Turn/River; fold saat taruhan terlalu besar dengan tangan lemah.',
  hard: 'Menghitung estimasi hand equity (Monte Carlo cepat) vs pot odds, melakukan value bet kuat & semi-bluff pada flush/straight draw.',
  unbeatable:
    'Hand equity + pot odds + agresi posisi meja (late position) + balanced bluffing + membaca pola taruhan lawan untuk profit jangka panjang.',
};
