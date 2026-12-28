import type { ClaimOption, CpuDifficulty, IBotStrategy, MahjongAction, Meld, Tile } from '@3dgames/shared';
import {
  EasyBotStrategy,
  HardBotStrategy,
  MediumBotStrategy,
  UnbeatableBotStrategy,
} from './strategies';
import type { MahjongBotDecisionContext } from './types';

export * from './types';
export * from './shanten';
export * from './strategies';

const STRATEGY_CACHE: Record<CpuDifficulty, IBotStrategy<MahjongBotDecisionContext, MahjongAction>> = {
  easy: new EasyBotStrategy(),
  medium: new MediumBotStrategy(),
  hard: new HardBotStrategy(),
  unbeatable: new UnbeatableBotStrategy(),
};

export function getMahjongBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): IBotStrategy<MahjongBotDecisionContext, MahjongAction> {
  return STRATEGY_CACHE[difficulty] ?? STRATEGY_CACHE.medium;
}

export function createMahjongBotStrategy(
  difficulty: CpuDifficulty = 'medium'
): IBotStrategy<MahjongBotDecisionContext, MahjongAction> {
  switch (difficulty) {
    case 'easy':
      return new EasyBotStrategy();
    case 'hard':
      return new HardBotStrategy();
    case 'unbeatable':
      return new UnbeatableBotStrategy();
    case 'medium':
    default:
      return new MediumBotStrategy();
  }
}

/**
 * Helper kompatibilitas mundur untuk skrip simulasi lama.
 */
export function chooseBestDiscard(hand: Tile[], difficulty: CpuDifficulty = 'medium'): string {
  if (hand.length === 0) {
    throw new Error('Hand kosong saat Bot memilih buangan.');
  }
  const action = getMahjongBotStrategy(difficulty).decideAction({
    phase: 'discard',
    seatIndex: 0,
    hand,
    melds: [],
    allDiscards: { 0: [], 1: [], 2: [], 3: [] },
    allMelds: { 0: [], 1: [], 2: [], 3: [] },
    wallRemaining: 50,
    lastDiscard: null,
    canSelfHu: false,
    concealedKongCodes: [],
    availableClaims: null,
  });
  if (action.type === 'discard') return action.tileId;
  return hand[hand.length - 1].id;
}

export function chooseBestClaim(
  hand: Tile[],
  melds: Meld[],
  options: ClaimOption[],
  difficulty: CpuDifficulty = 'medium'
): { claimType: 'hu' | 'kong' | 'pong' | 'chow' | 'pass'; chowTileIds?: [string, string] } {
  const action = getMahjongBotStrategy(difficulty).decideAction({
    phase: 'claim',
    seatIndex: 0,
    hand,
    melds,
    allDiscards: { 0: [], 1: [], 2: [], 3: [] },
    allMelds: { 0: [], 1: [], 2: [], 3: [] },
    wallRemaining: 50,
    lastDiscard: null,
    canSelfHu: false,
    concealedKongCodes: [],
    availableClaims: options,
  });
  if (action.type === 'claim') {
    return { claimType: action.claimType, chowTileIds: action.chowTileIds };
  }
  return { claimType: 'pass' };
}
