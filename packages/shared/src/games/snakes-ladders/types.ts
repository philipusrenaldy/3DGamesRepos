import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type {
  SNAKES_LADDERS_GAME_ID,
  SnakesBoardPortal,
  SnakesColor,
} from './constants';

export type SnakesTurnSubPhase = 'await_roll' | 'await_reroll_decision';

export interface SnakesPendingRoll {
  seatIndex: SeatIndex;
  diceValue: number;
  fromSquare: number;
  landingSquare: number;
  finalSquare: number;
  bounced: boolean;
  portal: SnakesBoardPortal | null;
  wouldGrantBonus: boolean;
  /** True jika ada tangga dalam jangkauan 1..6 dari fromSquare namun lemparan ini melewatinya */
  missedNearbyLadder: boolean;
}

export interface SnakesMoveRecord {
  seq: number;
  seatIndex: SeatIndex;
  diceValue: number;
  wasRerolled: boolean;
  rerolledFromDice?: number;
  fromSquare: number;
  landingSquare: number;
  finalSquare: number;
  bounced: boolean;
  /** Urutan petak langkah demi langkah (termasuk pantulan balik jika > 100) */
  pathSteps: number[];
  /** Portal tangga/ular yang dipicu setelah mendarat, bila ada */
  portal: SnakesBoardPortal | null;
  grantedBonusTurn: boolean;
  wonRound: boolean;
  timestamp: number;
}

export interface SnakesSeatView {
  seatIndex: SeatIndex;
  color: SnakesColor;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  /** True jika kursi ini ikut bermain pada ronde berjalan (2–4 pemain) */
  isActive: boolean;
  score: number;
  wins: number;
  /** Posisi petak saat ini: 0 = Start (sebelum petak 1), 1..100 = petak papan */
  position: number;
  /** Sisa Kartu Reroll (maks 2 per pertandingan) */
  rerollCards: number;
  laddersClimbed: number;
  snakesHit: number;
  rerollsUsed: number;
  lastActionText: string | null;
}

export interface SnakesRoundSummary {
  roundNumber: number;
  winnerSeat: SeatIndex;
  winnerName: string;
  winnerColor: SnakesColor;
  totalTurns: number;
  rankings: Array<{
    seatIndex: SeatIndex;
    nickname: string;
    color: SnakesColor;
    position: number;
    laddersClimbed: number;
    snakesHit: number;
    rerollsUsed: number;
    isWinner: boolean;
  }>;
}

export type SnakesAction =
  | { type: 'roll' }
  | { type: 'confirm_move' }
  | { type: 'reroll' };

export interface SnakesClientState {
  gameId: typeof SNAKES_LADDERS_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  activeSeats: SeatIndex[];
  currentTurn: SeatIndex;
  subPhase: SnakesTurnSubPhase;
  diceValue: number | null;
  /** Bertambah setiap lemparan/reroll dadu terjadi -> pemicu animasi dadu 3D */
  diceRollSeq: number;
  lastRollSeat: SeatIndex | null;
  /** Jumlah bonus lempar angka 6 yang sudah dipakai pada giliran ini (maks 2) */
  bonusRollsUsed: number;
  /** True jika pemain baru saja melempar dadu dan masih boleh memilih Jalan / Pakai Reroll */
  pendingRoll: SnakesPendingRoll | null;
  lastMove: SnakesMoveRecord | null;
  lastEventText: string | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
  seats: Record<SeatIndex, SnakesSeatView>;
  roundSummary: SnakesRoundSummary | null;
}
