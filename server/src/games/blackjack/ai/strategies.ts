import {
  BLACKJACK_MAX_BET,
  BLACKJACK_MIN_BET,
  CpuDifficulty,
  getCardBlackjackValue,
  IBotStrategy,
  PlayingCard,
} from '@3dgames/shared';

export type BlackjackDecisionAction = 'hit' | 'stand' | 'double' | 'split';

export interface BlackjackBetContext {
  chips: number;
  minBet: number;
  maxBet: number;
  runningCount: number;
  trueCount: number;
  shoeRemaining: number;
}

export interface BlackjackDecisionContext {
  handCards: readonly PlayingCard[];
  total: number;
  isSoft: boolean;
  isSplitHand: boolean;
  dealerUpcard: PlayingCard;
  canDouble: boolean;
  canSplit: boolean;
  chips: number;
  runningCount: number;
  trueCount: number;
}

export interface BlackjackBotStrategy
  extends IBotStrategy<BlackjackDecisionContext, BlackjackDecisionAction> {
  decideBet(ctx: BlackjackBetContext): number;
}

function clampEvenBet(amount: number, chips: number, minBet: number, maxBet: number): number {
  const cap = Math.min(maxBet, chips);
  if (cap <= minBet) return Math.max(0, cap);
  const clamped = Math.max(minBet, Math.min(cap, amount));
  // Bulatkan ke kelipatan 10 agar pembayaran 3:2 selalu bulat sempurna
  const rounded = Math.floor(clamped / 10) * 10;
  return Math.max(minBet, Math.min(cap, rounded));
}

function dealerUpcardValue(upcard: PlayingCard): number {
  return getCardBlackjackValue(upcard.rank); // 2..10, 11 for Ace
}

/**
 * Blackjack Basic Strategy Chart penuh untuk 6-Deck, Stand on Soft 17 (S17), Double After Split (DAS).
 */
export function basicStrategyAction(ctx: BlackjackDecisionContext): BlackjackDecisionAction {
  const up = dealerUpcardValue(ctx.dealerUpcard); // 2..11
  const { handCards, total, isSoft, canDouble, canSplit } = ctx;

  // 1. Pair Splitting (hanya saat 2 kartu kembar & diizinkan split)
  if (canSplit && handCards.length === 2 && handCards[0].rank === handCards[1].rank) {
    const pairVal = getCardBlackjackValue(handCards[0].rank);
    if (pairVal === 11 || pairVal === 8) {
      return 'split'; // A-A dan 8-8 selalu split
    }
    if (pairVal === 9) {
      if ((up >= 2 && up <= 6) || up === 8 || up === 9) return 'split';
      return 'stand';
    }
    if (pairVal === 7) {
      if (up >= 2 && up <= 7) return 'split';
      return 'hit';
    }
    if (pairVal === 6) {
      if (up >= 2 && up <= 6) return 'split';
      return 'hit';
    }
    if (pairVal === 4) {
      if (up === 5 || up === 6) return 'split';
      return 'hit';
    }
    if (pairVal === 3 || pairVal === 2) {
      if (up >= 2 && up <= 7) return 'split';
      return 'hit';
    }
    // 10-10 selalu stand; 5-5 diperlakukan sebagai Hard 10 (lanjut ke bawah)
    if (pairVal === 10) {
      return 'stand';
    }
  }

  // 2. Soft Totals (tangan memiliki Ace bernilai 11)
  if (isSoft) {
    if (total >= 19) return 'stand'; // A,8 & A,9+
    if (total === 18) {
      if (up >= 3 && up <= 6) return canDouble ? 'double' : 'stand';
      if (up === 2 || up === 7 || up === 8) return 'stand';
      return 'hit'; // vs 9, 10, A
    }
    if (total === 17) {
      if (up >= 3 && up <= 6) return canDouble ? 'double' : 'hit';
      return 'hit';
    }
    if (total === 15 || total === 16) {
      if (up >= 4 && up <= 6) return canDouble ? 'double' : 'hit';
      return 'hit';
    }
    if (total === 13 || total === 14) {
      if (up === 5 || up === 6) return canDouble ? 'double' : 'hit';
      return 'hit';
    }
    return 'hit';
  }

  // 3. Hard Totals
  if (total >= 17) return 'stand';
  if (total >= 13 && total <= 16) {
    return up >= 2 && up <= 6 ? 'stand' : 'hit';
  }
  if (total === 12) {
    return up >= 4 && up <= 6 ? 'stand' : 'hit';
  }
  if (total === 11) {
    if (up <= 10) return canDouble ? 'double' : 'hit';
    return 'hit';
  }
  if (total === 10) {
    if (up <= 9) return canDouble ? 'double' : 'hit';
    return 'hit';
  }
  if (total === 9) {
    if (up >= 3 && up <= 6) return canDouble ? 'double' : 'hit';
    return 'hit';
  }
  return 'hit';
}

/**
 * Tier 1 — Easy:
 * Keputusan Hit/Stand acak tanpa strategi, taruhan tetap.
 */
class EasyBlackjackStrategy implements BlackjackBotStrategy {
  readonly difficulty: CpuDifficulty = 'easy';

  decideBet(ctx: BlackjackBetContext): number {
    return clampEvenBet(20, ctx.chips, ctx.minBet, ctx.maxBet);
  }

  decideAction(ctx: BlackjackDecisionContext): BlackjackDecisionAction {
    if (ctx.total >= 21) return 'stand';
    const r = Math.random();
    if (ctx.total <= 11) {
      // Kadang stand terlalu cepat meski tidak mungkin bust
      return r < 0.7 ? 'hit' : 'stand';
    }
    if (ctx.total <= 16) {
      return r < 0.5 ? 'hit' : 'stand';
    }
    if (ctx.total <= 19) {
      // Kadang nekat hit di 17-19 (sering bust)
      return r < 0.35 ? 'hit' : 'stand';
    }
    return r < 0.08 ? 'hit' : 'stand';
  }
}

/**
 * Tier 2 — Medium:
 * Aturan sederhana: hit di bawah 16, stand di 17+, jarang double/split.
 */
class MediumBlackjackStrategy implements BlackjackBotStrategy {
  readonly difficulty: CpuDifficulty = 'medium';

  decideBet(ctx: BlackjackBetContext): number {
    return clampEvenBet(20, ctx.chips, ctx.minBet, ctx.maxBet);
  }

  decideAction(ctx: BlackjackDecisionContext): BlackjackDecisionAction {
    if (ctx.total >= 17) return 'stand';

    // Jarang melakukan split (hanya ~15% pada A-A atau 8-8)
    if (
      ctx.canSplit &&
      ctx.handCards.length === 2 &&
      (ctx.handCards[0].rank === 'A' || ctx.handCards[0].rank === '8') &&
      Math.random() < 0.15
    ) {
      return 'split';
    }

    // Jarang melakukan double (~15% pada total 10 atau 11)
    if (ctx.canDouble && (ctx.total === 10 || ctx.total === 11) && Math.random() < 0.15) {
      return 'double';
    }

    if (ctx.total < 16) return 'hit';

    // Total tepat 16: sedikit condong stand bila dealer lemah, atau acak ringan
    const up = dealerUpcardValue(ctx.dealerUpcard);
    if (up <= 6) return Math.random() < 0.65 ? 'stand' : 'hit';
    return Math.random() < 0.65 ? 'hit' : 'stand';
  }
}

/**
 * Tier 3 — Hard:
 * Mengikuti penuh Blackjack Basic Strategy Chart (hard, soft totals, & pair splitting).
 */
class HardBlackjackStrategy implements BlackjackBotStrategy {
  readonly difficulty: CpuDifficulty = 'hard';

  decideBet(ctx: BlackjackBetContext): number {
    return clampEvenBet(20, ctx.chips, ctx.minBet, ctx.maxBet);
  }

  decideAction(ctx: BlackjackDecisionContext): BlackjackDecisionAction {
    return basicStrategyAction(ctx);
  }
}

/**
 * Tier 4 — Unbeatable:
 * Full Basic Strategy + Hi-Lo Card Counting:
 * - Menyesuaikan taruhan (bet spread 1x - 16x unit) berdasarkan True Count shoe saat itu.
 * - Deviasi strategi Illustrious 18 berdasarkan True Count.
 */
class UnbeatableBlackjackStrategy implements BlackjackBotStrategy {
  readonly difficulty: CpuDifficulty = 'unbeatable';

  decideBet(ctx: BlackjackBetContext): number {
    const tc = ctx.trueCount;
    const baseUnit = ctx.minBet || BLACKJACK_MIN_BET;
    let target = baseUnit;

    if (tc >= 5) {
      target = baseUnit * 16; // 160
    } else if (tc >= 4) {
      target = baseUnit * 12; // 120
    } else if (tc >= 3) {
      target = baseUnit * 8; // 80
    } else if (tc >= 2) {
      target = baseUnit * 4; // 40
    } else if (tc >= 1) {
      target = baseUnit * 2; // 20
    } else {
      target = baseUnit; // 10 (minimalkan eksposur saat shoe negatif/netral)
    }

    // Pengelolaan bankroll konservatif agar tidak all-in satu tangan
    const bankrollCap = Math.max(ctx.minBet, Math.floor(ctx.chips * 0.25));
    return clampEvenBet(Math.min(target, bankrollCap), ctx.chips, ctx.minBet, Math.min(ctx.maxBet, BLACKJACK_MAX_BET));
  }

  decideAction(ctx: BlackjackDecisionContext): BlackjackDecisionAction {
    const up = dealerUpcardValue(ctx.dealerUpcard);
    const tc = ctx.trueCount;
    const { handCards, total, isSoft, canDouble, canSplit } = ctx;

    // Deviasi Illustrious 18 untuk Split 10-10 pada True Count sangat tinggi
    if (
      canSplit &&
      handCards.length === 2 &&
      handCards[0].rank === handCards[1].rank &&
      getCardBlackjackValue(handCards[0].rank) === 10
    ) {
      if (up === 5 && tc >= 5) return 'split';
      if (up === 6 && tc >= 4) return 'split';
    }

    // Deviasi Illustrious 18 untuk Hard Totals
    if (!isSoft) {
      if (total === 16 && up === 10) return tc >= 0 ? 'stand' : 'hit';
      if (total === 15 && up === 10) return tc >= 4 ? 'stand' : 'hit';
      if (total === 16 && up === 9) return tc >= 5 ? 'stand' : 'hit';
      if (total === 10 && up === 10) return tc >= 4 && canDouble ? 'double' : 'hit';
      if (total === 10 && up === 11) return tc >= 4 && canDouble ? 'double' : 'hit';
      if (total === 11 && up === 11) return tc >= 1 && canDouble ? 'double' : 'hit';
      if (total === 9 && up === 2) return tc >= 1 && canDouble ? 'double' : 'hit';
      if (total === 9 && up === 7) return tc >= 3 && canDouble ? 'double' : 'hit';
      if (total === 12 && up === 3) return tc >= 2 ? 'stand' : 'hit';
      if (total === 12 && up === 2) return tc >= 3 ? 'stand' : 'hit';
      if (total === 12 && up === 4) return tc < 0 ? 'hit' : 'stand';
      if (total === 12 && up === 5) return tc <= -2 ? 'hit' : 'stand';
      if (total === 12 && up === 6) return tc <= -1 ? 'hit' : 'stand';
      if (total === 13 && up === 2) return tc <= -1 ? 'hit' : 'stand';
      if (total === 13 && up === 3) return tc <= -2 ? 'hit' : 'stand';
    }

    return basicStrategyAction(ctx);
  }
}

const STRATEGIES: Record<CpuDifficulty, BlackjackBotStrategy> = {
  easy: new EasyBlackjackStrategy(),
  medium: new MediumBlackjackStrategy(),
  hard: new HardBlackjackStrategy(),
  unbeatable: new UnbeatableBlackjackStrategy(),
};

export function getBlackjackBotStrategy(difficulty: CpuDifficulty = 'medium'): BlackjackBotStrategy {
  return STRATEGIES[difficulty] ?? STRATEGIES.medium;
}
