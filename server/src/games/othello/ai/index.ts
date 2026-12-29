import { CpuDifficulty } from '@3dgames/shared';
import {
  EasyOthelloStrategy,
  HardOthelloStrategy,
  MediumOthelloStrategy,
  UnbeatableOthelloStrategy,
} from './strategies';
import { OthelloBotStrategy } from './types';

export * from './types';
export * from './evaluation';
export * from './strategies';

const STRATEGIES: Record<CpuDifficulty, OthelloBotStrategy> = {
  easy: new EasyOthelloStrategy(),
  medium: new MediumOthelloStrategy(),
  hard: new HardOthelloStrategy(),
  unbeatable: new UnbeatableOthelloStrategy(),
};

export function getOthelloBotStrategy(difficulty: CpuDifficulty = 'medium'): OthelloBotStrategy {
  return STRATEGIES[difficulty] ?? STRATEGIES.medium;
}
