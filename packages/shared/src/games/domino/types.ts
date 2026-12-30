import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';

export type DominoPip = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DominoTile {
  /** ID unik kanonik, mis. "6-6", "2-5" (selalu a <= b) */
  id: string;
  a: DominoPip;
  b: DominoPip;
}

export type DominoEnd = 'left' | 'right';

export interface DominoPlacedTile {
  tile: DominoTile;
  /** Nilai pip di sisi yang menghadap ke ujung kiri rantai */
  leftValue: DominoPip;
  /** Nilai pip di sisi yang menghadap ke ujung kanan rantai */
  rightValue: DominoPip;
  placedBy: SeatIndex;
  end: DominoEnd | 'center';
  seq: number;
  isDouble: boolean;
}

export interface DominoLegalMove {
  tileId: string;
  end: DominoEnd;
}

export interface DominoMoveRecord {
  seq: number;
  seatIndex: SeatIndex;
  type: 'play' | 'draw' | 'pass';
  tile?: DominoTile;
  end?: DominoEnd | 'center';
  drawCount?: number;
  autoPlayed?: boolean;
  description: string;
}

export interface DominoPassEvent {
  seq: number;
  seatIndex: SeatIndex;
  nickname: string;
  reason: string;
}

export interface DominoSeatView {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isActive: boolean;
  tileCount: number;
  /** Hanya terisi penuh untuk kursi pemain lokal, atau semua kursi saat fase round_end */
  hand: DominoTile[];
  /** Total pip di tangan (terlihat untuk diri sendiri dan semua kursi saat round_end) */
  pipTotal: number | null;
  score: number;
  wins: number;
  lastActionText: string | null;
  /** Daftar angka ujung yang gagal dijawab (Pass) oleh kursi ini */
  passedNumbers: DominoPip[];
}

export type DominoFinishReason = 'domino' | 'deadlock';

export interface DominoStandingEntry {
  seatIndex: SeatIndex;
  nickname: string;
  hand: DominoTile[];
  pipTotal: number;
  tileCount: number;
  totalScore: number;
  wins: number;
  isWinner: boolean;
}

export interface DominoRoundSummary {
  reason: DominoFinishReason;
  winnerSeat: SeatIndex;
  winnerName: string;
  isTie: boolean;
  tiedSeats?: SeatIndex[];
  pointsEarned: number;
  standings: DominoStandingEntry[];
  message: string;
}

export interface DominoClientState {
  gameId: 'domino';
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  activeSeats: SeatIndex[];
  /** Rantai domino terurut dari ujung kiri (index 0) ke ujung kanan (index length-1) */
  chain: DominoPlacedTile[];
  /** Index batu pembuka pertama di dalam chain agar posisi 3D rantai tetap stabil */
  anchorIndex: number;
  leftEnd: DominoPip | null;
  rightEnd: DominoPip | null;
  boneyardCount: number;
  currentTurn: SeatIndex;
  openerSeat: SeatIndex;
  /** ID batu balak tertinggi pembuka (untuk highlight rekomendasi pada langkah pertama ronde 1) */
  recommendedOpeningTileId: string | null;
  /** Langkah valid untuk pemain lokal saat gilirannya */
  legalMoves: DominoLegalMove[];
  /** True jika giliran pemain lokal, tidak ada batu cocok, dan boneyard masih ada */
  canDrawFromBoneyard: boolean;
  seats: Record<SeatIndex, DominoSeatView>;
  viewerSeat: SeatIndex | null;
  lastMove: DominoMoveRecord | null;
  lastPassEvent: DominoPassEvent | null;
  lastEventText: string | null;
  roundSummary: DominoRoundSummary | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
}

export type DominoAction =
  | { type: 'play'; tileId: string; end: DominoEnd }
  | { type: 'draw' }
  | { type: 'pass' };
