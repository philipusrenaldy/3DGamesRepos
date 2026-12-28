import type { CpuDifficulty } from '../../core/bot';
import type { CardRank, CardSuit } from '../blackjack/constants';

export const CAPSA_BANTING_GAME_ID = 'capsa-banting-3d' as const;

export const CAPSA_HAND_SIZE = 13;
export const CAPSA_TURN_TIME_MS = 30_000;

/**
 * Urutan kekuatan angka Capsa Banting (Big Two):
 * 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2
 */
export const CAPSA_RANK_ORDER: readonly CardRank[] = [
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
  'A',
  '2',
] as const;

export const CAPSA_RANK_VALUE: Record<CardRank, number> = {
  '3': 0,
  '4': 1,
  '5': 2,
  '6': 3,
  '7': 4,
  '8': 5,
  '9': 6,
  '10': 7,
  J: 8,
  Q: 9,
  K: 10,
  A: 11,
  '2': 12,
};

/**
 * Urutan kekuatan bunga (tie-breaker) Capsa Banting:
 * Wajik (♦) < Keriting (♣) < Hati (♥) < Sekop (♠)
 */
export const CAPSA_SUIT_ORDER: readonly CardSuit[] = [
  'diamonds',
  'clubs',
  'hearts',
  'spades',
] as const;

export const CAPSA_SUIT_VALUE: Record<CardSuit, number> = {
  diamonds: 0,
  clubs: 1,
  hearts: 2,
  spades: 3,
};

export const CAPSA_SUIT_LABELS_ID: Record<CardSuit, string> = {
  diamonds: 'Wajik',
  clubs: 'Keriting',
  hearts: 'Hati',
  spades: 'Sekop',
};

export const CAPSA_SEAT_LABELS_ID = [
  'Kursi 1',
  'Kursi 2',
  'Kursi 3',
  'Kursi 4',
] as const;

export const CAPSA_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Santai — membanting kombinasi sah pertama yang ketemu, boros kartu 2, dan kadang Pass acak.',
  medium: 'Seimbang — membuang kartu kecil dulu serta menyimpan angka 2 dan kombinasi 5 kartu untuk fase akhir.',
  hard: 'Taktis — melakukan hand decomposition 13 kartu, menjaga control, dan tidak asal memecah Full House/Straight.',
  unbeatable:
    'Grandmaster — dekomposisi tangan optimal, card counting 52 kartu (boss card), & blokir defensif lawan 1–2 kartu.',
};

/**
 * Nilai kekuatan unik 0..51 untuk setiap kartu remi di Capsa Banting.
 * 3♦ = 0 (terlemah), 2♠ = 51 (terkuat).
 */
export function getCapsaCardStrength(rank: CardRank, suit: CardSuit): number {
  return CAPSA_RANK_VALUE[rank] * 4 + CAPSA_SUIT_VALUE[suit];
}
