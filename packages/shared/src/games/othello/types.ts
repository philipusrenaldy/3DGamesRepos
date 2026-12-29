import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';

export type OthelloDisc = 'B' | 'W';
export type OthelloCell = OthelloDisc | null;

export interface OthelloLegalMove {
  index: number;
  row: number;
  col: number;
  label: string;
  /** Daftar indeks kotak keping lawan yang akan dibalik, terurut dari yang terdekat ke terjauh (wave flip) */
  flips: number[];
  flipCount: number;
}

export interface OthelloMoveRecord {
  seq: number;
  seatIndex: 0 | 1;
  disc: OthelloDisc;
  index: number;
  row: number;
  col: number;
  label: string;
  /** Indeks keping yang dibalik, terurut per gelombang jarak untuk animasi wave-flip 180° */
  flippedIndices: number[];
  /** Jarak langkah (1..7) untuk tiap item di flippedIndices agar wave-flip serempak per radius */
  flippedSteps: number[];
  autoPlayed?: boolean;
}

export interface OthelloPassEvent {
  seq: number;
  passedSeat: 0 | 1;
  passedDisc: OthelloDisc;
  passedNickname: string;
  nextSeat: 0 | 1;
  nextDisc: OthelloDisc;
  reason: string;
}

export interface OthelloSeatView {
  seatIndex: 0 | 1;
  disc: OthelloDisc;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  discCount: number;
  wins: number;
  lastActionText: string | null;
}

export type OthelloFinishReason = 'board_full' | 'double_pass' | 'resign';

export interface OthelloRoundSummary {
  winnerSeat: 0 | 1 | null;
  winnerDisc: OthelloDisc | null;
  winnerName: string | null;
  isDraw: boolean;
  blackCount: number;
  whiteCount: number;
  reason: OthelloFinishReason;
  message: string;
}

export interface OthelloClientState {
  gameId: 'othello';
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  /** 64 elemen (row-major 0..63), null = kosong, 'B' = Hitam, 'W' = Putih */
  board: OthelloCell[];
  currentTurnSeat: 0 | 1;
  currentTurnDisc: OthelloDisc;
  blackCount: number;
  whiteCount: number;
  emptyCount: number;
  /** Langkah legal untuk pemain yang sedang mendapat giliran */
  legalMoves: OthelloLegalMove[];
  seats: Record<0 | 1, OthelloSeatView>;
  viewerSeat: SeatIndex | null;
  lastMove: OthelloMoveRecord | null;
  lastPassEvent: OthelloPassEvent | null;
  lastEventText: string | null;
  moveHistory: OthelloMoveRecord[];
  roundSummary: OthelloRoundSummary | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
}

export type OthelloAction =
  | { type: 'place_disc'; index: number }
  | { type: 'resign' };
