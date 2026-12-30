import { CpuDifficulty } from '@3dgames/shared';
import { ConnectFourBoard, FastSide } from '../ConnectFourBoard';

export interface ConnectFourBotContext {
  board: ConnectFourBoard;
  side: FastSide;
  difficulty: CpuDifficulty;
  rng: () => number;
  /** Batas waktu berpikir maksimum (ms) agar server tetap responsif < 150ms */
  timeBudgetMs?: number;
}

export interface ConnectFourBotDecision {
  col: number;
  depthReached: number;
  elapsedMs: number;
  nodesSearched: number;
}

export interface ConnectFourBotStrategy {
  readonly difficulty: CpuDifficulty;
  chooseColumn(ctx: ConnectFourBotContext): ConnectFourBotDecision;
}
