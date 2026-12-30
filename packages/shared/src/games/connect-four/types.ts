import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';

/** 'R' = Merah Metalik (Pemain 1 / Seat 0), 'Y' = Kuning Emas (Pemain 2 / Seat 1) */
export type ConnectFourColor = 'R' | 'Y';
export type ConnectFourCell = ConnectFourColor | null;

export interface ConnectFourCoord {
  /** 0 = baris terbawah, 5 = baris teratas */
  row: number;
  /** 0 = kolom paling kiri, 6 = kolom paling kanan */
  col: number;
  /** row * 7 + col (0..41) */
  index: number;
}

export interface ConnectFourMoveRecord {
  seq: number;
  seatIndex: 0 | 1;
  color: ConnectFourColor;
  col: number;
  row: number;
  index: number;
  autoPlayed?: boolean;
}

export interface ConnectFourSeatView {
  seatIndex: 0 | 1;
  color: ConnectFourColor;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  coinsPlayed: number;
  wins: number;
  lastActionText: string | null;
}

export type ConnectFourFinishReason = 'connect_four' | 'draw' | 'resign';

export interface ConnectFourRoundSummary {
  winnerSeat: 0 | 1 | null;
  winnerColor: ConnectFourColor | null;
  winnerName: string | null;
  isDraw: boolean;
  reason: ConnectFourFinishReason;
  winningCells: ConnectFourCoord[];
  totalMoves: number;
  message: string;
}

export interface ConnectFourClientState {
  gameId: 'connect_four';
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  /** 42 elemen (row * 7 + col), row 0 = baris terbawah, row 5 = baris teratas */
  board: ConnectFourCell[];
  /** Jumlah koin pada tiap kolom 0..6 (nilai 0..6) */
  columnHeights: number[];
  /** Daftar kolom 0..6 yang masih bisa dijatuhi koin */
  validColumns: number[];
  currentTurnSeat: 0 | 1;
  currentTurnColor: ConnectFourColor;
  /** 4+ koordinat koin pemenang yang menyala/berdenyut emas saat game berakhir */
  winningCells: ConnectFourCoord[];
  seats: Record<0 | 1, ConnectFourSeatView>;
  viewerSeat: SeatIndex | null;
  lastMove: ConnectFourMoveRecord | null;
  lastEventText: string | null;
  moveHistory: ConnectFourMoveRecord[];
  roundSummary: ConnectFourRoundSummary | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
}

export type ConnectFourAction =
  | { type: 'drop_coin'; col: number }
  | { type: 'resign' };
