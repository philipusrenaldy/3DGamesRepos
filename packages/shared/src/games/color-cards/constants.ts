import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type { CardColor, CardValue } from './types';

export const COLOR_CARDS_GAME_ID = 'color-cards';
export const COLOR_CARDS_MAX_SEATS = 4;
export const COLOR_CARDS_MIN_PLAYERS = 2;
export const COLOR_CARDS_INITIAL_HAND_SIZE = 7;
export const COLOR_CARDS_DECK_SIZE = 108;
export const COLOR_CARDS_TURN_TIME_MS = 22_000;
export const COLOR_CARDS_UNO_WINDOW_MS = 3_000;

export const COLOR_CARD_COLORS: readonly CardColor[] = ['red', 'blue', 'green', 'yellow'] as const;

export const COLOR_CARD_NUMBERS: readonly CardValue[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const;

export const COLOR_CARD_ACTION_VALUES: readonly CardValue[] = ['skip', 'reverse', 'draw2'] as const;

export const COLOR_CARD_COLOR_LABELS_ID: Record<CardColor, string> = {
  red: 'Merah',
  blue: 'Biru',
  green: 'Hijau',
  yellow: 'Kuning',
};

export const COLOR_CARD_COLOR_HEX: Record<CardColor | 'wild', string> = {
  red: '#E53935',
  blue: '#1E88E5',
  green: '#2E9E47',
  yellow: '#F4B400',
  wild: '#1B1F2A',
};

export const COLOR_CARD_GLOW_HEX: Record<CardColor, string> = {
  red: '#FF5252',
  blue: '#38BDF8',
  green: '#4ADE80',
  yellow: '#FACC15',
};

export const COLOR_CARDS_SEAT_LABELS_ID: Record<SeatIndex, string> = {
  0: 'Kursi 1',
  1: 'Kursi 2',
  2: 'Kursi 3',
  3: 'Kursi 4',
};

export const COLOR_CARDS_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Santai: memainkan kartu sah pertama, memilih warna Wild acak, dan sesekali lupa menekan "UNO!".',
  medium:
    'Seimbang: menyimpan Wild/+4 untuk saat terdesak dan selalu memilih warna terbanyak di tangan.',
  hard: 'Taktis: menjaga warna dominan, menargetkan Skip/+2/+4 saat lawan sisa 1–2 kartu, dan cepat menekan "Tangkap!".',
  unbeatable:
    'Master: melacak kartu terbuang & memperkirakan warna kosong lawan yang hampir menang untuk memblokir dengan Reverse/Wild!',
};
