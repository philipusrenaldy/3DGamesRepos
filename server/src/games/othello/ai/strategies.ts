import {
  applyMoveFast,
  countDiscs,
  FAST_BLACK,
  FAST_WHITE,
  FastBoard,
  FastSide,
  getFlipsWithSteps,
  getLegalMoveIndicesFast,
  undoMoveFast,
} from '../OthelloBoard';
import {
  evaluatePositional,
  evaluateUnbeatable,
  OTHELLO_POSITIONAL_WEIGHTS,
} from './evaluation';
import { OthelloBotContext, OthelloBotStrategy } from './types';

const INF = 1_000_000_000;
const EXACT_WIN_BASE = 200_000;
const ENDGAME_EXACT_EMPTY_THRESHOLD = 10;

// ===================== ZOBRIST HASHING & TRANSPOSITION TABLE =====================
// Menggunakan pasangan 2x 32-bit unsigned integer (hi, lo) agar sangat cepat di V8 tanpa BigInt overhead
const ZOBRIST_HI = new Uint32Array(64 * 2);
const ZOBRIST_LO = new Uint32Array(64 * 2);
let ZOBRIST_SIDE_HI = 0;
let ZOBRIST_SIDE_LO = 0;

(() => {
  // Deterministic xorshift32 PRNG
  let seed = 0x5f3759df;
  const nextU32 = (): number => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 0;
  };
  for (let i = 0; i < 64 * 2; i++) {
    ZOBRIST_HI[i] = nextU32();
    ZOBRIST_LO[i] = nextU32();
  }
  ZOBRIST_SIDE_HI = nextU32();
  ZOBRIST_SIDE_LO = nextU32();
})();

function computeBoardHashKey(board: FastBoard, side: FastSide): string {
  let hi = side === FAST_BLACK ? ZOBRIST_SIDE_HI : 0;
  let lo = side === FAST_BLACK ? ZOBRIST_SIDE_LO : 0;
  for (let i = 0; i < 64; i++) {
    const v = board[i];
    if (v === FAST_BLACK) {
      hi ^= ZOBRIST_HI[i];
      lo ^= ZOBRIST_LO[i];
    } else if (v === FAST_WHITE) {
      hi ^= ZOBRIST_HI[64 + i];
      lo ^= ZOBRIST_LO[64 + i];
    }
  }
  return `${hi}:${lo}`;
}

const enum TTFlag {
  EXACT = 0,
  LOWER = 1,
  UPPER = 2,
}

interface TTEntry {
  depth: number;
  score: number;
  flag: TTFlag;
  bestMove: number;
}

const MAX_TT_SIZE = 120_000;

function orderMoves(moves: number[], ttBestMove: number): number[] {
  if (moves.length <= 1) return moves;
  return moves.sort((a, b) => {
    if (a === ttBestMove) return -1;
    if (b === ttBestMove) return 1;
    return OTHELLO_POSITIONAL_WEIGHTS[b] - OTHELLO_POSITIONAL_WEIGHTS[a];
  });
}

// ===================== 1. EASY: RANDOM LEGAL MOVE =====================
export class EasyOthelloStrategy implements OthelloBotStrategy {
  readonly difficulty = 'easy' as const;

  chooseMove(ctx: OthelloBotContext): number | null {
    const moves = getLegalMoveIndicesFast(ctx.board, ctx.side);
    if (moves.length === 0) return null;
    const rng = ctx.rng ?? Math.random;
    return moves[Math.floor(rng() * moves.length)];
  }
}

// ===================== 2. MEDIUM: GREEDY (MOST FLIPS THIS TURN) =====================
export class MediumOthelloStrategy implements OthelloBotStrategy {
  readonly difficulty = 'medium' as const;

  chooseMove(ctx: OthelloBotContext): number | null {
    const moves = getLegalMoveIndicesFast(ctx.board, ctx.side);
    if (moves.length === 0) return null;

    let bestFlips = -1;
    let bestMoves: number[] = [];

    for (const move of moves) {
      const flips = getFlipsWithSteps(ctx.board, move, ctx.side).flippedIndices.length;
      if (flips > bestFlips) {
        bestFlips = flips;
        bestMoves = [move];
      } else if (flips === bestFlips) {
        bestMoves.push(move);
      }
    }

    const rng = ctx.rng ?? Math.random;
    return bestMoves[Math.floor(rng() * bestMoves.length)];
  }
}

// ===================== 3. HARD: ALPHA-BETA DEPTH 4 + POSITIONAL WEIGHT MATRIX =====================
export class HardOthelloStrategy implements OthelloBotStrategy {
  readonly difficulty = 'hard' as const;

  private negamax(
    board: FastBoard,
    depth: number,
    alpha: number,
    beta: number,
    side: FastSide,
    passedPrev: boolean
  ): number {
    if (depth <= 0) {
      return evaluatePositional(board, side);
    }

    const moves = getLegalMoveIndicesFast(board, side);
    if (moves.length === 0) {
      if (passedPrev) {
        const counts = countDiscs(board);
        const diff = side === FAST_BLACK ? counts.black - counts.white : counts.white - counts.black;
        if (diff > 0) return 50_000 + diff * 100;
        if (diff < 0) return -50_000 + diff * 100;
        return 0;
      }
      return -this.negamax(board, depth - 1, -beta, -alpha, (-side) as FastSide, true);
    }

    orderMoves(moves, -1);

    let best = -INF;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const flipped = applyMoveFast(board, move, side);
      const val = -this.negamax(board, depth - 1, -beta, -alpha, (-side) as FastSide, false);
      undoMoveFast(board, move, side, flipped);

      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }

    return best;
  }

  chooseMove(ctx: OthelloBotContext): number | null {
    const board = new Int8Array(ctx.board);
    const moves = getLegalMoveIndicesFast(board, ctx.side);
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    orderMoves(moves, -1);

    let bestMove = moves[0];
    let bestScore = -INF;
    let alpha = -INF;
    const beta = INF;

    // Depth 4 total (root ply + 3 recursive plies)
    const searchDepth = 3;

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const flipped = applyMoveFast(board, move, ctx.side);
      const score = -this.negamax(
        board,
        searchDepth,
        -beta,
        -alpha,
        (-ctx.side) as FastSide,
        false
      );
      undoMoveFast(board, move, ctx.side, flipped);

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
    }

    return bestMove;
  }
}

// ===================== 4. UNBEATABLE: ITERATIVE DEEPENING DEPTH 6+ & ENDGAME EXACT SOLVER =====================
export class UnbeatableOthelloStrategy implements OthelloBotStrategy {
  readonly difficulty = 'unbeatable' as const;

  /**
   * Endgame Exact Solver (sisa kotak kosong <= 10):
   * Menelusuri seluruh cabang hingga akhir permainan secara eksak dengan Alpha-Beta + TT.
   */
  private solveEndgameExact(
    board: FastBoard,
    side: FastSide,
    emptyCount: number,
    alpha: number,
    beta: number,
    passedPrev: boolean,
    tt: Map<string, TTEntry>
  ): number {
    if (emptyCount === 0) {
      const counts = countDiscs(board);
      const diff = side === FAST_BLACK ? counts.black - counts.white : counts.white - counts.black;
      return diff;
    }

    const alphaOrig = alpha;
    const key = computeBoardHashKey(board, side);
    const cached = tt.get(key);
    if (cached && cached.depth >= emptyCount) {
      if (cached.flag === TTFlag.EXACT) return cached.score;
      if (cached.flag === TTFlag.LOWER) alpha = Math.max(alpha, cached.score);
      else if (cached.flag === TTFlag.UPPER) beta = Math.min(beta, cached.score);
      if (alpha >= beta) return cached.score;
    }

    const moves = getLegalMoveIndicesFast(board, side);
    if (moves.length === 0) {
      if (passedPrev) {
        const counts = countDiscs(board);
        const diff = side === FAST_BLACK ? counts.black - counts.white : counts.white - counts.black;
        return diff;
      }
      return -this.solveEndgameExact(
        board,
        (-side) as FastSide,
        emptyCount,
        -beta,
        -alpha,
        true,
        tt
      );
    }

    orderMoves(moves, cached?.bestMove ?? -1);

    let bestScore = -INF;
    let bestMove = moves[0];

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const flipped = applyMoveFast(board, move, side);
      const val = -this.solveEndgameExact(
        board,
        (-side) as FastSide,
        emptyCount - 1,
        -beta,
        -alpha,
        false,
        tt
      );
      undoMoveFast(board, move, side, flipped);

      if (val > bestScore) {
        bestScore = val;
        bestMove = move;
      }
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }

    if (tt.size < MAX_TT_SIZE) {
      let flag = TTFlag.EXACT;
      if (bestScore <= alphaOrig) flag = TTFlag.UPPER;
      else if (bestScore >= beta) flag = TTFlag.LOWER;
      tt.set(key, { depth: emptyCount, score: bestScore, flag, bestMove });
    }

    return bestScore;
  }

  /**
   * Negamax Alpha-Beta dengan Transposition Table & batas waktu aman untuk Iterative Deepening.
   */
  private searchMidgame(
    board: FastBoard,
    depth: number,
    emptyCount: number,
    alpha: number,
    beta: number,
    side: FastSide,
    passedPrev: boolean,
    tt: Map<string, TTEntry>,
    deadlineMs: number,
    state: { aborted: boolean; nodes: number }
  ): number {
    if (state.aborted) return 0;
    state.nodes++;
    if ((state.nodes & 1023) === 0 && Date.now() >= deadlineMs) {
      state.aborted = true;
      return 0;
    }

    if (emptyCount === 0) {
      const counts = countDiscs(board);
      const diff = side === FAST_BLACK ? counts.black - counts.white : counts.white - counts.black;
      if (diff > 0) return EXACT_WIN_BASE + diff * 100;
      if (diff < 0) return -EXACT_WIN_BASE + diff * 100;
      return 0;
    }

    if (depth <= 0) {
      return evaluateUnbeatable(board, side);
    }

    const alphaOrig = alpha;
    const key = computeBoardHashKey(board, side);
    const cached = tt.get(key);
    if (cached && cached.depth >= depth) {
      if (cached.flag === TTFlag.EXACT) return cached.score;
      if (cached.flag === TTFlag.LOWER) alpha = Math.max(alpha, cached.score);
      else if (cached.flag === TTFlag.UPPER) beta = Math.min(beta, cached.score);
      if (alpha >= beta) return cached.score;
    }

    const moves = getLegalMoveIndicesFast(board, side);
    if (moves.length === 0) {
      if (passedPrev) {
        const counts = countDiscs(board);
        const diff = side === FAST_BLACK ? counts.black - counts.white : counts.white - counts.black;
        if (diff > 0) return EXACT_WIN_BASE + diff * 100;
        if (diff < 0) return -EXACT_WIN_BASE + diff * 100;
        return 0;
      }
      return -this.searchMidgame(
        board,
        depth - 1,
        emptyCount,
        -beta,
        -alpha,
        (-side) as FastSide,
        true,
        tt,
        deadlineMs,
        state
      );
    }

    orderMoves(moves, cached?.bestMove ?? -1);

    let bestScore = -INF;
    let bestMove = moves[0];

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const flipped = applyMoveFast(board, move, side);
      const val = -this.searchMidgame(
        board,
        depth - 1,
        emptyCount - 1,
        -beta,
        -alpha,
        (-side) as FastSide,
        false,
        tt,
        deadlineMs,
        state
      );
      undoMoveFast(board, move, side, flipped);

      if (state.aborted) return 0;

      if (val > bestScore) {
        bestScore = val;
        bestMove = move;
      }
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }

    if (tt.size < MAX_TT_SIZE) {
      let flag = TTFlag.EXACT;
      if (bestScore <= alphaOrig) flag = TTFlag.UPPER;
      else if (bestScore >= beta) flag = TTFlag.LOWER;
      tt.set(key, { depth, score: bestScore, flag, bestMove });
    }

    return bestScore;
  }

  /**
   * Fungsi eksplisit Endgame Exact Solver agar dapat diuji langsung di unit test
   * (mengembalikan langkah terbaik dan selisih skor akhir eksak).
   */
  solveEndgameMove(
    boardInput: FastBoard,
    side: FastSide
  ): { move: number; exactDiff: number } | null {
    const board = new Int8Array(boardInput);
    const moves = getLegalMoveIndicesFast(board, side);
    if (moves.length === 0) return null;

    const { empty } = countDiscs(board);
    const tt = new Map<string, TTEntry>();
    orderMoves(moves, -1);

    let bestMove = moves[0];
    let bestDiff = -INF;
    let alpha = -65;
    const beta = 65;

    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const flipped = applyMoveFast(board, move, side);
      const diff = -this.solveEndgameExact(
        board,
        (-side) as FastSide,
        empty - 1,
        -beta,
        -alpha,
        false,
        tt
      );
      undoMoveFast(board, move, side, flipped);

      if (diff > bestDiff) {
        bestDiff = diff;
        bestMove = move;
      }
      if (diff > alpha) alpha = diff;
    }

    return { move: bestMove, exactDiff: bestDiff };
  }

  chooseMove(ctx: OthelloBotContext): number | null {
    const board = new Int8Array(ctx.board);
    const moves = getLegalMoveIndicesFast(board, ctx.side);
    if (moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    const { empty } = countDiscs(board);

    // 1. ENDGAME EXACT SOLVER saat sisa kotak kosong <= 10!
    if (empty <= ENDGAME_EXACT_EMPTY_THRESHOLD) {
      const solved = this.solveEndgameMove(board, ctx.side);
      if (solved) return solved.move;
    }

    // 2. ITERATIVE DEEPENING ALPHA-BETA DEPTH 6+
    const timeBudgetMs = ctx.timeBudgetMs ?? 200;
    const deadlineMs = Date.now() + timeBudgetMs;
    const tt = new Map<string, TTEntry>();

    let bestMove = moves[0];
    const maxDepth = Math.min(empty, 8);

    for (let depth = 2; depth <= maxDepth; depth++) {
      const ordered = orderMoves([...moves], bestMove);
      let iterBestMove = ordered[0];
      let iterBestScore = -INF;
      let alpha = -INF;
      const beta = INF;
      // Pastikan minimal depth 6 selesai (deadline lunak hanya berlaku setelah depth >= 6)
      const effectiveDeadline = depth <= 6 ? Date.now() + Math.max(timeBudgetMs, 1500) : deadlineMs;
      const searchState = { aborted: false, nodes: 0 };

      for (let i = 0; i < ordered.length; i++) {
        const move = ordered[i];
        const flipped = applyMoveFast(board, move, ctx.side);
        const val = -this.searchMidgame(
          board,
          depth - 1,
          empty - 1,
          -beta,
          -alpha,
          (-ctx.side) as FastSide,
          false,
          tt,
          effectiveDeadline,
          searchState
        );
        undoMoveFast(board, move, ctx.side, flipped);

        if (searchState.aborted) break;

        if (val > iterBestScore) {
          iterBestScore = val;
          iterBestMove = move;
        }
        if (val > alpha) alpha = val;
      }

      if (!searchState.aborted) {
        bestMove = iterBestMove;
        // Jika sudah menemukan kemenangan/kekalahan pasti, berhenti lebih awal
        if (Math.abs(iterBestScore) >= EXACT_WIN_BASE - 10_000) break;
      } else {
        break;
      }

      if (depth >= 6 && Date.now() >= deadlineMs) {
        break;
      }
    }

    return bestMove;
  }
}
