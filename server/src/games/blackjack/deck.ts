import {
  BLACKJACK_CUT_CARD_REMAINING,
  BLACKJACK_DECK_COUNT,
  CARD_RANKS,
  CARD_SUITS,
  getCardBlackjackValue,
  getHiLoValue,
  PlayingCard,
} from '@3dgames/shared';

export interface HandEvaluation {
  total: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
}

/**
 * Evaluasi nilai tangan Blackjack dengan penanganan Ace (1/11) yang presisi.
 * Natural Blackjack hanya berlaku untuk 2 kartu awal non-split berjumlah 21.
 */
export function evaluateBlackjackHand(
  cards: readonly PlayingCard[],
  isSplitHand = false
): HandEvaluation {
  let total = 0;
  let softAces = 0;

  for (const card of cards) {
    if (card.rank === 'A') {
      total += 11;
      softAces += 1;
    } else {
      total += getCardBlackjackValue(card.rank);
    }
  }

  while (total > 21 && softAces > 0) {
    total -= 10;
    softAces -= 1;
  }

  const isBust = total > 21;
  const isSoft = softAces > 0 && !isBust;
  const isBlackjack = !isSplitHand && cards.length === 2 && total === 21;

  return { total, isSoft, isBust, isBlackjack };
}

/**
 * Shoe Blackjack 6 deck (312 kartu) dengan cut card otomatis & Hi-Lo running count publik.
 * Kartu tertutup (hole card Dealer) tidak dihitung ke runningCount sebelum dibuka.
 */
export class BlackjackShoe {
  private cards: PlayingCard[] = [];
  private shoeGeneration = 0;
  private runningCount = 0;
  private rng: () => number;

  readonly deckCount: number;
  readonly totalCards: number;
  readonly cutCardRemaining: number;

  constructor(
    deckCount = BLACKJACK_DECK_COUNT,
    cutCardRemaining = BLACKJACK_CUT_CARD_REMAINING,
    rng: () => number = Math.random
  ) {
    this.deckCount = deckCount;
    this.totalCards = deckCount * 52;
    this.cutCardRemaining = cutCardRemaining;
    this.rng = rng;
    this.reshuffle();
  }

  get remaining(): number {
    return this.cards.length;
  }

  get publicRunningCount(): number {
    return this.runningCount;
  }

  get exactTrueCount(): number {
    const decksRemaining = Math.max(0.5, this.cards.length / 52);
    return this.runningCount / decksRemaining;
  }

  get roundedTrueCount(): number {
    return Math.round(this.exactTrueCount * 10) / 10;
  }

  needsReshuffle(): boolean {
    return this.cards.length <= this.cutCardRemaining;
  }

  reshuffle(): void {
    this.shoeGeneration += 1;
    this.runningCount = 0;
    const fresh: PlayingCard[] = [];

    for (let d = 0; d < this.deckCount; d++) {
      for (const suit of CARD_SUITS) {
        for (const rank of CARD_RANKS) {
          fresh.push({
            id: `s${this.shoeGeneration}-d${d}-${suit[0]}${rank}`,
            suit,
            rank,
          });
        }
      }
    }

    // Fisher-Yates shuffle
    for (let i = fresh.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = fresh[i];
      fresh[i] = fresh[j];
      fresh[j] = tmp;
    }

    this.cards = fresh;
  }

  /**
   * Ambil 1 kartu dari shoe.
   * Jika `countPublicly` = false (mis. hole card Dealer), runningCount tidak diubah hingga dibuka.
   */
  draw(countPublicly = true): PlayingCard {
    if (this.cards.length === 0) {
      this.reshuffle();
    }
    const card = this.cards.pop()!;
    if (countPublicly) {
      this.runningCount += getHiLoValue(card.rank);
    }
    return card;
  }

  /**
   * Catat kartu yang baru dibuka secara publik (mis. saat hole card Dealer dibuka).
   */
  recordRevealedCard(card: PlayingCard): void {
    this.runningCount += getHiLoValue(card.rank);
  }
}
