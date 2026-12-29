import type { CpuDifficulty } from '@3dgames/shared';
import {
  easyLudoStrategy,
  hardLudoStrategy,
  mediumLudoStrategy,
  unbeatableLudoStrategy,
} from './strategies';
import type { LudoBotStrategy } from './types';

export type { LudoAiPawnSnapshot, LudoBotContext, LudoBotStrategy } from './types';

export function getLudoBotStrategy(difficulty?: CpuDifficulty): LudoBotStrategy {
  switch (difficulty) {
    case 'easy':
      return easyLudoStrategy;
    case 'hard':
      return hardLudoStrategy;
    case 'unbeatable':
      return unbeatableLudoStrategy;
    case 'medium':
    default:
      return mediumLudoStrategy;
  }
}
