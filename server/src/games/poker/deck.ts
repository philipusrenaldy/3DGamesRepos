import { CARD_RANKS, CARD_SUITS, CardRank, CardSuit, PlayingCard } from '@3dgames/shared';

export const RANK_VALUES: Record<CardRank, number> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export const VALUE_TO_RANK_LABEL: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export function rankToValue(rank: CardRank): number {
  return RANK_VALUES[rank];
}

export function createStandardDeck(roundSeed = 1): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of CARD_SUITS) {
    for (const rank of CARD_RANKS) {
      deck.push({
        id: `pk-r${roundSeed}-${suit[0]}${rank}`,
        suit,
        rank,
      });
    }
  }
  return deck;
}

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface IPokerDeck {
  reset(roundNumber: number): void;
  draw(): PlayingCard;
  remaining(): number;
}

export class StandardPokerDeck implements IPokerDeck {
  private cards: PlayingCard[] = [];
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    this.reset(1);
  }

  reset(roundNumber: number): void {
    this.cards = shuffleCards(createStandardDeck(roundNumber), this.rng);
  }

  draw(): PlayingCard {
    if (this.cards.length === 0) {
      this.reset(Math.floor(Math.random() * 10000));
    }
    return this.cards.pop()!;
  }

  remaining(): number {
    return this.cards.length;
  }
}

export function cardSuitIndex(suit: CardSuit): number {
  if (suit === 'spades') return 0;
  if (suit === 'hearts') return 1;
  if (suit === 'diamonds') return 2;
  return 3;
}
