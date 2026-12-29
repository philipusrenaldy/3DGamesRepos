import {
  algebraicToSquareIndex,
  CHESS_FILES,
  CHESS_RANKS,
  ChessColor,
  ChessLegalMove,
  ChessPiece,
  ChessPieceType,
  ChessPromotionPiece,
  squareIndexToAlgebraic,
} from '@3dgames/shared';
import {
  ZOBRIST_CASTLING_HI,
  ZOBRIST_CASTLING_LO,
  ZOBRIST_EP_HI,
  ZOBRIST_EP_LO,
  ZOBRIST_PIECE_HI,
  ZOBRIST_PIECE_LO,
  ZOBRIST_SIDE_HI,
  ZOBRIST_SIDE_LO,
} from './zobrist';

// Internal piece encoding:
// bits 0..2: piece type (1=P, 2=N, 3=B, 4=R, 5=Q, 6=K)
// bit 3: color (0=White, 8=Black)
export const EMPTY = 0;
export const PT_PAWN = 1;
export const PT_KNIGHT = 2;
export const PT_BISHOP = 3;
export const PT_ROOK = 4;
export const PT_QUEEN = 5;
export const PT_KING = 6;

export const COLOR_WHITE = 0;
export const COLOR_BLACK = 1;

export const WP = PT_PAWN;
export const WN = PT_KNIGHT;
export const WB = PT_BISHOP;
export const WR = PT_ROOK;
export const WQ = PT_QUEEN;
export const WK = PT_KING;

export const BP = 8 | PT_PAWN;
export const BN = 8 | PT_KNIGHT;
export const BB = 8 | PT_BISHOP;
export const BR = 8 | PT_ROOK;
export const BQ = 8 | PT_QUEEN;
export const BK = 8 | PT_KING;

export const CASTLE_WK = 1;
export const CASTLE_WQ = 2;
export const CASTLE_BK = 4;
export const CASTLE_BQ = 8;

// Encoded move bit flags
export const MOVE_FLAG_CAPTURE = 1;
export const MOVE_FLAG_DOUBLE_PUSH = 2;
export const MOVE_FLAG_EN_PASSANT = 4;
export const MOVE_FLAG_CASTLE_K = 8;
export const MOVE_FLAG_CASTLE_Q = 16;

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Castling mask cleared whenever a piece moves from or is captured on a corner/king square
const CASTLING_RIGHTS_MASK = new Uint8Array(64).fill(15);
CASTLING_RIGHTS_MASK[0] = 15 & ~CASTLE_WQ; // a1
CASTLING_RIGHTS_MASK[4] = 15 & ~(CASTLE_WK | CASTLE_WQ); // e1
CASTLING_RIGHTS_MASK[7] = 15 & ~CASTLE_WK; // h1
CASTLING_RIGHTS_MASK[56] = 15 & ~CASTLE_BQ; // a8
CASTLING_RIGHTS_MASK[60] = 15 & ~(CASTLE_BK | CASTLE_BQ); // e8
CASTLING_RIGHTS_MASK[63] = 15 & ~CASTLE_BK; // h8

const KNIGHT_DELTAS: readonly [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const KING_DELTAS: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const BISHOP_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function makePiece(color: 0 | 1, type: number): number {
  return (color === 0 ? 0 : 8) | type;
}

export function getPieceType(piece: number): number {
  return piece & 7;
}

export function getPieceColor(piece: number): 0 | 1 {
  return (piece & 8) !== 0 ? 1 : 0;
}

export function pieceToZobristIndex(piece: number): number {
  const type = (piece & 7) - 1;
  return (piece & 8) !== 0 ? type + 6 : type;
}

export function encodeMove(
  from: number,
  to: number,
  pieceType: number,
  capturedType: number,
  promotionType: number,
  flags: number
): number {
  return (
    (from & 63) |
    ((to & 63) << 6) |
    ((pieceType & 7) << 12) |
    ((capturedType & 7) << 15) |
    ((promotionType & 7) << 18) |
    ((flags & 31) << 21)
  );
}

export function moveFrom(m: number): number {
  return m & 63;
}

export function moveTo(m: number): number {
  return (m >>> 6) & 63;
}

export function movePieceType(m: number): number {
  return (m >>> 12) & 7;
}

export function moveCapturedType(m: number): number {
  return (m >>> 15) & 7;
}

export function movePromotionType(m: number): number {
  return (m >>> 18) & 7;
}

export function moveFlags(m: number): number {
  return (m >>> 21) & 31;
}

export function pieceTypeToChar(pt: number): ChessPieceType {
  switch (pt) {
    case PT_PAWN:
      return 'p';
    case PT_KNIGHT:
      return 'n';
    case PT_BISHOP:
      return 'b';
    case PT_ROOK:
      return 'r';
    case PT_QUEEN:
      return 'q';
    default:
      return 'k';
  }
}

export function promotionTypeToChar(pt: number): ChessPromotionPiece | undefined {
  switch (pt) {
    case PT_QUEEN:
      return 'q';
    case PT_ROOK:
      return 'r';
    case PT_BISHOP:
      return 'b';
    case PT_KNIGHT:
      return 'n';
    default:
      return undefined;
  }
}

export function charToPromotionType(ch?: ChessPromotionPiece): number {
  switch (ch) {
    case 'q':
      return PT_QUEEN;
    case 'r':
      return PT_ROOK;
    case 'b':
      return PT_BISHOP;
    case 'n':
      return PT_KNIGHT;
    default:
      return 0;
  }
}

interface UndoState {
  capturedPiece: number;
  castling: number;
  enPassantSquare: number;
  halfMoveClock: number;
  fullMoveNumber: number;
  hashLo: number;
  hashHi: number;
  kingSqW: number;
  kingSqB: number;
}

export class ChessBoard {
  /** 64 squares: index = rank * 8 + file (rank 0 = '1' .. rank 7 = '8', file 0 = 'a' .. file 7 = 'h') */
  public board = new Int8Array(64);
  public sideToMove: 0 | 1 = COLOR_WHITE;
  public castling = 15;
  public enPassantSquare = -1;
  public halfMoveClock = 0;
  public fullMoveNumber = 1;
  public kingSq: [number, number] = [4, 60];
  public hashLo = 0;
  public hashHi = 0;

  private undoStack: UndoState[] = [];
  /** History of position hashes (before each move + current) for fast repetition detection */
  public hashHistoryLo: number[] = [];
  public hashHistoryHi: number[] = [];
  /** Canonical FIDE repetition keys (for exact 3-fold repetition tracking in live games) */
  public canonicalHistory: string[] = [];

  constructor(fen: string = STARTING_FEN) {
    this.loadFen(fen);
  }

  public clone(): ChessBoard {
    const copy = new ChessBoard();
    copy.board.set(this.board);
    copy.sideToMove = this.sideToMove;
    copy.castling = this.castling;
    copy.enPassantSquare = this.enPassantSquare;
    copy.halfMoveClock = this.halfMoveClock;
    copy.fullMoveNumber = this.fullMoveNumber;
    copy.kingSq = [this.kingSq[0], this.kingSq[1]];
    copy.hashLo = this.hashLo;
    copy.hashHi = this.hashHi;
    copy.hashHistoryLo = this.hashHistoryLo.slice();
    copy.hashHistoryHi = this.hashHistoryHi.slice();
    copy.canonicalHistory = this.canonicalHistory.slice();
    return copy;
  }

  public loadFen(fen: string): void {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) {
      throw new Error(`Invalid FEN: ${fen}`);
    }

    this.board.fill(EMPTY);
    this.kingSq = [-1, -1];
    this.undoStack = [];

    const rows = parts[0].split('/');
    if (rows.length !== 8) {
      throw new Error(`Invalid FEN board: ${fen}`);
    }

    for (let fenRow = 0; fenRow < 8; fenRow++) {
      const rank = 7 - fenRow;
      let file = 0;
      const rowStr = rows[fenRow];
      for (let i = 0; i < rowStr.length; i++) {
        const ch = rowStr[i];
        if (ch >= '1' && ch <= '8') {
          file += ch.charCodeAt(0) - 48;
        } else {
          const sq = (rank << 3) | file;
          const piece = this.fenCharToPiece(ch);
          this.board[sq] = piece;
          if (piece === WK) this.kingSq[0] = sq;
          else if (piece === BK) this.kingSq[1] = sq;
          file += 1;
        }
      }
    }

    this.sideToMove = parts[1] === 'b' ? COLOR_BLACK : COLOR_WHITE;

    let castling = 0;
    if (parts[2] !== '-') {
      if (parts[2].includes('K')) castling |= CASTLE_WK;
      if (parts[2].includes('Q')) castling |= CASTLE_WQ;
      if (parts[2].includes('k')) castling |= CASTLE_BK;
      if (parts[2].includes('q')) castling |= CASTLE_BQ;
    }
    this.castling = castling;

    this.enPassantSquare = parts[3] === '-' ? -1 : algebraicToSquareIndex(parts[3]);
    this.halfMoveClock = parts[4] ? Math.max(0, Number.parseInt(parts[4], 10) || 0) : 0;
    this.fullMoveNumber = parts[5] ? Math.max(1, Number.parseInt(parts[5], 10) || 1) : 1;

    this.recomputeHash();
    this.hashHistoryLo = [this.hashLo];
    this.hashHistoryHi = [this.hashHi];
    this.canonicalHistory = [this.getCanonicalPositionKey()];
  }

  private fenCharToPiece(ch: string): number {
    switch (ch) {
      case 'P':
        return WP;
      case 'N':
        return WN;
      case 'B':
        return WB;
      case 'R':
        return WR;
      case 'Q':
        return WQ;
      case 'K':
        return WK;
      case 'p':
        return BP;
      case 'n':
        return BN;
      case 'b':
        return BB;
      case 'r':
        return BR;
      case 'q':
        return BQ;
      case 'k':
        return BK;
      default:
        throw new Error(`Unknown FEN piece char: ${ch}`);
    }
  }

  private pieceToFenChar(piece: number): string {
    switch (piece) {
      case WP:
        return 'P';
      case WN:
        return 'N';
      case WB:
        return 'B';
      case WR:
        return 'R';
      case WQ:
        return 'Q';
      case WK:
        return 'K';
      case BP:
        return 'p';
      case BN:
        return 'n';
      case BB:
        return 'b';
      case BR:
        return 'r';
      case BQ:
        return 'q';
      case BK:
        return 'k';
      default:
        return '';
    }
  }

  public toFen(): string {
    const ranks: string[] = [];
    for (let rank = 7; rank >= 0; rank--) {
      let row = '';
      let emptyCount = 0;
      for (let file = 0; file < 8; file++) {
        const piece = this.board[(rank << 3) | file];
        if (piece === EMPTY) {
          emptyCount += 1;
        } else {
          if (emptyCount > 0) {
            row += String(emptyCount);
            emptyCount = 0;
          }
          row += this.pieceToFenChar(piece);
        }
      }
      if (emptyCount > 0) row += String(emptyCount);
      ranks.push(row);
    }

    let castleStr = '';
    if (this.castling & CASTLE_WK) castleStr += 'K';
    if (this.castling & CASTLE_WQ) castleStr += 'Q';
    if (this.castling & CASTLE_BK) castleStr += 'k';
    if (this.castling & CASTLE_BQ) castleStr += 'q';
    if (!castleStr) castleStr = '-';

    const epStr =
      this.enPassantSquare >= 0 ? squareIndexToAlgebraic(this.enPassantSquare) : '-';

    return `${ranks.join('/')} ${this.sideToMove === 0 ? 'w' : 'b'} ${castleStr} ${epStr} ${this.halfMoveClock} ${this.fullMoveNumber}`;
  }

  public getClientBoard(): (ChessPiece | null)[] {
    const out: (ChessPiece | null)[] = new Array(64);
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p === EMPTY) {
        out[sq] = null;
      } else {
        out[sq] = {
          type: pieceTypeToChar(getPieceType(p)),
          color: getPieceColor(p) === 0 ? 'w' : 'b',
        };
      }
    }
    return out;
  }

  public getTurnColor(): ChessColor {
    return this.sideToMove === 0 ? 'w' : 'b';
  }

  public recomputeHash(): void {
    let lo = 0;
    let hi = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p !== EMPTY) {
        const idx = pieceToZobristIndex(p) * 64 + sq;
        lo ^= ZOBRIST_PIECE_LO[idx];
        hi ^= ZOBRIST_PIECE_HI[idx];
      }
    }
    lo ^= ZOBRIST_CASTLING_LO[this.castling];
    hi ^= ZOBRIST_CASTLING_HI[this.castling];

    if (this.enPassantSquare >= 0) {
      const epFile = this.enPassantSquare & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
    }

    if (this.sideToMove === COLOR_BLACK) {
      lo ^= ZOBRIST_SIDE_LO;
      hi ^= ZOBRIST_SIDE_HI;
    }

    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
  }

  /**
   * Canonical FIDE position key for exact threefold repetition detection:
   * Board + side to move + castling rights + en passant square ONLY if an en passant capture is legally available.
   */
  public getCanonicalPositionKey(): string {
    const fenParts = this.toFen().split(' ');
    let epPart = '-';
    if (this.enPassantSquare >= 0) {
      // Only count en passant square in FIDE repetition if a legal en passant capture exists
      const legal = this.generateLegalMoves();
      for (let i = 0; i < legal.length; i++) {
        if ((moveFlags(legal[i]) & MOVE_FLAG_EN_PASSANT) !== 0) {
          epPart = fenParts[3];
          break;
        }
      }
    }
    return `${fenParts[0]} ${fenParts[1]} ${fenParts[2]} ${epPart}`;
  }

  public isSquareAttacked(sq: number, byColor: 0 | 1): boolean {
    const rank = sq >> 3;
    const file = sq & 7;
    const b = this.board;

    // 1. Pawn attacks
    if (byColor === COLOR_WHITE) {
      // White pawns attack from rank - 1
      if (rank > 0) {
        if (file > 0 && b[((rank - 1) << 3) | (file - 1)] === WP) return true;
        if (file < 7 && b[((rank - 1) << 3) | (file + 1)] === WP) return true;
      }
    } else {
      // Black pawns attack from rank + 1
      if (rank < 7) {
        if (file > 0 && b[((rank + 1) << 3) | (file - 1)] === BP) return true;
        if (file < 7 && b[((rank + 1) << 3) | (file + 1)] === BP) return true;
      }
    }

    // 2. Knight attacks
    const enemyKnight = byColor === COLOR_WHITE ? WN : BN;
    for (let i = 0; i < 8; i++) {
      const nr = rank + KNIGHT_DELTAS[i][0];
      const nf = file + KNIGHT_DELTAS[i][1];
      if ((nr & ~7) === 0 && (nf & ~7) === 0) {
        if (b[(nr << 3) | nf] === enemyKnight) return true;
      }
    }

    // 3. King attacks
    const enemyKing = byColor === COLOR_WHITE ? WK : BK;
    for (let i = 0; i < 8; i++) {
      const kr = rank + KING_DELTAS[i][0];
      const kf = file + KING_DELTAS[i][1];
      if ((kr & ~7) === 0 && (kf & ~7) === 0) {
        if (b[(kr << 3) | kf] === enemyKing) return true;
      }
    }

    // 4. Diagonal sliders (Bishop / Queen)
    const enemyBishop = byColor === COLOR_WHITE ? WB : BB;
    const enemyQueen = byColor === COLOR_WHITE ? WQ : BQ;
    for (let d = 0; d < 4; d++) {
      const dr = BISHOP_DIRS[d][0];
      const df = BISHOP_DIRS[d][1];
      let r = rank + dr;
      let f = file + df;
      while ((r & ~7) === 0 && (f & ~7) === 0) {
        const p = b[(r << 3) | f];
        if (p !== EMPTY) {
          if (p === enemyBishop || p === enemyQueen) return true;
          break;
        }
        r += dr;
        f += df;
      }
    }

    // 5. Orthogonal sliders (Rook / Queen)
    const enemyRook = byColor === COLOR_WHITE ? WR : BR;
    for (let d = 0; d < 4; d++) {
      const dr = ROOK_DIRS[d][0];
      const df = ROOK_DIRS[d][1];
      let r = rank + dr;
      let f = file + df;
      while ((r & ~7) === 0 && (f & ~7) === 0) {
        const p = b[(r << 3) | f];
        if (p !== EMPTY) {
          if (p === enemyRook || p === enemyQueen) return true;
          break;
        }
        r += dr;
        f += df;
      }
    }

    return false;
  }

  public isInCheck(color: 0 | 1 = this.sideToMove): boolean {
    const ksq = this.kingSq[color];
    if (ksq < 0) return false;
    return this.isSquareAttacked(ksq, (color ^ 1) as 0 | 1);
  }

  public generatePseudoLegalMoves(capturesOnly = false): number[] {
    const moves: number[] = [];
    const us = this.sideToMove;
    const them = (us ^ 1) as 0 | 1;
    const b = this.board;
    const colorBit = us === 0 ? 0 : 8;

    for (let sq = 0; sq < 64; sq++) {
      const piece = b[sq];
      if (piece === EMPTY || (piece & 8) !== colorBit) continue;

      const pt = piece & 7;
      const rank = sq >> 3;
      const file = sq & 7;

      if (pt === PT_PAWN) {
        const dir = us === COLOR_WHITE ? 1 : -1;
        const startRank = us === COLOR_WHITE ? 1 : 6;
        const promoRank = us === COLOR_WHITE ? 7 : 0;
        const nextRank = rank + dir;

        // Forward moves
        if ((nextRank & ~7) === 0) {
          const fwdSq = (nextRank << 3) | file;
          if (b[fwdSq] === EMPTY) {
            if (nextRank === promoRank) {
              // Promotions (always included even in capturesOnly for quiescence!)
              moves.push(encodeMove(sq, fwdSq, PT_PAWN, 0, PT_QUEEN, 0));
              moves.push(encodeMove(sq, fwdSq, PT_PAWN, 0, PT_ROOK, 0));
              moves.push(encodeMove(sq, fwdSq, PT_PAWN, 0, PT_BISHOP, 0));
              moves.push(encodeMove(sq, fwdSq, PT_PAWN, 0, PT_KNIGHT, 0));
            } else if (!capturesOnly) {
              moves.push(encodeMove(sq, fwdSq, PT_PAWN, 0, 0, 0));
              // Double push from starting rank
              if (rank === startRank) {
                const dblSq = ((rank + 2 * dir) << 3) | file;
                if (b[dblSq] === EMPTY) {
                  moves.push(encodeMove(sq, dblSq, PT_PAWN, 0, 0, MOVE_FLAG_DOUBLE_PUSH));
                }
              }
            }
          }

          // Diagonal captures & en passant
          for (let df = -1; df <= 1; df += 2) {
            const nf = file + df;
            if ((nf & ~7) !== 0) continue;
            const capSq = (nextRank << 3) | nf;
            const target = b[capSq];
            if (target !== EMPTY && getPieceColor(target) === them) {
              const capPt = target & 7;
              if (nextRank === promoRank) {
                moves.push(encodeMove(sq, capSq, PT_PAWN, capPt, PT_QUEEN, MOVE_FLAG_CAPTURE));
                moves.push(encodeMove(sq, capSq, PT_PAWN, capPt, PT_ROOK, MOVE_FLAG_CAPTURE));
                moves.push(encodeMove(sq, capSq, PT_PAWN, capPt, PT_BISHOP, MOVE_FLAG_CAPTURE));
                moves.push(encodeMove(sq, capSq, PT_PAWN, capPt, PT_KNIGHT, MOVE_FLAG_CAPTURE));
              } else {
                moves.push(encodeMove(sq, capSq, PT_PAWN, capPt, 0, MOVE_FLAG_CAPTURE));
              }
            } else if (capSq === this.enPassantSquare) {
              moves.push(
                encodeMove(
                  sq,
                  capSq,
                  PT_PAWN,
                  PT_PAWN,
                  0,
                  MOVE_FLAG_CAPTURE | MOVE_FLAG_EN_PASSANT
                )
              );
            }
          }
        }
      } else if (pt === PT_KNIGHT) {
        for (let i = 0; i < 8; i++) {
          const nr = rank + KNIGHT_DELTAS[i][0];
          const nf = file + KNIGHT_DELTAS[i][1];
          if ((nr & ~7) !== 0 || (nf & ~7) !== 0) continue;
          const to = (nr << 3) | nf;
          const target = b[to];
          if (target === EMPTY) {
            if (!capturesOnly) moves.push(encodeMove(sq, to, PT_KNIGHT, 0, 0, 0));
          } else if (getPieceColor(target) === them) {
            moves.push(encodeMove(sq, to, PT_KNIGHT, target & 7, 0, MOVE_FLAG_CAPTURE));
          }
        }
      } else if (pt === PT_BISHOP || pt === PT_ROOK || pt === PT_QUEEN) {
        const dirs =
          pt === PT_BISHOP
            ? BISHOP_DIRS
            : pt === PT_ROOK
            ? ROOK_DIRS
            : [...BISHOP_DIRS, ...ROOK_DIRS];

        for (let d = 0; d < dirs.length; d++) {
          const dr = dirs[d][0];
          const df = dirs[d][1];
          let r = rank + dr;
          let f = file + df;
          while ((r & ~7) === 0 && (f & ~7) === 0) {
            const to = (r << 3) | f;
            const target = b[to];
            if (target === EMPTY) {
              if (!capturesOnly) moves.push(encodeMove(sq, to, pt, 0, 0, 0));
            } else {
              if (getPieceColor(target) === them) {
                moves.push(encodeMove(sq, to, pt, target & 7, 0, MOVE_FLAG_CAPTURE));
              }
              break;
            }
            r += dr;
            f += df;
          }
        }
      } else if (pt === PT_KING) {
        for (let i = 0; i < 8; i++) {
          const kr = rank + KING_DELTAS[i][0];
          const kf = file + KING_DELTAS[i][1];
          if ((kr & ~7) !== 0 || (kf & ~7) !== 0) continue;
          const to = (kr << 3) | kf;
          const target = b[to];
          if (target === EMPTY) {
            if (!capturesOnly) moves.push(encodeMove(sq, to, PT_KING, 0, 0, 0));
          } else if (getPieceColor(target) === them) {
            moves.push(encodeMove(sq, to, PT_KING, target & 7, 0, MOVE_FLAG_CAPTURE));
          }
        }

        // Castling (only when not capturesOnly)
        if (!capturesOnly) {
          if (us === COLOR_WHITE && sq === 4) {
            // Kingside O-O (e1 -> g1, f1 & g1 empty, rook on h1)
            if (
              (this.castling & CASTLE_WK) !== 0 &&
              b[5] === EMPTY &&
              b[6] === EMPTY &&
              b[7] === WR &&
              !this.isSquareAttacked(4, COLOR_BLACK) &&
              !this.isSquareAttacked(5, COLOR_BLACK) &&
              !this.isSquareAttacked(6, COLOR_BLACK)
            ) {
              moves.push(encodeMove(4, 6, PT_KING, 0, 0, MOVE_FLAG_CASTLE_K));
            }
            // Queenside O-O-O (e1 -> c1, b1/c1/d1 empty, rook on a1)
            if (
              (this.castling & CASTLE_WQ) !== 0 &&
              b[1] === EMPTY &&
              b[2] === EMPTY &&
              b[3] === EMPTY &&
              b[0] === WR &&
              !this.isSquareAttacked(4, COLOR_BLACK) &&
              !this.isSquareAttacked(3, COLOR_BLACK) &&
              !this.isSquareAttacked(2, COLOR_BLACK)
            ) {
              moves.push(encodeMove(4, 2, PT_KING, 0, 0, MOVE_FLAG_CASTLE_Q));
            }
          } else if (us === COLOR_BLACK && sq === 60) {
            // Kingside O-O (e8 -> g8, f8 & g8 empty, rook on h8)
            if (
              (this.castling & CASTLE_BK) !== 0 &&
              b[61] === EMPTY &&
              b[62] === EMPTY &&
              b[63] === BR &&
              !this.isSquareAttacked(60, COLOR_WHITE) &&
              !this.isSquareAttacked(61, COLOR_WHITE) &&
              !this.isSquareAttacked(62, COLOR_WHITE)
            ) {
              moves.push(encodeMove(60, 62, PT_KING, 0, 0, MOVE_FLAG_CASTLE_K));
            }
            // Queenside O-O-O (e8 -> c8, b8/c8/d8 empty, rook on a8)
            if (
              (this.castling & CASTLE_BQ) !== 0 &&
              b[57] === EMPTY &&
              b[58] === EMPTY &&
              b[59] === EMPTY &&
              b[56] === BR &&
              !this.isSquareAttacked(60, COLOR_WHITE) &&
              !this.isSquareAttacked(59, COLOR_WHITE) &&
              !this.isSquareAttacked(58, COLOR_WHITE)
            ) {
              moves.push(encodeMove(60, 58, PT_KING, 0, 0, MOVE_FLAG_CASTLE_Q));
            }
          }
        }
      }
    }

    return moves;
  }

  public isKingInCheck(color: 0 | 1 = this.sideToMove): boolean {
    return this.isInCheck(color);
  }

  public getLegalMoves(): ChessLegalMove[] {
    return this.generateLegalMoves().map((m) => this.toLegalMoveDto(m));
  }

  public generateLegalMoves(capturesOnly = false): number[] {
    const pseudo = this.generatePseudoLegalMoves(capturesOnly);
    const legal: number[] = [];
    const us = this.sideToMove;

    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      this.makeMoveFast(m);
      const safe = !this.isInCheck(us);
      this.unmakeMoveFast(m);
      if (safe) {
        legal.push(m);
      }
    }

    return legal;
  }

  /**
   * Fast makeMove used in search (does not compute canonical string keys).
   */
  public makeMoveFast(move: number): void {
    const from = moveFrom(move);
    const to = moveTo(move);
    const pt = movePieceType(move);
    const promo = movePromotionType(move);
    const flags = moveFlags(move);
    const us = this.sideToMove;
    const b = this.board;

    const movingPiece = b[from];
    let capturedPiece = b[to];

    this.undoStack.push({
      capturedPiece,
      castling: this.castling,
      enPassantSquare: this.enPassantSquare,
      halfMoveClock: this.halfMoveClock,
      fullMoveNumber: this.fullMoveNumber,
      hashLo: this.hashLo,
      hashHi: this.hashHi,
      kingSqW: this.kingSq[0],
      kingSqB: this.kingSq[1],
    });

    let lo = this.hashLo;
    let hi = this.hashHi;

    // Remove old EP hash
    if (this.enPassantSquare >= 0) {
      const epFile = this.enPassantSquare & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
    }

    // Remove old castling hash
    lo ^= ZOBRIST_CASTLING_LO[this.castling];
    hi ^= ZOBRIST_CASTLING_HI[this.castling];

    // Remove moving piece from `from`
    const fromZ = pieceToZobristIndex(movingPiece) * 64 + from;
    lo ^= ZOBRIST_PIECE_LO[fromZ];
    hi ^= ZOBRIST_PIECE_HI[fromZ];
    b[from] = EMPTY;

    // Handle capture
    if ((flags & MOVE_FLAG_EN_PASSANT) !== 0) {
      const capSq = us === COLOR_WHITE ? to - 8 : to + 8;
      capturedPiece = b[capSq];
      this.undoStack[this.undoStack.length - 1].capturedPiece = capturedPiece;
      const capZ = pieceToZobristIndex(capturedPiece) * 64 + capSq;
      lo ^= ZOBRIST_PIECE_LO[capZ];
      hi ^= ZOBRIST_PIECE_HI[capZ];
      b[capSq] = EMPTY;
    } else if (capturedPiece !== EMPTY) {
      const capZ = pieceToZobristIndex(capturedPiece) * 64 + to;
      lo ^= ZOBRIST_PIECE_LO[capZ];
      hi ^= ZOBRIST_PIECE_HI[capZ];
    }

    // Place moving (or promoted) piece on `to`
    const placedPiece = promo !== 0 ? makePiece(us, promo) : movingPiece;
    b[to] = placedPiece;
    const toZ = pieceToZobristIndex(placedPiece) * 64 + to;
    lo ^= ZOBRIST_PIECE_LO[toZ];
    hi ^= ZOBRIST_PIECE_HI[toZ];

    // Handle rook movement during castling
    if ((flags & MOVE_FLAG_CASTLE_K) !== 0) {
      const rFrom = us === COLOR_WHITE ? 7 : 63;
      const rTo = us === COLOR_WHITE ? 5 : 61;
      const rook = b[rFrom];
      b[rFrom] = EMPTY;
      b[rTo] = rook;
      const rFromZ = pieceToZobristIndex(rook) * 64 + rFrom;
      const rToZ = pieceToZobristIndex(rook) * 64 + rTo;
      lo ^= ZOBRIST_PIECE_LO[rFromZ] ^ ZOBRIST_PIECE_LO[rToZ];
      hi ^= ZOBRIST_PIECE_HI[rFromZ] ^ ZOBRIST_PIECE_HI[rToZ];
    } else if ((flags & MOVE_FLAG_CASTLE_Q) !== 0) {
      const rFrom = us === COLOR_WHITE ? 0 : 56;
      const rTo = us === COLOR_WHITE ? 3 : 59;
      const rook = b[rFrom];
      b[rFrom] = EMPTY;
      b[rTo] = rook;
      const rFromZ = pieceToZobristIndex(rook) * 64 + rFrom;
      const rToZ = pieceToZobristIndex(rook) * 64 + rTo;
      lo ^= ZOBRIST_PIECE_LO[rFromZ] ^ ZOBRIST_PIECE_LO[rToZ];
      hi ^= ZOBRIST_PIECE_HI[rFromZ] ^ ZOBRIST_PIECE_HI[rToZ];
    }

    // Update king square tracker
    if (pt === PT_KING) {
      this.kingSq[us] = to;
    }

    // Update castling rights
    this.castling &= CASTLING_RIGHTS_MASK[from] & CASTLING_RIGHTS_MASK[to];
    lo ^= ZOBRIST_CASTLING_LO[this.castling];
    hi ^= ZOBRIST_CASTLING_HI[this.castling];

    // Update en passant square
    if ((flags & MOVE_FLAG_DOUBLE_PUSH) !== 0) {
      this.enPassantSquare = us === COLOR_WHITE ? from + 8 : from - 8;
      const epFile = this.enPassantSquare & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
    } else {
      this.enPassantSquare = -1;
    }

    // Update clocks
    if (pt === PT_PAWN || (flags & MOVE_FLAG_CAPTURE) !== 0) {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock += 1;
    }

    if (us === COLOR_BLACK) {
      this.fullMoveNumber += 1;
    }

    // Flip side to move
    this.sideToMove = (us ^ 1) as 0 | 1;
    lo ^= ZOBRIST_SIDE_LO;
    hi ^= ZOBRIST_SIDE_HI;

    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
    this.hashHistoryLo.push(this.hashLo);
    this.hashHistoryHi.push(this.hashHi);
  }

  public unmakeMoveFast(move: number): void {
    const undo = this.undoStack.pop()!;
    this.hashHistoryLo.pop();
    this.hashHistoryHi.pop();

    const from = moveFrom(move);
    const to = moveTo(move);
    const pt = movePieceType(move);
    const flags = moveFlags(move);

    const us = (this.sideToMove ^ 1) as 0 | 1;
    this.sideToMove = us;

    const b = this.board;
    const originalPiece = makePiece(us, pt);
    b[from] = originalPiece;

    if ((flags & MOVE_FLAG_EN_PASSANT) !== 0) {
      b[to] = EMPTY;
      const capSq = us === COLOR_WHITE ? to - 8 : to + 8;
      b[capSq] = undo.capturedPiece;
    } else {
      b[to] = undo.capturedPiece;
    }

    if ((flags & MOVE_FLAG_CASTLE_K) !== 0) {
      const rFrom = us === COLOR_WHITE ? 7 : 63;
      const rTo = us === COLOR_WHITE ? 5 : 61;
      b[rFrom] = b[rTo];
      b[rTo] = EMPTY;
    } else if ((flags & MOVE_FLAG_CASTLE_Q) !== 0) {
      const rFrom = us === COLOR_WHITE ? 0 : 56;
      const rTo = us === COLOR_WHITE ? 3 : 59;
      b[rFrom] = b[rTo];
      b[rTo] = EMPTY;
    }

    this.castling = undo.castling;
    this.enPassantSquare = undo.enPassantSquare;
    this.halfMoveClock = undo.halfMoveClock;
    this.fullMoveNumber = undo.fullMoveNumber;
    this.hashLo = undo.hashLo;
    this.hashHi = undo.hashHi;
    this.kingSq[0] = undo.kingSqW;
    this.kingSq[1] = undo.kingSqB;
  }

  /**
   * Make a null move (pass turn) for Null-Move Pruning in AI search.
   */
  public makeNullMove(): number {
    const prevEp = this.enPassantSquare;
    let lo = this.hashLo;
    let hi = this.hashHi;

    if (prevEp >= 0) {
      const epFile = prevEp & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
      this.enPassantSquare = -1;
    }

    this.sideToMove = (this.sideToMove ^ 1) as 0 | 1;
    lo ^= ZOBRIST_SIDE_LO;
    hi ^= ZOBRIST_SIDE_HI;
    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
    return prevEp;
  }

  public unmakeNullMove(prevEp: number): void {
    let lo = this.hashLo;
    let hi = this.hashHi;

    this.sideToMove = (this.sideToMove ^ 1) as 0 | 1;
    lo ^= ZOBRIST_SIDE_LO;
    hi ^= ZOBRIST_SIDE_HI;

    if (prevEp >= 0) {
      this.enPassantSquare = prevEp;
      const epFile = prevEp & 7;
      lo ^= ZOBRIST_EP_LO[epFile];
      hi ^= ZOBRIST_EP_HI[epFile];
    }

    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
  }

  /**
   * Commit a move in an actual game, also recording canonical FIDE repetition history.
   */
  public applyGameMove(move: number): void {
    this.makeMoveFast(move);
    this.canonicalHistory.push(this.getCanonicalPositionKey());
  }

  /**
   * Fast repetition check inside AI search (checks whether current hash appeared earlier in search/game).
   */
  public isSearchRepetition(): boolean {
    const len = this.hashHistoryLo.length;
    if (len < 5) return false;
    const curLo = this.hashLo;
    const curHi = this.hashHi;
    const limit = Math.max(0, len - 1 - this.halfMoveClock);
    for (let i = len - 3; i >= limit; i -= 2) {
      if (this.hashHistoryLo[i] === curLo && this.hashHistoryHi[i] === curHi) {
        return true;
      }
    }
    return false;
  }

  /**
   * Exact FIDE threefold repetition check for live game end detection.
   */
  public isThreefoldRepetition(): boolean {
    const len = this.canonicalHistory.length;
    if (len < 5) return false;
    const currentKey = this.canonicalHistory[len - 1];
    let count = 0;
    for (let i = 0; i < len; i++) {
      if (this.canonicalHistory[i] === currentKey) {
        count += 1;
        if (count >= 3) return true;
      }
    }
    return false;
  }

  public isFiftyMoveDraw(): boolean {
    return this.halfMoveClock >= 100;
  }

  /**
   * FIDE insufficient mating material detection.
   */
  public isInsufficientMaterial(): boolean {
    let whiteKnights = 0;
    let blackKnights = 0;
    let bishopCount = 0;
    let firstBishopColor = -1;
    let allBishopsSameColor = true;

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p === EMPTY) continue;
      const pt = p & 7;
      if (pt === PT_PAWN || pt === PT_ROOK || pt === PT_QUEEN) {
        return false;
      }
      if (pt === PT_KNIGHT) {
        if (getPieceColor(p) === COLOR_WHITE) whiteKnights += 1;
        else blackKnights += 1;
      } else if (pt === PT_BISHOP) {
        bishopCount += 1;
        const sqColor = ((sq >> 3) + (sq & 7)) & 1;
        if (firstBishopColor === -1) {
          firstBishopColor = sqColor;
        } else if (firstBishopColor !== sqColor) {
          allBishopsSameColor = false;
        }
      }
    }

    const totalKnights = whiteKnights + blackKnights;
    const totalMinors = totalKnights + bishopCount;

    // K vs K, K+N vs K, K+B vs K
    if (totalMinors <= 1) return true;

    // Only bishops on the board and all on the same square color (e.g. K+B vs K+B same color)
    if (totalKnights === 0 && allBishopsSameColor) return true;

    return false;
  }

  /**
   * Check whether a single side has insufficient material to force checkmate (for FIDE timeout rule).
   */
  public hasSideInsufficientMaterial(color: 0 | 1): boolean {
    let minors = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p === EMPTY || getPieceColor(p) !== color) continue;
      const pt = p & 7;
      if (pt === PT_PAWN || pt === PT_ROOK || pt === PT_QUEEN) return false;
      if (pt === PT_KNIGHT || pt === PT_BISHOP) minors += 1;
    }
    return minors <= 1;
  }

  public hasNonPawnMaterial(color: 0 | 1): boolean {
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p === EMPTY || getPieceColor(p) !== color) continue;
      const pt = p & 7;
      if (pt === PT_KNIGHT || pt === PT_BISHOP || pt === PT_ROOK || pt === PT_QUEEN) {
        return true;
      }
    }
    return false;
  }

  public toLegalMoveDto(move: number): ChessLegalMove {
    const flags = moveFlags(move);
    const cap = moveCapturedType(move);
    const promo = movePromotionType(move);
    const dto: ChessLegalMove = {
      from: squareIndexToAlgebraic(moveFrom(move)),
      to: squareIndexToAlgebraic(moveTo(move)),
      piece: pieceTypeToChar(movePieceType(move)),
    };
    if (cap !== 0) dto.captured = pieceTypeToChar(cap);
    if (promo !== 0) dto.promotion = promotionTypeToChar(promo);
    if ((flags & MOVE_FLAG_CASTLE_K) !== 0) dto.isCastling = 'k';
    else if ((flags & MOVE_FLAG_CASTLE_Q) !== 0) dto.isCastling = 'q';
    if ((flags & MOVE_FLAG_EN_PASSANT) !== 0) dto.isEnPassant = true;
    return dto;
  }

  /**
   * Compute exact FIDE Standard Algebraic Notation (SAN) for a legal move BEFORE applying it.
   */
  public formatMoveToSan(move: number, allLegalMoves?: number[]): {
    san: string;
    isCheck: boolean;
    isCheckmate: boolean;
  } {
    const from = moveFrom(move);
    const to = moveTo(move);
    const pt = movePieceType(move);
    const promo = movePromotionType(move);
    const flags = moveFlags(move);
    const isCapture = (flags & MOVE_FLAG_CAPTURE) !== 0;

    let san = '';

    if ((flags & MOVE_FLAG_CASTLE_K) !== 0) {
      san = 'O-O';
    } else if ((flags & MOVE_FLAG_CASTLE_Q) !== 0) {
      san = 'O-O-O';
    } else {
      const fromFile = from & 7;
      const fromRank = from >> 3;
      const toAlg = squareIndexToAlgebraic(to);

      if (pt === PT_PAWN) {
        if (isCapture) {
          san += `${CHESS_FILES[fromFile]}x${toAlg}`;
        } else {
          san += toAlg;
        }
        if (promo !== 0) {
          const promoLetter = pieceTypeToChar(promo).toUpperCase();
          san += `=${promoLetter}`;
        }
      } else {
        const pieceLetter = pieceTypeToChar(pt).toUpperCase();
        san += pieceLetter;

        // Disambiguation if another identical piece can legally move to the same target square
        const legal = allLegalMoves ?? this.generateLegalMoves();
        let ambiguous = false;
        let sameFile = false;
        let sameRank = false;
        for (let i = 0; i < legal.length; i++) {
          const other = legal[i];
          if (other === move) continue;
          if (moveTo(other) === to && movePieceType(other) === pt) {
            const oFrom = moveFrom(other);
            if (oFrom !== from) {
              ambiguous = true;
              if ((oFrom & 7) === fromFile) sameFile = true;
              if ((oFrom >> 3) === fromRank) sameRank = true;
            }
          }
        }

        if (ambiguous) {
          if (!sameFile) {
            san += CHESS_FILES[fromFile];
          } else if (!sameRank) {
            san += CHESS_RANKS[fromRank];
          } else {
            san += `${CHESS_FILES[fromFile]}${CHESS_RANKS[fromRank]}`;
          }
        }

        if (isCapture) san += 'x';
        san += toAlg;
      }
    }

    // Check / Checkmate suffix
    this.makeMoveFast(move);
    const isCheck = this.isInCheck(this.sideToMove);
    let isCheckmate = false;
    if (isCheck) {
      const responses = this.generateLegalMoves();
      if (responses.length === 0) {
        isCheckmate = true;
        san += '#';
      } else {
        san += '+';
      }
    }
    this.unmakeMoveFast(move);

    return { san, isCheck, isCheckmate };
  }
}
