import { performance } from 'perf_hooks';
import {
  CENTER_OUT_COLS,
  ConnectFourBoard,
  FastSide,
  opponentFastSide,
} from '../ConnectFourBoard';
import { evaluateBoard } from './evaluation';
import { ConnectFourBotContext, ConnectFourBotDecision, ConnectFourBotStrategy } from './types';

const WIN_SCORE = 1_000_000;
const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;
const MAX_TT_ENTRIES = 65_536;

interface TTEntry {
  depth: number;
  score: number;
  flag: number;
  bestCol: number;
}

/**
 * Mesin pencari Negamax + Alpha-Beta Pruning dengan:
 * - Move ordering kolom tengah-ke-luar [3, 2, 4, 1, 5, 0, 6] + TT best-move first
 * - Transposition cache ringan berbasis kunci 53-bit Zobrist (tanpa alokasi string)
 * - Batas waktu aman (< 150ms di server)
 */
class AlphaBetaSearcher {
  private readonly tt = new Map<number, TTEntry>();
  private deadlineMs = Infinity;
  private aborted = false;
  nodesSearched = 0;

  searchBestColumn(
    board: ConnectFourBoard,
    side: FastSide,
    maxDepth: number,
    useTransposition: boolean,
    timeBudgetMs: number,
    iterativeDeepening: boolean
  ): { col: number; depthReached: number; nodesSearched: number } {
    this.nodesSearched = 0;
    this.aborted = false;
    this.deadlineMs =
      timeBudgetMs > 0 ? performance.now() + timeBudgetMs : Infinity;

    if (useTransposition && this.tt.size > MAX_TT_ENTRIES) {
      this.tt.clear();
    }

    const opp = opponentFastSide(side);

    // 1. Kemenangan langsung 1-langkah (selalu ambil segera!)
    const immediateWins = board.findImmediateWinningCols(side);
    if (immediateWins.length > 0) {
      return { col: immediateWins[0], depthReached: 1, nodesSearched: 7 };
    }

    // 2. Blokir ancaman langsung 3-berderet lawan (jika hanya 1 kolom wajib, langsung mainkan!)
    const oppWins = board.findImmediateWinningCols(opp);
    if (oppWins.length === 1) {
      return { col: oppWins[0], depthReached: 1, nodesSearched: 14 };
    }

    // Kumpulkan kolom valid urut tengah-ke-luar
    const validCols: number[] = [];
    for (let i = 0; i < CENTER_OUT_COLS.length; i++) {
      const col = CENTER_OUT_COLS[i];
      if (board.canDrop(col)) validCols.push(col);
    }
    if (validCols.length === 0) {
      return { col: 3, depthReached: 0, nodesSearched: 0 };
    }
    if (validCols.length === 1) {
      return { col: validCols[0], depthReached: 1, nodesSearched: 1 };
    }

    // Pembukaan papan kosong -> kolom tengah (3) terbukti optimal secara teoritis
    if (board.moveCount === 0) {
      return { col: 3, depthReached: maxDepth, nodesSearched: 1 };
    }

    let bestCol = validCols[0];
    let depthReached = 0;

    const startDepth = iterativeDeepening ? Math.min(3, maxDepth) : maxDepth;

    for (let depth = startDepth; depth <= maxDepth; depth++) {
      const iterResult = this.searchRoot(
        board,
        side,
        depth,
        validCols,
        bestCol,
        useTransposition
      );

      if (this.aborted) {
        break;
      }

      bestCol = iterResult.bestCol;
      depthReached = depth;

      // Jika sudah menemukan forced win, tidak perlu mencari lebih dalam
      if (iterResult.bestScore >= WIN_SCORE - 100) {
        break;
      }

      if (performance.now() >= this.deadlineMs) {
        break;
      }
    }

    return {
      col: bestCol,
      depthReached: Math.max(1, depthReached),
      nodesSearched: this.nodesSearched,
    };
  }

  private searchRoot(
    board: ConnectFourBoard,
    side: FastSide,
    depth: number,
    validCols: number[],
    prevBestCol: number,
    useTransposition: boolean
  ): { bestCol: number; bestScore: number } {
    const opp = opponentFastSide(side);
    // Urutkan prevBestCol paling awal agar cutoff alpha-beta maksimal
    const ordered: number[] = [];
    if (validCols.includes(prevBestCol)) {
      ordered.push(prevBestCol);
    }
    for (let i = 0; i < validCols.length; i++) {
      if (validCols[i] !== prevBestCol) ordered.push(validCols[i]);
    }

    let bestCol = ordered[0];
    let bestScore = -Infinity;
    let alpha = -WIN_SCORE * 2;
    const beta = WIN_SCORE * 2;

    for (let i = 0; i < ordered.length; i++) {
      const col = ordered[i];
      const row = board.drop(col, side);
      let score: number;

      if (board.checkWinAt(row, col, side)) {
        score = WIN_SCORE - 1;
      } else if (board.isFull()) {
        score = 0;
      } else {
        score = -this.negamax(
          board,
          opp,
          depth - 1,
          -beta,
          -alpha,
          1,
          useTransposition
        );
      }

      board.undo(col);

      if (this.aborted) {
        break;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCol = col;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    return { bestCol, bestScore };
  }

  private negamax(
    board: ConnectFourBoard,
    side: FastSide,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
    useTransposition: boolean
  ): number {
    this.nodesSearched += 1;
    if ((this.nodesSearched & 1023) === 0 && performance.now() >= this.deadlineMs) {
      this.aborted = true;
      return 0;
    }

    if (board.isFull()) {
      return 0;
    }

    // Cek kemenangan langsung 1-langkah (shortcut cepat di dalam tree)
    for (let i = 0; i < 7; i++) {
      const col = CENTER_OUT_COLS[i];
      if (board.canDrop(col)) {
        const row = board.drop(col, side);
        const won = board.checkWinAt(row, col, side);
        board.undo(col);
        if (won) {
          return WIN_SCORE - ply - 1;
        }
      }
    }

    if (depth <= 0) {
      return evaluateBoard(board, side);
    }

    const alphaOrig = alpha;
    let hashKey = 0;
    let ttBestCol = -1;

    if (useTransposition) {
      hashKey = board.getHashKey(side);
      const cached = this.tt.get(hashKey);
      if (cached) {
        ttBestCol = cached.bestCol;
        if (cached.depth >= depth) {
          if (cached.flag === TT_EXACT) {
            return cached.score;
          } else if (cached.flag === TT_LOWER) {
            if (cached.score > alpha) alpha = cached.score;
          } else if (cached.flag === TT_UPPER) {
            if (cached.score < beta) beta = cached.score;
          }
          if (alpha >= beta) {
            return cached.score;
          }
        }
      }
    }

    const opp = opponentFastSide(side);
    let bestScore = -WIN_SCORE * 2;
    let bestCol = -1;

    // Iterasi 1: coba TT best move terlebih dahulu
    if (ttBestCol >= 0 && board.canDrop(ttBestCol)) {
      board.drop(ttBestCol, side);
      const score = -this.negamax(
        board,
        opp,
        depth - 1,
        -beta,
        -alpha,
        ply + 1,
        useTransposition
      );
      board.undo(ttBestCol);

      if (this.aborted) return 0;

      bestScore = score;
      bestCol = ttBestCol;
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (useTransposition && this.tt.size < MAX_TT_ENTRIES) {
          this.tt.set(hashKey, { depth, score: bestScore, flag: TT_LOWER, bestCol });
        }
        return bestScore;
      }
    }

    // Iterasi 2: sisa kolom urut tengah-ke-luar [3, 2, 4, 1, 5, 0, 6]
    for (let i = 0; i < 7; i++) {
      const col = CENTER_OUT_COLS[i];
      if (col === ttBestCol || !board.canDrop(col)) continue;

      board.drop(col, side);
      const score = -this.negamax(
        board,
        opp,
        depth - 1,
        -beta,
        -alpha,
        ply + 1,
        useTransposition
      );
      board.undo(col);

      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestCol = col;
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        break;
      }
    }

    if (useTransposition) {
      if (this.tt.size >= MAX_TT_ENTRIES) {
        // Eviksi ringan: bersihkan cache bila penuh agar memori tetap ramping
        this.tt.clear();
      }
      const flag =
        bestScore <= alphaOrig
          ? TT_UPPER
          : bestScore >= beta
          ? TT_LOWER
          : TT_EXACT;
      this.tt.set(hashKey, { depth, score: bestScore, flag, bestCol });
    }

    return bestScore;
  }
}

/**
 * Easy: pilih kolom valid acak, namun sesekali (~35%) mengambil kemenangan langsung atau memblokir 3-berderet.
 */
class EasyConnectFourBot implements ConnectFourBotStrategy {
  readonly difficulty = 'easy' as const;

  chooseColumn(ctx: ConnectFourBotContext): ConnectFourBotDecision {
    const t0 = performance.now();
    const { board, side, rng } = ctx;
    const valid = board.getValidColumns();
    if (valid.length === 0) {
      return { col: 3, depthReached: 0, elapsedMs: 0, nodesSearched: 0 };
    }

    const opp = opponentFastSide(side);
    const immediateWins = board.findImmediateWinningCols(side);
    if (immediateWins.length > 0 && rng() < 0.45) {
      return {
        col: immediateWins[0],
        depthReached: 1,
        elapsedMs: performance.now() - t0,
        nodesSearched: 7,
      };
    }

    const oppThreats = board.findImmediateWinningCols(opp);
    if (oppThreats.length > 0 && rng() < 0.35) {
      return {
        col: oppThreats[0],
        depthReached: 1,
        elapsedMs: performance.now() - t0,
        nodesSearched: 14,
      };
    }

    const pick = valid[Math.floor(rng() * valid.length) % valid.length];
    return {
      col: pick,
      depthReached: 0,
      elapsedMs: performance.now() - t0,
      nodesSearched: valid.length,
    };
  }
}

/**
 * Medium: Minimax depth 2 (selalu ambil kemenangan langsung & blokir 3-berderet lawan).
 */
class MediumConnectFourBot implements ConnectFourBotStrategy {
  readonly difficulty = 'medium' as const;

  chooseColumn(ctx: ConnectFourBotContext): ConnectFourBotDecision {
    const t0 = performance.now();
    const clone = ctx.board.clone();
    const searcher = new AlphaBetaSearcher();
    const res = searcher.searchBestColumn(
      clone,
      ctx.side,
      2,
      false,
      ctx.timeBudgetMs ?? 60,
      false
    );
    return {
      col: res.col,
      depthReached: res.depthReached,
      elapsedMs: performance.now() - t0,
      nodesSearched: res.nodesSearched,
    };
  }
}

/**
 * Hard: Minimax + Alpha-Beta Pruning depth 5 dengan heuristik kontrol kolom tengah.
 */
class HardConnectFourBot implements ConnectFourBotStrategy {
  readonly difficulty = 'hard' as const;

  chooseColumn(ctx: ConnectFourBotContext): ConnectFourBotDecision {
    const t0 = performance.now();
    const clone = ctx.board.clone();
    const searcher = new AlphaBetaSearcher();
    const res = searcher.searchBestColumn(
      clone,
      ctx.side,
      5,
      true,
      ctx.timeBudgetMs ?? 90,
      false
    );
    return {
      col: res.col,
      depthReached: res.depthReached,
      elapsedMs: performance.now() - t0,
      nodesSearched: res.nodesSearched,
    };
  }
}

/**
 * Unbeatable: Minimax + Alpha-Beta Pruning depth 8 dengan move ordering tengah-ke-luar
 * dan transposition cache ringan agar tetap instan < 150ms di server.
 */
class UnbeatableConnectFourBot implements ConnectFourBotStrategy {
  readonly difficulty = 'unbeatable' as const;

  chooseColumn(ctx: ConnectFourBotContext): ConnectFourBotDecision {
    const t0 = performance.now();
    const clone = ctx.board.clone();
    const searcher = new AlphaBetaSearcher();
    const budget = Math.min(ctx.timeBudgetMs ?? 115, 130);
    const res = searcher.searchBestColumn(clone, ctx.side, 8, true, budget, true);
    return {
      col: res.col,
      depthReached: res.depthReached,
      elapsedMs: performance.now() - t0,
      nodesSearched: res.nodesSearched,
    };
  }
}

export const EASY_CONNECT_FOUR_BOT = new EasyConnectFourBot();
export const MEDIUM_CONNECT_FOUR_BOT = new MediumConnectFourBot();
export const HARD_CONNECT_FOUR_BOT = new HardConnectFourBot();
export const UNBEATABLE_CONNECT_FOUR_BOT = new UnbeatableConnectFourBot();
