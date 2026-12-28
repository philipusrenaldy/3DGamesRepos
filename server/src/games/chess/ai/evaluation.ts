import {
  ChessBoard,
  COLOR_BLACK,
  COLOR_WHITE,
  EMPTY,
  getPieceColor,
  PT_BISHOP,
  PT_KING,
  PT_KNIGHT,
  PT_PAWN,
  PT_QUEEN,
  PT_ROOK,
} from '../ChessBoard';

/** Basic material values (centipawns) for Medium AI */
export const BASIC_MATERIAL = [0, 100, 320, 330, 500, 900, 20000];

/** PeSTO tapered middlegame & endgame material values */
const MG_VALUE = [0, 82, 337, 365, 477, 1025, 0];
const EG_VALUE = [0, 94, 281, 297, 512, 936, 0];
const GAME_PHASE_INC = [0, 0, 1, 1, 2, 4, 0];

// Piece-Square Tables defined from White's perspective (rank 8 at top -> rank 1 at bottom in readable layout,
// converted to board index rank*8+file at startup).

function flipRankTable(topDown: number[]): Int16Array {
  const out = new Int16Array(64);
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      // topDown row 0 is rank 8 (rank index 7)
      const boardRank = 7 - r;
      out[(boardRank << 3) | f] = topDown[r * 8 + f];
    }
  }
  return out;
}

const MG_PAWN_TABLE = flipRankTable([
  0, 0, 0, 0, 0, 0, 0, 0,
  98, 134, 61, 95, 68, 126, 34, -11,
  -6, 7, 26, 31, 65, 56, 25, -20,
  -14, 13, 6, 21, 23, 12, 17, -23,
  -27, -2, -5, 12, 17, 6, 10, -25,
  -26, -4, -4, -10, 3, 3, 33, -12,
  -35, -1, -20, -23, -15, 24, 38, -22,
  0, 0, 0, 0, 0, 0, 0, 0,
]);

const EG_PAWN_TABLE = flipRankTable([
  0, 0, 0, 0, 0, 0, 0, 0,
  178, 173, 158, 134, 147, 132, 165, 187,
  94, 100, 85, 67, 56, 53, 82, 84,
  32, 24, 13, 5, -2, 4, 17, 17,
  13, 9, -3, -7, -7, -8, 3, -1,
  4, 7, -6, 1, 0, -5, -1, -8,
  13, 8, 8, 10, 13, 0, 2, -7,
  0, 0, 0, 0, 0, 0, 0, 0,
]);

const MG_KNIGHT_TABLE = flipRankTable([
  -167, -89, -34, -49, 61, -97, -15, -107,
  -73, -41, 72, 36, 23, 62, 7, -17,
  -47, 60, 37, 65, 84, 129, 73, 44,
  -9, 17, 19, 53, 37, 69, 18, 22,
  -13, 4, 16, 13, 28, 19, 21, -8,
  -23, -9, 12, 10, 19, 17, 25, -16,
  -29, -53, -12, -3, -1, 18, -14, -19,
  -105, -21, -58, -33, -17, -28, -19, -23,
]);

const EG_KNIGHT_TABLE = flipRankTable([
  -58, -38, -13, -28, -31, -27, -63, -99,
  -25, -8, -25, -2, -9, -25, -24, -52,
  -24, -20, 10, 9, -1, -9, -19, -41,
  -17, 3, 22, 22, 22, 11, 8, -18,
  -18, -6, 16, 25, 16, 17, 4, -18,
  -23, -3, -1, 15, 10, -3, -20, -22,
  -42, -20, -10, -5, -2, -20, -23, -44,
  -29, -51, -23, -15, -22, -18, -50, -64,
]);

const MG_BISHOP_TABLE = flipRankTable([
  -29, 4, -82, -37, -25, -42, 7, -8,
  -26, 16, -18, -13, 30, 59, 18, -47,
  -16, 37, 43, 40, 35, 50, 37, -2,
  -4, 5, 19, 50, 37, 37, 7, -2,
  -6, 13, 13, 26, 34, 12, 10, 4,
  0, 15, 15, 15, 14, 27, 18, 10,
  4, 15, 16, 0, 7, 21, 33, 1,
  -33, -3, -14, -21, -13, -12, -39, -21,
]);

const EG_BISHOP_TABLE = flipRankTable([
  -14, -21, -11, -8, -7, -9, -17, -24,
  -8, -4, 7, -12, -3, -13, -4, -14,
  2, -8, 0, -1, -2, 6, 0, 4,
  -3, 9, 12, 9, 14, 10, 3, 2,
  -6, 3, 13, 19, 7, 10, -3, -9,
  -12, -3, 8, 10, 13, 3, -7, -15,
  -14, -18, -7, -1, 4, -9, -15, -27,
  -23, -9, -23, -5, -9, -16, -5, -17,
]);

const MG_ROOK_TABLE = flipRankTable([
  32, 42, 32, 51, 63, 9, 31, 43,
  27, 32, 58, 62, 80, 67, 26, 44,
  -5, 19, 26, 36, 17, 45, 61, 16,
  -24, -11, 7, 26, 24, 35, -8, -20,
  -36, -26, -12, -1, 9, -7, 6, -23,
  -45, -25, -16, -17, 3, 0, -5, -33,
  -44, -16, -20, -9, -1, 11, -6, -71,
  -19, -13, 1, 17, 16, 7, -37, -26,
]);

const EG_ROOK_TABLE = flipRankTable([
  13, 10, 18, 15, 12, 12, 8, 5,
  11, 13, 13, 11, -3, 3, 8, 3,
  7, 7, 7, 5, 4, -3, -5, -3,
  4, 3, 13, 1, 2, 1, -1, 2,
  3, 5, 8, 4, -5, -6, -8, -11,
  -4, 0, -5, -1, -7, -12, -8, -16,
  -6, -6, 0, 2, -9, -9, -11, -3,
  -9, 2, 3, -1, -5, -13, 4, -20,
]);

const MG_QUEEN_TABLE = flipRankTable([
  -28, 0, 29, 12, 59, 44, 43, 45,
  -24, -39, -5, 1, -16, 57, 28, 54,
  -13, -17, 7, 8, 29, 56, 47, 57,
  -27, -27, -16, -16, -1, 17, -2, 1,
  -9, -26, -9, -10, -2, -4, 3, -3,
  -14, 2, -11, -2, -5, 2, 14, 5,
  -35, -8, 11, 2, 8, 15, -3, 1,
  -1, -18, -9, 10, -15, -25, -31, -50,
]);

const EG_QUEEN_TABLE = flipRankTable([
  -9, 22, 22, 27, 27, 19, 10, 20,
  -17, 20, 32, 41, 58, 25, 30, 0,
  -20, 6, 9, 49, 47, 35, 19, 9,
  3, 22, 24, 45, 57, 40, 57, 36,
  -18, 28, 19, 47, 31, 34, 39, 23,
  -16, -27, 15, 6, 9, 17, 10, 5,
  -22, -23, -30, -16, -16, -23, -36, -32,
  -33, -28, -22, -43, -5, -32, -20, -41,
]);

const MG_KING_TABLE = flipRankTable([
  -65, 23, 16, -15, -56, -34, 2, 13,
  29, -1, -20, -7, -8, -4, -38, -29,
  -9, 24, 2, -16, -20, 6, 22, -22,
  -17, -20, -12, -27, -30, -25, -14, -36,
  -49, -1, -27, -39, -46, -44, -33, -51,
  -14, -14, -22, -46, -44, -30, -15, -27,
  1, 7, -8, -64, -43, -16, 9, 8,
  -15, 36, 12, -54, 8, -28, 24, 14,
]);

const EG_KING_TABLE = flipRankTable([
  -74, -35, -18, -18, -11, 15, 4, -17,
  -12, 17, 14, 17, 17, 38, 23, 11,
  10, 17, 23, 15, 20, 45, 44, 13,
  -8, 22, 24, 27, 26, 33, 26, 3,
  -18, -4, 21, 24, 27, 23, 9, -11,
  -19, -3, 11, 21, 23, 16, 7, -9,
  -27, -11, 4, 13, 14, 4, -5, -17,
  -53, -34, -21, -11, -28, -14, -24, -43,
]);

const MG_PST: (Int16Array | null)[] = [
  null,
  MG_PAWN_TABLE,
  MG_KNIGHT_TABLE,
  MG_BISHOP_TABLE,
  MG_ROOK_TABLE,
  MG_QUEEN_TABLE,
  MG_KING_TABLE,
];

const EG_PST: (Int16Array | null)[] = [
  null,
  EG_PAWN_TABLE,
  EG_KNIGHT_TABLE,
  EG_BISHOP_TABLE,
  EG_ROOK_TABLE,
  EG_QUEEN_TABLE,
  EG_KING_TABLE,
];

/**
 * Basic material evaluation from side-to-move's perspective (for Medium level).
 */
export function evaluateMaterialBasic(chess: ChessBoard): number {
  const b = chess.board;
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p === EMPTY) continue;
    const pt = p & 7;
    const val = BASIC_MATERIAL[pt];
    if (getPieceColor(p) === COLOR_WHITE) score += val;
    else score -= val;
  }
  return chess.sideToMove === COLOR_WHITE ? score : -score;
}

/**
 * PeSTO tapered PST + material evaluation (for Hard level).
 */
export function evaluateHard(chess: ChessBoard): number {
  const b = chess.board;
  let mgWhite = 0;
  let mgBlack = 0;
  let egWhite = 0;
  let egBlack = 0;
  let gamePhase = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p === EMPTY) continue;
    const pt = p & 7;
    gamePhase += GAME_PHASE_INC[pt];

    if (getPieceColor(p) === COLOR_WHITE) {
      mgWhite += MG_VALUE[pt] + MG_PST[pt]![sq];
      egWhite += EG_VALUE[pt] + EG_PST[pt]![sq];
    } else {
      const mirrorSq = sq ^ 56;
      mgBlack += MG_VALUE[pt] + MG_PST[pt]![mirrorSq];
      egBlack += EG_VALUE[pt] + EG_PST[pt]![mirrorSq];
    }
  }

  const mgPhase = gamePhase > 24 ? 24 : gamePhase;
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  const egScore = egWhite - egBlack;
  const score = ((mgScore * mgPhase + egScore * egPhase) / 24) | 0;

  return chess.sideToMove === COLOR_WHITE ? score : -score;
}

/**
 * Grandmaster evaluation (for Unbeatable level):
 * Tapered PeSTO PST + Bishop Pair + Passed Pawns + Pawn Structure (Doubled/Isolated)
 * + Rook on Open/Semi-Open File + Tempo Bonus + Endgame Mop-Up King Centralization.
 */
export function evaluateUnbeatable(chess: ChessBoard): number {
  const b = chess.board;
  let mgWhite = 0;
  let mgBlack = 0;
  let egWhite = 0;
  let egBlack = 0;
  let gamePhase = 0;

  let whiteBishops = 0;
  let blackBishops = 0;
  const whitePawnFiles = new Uint8Array(8);
  const blackPawnFiles = new Uint8Array(8);
  const whitePawnMaxRank = new Int8Array(8).fill(-1);
  const blackPawnMinRank = new Int8Array(8).fill(8);
  const whiteRooks: number[] = [];
  const blackRooks: number[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p === EMPTY) continue;
    const pt = p & 7;
    const rank = sq >> 3;
    const file = sq & 7;
    gamePhase += GAME_PHASE_INC[pt];

    if (getPieceColor(p) === COLOR_WHITE) {
      mgWhite += MG_VALUE[pt] + MG_PST[pt]![sq];
      egWhite += EG_VALUE[pt] + EG_PST[pt]![sq];
      if (pt === PT_BISHOP) whiteBishops += 1;
      else if (pt === PT_PAWN) {
        whitePawnFiles[file] += 1;
        if (rank > whitePawnMaxRank[file]) whitePawnMaxRank[file] = rank;
      } else if (pt === PT_ROOK) {
        whiteRooks.push(file);
      }
    } else {
      const mirrorSq = sq ^ 56;
      mgBlack += MG_VALUE[pt] + MG_PST[pt]![mirrorSq];
      egBlack += EG_VALUE[pt] + EG_PST[pt]![mirrorSq];
      if (pt === PT_BISHOP) blackBishops += 1;
      else if (pt === PT_PAWN) {
        blackPawnFiles[file] += 1;
        if (rank < blackPawnMinRank[file]) blackPawnMinRank[file] = rank;
      } else if (pt === PT_ROOK) {
        blackRooks.push(file);
      }
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) {
    mgWhite += 30;
    egWhite += 48;
  }
  if (blackBishops >= 2) {
    mgBlack += 30;
    egBlack += 48;
  }

  // Pawn structure: doubled, isolated, and passed pawns
  const passedBonusEg = [0, 10, 18, 30, 52, 85, 135, 0];
  const passedBonusMg = [0, 5, 10, 16, 28, 46, 75, 0];

  for (let f = 0; f < 8; f++) {
    if (whitePawnFiles[f] > 1) {
      mgWhite -= 12 * (whitePawnFiles[f] - 1);
      egWhite -= 18 * (whitePawnFiles[f] - 1);
    }
    if (whitePawnFiles[f] > 0) {
      const hasNeighbor =
        (f > 0 && whitePawnFiles[f - 1] > 0) || (f < 7 && whitePawnFiles[f + 1] > 0);
      if (!hasNeighbor) {
        mgWhite -= 14;
        egWhite -= 16;
      }
      const r = whitePawnMaxRank[f];
      const blockedByEnemy =
        (blackPawnMinRank[f] > r && blackPawnFiles[f] > 0) ||
        (f > 0 && blackPawnMinRank[f - 1] > r && blackPawnFiles[f - 1] > 0) ||
        (f < 7 && blackPawnMinRank[f + 1] > r && blackPawnFiles[f + 1] > 0);
      if (!blockedByEnemy) {
        mgWhite += passedBonusMg[r];
        egWhite += passedBonusEg[r];
      }
    }

    if (blackPawnFiles[f] > 1) {
      mgBlack -= 12 * (blackPawnFiles[f] - 1);
      egBlack -= 18 * (blackPawnFiles[f] - 1);
    }
    if (blackPawnFiles[f] > 0) {
      const hasNeighbor =
        (f > 0 && blackPawnFiles[f - 1] > 0) || (f < 7 && blackPawnFiles[f + 1] > 0);
      if (!hasNeighbor) {
        mgBlack -= 14;
        egBlack -= 16;
      }
      const r = blackPawnMinRank[f];
      const advRank = 7 - r;
      const blockedByEnemy =
        (whitePawnMaxRank[f] < r && whitePawnFiles[f] > 0) ||
        (f > 0 && whitePawnMaxRank[f - 1] < r && whitePawnFiles[f - 1] > 0) ||
        (f < 7 && whitePawnMaxRank[f + 1] < r && whitePawnFiles[f + 1] > 0);
      if (!blockedByEnemy) {
        mgBlack += passedBonusMg[advRank];
        egBlack += passedBonusEg[advRank];
      }
    }
  }

  // Rooks on open / semi-open files
  for (let i = 0; i < whiteRooks.length; i++) {
    const f = whiteRooks[i];
    if (whitePawnFiles[f] === 0) {
      const bonus = blackPawnFiles[f] === 0 ? 24 : 12;
      mgWhite += bonus;
      egWhite += bonus >> 1;
    }
  }
  for (let i = 0; i < blackRooks.length; i++) {
    const f = blackRooks[i];
    if (blackPawnFiles[f] === 0) {
      const bonus = whitePawnFiles[f] === 0 ? 24 : 12;
      mgBlack += bonus;
      egBlack += bonus >> 1;
    }
  }

  // Tempo bonus
  if (chess.sideToMove === COLOR_WHITE) {
    mgWhite += 12;
    egWhite += 8;
  } else {
    mgBlack += 12;
    egBlack += 8;
  }

  const mgPhase = gamePhase > 24 ? 24 : gamePhase;
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  let egScore = egWhite - egBlack;

  // Endgame mop-up: drive losing king to corner & bring winning king closer
  if (egPhase >= 16 && Math.abs(egScore) > 250) {
    const wk = chess.kingSq[COLOR_WHITE];
    const bk = chess.kingSq[COLOR_BLACK];
    const wkR = wk >> 3;
    const wkF = wk & 7;
    const bkR = bk >> 3;
    const bkF = bk & 7;
    const kingDist = Math.abs(wkR - bkR) + Math.abs(wkF - bkF);

    if (egScore > 0) {
      const enemyCenterDist = Math.max(3 - bkR, bkR - 4) + Math.max(3 - bkF, bkF - 4);
      egScore += enemyCenterDist * 10 + (14 - kingDist) * 4;
    } else {
      const enemyCenterDist = Math.max(3 - wkR, wkR - 4) + Math.max(3 - wkF, wkF - 4);
      egScore -= enemyCenterDist * 10 + (14 - kingDist) * 4;
    }
  }

  const score = ((mgScore * mgPhase + egScore * egPhase) / 24) | 0;
  return chess.sideToMove === COLOR_WHITE ? score : -score;
}
