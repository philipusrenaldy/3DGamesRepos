import {
  PlayingCard,
  POKER_HAND_CATEGORY_LABELS_ID,
  POKER_HAND_CATEGORY_RANK,
  PokerHandCategory,
  PokerHandEvaluation,
} from '@3dgames/shared';
import { cardSuitIndex, rankToValue, VALUE_TO_RANK_LABEL } from './deck';

const BASE = 15;
const B1 = BASE;
const B2 = BASE * BASE;
const B3 = B2 * BASE;
const B4 = B3 * BASE;
const B5 = B4 * BASE;

function packScore(
  categoryRank: number,
  t0 = 0,
  t1 = 0,
  t2 = 0,
  t3 = 0,
  t4 = 0
): number {
  return categoryRank * B5 + t0 * B4 + t1 * B3 + t2 * B2 + t3 * B1 + t4;
}

function rankName(val: number): string {
  return VALUE_TO_RANK_LABEL[val] ?? String(val);
}

/**
 * Evaluasi cepat 5 kartu (representasi numerik: value 2..14, suit 0..3) untuk Monte Carlo AI.
 */
export function evaluate5Fast(
  v0: number,
  s0: number,
  v1: number,
  s1: number,
  v2: number,
  s2: number,
  v3: number,
  s3: number,
  v4: number,
  s4: number
): number {
  const isFlush = s0 === s1 && s1 === s2 && s2 === s3 && s3 === s4;

  // Sort 5 nilai secara menurun (sorting network 5 elemen tanpa alokasi array)
  let a = v0;
  let b = v1;
  let c = v2;
  let d = v3;
  let e = v4;
  let tmp: number;
  if (a < b) { tmp = a; a = b; b = tmp; }
  if (d < e) { tmp = d; d = e; e = tmp; }
  if (a < c) { tmp = a; a = c; c = tmp; }
  if (b < c) { tmp = b; b = c; c = tmp; }
  if (a < d) { tmp = a; a = d; d = tmp; }
  if (c < d) { tmp = c; c = d; d = tmp; }
  if (b < e) { tmp = b; b = e; e = tmp; }
  if (b < c) { tmp = b; b = c; c = tmp; }
  if (d < e) { tmp = d; d = e; e = tmp; }
  if (c < d) { tmp = c; c = d; d = tmp; }
  if (b < c) { tmp = b; b = c; c = tmp; }
  if (d < e) { tmp = d; d = e; e = tmp; }

  const allDistinct = a !== b && b !== c && c !== d && d !== e;
  let straightHigh = 0;
  if (allDistinct) {
    if (a - e === 4) {
      straightHigh = a;
    } else if (a === 14 && b === 5 && c === 4 && d === 3 && e === 2) {
      // Wheel straight: A-2-3-4-5 (5-high)
      straightHigh = 5;
    }
  }

  if (isFlush && straightHigh > 0) {
    if (straightHigh === 14) {
      return packScore(9, 14); // Royal Flush
    }
    return packScore(8, straightHigh); // Straight Flush
  }

  // Cek Four of a Kind
  if (a === d) return packScore(7, a, e);
  if (b === e) return packScore(7, b, a);

  // Cek Full House
  if (a === c && d === e) return packScore(6, a, d);
  if (a === b && c === e) return packScore(6, c, a);

  // Flush
  if (isFlush) {
    return packScore(5, a, b, c, d, e);
  }

  // Straight
  if (straightHigh > 0) {
    return packScore(4, straightHigh);
  }

  // Three of a Kind
  if (a === c) return packScore(3, a, d, e);
  if (b === d) return packScore(3, b, a, e);
  if (c === e) return packScore(3, c, a, b);

  // Two Pair
  if (a === b && c === d) return packScore(2, a, c, e);
  if (a === b && d === e) return packScore(2, a, d, c);
  if (b === c && d === e) return packScore(2, b, d, a);

  // One Pair
  if (a === b) return packScore(1, a, c, d, e);
  if (b === c) return packScore(1, b, a, d, e);
  if (c === d) return packScore(1, c, a, b, e);
  if (d === e) return packScore(1, d, a, b, c);

  // High Card
  return packScore(0, a, b, c, d, e);
}

/**
 * Evaluasi numerik cepat terbaik dari 5–7 kartu (kode kartu: (value << 2) | suit).
 */
export function evaluateCodesFast(codes: number[]): number {
  const n = codes.length;
  let best = -1;
  for (let i = 0; i < n - 4; i++) {
    const v0 = codes[i] >> 2;
    const s0 = codes[i] & 3;
    for (let j = i + 1; j < n - 3; j++) {
      const v1 = codes[j] >> 2;
      const s1 = codes[j] & 3;
      for (let k = j + 1; k < n - 2; k++) {
        const v2 = codes[k] >> 2;
        const s2 = codes[k] & 3;
        for (let l = k + 1; l < n - 1; l++) {
          const v3 = codes[l] >> 2;
          const s3 = codes[l] & 3;
          for (let m = l + 1; m < n; m++) {
            const score = evaluate5Fast(
              v0,
              s0,
              v1,
              s1,
              v2,
              s2,
              v3,
              s3,
              codes[m] >> 2,
              codes[m] & 3
            );
            if (score > best) best = score;
          }
        }
      }
    }
  }
  return best;
}

export function encodeCard(card: PlayingCard): number {
  return (rankToValue(card.rank) << 2) | cardSuitIndex(card.suit);
}

function evaluateExactlyFiveCards(cards: PlayingCard[]): PokerHandEvaluation {
  const sorted = [...cards].sort((x, y) => rankToValue(y.rank) - rankToValue(x.rank));
  const vals = sorted.map((c) => rankToValue(c.rank));
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);

  // Hitung frekuensi nilai
  const counts = new Map<number, number>();
  for (const v of vals) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  // Cek Straight (termasuk wheel A-2-3-4-5)
  let straightHigh = 0;
  if (groups.length === 5) {
    if (vals[0] - vals[4] === 4) {
      straightHigh = vals[0];
    } else if (
      vals[0] === 14 &&
      vals[1] === 5 &&
      vals[2] === 4 &&
      vals[3] === 3 &&
      vals[4] === 2
    ) {
      straightHigh = 5;
    }
  }

  let category: PokerHandCategory;
  let tiebreakers: number[];
  let description: string;

  if (isFlush && straightHigh === 14) {
    category = 'royal_flush';
    tiebreakers = [14];
    description = 'Royal Flush (A-K-Q-J-10)';
  } else if (isFlush && straightHigh > 0) {
    category = 'straight_flush';
    tiebreakers = [straightHigh];
    description = `Straight Flush (${rankName(straightHigh)} High)`;
  } else if (groups[0][1] === 4) {
    category = 'four_of_a_kind';
    tiebreakers = [groups[0][0], groups[1][0]];
    description = `Four of a Kind (${rankName(groups[0][0])})`;
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    category = 'full_house';
    tiebreakers = [groups[0][0], groups[1][0]];
    description = `Full House (${rankName(groups[0][0])} & ${rankName(groups[1][0])})`;
  } else if (isFlush) {
    category = 'flush';
    tiebreakers = vals;
    description = `Flush (${rankName(vals[0])} High)`;
  } else if (straightHigh > 0) {
    category = 'straight';
    tiebreakers = [straightHigh];
    description = `Straight (${rankName(straightHigh)} High)`;
  } else if (groups[0][1] === 3) {
    category = 'three_of_a_kind';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
    description = `Three of a Kind (${rankName(groups[0][0])})`;
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    category = 'two_pair';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0]];
    description = `Two Pair (${rankName(groups[0][0])} & ${rankName(groups[1][0])})`;
  } else if (groups[0][1] === 2) {
    category = 'pair';
    tiebreakers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
    description = `One Pair (${rankName(groups[0][0])})`;
  } else {
    category = 'high_card';
    tiebreakers = vals;
    description = `High Card (${rankName(vals[0])})`;
  }

  const categoryRank = POKER_HAND_CATEGORY_RANK[category];
  const score = packScore(
    categoryRank,
    tiebreakers[0] ?? 0,
    tiebreakers[1] ?? 0,
    tiebreakers[2] ?? 0,
    tiebreakers[3] ?? 0,
    tiebreakers[4] ?? 0
  );

  return {
    category,
    categoryRank,
    score,
    tiebreakers,
    bestFiveIds: sorted.map((c) => c.id),
    label: POKER_HAND_CATEGORY_LABELS_ID[category],
    description,
  };
}

/**
 * Evaluasi tangan poker terbaik dari 2 hingga 7 kartu.
 * - Jika >= 5 kartu: mencari kombinasi 5 kartu terbaik di antara seluruh C(n, 5).
 * - Jika 2–4 kartu (mis. Pre-Flop live hint untuk pemain): evaluasi Pocket Pair atau High Card.
 */
export function evaluatePokerHand(cards: PlayingCard[]): PokerHandEvaluation {
  if (cards.length < 2) {
    return {
      category: 'high_card',
      categoryRank: 0,
      score: 0,
      tiebreakers: [],
      bestFiveIds: cards.map((c) => c.id),
      label: POKER_HAND_CATEGORY_LABELS_ID.high_card,
      description: 'Menunggu kartu',
    };
  }

  if (cards.length < 5) {
    const sorted = [...cards].sort((x, y) => rankToValue(y.rank) - rankToValue(x.rank));
    const vals = sorted.map((c) => rankToValue(c.rank));
    const counts = new Map<number, number>();
    for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1);
    const groups = Array.from(counts.entries()).sort((a, b) =>
      b[1] !== a[1] ? b[1] - a[1] : b[0] - a[0]
    );

    if (groups[0][1] === 2) {
      const tb = [groups[0][0], ...groups.slice(1).map((g) => g[0])];
      const rank = POKER_HAND_CATEGORY_RANK.pair;
      return {
        category: 'pair',
        categoryRank: rank,
        score: packScore(rank, tb[0] ?? 0, tb[1] ?? 0, tb[2] ?? 0),
        tiebreakers: tb,
        bestFiveIds: sorted.map((c) => c.id),
        label: POKER_HAND_CATEGORY_LABELS_ID.pair,
        description: `Pocket Pair (${rankName(groups[0][0])})`,
      };
    }

    const suitedTag =
      sorted.length === 2 && sorted[0].suit === sorted[1].suit ? ' Suited' : '';
    return {
      category: 'high_card',
      categoryRank: 0,
      score: packScore(0, vals[0] ?? 0, vals[1] ?? 0, vals[2] ?? 0, vals[3] ?? 0),
      tiebreakers: vals,
      bestFiveIds: sorted.map((c) => c.id),
      label: POKER_HAND_CATEGORY_LABELS_ID.high_card,
      description: `High Card ${rankName(vals[0])}-${rankName(vals[1])}${suitedTag}`,
    };
  }

  if (cards.length === 5) {
    return evaluateExactlyFiveCards(cards);
  }

  let best: PokerHandEvaluation | null = null;
  const n = cards.length;
  for (let i = 0; i < n - 4; i++) {
    for (let j = i + 1; j < n - 3; j++) {
      for (let k = j + 1; k < n - 2; k++) {
        for (let l = k + 1; l < n - 1; l++) {
          for (let m = l + 1; m < n; m++) {
            const ev = evaluateExactlyFiveCards([
              cards[i],
              cards[j],
              cards[k],
              cards[l],
              cards[m],
            ]);
            if (!best || ev.score > best.score) {
              best = ev;
            }
          }
        }
      }
    }
  }
  return best!;
}
