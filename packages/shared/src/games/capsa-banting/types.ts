import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type { PlayingCard } from '../blackjack/types';
import type { CAPSA_BANTING_GAME_ID } from './constants';

export type CapsaComboType =
  | 'single'
  | 'pair'
  | 'tris'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_of_a_kind'
  | 'straight_flush';

export interface CapsaEvaluatedCombo {
  type: CapsaComboType;
  cardCount: 1 | 2 | 3 | 5;
  /** Hierarki 5-kartu: 1=Straight, 2=Flush, 3=Full House, 4=Four of a Kind+1, 5=Straight Flush (0 untuk 1/2/3 kartu) */
  fiveCardTier: number;
  /** Skor pembanding utama dalam tipe/tier yang sama */
  primaryRank: number;
  /** Tie-breaker numerik deterministik (termasuk bunga ♦<♣<♥<♠ dan rank sekunder) */
  tieBreaker: number;
  /** True untuk Four of a Kind (+1) dan Straight Flush yang bisa memotong Single 2 */
  isBomb: boolean;
  /** Label ramah pengguna dalam Bahasa Indonesia */
  label: string;
  cards: PlayingCard[];
}

export interface CapsaTablePlay {
  playId: number;
  seatIndex: SeatIndex;
  cards: PlayingCard[];
  combo: CapsaEvaluatedCombo;
  wasBombCut: boolean;
  timestamp: number;
}

export interface CapsaRoundPenaltyRow {
  seatIndex: SeatIndex;
  nickname: string;
  isWinner: boolean;
  remainingCards: PlayingCard[];
  remainingCount: number;
  heldTwo: boolean;
  multiplier: 1 | 2;
  penaltyReasons: string[];
  roundDelta: number;
  totalScore: number;
}

export interface CapsaRoundSummary {
  roundNumber: number;
  winnerSeat: SeatIndex;
  winnerNickname: string;
  winningCombo: CapsaEvaluatedCombo;
  rows: CapsaRoundPenaltyRow[];
}

export interface CapsaSeatView {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  score: number;
  roundsWon: number;
  handCount: number;
  /** Hanya terisi untuk viewerSeat sendiri saat bermain, atau seluruh kursi saat round_end */
  hand: PlayingCard[];
  hasPassed: boolean;
  hasControl: boolean;
  lastActionText: string | null;
}

export interface CapsaClientState {
  gameId: typeof CAPSA_BANTING_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  seats: CapsaSeatView[];
  currentTurn: SeatIndex;
  /** Kursi terakhir yang membanting kartu di putaran aktif */
  lastPlayedSeat: SeatIndex | null;
  /** True bila giliran pembuka ronde (pemegang 3♦ wajib menyertakan 3♦) */
  isFirstMoveOfRound: boolean;
  /** True bila pemain giliran aktif bebas membuka kombinasi apa saja (control) */
  isFreeTurn: boolean;
  /** Bantingan terakhir yang sedang aktif di tengah meja */
  currentPlay: CapsaTablePlay | null;
  /** Riwayat beberapa bantingan terakhir di meja (untuk tumpukan visual 3D) */
  tableHistory: CapsaTablePlay[];
  /** Seluruh kartu yang sudah keluar di ronde ini (publik, terlihat di meja) */
  playedCount: number;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
  lastEventText: string | null;
  roundSummary: CapsaRoundSummary | null;
  viewerSeat: SeatIndex | null;
}

export type CapsaAction =
  | { type: 'play'; cardIds: string[] }
  | { type: 'pass' };
