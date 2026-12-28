import type {
  CapsaEvaluatedCombo,
  PlayingCard,
  SeatIndex,
} from '@3dgames/shared';

export interface CapsaBotContext {
  seatIndex: SeatIndex;
  hand: PlayingCard[];
  currentCombo: CapsaEvaluatedCombo | null;
  lastPlayedSeat: SeatIndex | null;
  isFirstMoveOfRound: boolean;
  isFreeTurn: boolean;
  /** Seluruh kartu yang sudah keluar di meja pada ronde ini (untuk card counting) */
  playedCards: PlayingCard[];
  /** Jumlah sisa kartu setiap kursi (0..3) */
  seatCardCounts: [number, number, number, number];
}

export type CapsaBotDecision =
  | { type: 'play'; cards: PlayingCard[] }
  | { type: 'pass' };
