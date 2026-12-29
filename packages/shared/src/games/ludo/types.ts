import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type { LUDO_GAME_ID, LudoColor } from './constants';

export type LudoTurnSubPhase = 'await_roll' | 'await_move';

export interface LudoPawnState {
  /** ID unik pion, mis. "0-0", "0-1", ..., "3-3" */
  id: string;
  seatIndex: SeatIndex;
  pawnIndex: 0 | 1 | 2 | 3;
  color: LudoColor;
  /** -1 = markas, 0..50 = lintasan luar, 51..55 = jalur rumah, 56 = Finish */
  progress: number;
  /** Indeks 0..51 jika di lintasan luar, selain itu null */
  trackIndex: number | null;
  isSafe: boolean;
  isFinished: boolean;
}

export interface LudoLegalMove {
  pawnIndex: 0 | 1 | 2 | 3;
  fromProgress: number;
  toProgress: number;
  fromTrackIndex: number | null;
  toTrackIndex: number | null;
  isExitBase: boolean;
  isEnteringHome: boolean;
  isFinish: boolean;
  landsOnSafe: boolean;
  /** Daftar pion lawan yang akan ditendang balik ke markas bila pion ini mendarat */
  captures: Array<{ seatIndex: SeatIndex; pawnIndex: 0 | 1 | 2 | 3 }>;
}

export interface LudoCaptureRecord {
  victimSeat: SeatIndex;
  victimPawnIndex: 0 | 1 | 2 | 3;
  fromTrackIndex: number;
}

export interface LudoMoveRecord {
  seq: number;
  seatIndex: SeatIndex;
  pawnIndex: 0 | 1 | 2 | 3;
  diceValue: number;
  fromProgress: number;
  toProgress: number;
  /** Urutan progress petak demi petak untuk animasi hop 3D di client */
  pathProgress: number[];
  captures: LudoCaptureRecord[];
  enteredFinish: boolean;
  grantedBonusTurn: boolean;
  timestamp: number;
}

export interface LudoSeatView {
  seatIndex: SeatIndex;
  color: LudoColor;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  /** True bila kursi ini ikut aktif bermain dalam ronde saat ini (mendukung 2-4 pemain) */
  isActive: boolean;
  score: number;
  wins: number;
  kicksCount: number;
  finishedCount: number;
  pawns: LudoPawnState[];
  lastActionText: string | null;
}

export interface LudoRoundSummary {
  roundNumber: number;
  winnerSeat: SeatIndex;
  winnerName: string;
  winnerColor: LudoColor;
  totalTurns: number;
  rankings: Array<{
    seatIndex: SeatIndex;
    nickname: string;
    color: LudoColor;
    finishedCount: number;
    kicksCount: number;
    totalProgress: number;
    isWinner: boolean;
  }>;
}

export type LudoAction =
  | { type: 'roll' }
  | { type: 'move'; pawnIndex: 0 | 1 | 2 | 3 };

export interface LudoClientState {
  gameId: typeof LUDO_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  activeSeats: SeatIndex[];
  currentTurn: SeatIndex;
  subPhase: LudoTurnSubPhase;
  diceValue: number | null;
  /** Bertambah tiap kali lemparan dadu baru terjadi (pemicu animasi dadu 3D) */
  diceRollSeq: number;
  /** Seat terakhir yang melempar dadu */
  lastRollSeat: SeatIndex | null;
  consecutiveSixes: number;
  /** Daftar langkah legal untuk pemain yang sedang giliran saat subPhase === 'await_move' */
  legalMoves: LudoLegalMove[];
  lastMove: LudoMoveRecord | null;
  lastEventText: string | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
  seats: Record<SeatIndex, LudoSeatView>;
  roundSummary: LudoRoundSummary | null;
}
