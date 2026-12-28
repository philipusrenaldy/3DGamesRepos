import type { CpuDifficulty } from '../../core/bot';

export const BLACKJACK_GAME_ID = 'blackjack-3d' as const;

export const BLACKJACK_DECK_COUNT = 6;
export const BLACKJACK_SHOE_SIZE = BLACKJACK_DECK_COUNT * 52; // 312 kartu
export const BLACKJACK_CUT_CARD_REMAINING = 78; // ~75% penetrasi (234 kartu terpakai)

export const BLACKJACK_INITIAL_CHIPS = 1000;
export const BLACKJACK_MIN_BET = 10;
export const BLACKJACK_MAX_BET = 500;
export const BLACKJACK_MAX_HANDS_PER_SEAT = 2;

export const BLACKJACK_BETTING_TIME_MS = 25_000;
export const BLACKJACK_TURN_TIME_MS = 25_000;

/** Denominasi chip kasino (semua genap agar pembayaran Blackjack 3:2 selalu bulat sempurna) */
export const BLACKJACK_CHIP_DENOMINATIONS = [10, 20, 50, 100, 500] as const;
export type BlackjackChipDenomination = (typeof BLACKJACK_CHIP_DENOMINATIONS)[number];

export const CARD_SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type CardSuit = (typeof CARD_SUITS)[number];

export const CARD_RANKS = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;
export type CardRank = (typeof CARD_RANKS)[number];

export const CARD_SUIT_SYMBOLS: Record<CardSuit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const BLACKJACK_SEAT_LABELS_ID = [
  'Kursi 1',
  'Kursi 2',
  'Kursi 3',
  'Kursi 4',
] as const;

export const BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Keputusan Hit/Stand acak tanpa strategi, taruhan tetap — santai untuk latihan.',
  medium: 'Aturan kasual (Hit di bawah 16, Stand di 17+, jarang Double/Split).',
  hard: 'Mengikuti penuh Blackjack Basic Strategy Chart (hard, soft totals, & pair splitting).',
  unbeatable:
    'Basic Strategy + Hi-Lo Card Counting (bet spread & deviasi strategi berdasarkan True Count shoe).',
};

export function getCardBlackjackValue(rank: CardRank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J') return 10;
  return Number(rank);
}

export function getHiLoValue(rank: CardRank): -1 | 0 | 1 {
  if (rank === '2' || rank === '3' || rank === '4' || rank === '5' || rank === '6') {
    return 1;
  }
  if (rank === '7' || rank === '8' || rank === '9') {
    return 0;
  }
  return -1; // 10, J, Q, K, A
}
