import type { CpuDifficulty, IBotStrategy } from '@3dgames/shared';
import {
  ChessBotContext,
  ChessBotDecision,
  EasyChessStrategy,
  HardChessStrategy,
  MediumChessStrategy,
  UnbeatableChessStrategy,
} from './strategies';

export type { ChessBotContext, ChessBotDecision };

const STRATEGY_INSTANCES: Record<
  CpuDifficulty,
  IBotStrategy<ChessBotContext, ChessBotDecision>
> = {
  easy: new EasyChessStrategy(),
  medium: new MediumChessStrategy(),
  hard: new HardChessStrategy(),
  unbeatable: new UnbeatableChessStrategy(),
};

export function getChessBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): IBotStrategy<ChessBotContext, ChessBotDecision> {
  return STRATEGY_INSTANCES[difficulty] ?? STRATEGY_INSTANCES.medium;
}
