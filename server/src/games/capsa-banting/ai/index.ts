import type { CpuDifficulty, IBotStrategy } from '@3dgames/shared';
import {
  EasyCapsaBot,
  HardCapsaBot,
  MediumCapsaBot,
  UnbeatableCapsaBot,
} from './strategies';
import type { CapsaBotContext, CapsaBotDecision } from './types';

const STRATEGIES: Record<
  CpuDifficulty,
  IBotStrategy<CapsaBotContext, CapsaBotDecision>
> = {
  easy: new EasyCapsaBot(),
  medium: new MediumCapsaBot(),
  hard: new HardCapsaBot(),
  unbeatable: new UnbeatableCapsaBot(),
};

export function getCapsaBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): IBotStrategy<CapsaBotContext, CapsaBotDecision> {
  return STRATEGIES[difficulty] ?? STRATEGIES.medium;
}

export * from './types';
export * from './handDecomposition';
export * from './strategies';
