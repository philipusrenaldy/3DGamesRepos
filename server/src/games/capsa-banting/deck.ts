import {
  CAPSA_HAND_SIZE,
  CARD_RANKS,
  CARD_SUITS,
  PlayingCard,
  sortCapsaCards,
} from '@3dgames/shared';

/**
 * Membuat 1 deck standar 52 kartu remi dengan ID deterministik per ronde.
 */
export function createStandardDeck(roundNumber = 1): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of CARD_SUITS) {
    for (const rank of CARD_RANKS) {
      deck.push({
        id: `r${roundNumber}-${suit[0]}-${rank}`,
        suit,
        rank,
      });
    }
  }
  return deck;
}

/**
 * Fisher-Yates shuffle acak (atau dengan PRNG kustom untuk simulasi/tes).
 */
export function shuffleDeck<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Membagi 52 kartu secara merata 13 kartu ke 4 pemain (tersortir berdasarkan angka 3..2).
 */
export function dealCapsaHands(
  roundNumber = 1,
  rng: () => number = Math.random
): [PlayingCard[], PlayingCard[], PlayingCard[], PlayingCard[]] {
  const shuffled = shuffleDeck(createStandardDeck(roundNumber), rng);
  const hands: PlayingCard[][] = [[], [], [], []];
  for (let i = 0; i < CAPSA_HAND_SIZE * 4; i++) {
    hands[i % 4].push(shuffled[i]);
  }
  return [
    sortCapsaCards(hands[0], 'rank'),
    sortCapsaCards(hands[1], 'rank'),
    sortCapsaCards(hands[2], 'rank'),
    sortCapsaCards(hands[3], 'rank'),
  ];
}
