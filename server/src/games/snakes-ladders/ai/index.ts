import type { CpuDifficulty } from '@3dgames/shared';
import {
  easySnakesStrategy,
  hardSnakesStrategy,
  mediumSnakesStrategy,
  unbeatableSnakesStrategy,
} from './strategies';
import type { SnakesBotStrategy } from './types';

export * from './types';
export * from './strategies';

const STRATEGIES: Record<CpuDifficulty, SnakesBotStrategy> = {
  easy: easySnakesStrategy,
  medium: mediumSnakesStrategy,
  hard: hardSnakesStrategy,
  unbeatable: unbeatableSnakesStrategy,
};

export function getSnakesBotStrategy(difficulty: CpuDifficulty = 'medium'): SnakesBotStrategy {
  return STRATEGIES[difficulty] ?? mediumSnakesStrategy;
}
