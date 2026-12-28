import type { CpuDifficulty, IBotStrategy } from '@3dgames/shared';
import {
  ChessBoard,
  MOVE_FLAG_CAPTURE,
  moveCapturedType,
  moveFlags,
  moveFrom,
  movePieceType,
  movePromotionType,
  moveTo,
  PT_QUEEN,
} from '../ChessBoard';
import {
  BASIC_MATERIAL,
  evaluateHard,
  evaluateMaterialBasic,
  evaluateUnbeatable,
} from './evaluation';
import { lookupOpeningBookMove } from './openingBook';
import {
  MATE_SCORE,
  MATE_THRESHOLD,
  TranspositionTable,
  TT_EXACT,
  TT_LOWER,
  TT_UPPER,
} from './transpositionTable';

export interface ChessBotContext {
  board: ChessBoard;
  timeBudgetMs?: number;
}

export interface ChessBotDecision {
  move: number;
  depthReached: number;
  nodesSearched: number;
  fromBook?: boolean;
  scoreCp?: number;
}

const INF = 100000;
const MAX_PLY = 64;

/** MVV-LVA score for move ordering */
function mvvLvaScore(move: number): number {
  let score = 0;
  const flags = moveFlags(move);
  const promo = movePromotionType(move);
  if ((flags & MOVE_FLAG_CAPTURE) !== 0) {
    const victim = moveCapturedType(move);
    const attacker = movePieceType(move);
    score += 100000 + victim * 100 - attacker;
  }
  if (promo !== 0) {
    score += 90000 + promo * 100;
  }
  return score;
}

function orderMovesBasic(moves: number[], ttMove = 0): void {
  const n = moves.length;
  const scores = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const m = moves[i];
    if (m === ttMove) {
      scores[i] = 10_000_000;
    } else {
      scores[i] = mvvLvaScore(m);
    }
  }
  // Insertion sort (very fast for typical 20-45 chess moves)
  for (let i = 1; i < n; i++) {
    const m = moves[i];
    const s = scores[i];
    let j = i - 1;
    while (j >= 0 && scores[j] < s) {
      moves[j + 1] = moves[j];
      scores[j + 1] = scores[j];
      j -= 1;
    }
    moves[j + 1] = m;
    scores[j + 1] = s;
  }
}

/**
 * TIER 1 — EASY:
 * Langkah legal acak dengan kecenderungan blunder ringan.
 */
export class EasyChessStrategy implements IBotStrategy<ChessBotContext, ChessBotDecision> {
  public readonly difficulty: CpuDifficulty = 'easy';

  public decideAction(ctx: ChessBotContext): ChessBotDecision {
    const chess = ctx.board.clone();
    const legal = chess.generateLegalMoves();
    if (legal.length === 0) {
      return { move: 0, depthReached: 0, nodesSearched: 0 };
    }
    if (legal.length === 1) {
      return { move: legal[0], depthReached: 1, nodesSearched: 1 };
    }

    const us = chess.sideToMove;
    const enemy = (us ^ 1) as 0 | 1;

    const blunderCandidates: number[] = [];
    const quietCandidates: number[] = [];
    const captureCandidates: number[] = [];

    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      const flags = moveFlags(m);
      const isCap = (flags & MOVE_FLAG_CAPTURE) !== 0;

      chess.makeMoveFast(m);
      const destAttacked = chess.isSquareAttacked(moveTo(m), enemy);
      chess.unmakeMoveFast(m);

      if (destAttacked && movePieceType(m) > 1) {
        blunderCandidates.push(m);
      }
      if (isCap) {
        captureCandidates.push(m);
      } else {
        quietCandidates.push(m);
      }
    }

    const roll = Math.random();
    let chosen: number;
    if (roll < 0.28 && blunderCandidates.length > 0) {
      // Kecenderungan blunder ringan (menaruh bidak di kotak terancam)
      chosen = blunderCandidates[Math.floor(Math.random() * blunderCandidates.length)];
    } else if (roll < 0.72 && quietCandidates.length > 0) {
      // Sering mengabaikan peluang makan bidak gratis dan jalan acak
      chosen = quietCandidates[Math.floor(Math.random() * quietCandidates.length)];
    } else if (roll < 0.9 && captureCandidates.length > 0) {
      chosen = captureCandidates[Math.floor(Math.random() * captureCandidates.length)];
    } else {
      chosen = legal[Math.floor(Math.random() * legal.length)];
    }

    return {
      move: chosen,
      depthReached: 1,
      nodesSearched: legal.length,
    };
  }
}

/**
 * TIER 2 — MEDIUM:
 * Minimax depth 2 dengan evaluasi nilai material dasar.
 */
export class MediumChessStrategy implements IBotStrategy<ChessBotContext, ChessBotDecision> {
  public readonly difficulty: CpuDifficulty = 'medium';

  public decideAction(ctx: ChessBotContext): ChessBotDecision {
    const chess = ctx.board.clone();
    const legal = chess.generateLegalMoves();
    if (legal.length === 0) return { move: 0, depthReached: 0, nodesSearched: 0 };
    if (legal.length === 1) return { move: legal[0], depthReached: 1, nodesSearched: 1 };

    let nodes = 0;

    const minimax = (depth: number, alpha: number, beta: number, ply: number): number => {
      nodes += 1;
      if (chess.isFiftyMoveDraw() || chess.isInsufficientMaterial() || chess.isSearchRepetition()) {
        return 0;
      }

      if (depth === 0) {
        return evaluateMaterialBasic(chess);
      }

      const moves = chess.generateLegalMoves();
      if (moves.length === 0) {
        if (chess.isInCheck(chess.sideToMove)) {
          return -MATE_SCORE + ply;
        }
        return 0; // Stalemate
      }

      orderMovesBasic(moves);
      let best = -INF;
      for (let i = 0; i < moves.length; i++) {
        chess.makeMoveFast(moves[i]);
        const score = -minimax(depth - 1, -beta, -alpha, ply + 1);
        chess.unmakeMoveFast(moves[i]);
        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    };

    orderMovesBasic(legal);
    let bestScore = -INF;
    let bestMoves: number[] = [];

    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      chess.makeMoveFast(m);
      // Depth 2 total: root (1) + opponent reply (1)
      let score = -minimax(1, -INF, INF, 1);
      chess.unmakeMoveFast(m);

      // Slight preference for queen promotion on ties & tiny noise for varied openings
      if (movePromotionType(m) === PT_QUEEN) score += 2;
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [m];
      } else if (score >= bestScore - 4) {
        bestMoves.push(m);
      }
    }

    const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? legal[0];
    return {
      move: chosen,
      depthReached: 2,
      nodesSearched: nodes,
      scoreCp: bestScore,
    };
  }
}

/**
 * TIER 3 — HARD:
 * Alpha-Beta Pruning depth 4 + Piece-Square Tables + Move Ordering.
 */
export class HardChessStrategy implements IBotStrategy<ChessBotContext, ChessBotDecision> {
  public readonly difficulty: CpuDifficulty = 'hard';

  public decideAction(ctx: ChessBotContext): ChessBotDecision {
    const chess = ctx.board.clone();
    const legal = chess.generateLegalMoves();
    if (legal.length === 0) return { move: 0, depthReached: 0, nodesSearched: 0 };
    if (legal.length === 1) return { move: legal[0], depthReached: 1, nodesSearched: 1 };

    let nodes = 0;
    const killer1 = new Int32Array(MAX_PLY);
    const killer2 = new Int32Array(MAX_PLY);

    const orderHardMoves = (moves: number[], ply: number): void => {
      const n = moves.length;
      const scores = new Int32Array(n);
      const k1 = killer1[ply];
      const k2 = killer2[ply];
      for (let i = 0; i < n; i++) {
        const m = moves[i];
        let sc = mvvLvaScore(m);
        if (sc === 0) {
          if (m === k1) sc = 50000;
          else if (m === k2) sc = 45000;
        }
        scores[i] = sc;
      }
      for (let i = 1; i < n; i++) {
        const m = moves[i];
        const s = scores[i];
        let j = i - 1;
        while (j >= 0 && scores[j] < s) {
          moves[j + 1] = moves[j];
          scores[j + 1] = scores[j];
          j -= 1;
        }
        moves[j + 1] = m;
        scores[j + 1] = s;
      }
    };

    const quiesce = (alpha: number, beta: number, qDepth: number): number => {
      nodes += 1;
      const standPat = evaluateHard(chess);
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
      if (qDepth >= 4) return alpha;

      const caps = chess.generateLegalMoves(true);
      if (caps.length === 0) return alpha;
      orderMovesBasic(caps);

      for (let i = 0; i < caps.length; i++) {
        chess.makeMoveFast(caps[i]);
        const score = -quiesce(-beta, -alpha, qDepth + 1);
        chess.unmakeMoveFast(caps[i]);
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    };

    const alphaBeta = (depth: number, alpha: number, beta: number, ply: number): number => {
      nodes += 1;
      if (
        ply > 0 &&
        (chess.isFiftyMoveDraw() || chess.isInsufficientMaterial() || chess.isSearchRepetition())
      ) {
        return 0;
      }

      if (depth === 0) {
        return quiesce(alpha, beta, 0);
      }

      const moves = chess.generateLegalMoves();
      if (moves.length === 0) {
        return chess.isInCheck(chess.sideToMove) ? -MATE_SCORE + ply : 0;
      }

      orderHardMoves(moves, ply);

      let best = -INF;
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        chess.makeMoveFast(m);
        const score = -alphaBeta(depth - 1, -beta, -alpha, ply + 1);
        chess.unmakeMoveFast(m);

        if (score > best) best = score;
        if (best > alpha) alpha = best;
        if (alpha >= beta) {
          if ((moveFlags(m) & MOVE_FLAG_CAPTURE) === 0 && movePromotionType(m) === 0) {
            if (killer1[ply] !== m) {
              killer2[ply] = killer1[ply];
              killer1[ply] = m;
            }
          }
          break;
        }
      }
      return best;
    };

    orderHardMoves(legal, 0);
    let bestMove = legal[0];
    let bestScore = -INF;
    let alpha = -INF;
    const beta = INF;

    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      chess.makeMoveFast(m);
      const score = -alphaBeta(3, -beta, -alpha, 1);
      chess.unmakeMoveFast(m);

      if (score > bestScore) {
        bestScore = score;
        bestMove = m;
      }
      if (bestScore > alpha) {
        alpha = bestScore;
      }
    }

    return {
      move: bestMove,
      depthReached: 4,
      nodesSearched: nodes,
      scoreCp: bestScore,
    };
  }
}

/**
 * TIER 4 — UNBEATABLE:
 * Iterative Deepening Alpha-Beta (depth 6+ / batas waktu 1.5 detik)
 * + Zobrist Transposition Table + Quiescence Search + Opening Book
 * + Null-Move Pruning + Late Move Reductions + Killer/History Ordering.
 */
export class UnbeatableChessStrategy
  implements IBotStrategy<ChessBotContext, ChessBotDecision>
{
  public readonly difficulty: CpuDifficulty = 'unbeatable';
  private readonly tt = new TranspositionTable(18); // 262,144 entries

  public decideAction(ctx: ChessBotContext): ChessBotDecision {
    const chess = ctx.board.clone();
    const legal = chess.generateLegalMoves();
    if (legal.length === 0) return { move: 0, depthReached: 0, nodesSearched: 0 };
    if (legal.length === 1) return { move: legal[0], depthReached: 1, nodesSearched: 1 };

    // 1. Opening Book check
    const bookMove = lookupOpeningBookMove(chess, legal);
    if (bookMove !== null) {
      return {
        move: bookMove,
        depthReached: 0,
        nodesSearched: 1,
        fromBook: true,
        scoreCp: 0,
      };
    }

    const timeBudgetMs = Math.max(150, ctx.timeBudgetMs ?? 1500);
    const startMs = Date.now();
    const deadlineMs = startMs + timeBudgetMs;

    let nodes = 0;
    let aborted = false;

    const killer1 = new Int32Array(MAX_PLY);
    const killer2 = new Int32Array(MAX_PLY);
    // History heuristic: [side][from * 64 + to]
    const history = [new Int32Array(64 * 64), new Int32Array(64 * 64)];

    const checkTime = (): boolean => {
      if ((nodes & 2047) === 0 && Date.now() >= deadlineMs) {
        aborted = true;
      }
      return aborted;
    };

    const orderMoves = (moves: number[], ttMove: number, ply: number, side: 0 | 1): void => {
      const n = moves.length;
      const scores = new Int32Array(n);
      const k1 = killer1[ply];
      const k2 = killer2[ply];
      const hist = history[side];

      for (let i = 0; i < n; i++) {
        const m = moves[i];
        if (m === ttMove) {
          scores[i] = 10_000_000;
        } else {
          let sc = mvvLvaScore(m);
          if (sc === 0) {
            if (m === k1) sc = 50000;
            else if (m === k2) sc = 45000;
            else sc = hist[(moveFrom(m) << 6) | moveTo(m)];
          }
          scores[i] = sc;
        }
      }

      for (let i = 1; i < n; i++) {
        const m = moves[i];
        const s = scores[i];
        let j = i - 1;
        while (j >= 0 && scores[j] < s) {
          moves[j + 1] = moves[j];
          scores[j + 1] = scores[j];
          j -= 1;
        }
        moves[j + 1] = m;
        scores[j + 1] = s;
      }
    };

    const quiesce = (alpha: number, beta: number, ply: number): number => {
      nodes += 1;
      if (checkTime()) return 0;

      const inCheck = chess.isInCheck(chess.sideToMove);
      if (!inCheck) {
        const standPat = evaluateUnbeatable(chess);
        if (standPat >= beta) return beta;
        if (standPat > alpha) alpha = standPat;
        if (ply >= MAX_PLY - 1) return alpha;

        // Delta pruning: if even capturing a queen + margin can't raise alpha, skip
        const BIG_DELTA = 1050;
        if (standPat + BIG_DELTA < alpha) {
          return alpha;
        }
      }

      const moves = chess.generateLegalMoves(!inCheck);
      if (moves.length === 0) {
        return inCheck ? -MATE_SCORE + ply : alpha;
      }

      orderMovesBasic(moves);

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        // Delta pruning per capture when not in check
        if (!inCheck && movePromotionType(m) === 0) {
          const victimVal = BASIC_MATERIAL[moveCapturedType(m)];
          const standPatApprox = evaluateUnbeatable(chess);
          if (standPatApprox + victimVal + 220 < alpha) {
            continue;
          }
        }

        chess.makeMoveFast(m);
        const score = -quiesce(-beta, -alpha, ply + 1);
        chess.unmakeMoveFast(m);

        if (aborted) return 0;
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    };

    const negamax = (
      depth: number,
      alpha: number,
      beta: number,
      ply: number,
      allowNull: boolean
    ): number => {
      nodes += 1;
      if (checkTime()) return 0;

      if (
        ply > 0 &&
        (chess.isFiftyMoveDraw() || chess.isInsufficientMaterial() || chess.isSearchRepetition())
      ) {
        return 0;
      }

      const isPv = beta - alpha > 1;
      const inCheck = chess.isInCheck(chess.sideToMove);

      // Check extension (keeps tactical accuracy razor-sharp)
      let searchDepth = depth;
      if (inCheck && ply < MAX_PLY - 2) {
        searchDepth += 1;
      }

      if (searchDepth <= 0 || ply >= MAX_PLY - 1) {
        return quiesce(alpha, beta, ply);
      }

      const alphaOrig = alpha;
      const ttEntry = this.tt.probe(chess.hashLo, chess.hashHi, ply);
      let ttMove = 0;
      if (ttEntry.hit) {
        ttMove = ttEntry.bestMove;
        if (ttEntry.depth >= searchDepth && !isPv) {
          if (ttEntry.flag === TT_EXACT) return ttEntry.score;
          if (ttEntry.flag === TT_LOWER && ttEntry.score > alpha) alpha = ttEntry.score;
          else if (ttEntry.flag === TT_UPPER && ttEntry.score < beta) beta = ttEntry.score;
          if (alpha >= beta) return ttEntry.score;
        }
      }

      // Null-Move Pruning
      if (
        allowNull &&
        !isPv &&
        !inCheck &&
        searchDepth >= 3 &&
        chess.hasNonPawnMaterial(chess.sideToMove)
      ) {
        const R = searchDepth >= 6 ? 3 : 2;
        const prevEp = chess.makeNullMove();
        const nullScore = -negamax(searchDepth - 1 - R, -beta, -beta + 1, ply + 1, false);
        chess.unmakeNullMove(prevEp);
        if (aborted) return 0;
        if (nullScore >= beta && nullScore < MATE_THRESHOLD) {
          return beta;
        }
      }

      const moves = chess.generateLegalMoves();
      if (moves.length === 0) {
        return inCheck ? -MATE_SCORE + ply : 0;
      }

      orderMoves(moves, ttMove, ply, chess.sideToMove);

      let bestScore = -INF;
      let bestMove = moves[0];

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        const isCapture = (moveFlags(m) & MOVE_FLAG_CAPTURE) !== 0;
        const isPromo = movePromotionType(m) !== 0;

        chess.makeMoveFast(m);

        let score: number;
        if (i === 0) {
          score = -negamax(searchDepth - 1, -beta, -alpha, ply + 1, true);
        } else {
          // Late Move Reductions (LMR) for quiet late moves
          let reduction = 0;
          if (
            searchDepth >= 3 &&
            i >= 3 &&
            !inCheck &&
            !isCapture &&
            !isPromo &&
            !chess.isInCheck(chess.sideToMove)
          ) {
            reduction = i >= 8 && searchDepth >= 5 ? 2 : 1;
          }

          // Principal Variation Search (zero-window first)
          score = -negamax(searchDepth - 1 - reduction, -alpha - 1, -alpha, ply + 1, true);
          if (!aborted && score > alpha && reduction > 0) {
            score = -negamax(searchDepth - 1, -alpha - 1, -alpha, ply + 1, true);
          }
          if (!aborted && score > alpha && score < beta) {
            score = -negamax(searchDepth - 1, -beta, -alpha, ply + 1, true);
          }
        }

        chess.unmakeMoveFast(m);
        if (aborted) return 0;

        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
        if (bestScore > alpha) {
          alpha = bestScore;
        }
        if (alpha >= beta) {
          if (!isCapture && !isPromo) {
            if (killer1[ply] !== m) {
              killer2[ply] = killer1[ply];
              killer1[ply] = m;
            }
            const hIdx = (moveFrom(m) << 6) | moveTo(m);
            const hTable = history[chess.sideToMove];
            hTable[hIdx] = Math.min(30000, hTable[hIdx] + searchDepth * searchDepth);
          }
          break;
        }
      }

      let flag = TT_EXACT;
      if (bestScore <= alphaOrig) flag = TT_UPPER;
      else if (bestScore >= beta) flag = TT_LOWER;

      this.tt.store(chess.hashLo, chess.hashHi, searchDepth, bestScore, flag, bestMove, ply);
      return bestScore;
    };

    // Iterative Deepening loop (depth 1 .. 14, up to timeBudgetMs = 1500ms)
    let completedBestMove = legal[0];
    let completedScore = 0;
    let completedDepth = 0;

    for (let depth = 1; depth <= 14; depth++) {
      aborted = false;

      // Aspiration window after depth 3 for extra speed
      let alpha = -INF;
      let beta = INF;
      if (depth >= 4 && Math.abs(completedScore) < MATE_THRESHOLD - 100) {
        alpha = completedScore - 60;
        beta = completedScore + 60;
      }

      const searchRoot = (a: number, b: number): { move: number; score: number } => {
        const rootTt = this.tt.probe(chess.hashLo, chess.hashHi, 0);
        orderMoves(legal, completedBestMove || rootTt.bestMove, 0, chess.sideToMove);

        let curBestMove = legal[0];
        let curBestScore = -INF;
        let curAlpha = a;

        for (let i = 0; i < legal.length; i++) {
          const m = legal[i];
          chess.makeMoveFast(m);
          let sc: number;
          if (i === 0) {
            sc = -negamax(depth - 1, -b, -curAlpha, 1, true);
          } else {
            sc = -negamax(depth - 1, -curAlpha - 1, -curAlpha, 1, true);
            if (!aborted && sc > curAlpha && sc < b) {
              sc = -negamax(depth - 1, -b, -curAlpha, 1, true);
            }
          }
          chess.unmakeMoveFast(m);

          if (aborted) break;

          if (sc > curBestScore) {
            curBestScore = sc;
            curBestMove = m;
          }
          if (curBestScore > curAlpha) {
            curAlpha = curBestScore;
          }
          if (curAlpha >= b) break;
        }
        return { move: curBestMove, score: curBestScore };
      };

      let res = searchRoot(alpha, beta);
      if (!aborted && (res.score <= alpha || res.score >= beta)) {
        res = searchRoot(-INF, INF);
      }

      if (!aborted) {
        completedBestMove = res.move;
        completedScore = res.score;
        completedDepth = depth;
        this.tt.store(
          chess.hashLo,
          chess.hashHi,
          depth,
          completedScore,
          TT_EXACT,
          completedBestMove,
          0
        );

        // Found forced checkmate: stop early
        if (Math.abs(completedScore) > MATE_THRESHOLD - 50) {
          break;
        }
      }

      // If more than 65% of time budget has already elapsed and we completed >= depth 6, stop
      const elapsed = Date.now() - startMs;
      if (aborted || (depth >= 6 && elapsed >= timeBudgetMs * 0.65) || elapsed >= timeBudgetMs) {
        break;
      }
    }

    return {
      move: completedBestMove,
      depthReached: completedDepth,
      nodesSearched: nodes,
      scoreCp: completedScore,
    };
  }
}
