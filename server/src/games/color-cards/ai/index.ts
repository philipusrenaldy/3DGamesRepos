import type { CpuDifficulty } from '@3dgames/shared';
import {
  easyColorCardsBot,
  hardColorCardsBot,
  mediumColorCardsBot,
  unbeatableColorCardsBot,
} from './strategies';
import type { ColorCardsBotStrategy } from './types';

export function getColorCardsBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): ColorCardsBotStrategy {
  switch (difficulty) {
    case 'easy':
      return easyColorCardsBot;
    case 'hard':
      return hardColorCardsBot;
    case 'unbeatable':
      return unbeatableColorCardsBot;
    case 'medium':
    default:
      return mediumColorCardsBot;
  }
}

export * from './types';
export * from './strategies';
