import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type {
  CHESS_GAME_ID,
  ChessColor,
  ChessPieceType,
  ChessPromotionPiece,
} from './constants';

export type ChessSquare = string;

export interface ChessPiece {
  type: ChessPieceType;
  color: ChessColor;
}

export interface ChessLegalMove {
  from: ChessSquare;
  to: ChessSquare;
  piece: ChessPieceType;
  captured?: ChessPieceType;
  promotion?: ChessPromotionPiece;
  isCastling?: 'k' | 'q';
  isEnPassant?: boolean;
}

export interface ChessMoveRecord {
  moveNumber: number;
  color: ChessColor;
  san: string;
  from: ChessSquare;
  to: ChessSquare;
  piece: ChessPieceType;
  captured?: ChessPieceType;
  promotion?: ChessPromotionPiece;
  isCheck: boolean;
  isCheckmate: boolean;
  isCastling?: 'k' | 'q';
  isEnPassant?: boolean;
  timestamp: number;
}

export type ChessGameEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_fifty_move'
  | 'draw_threefold'
  | 'timeout'
  | 'timeout_insufficient'
  | 'resign';

export interface ChessResult {
  winnerColor: ChessColor | null;
  winnerSeat: SeatIndex | null;
  reason: ChessGameEndReason;
  summary: string;
}

export interface ChessSeatView {
  seatIndex: SeatIndex;
  color: ChessColor;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  score: number;
  timeMs: number;
  capturedPieces: ChessPieceType[];
  materialAdvantage: number;
}

export interface ChessClientState {
  gameId: typeof CHESS_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  /** 64 kotak: index = rank * 8 + file (rank 0 = '1' .. rank 7 = '8', file 0 = 'a' .. file 7 = 'h') */
  board: (ChessPiece | null)[];
  fen: string;
  turn: ChessColor;
  currentTurnSeat: SeatIndex;
  inCheck: boolean;
  checkedKingSquare: ChessSquare | null;
  lastMove: {
    from: ChessSquare;
    to: ChessSquare;
    san: string;
  } | null;
  moveHistory: ChessMoveRecord[];
  /** Daftar seluruh langkah legal untuk pemain aktif pada giliran sekarang */
  legalMoves: ChessLegalMove[];
  seats: Record<0 | 1, ChessSeatView>;
  clockUpdatedAt: number | null;
  initialTimeMs: number;
  isPaused: boolean;
  pauseReason?: string;
  halfMoveClock: number;
  fullMoveNumber: number;
  result: ChessResult | null;
  viewerSeat: SeatIndex | null;
  viewerColor: ChessColor | null;
}

export type ChessAction =
  | {
      type: 'move';
      from: ChessSquare;
      to: ChessSquare;
      promotion?: ChessPromotionPiece;
    }
  | {
      type: 'resign';
    };
