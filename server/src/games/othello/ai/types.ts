import { CpuDifficulty } from '@3dgames/shared';
import { FastBoard, FastSide } from '../OthelloBoard';

export interface OthelloBotContext {
  board: FastBoard;
  side: FastSide;
  rng?: () => number;
  /** Batas waktu (ms) untuk Iterative Deepening Unbeatable AI */
  timeBudgetMs?: number;
}

export interface OthelloBotStrategy {
  difficulty: CpuDifficulty;
  chooseMove(ctx: OthelloBotContext): number | null;
}
