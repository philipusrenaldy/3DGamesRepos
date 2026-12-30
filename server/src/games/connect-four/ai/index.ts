import { CpuDifficulty } from '@3dgames/shared';
import {
  EASY_CONNECT_FOUR_BOT,
  HARD_CONNECT_FOUR_BOT,
  MEDIUM_CONNECT_FOUR_BOT,
  UNBEATABLE_CONNECT_FOUR_BOT,
} from './strategies';
import { ConnectFourBotStrategy } from './types';

export * from './types';
export * from './evaluation';

const STRATEGY_MAP: Record<CpuDifficulty, ConnectFourBotStrategy> = {
  easy: EASY_CONNECT_FOUR_BOT,
  medium: MEDIUM_CONNECT_FOUR_BOT,
  hard: HARD_CONNECT_FOUR_BOT,
  unbeatable: UNBEATABLE_CONNECT_FOUR_BOT,
};

export function getConnectFourBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): ConnectFourBotStrategy {
  return STRATEGY_MAP[difficulty] ?? MEDIUM_CONNECT_FOUR_BOT;
}
