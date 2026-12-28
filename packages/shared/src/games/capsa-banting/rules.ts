import { CARD_SUIT_SYMBOLS, CardRank } from '../blackjack/constants';
import type { PlayingCard } from '../blackjack/types';
import {
  CAPSA_RANK_VALUE,
  CAPSA_SUIT_VALUE,
  getCapsaCardStrength,
} from './constants';
import type { CapsaEvaluatedCombo } from './types';

export type CapsaSortMode = 'rank' | 'suit';

/**
 * 10 urutan Straight yang sah pada Capsa Banting (Big Two).
 * Diurutkan dari terendah (A-2-3-4-5) hingga tertinggi (10-J-Q-K-A).
 * Catatan: J-Q-K-A-2 tidak sah sebagai Straight.
 */
const VALID_STRAIGHT_SEQUENCES: readonly (readonly CardRank[])[] = [
  ['A', '2', '3', '4', '5'],
  ['2', '3', '4', '5', '6'],
  ['3', '4', '5', '6', '7'],
  ['4', '5', '6', '7', '8'],
  ['5', '6', '7', '8', '9'],
  ['6', '7', '8', '9', '10'],
  ['7', '8', '9', '10', 'J'],
  ['8', '9', '10', 'J', 'Q'],
  ['9', '10', 'J', 'Q', 'K'],
  ['10', 'J', 'Q', 'K', 'A'],
] as const;

export function isThreeOfDiamonds(card: PlayingCard): boolean {
  return card.rank === '3' && card.suit === 'diamonds';
}

export function sortCapsaCards(
  cards: PlayingCard[],
  mode: CapsaSortMode = 'rank'
): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === 'suit') {
      const suitDiff = CAPSA_SUIT_VALUE[a.suit] - CAPSA_SUIT_VALUE[b.suit];
      if (suitDiff !== 0) return suitDiff;
      return CAPSA_RANK_VALUE[a.rank] - CAPSA_RANK_VALUE[b.rank];
    }
    return getCapsaCardStrength(a.rank, a.suit) - getCapsaCardStrength(b.rank, b.suit);
  });
}

function detectStraight(
  cards: PlayingCard[]
): { order: number; orderedCards: PlayingCard[]; topCard: PlayingCard } | null {
  if (cards.length !== 5) return null;
  const byRank = new Map<CardRank, PlayingCard>();
  for (const c of cards) {
    if (byRank.has(c.rank)) return null; // harus 5 angka berbeda
    byRank.set(c.rank, c);
  }

  for (let order = 0; order < VALID_STRAIGHT_SEQUENCES.length; order++) {
    const seq = VALID_STRAIGHT_SEQUENCES[order];
    if (seq.every((r) => byRank.has(r))) {
      const orderedCards = seq.map((r) => byRank.get(r)!);
      const topCard = orderedCards[4];
      return { order, orderedCards, topCard };
    }
  }
  return null;
}

/**
 * Mengevaluasi 1, 2, 3, atau 5 kartu menjadi kombinasi sah Capsa Banting (atau null bila tidak sah).
 */
export function evaluateCapsaCombo(rawCards: PlayingCard[]): CapsaEvaluatedCombo | null {
  const len = rawCards.length;
  if (len !== 1 && len !== 2 && len !== 3 && len !== 5) {
    return null;
  }

  // Cegah duplikasi ID kartu
  const seenIds = new Set<string>();
  for (const c of rawCards) {
    if (seenIds.has(c.id)) return null;
    seenIds.add(c.id);
  }

  const sorted = sortCapsaCards(rawCards, 'rank');

  if (len === 1) {
    const card = sorted[0];
    return {
      type: 'single',
      cardCount: 1,
      fiveCardTier: 0,
      primaryRank: CAPSA_RANK_VALUE[card.rank],
      tieBreaker: CAPSA_SUIT_VALUE[card.suit],
      isBomb: false,
      label: `Single ${card.rank}${CARD_SUIT_SYMBOLS[card.suit]}`,
      cards: sorted,
    };
  }

  if (len === 2) {
    if (sorted[0].rank !== sorted[1].rank) return null;
    const highSuit = Math.max(
      CAPSA_SUIT_VALUE[sorted[0].suit],
      CAPSA_SUIT_VALUE[sorted[1].suit]
    );
    return {
      type: 'pair',
      cardCount: 2,
      fiveCardTier: 0,
      primaryRank: CAPSA_RANK_VALUE[sorted[0].rank],
      tieBreaker: highSuit,
      isBomb: false,
      label: `Pair ${sorted[0].rank}`,
      cards: sorted,
    };
  }

  if (len === 3) {
    if (sorted[0].rank !== sorted[1].rank || sorted[1].rank !== sorted[2].rank) {
      return null;
    }
    const highSuit = Math.max(
      CAPSA_SUIT_VALUE[sorted[0].suit],
      CAPSA_SUIT_VALUE[sorted[1].suit],
      CAPSA_SUIT_VALUE[sorted[2].suit]
    );
    return {
      type: 'tris',
      cardCount: 3,
      fiveCardTier: 0,
      primaryRank: CAPSA_RANK_VALUE[sorted[0].rank],
      tieBreaker: highSuit,
      isBomb: false,
      label: `Tris ${sorted[0].rank}`,
      cards: sorted,
    };
  }

  // 5 Kartu: Straight Flush > Four of a Kind (+1) > Full House > Flush > Straight
  const rankGroups = new Map<CardRank, PlayingCard[]>();
  for (const c of sorted) {
    const list = rankGroups.get(c.rank);
    if (list) list.push(c);
    else rankGroups.set(c.rank, [c]);
  }

  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);
  const straightInfo = detectStraight(sorted);

  if (isFlush && straightInfo) {
    const isRoyal = straightInfo.order === VALID_STRAIGHT_SEQUENCES.length - 1;
    return {
      type: 'straight_flush',
      cardCount: 5,
      fiveCardTier: 5,
      primaryRank: straightInfo.order,
      tieBreaker: CAPSA_SUIT_VALUE[straightInfo.topCard.suit],
      isBomb: true,
      label: isRoyal
        ? `Royal Straight Flush ${CARD_SUIT_SYMBOLS[straightInfo.topCard.suit]}`
        : `Straight Flush (${straightInfo.topCard.rank}${CARD_SUIT_SYMBOLS[straightInfo.topCard.suit]})`,
      cards: straightInfo.orderedCards,
    };
  }

  let quadGroup: PlayingCard[] | null = null;
  let tripGroup: PlayingCard[] | null = null;
  let pairGroup: PlayingCard[] | null = null;
  let singleKickers: PlayingCard[] = [];

  for (const group of rankGroups.values()) {
    if (group.length === 4) quadGroup = group;
    else if (group.length === 3) tripGroup = group;
    else if (group.length === 2) pairGroup = group;
    else singleKickers = singleKickers.concat(group);
  }

  if (quadGroup && singleKickers.length === 1) {
    const quadRank = quadGroup[0].rank;
    return {
      type: 'four_of_a_kind',
      cardCount: 5,
      fiveCardTier: 4,
      primaryRank: CAPSA_RANK_VALUE[quadRank],
      tieBreaker: CAPSA_RANK_VALUE[singleKickers[0].rank],
      isBomb: true,
      label: `Four of a Kind (${quadRank})`,
      cards: [...quadGroup, ...singleKickers],
    };
  }

  if (tripGroup && pairGroup) {
    const tripRank = tripGroup[0].rank;
    const pairRank = pairGroup[0].rank;
    return {
      type: 'full_house',
      cardCount: 5,
      fiveCardTier: 3,
      primaryRank: CAPSA_RANK_VALUE[tripRank],
      tieBreaker: CAPSA_RANK_VALUE[pairRank],
      isBomb: false,
      label: `Full House (${tripRank})`,
      cards: [...tripGroup, ...pairGroup],
    };
  }

  if (isFlush) {
    // Urutkan descending berdasarkan angka 3..2 untuk perbandingan leksikografis + bunga sebagai tie-breaker
    const desc = [...sorted].reverse();
    const r0 = CAPSA_RANK_VALUE[desc[0].rank];
    const r1 = CAPSA_RANK_VALUE[desc[1].rank];
    const r2 = CAPSA_RANK_VALUE[desc[2].rank];
    const r3 = CAPSA_RANK_VALUE[desc[3].rank];
    const r4 = CAPSA_RANK_VALUE[desc[4].rank];
    const suitVal = CAPSA_SUIT_VALUE[desc[0].suit];
    const tieBreaker = ((((r1 * 13 + r2) * 13 + r3) * 13 + r4) * 4) + suitVal;
    return {
      type: 'flush',
      cardCount: 5,
      fiveCardTier: 2,
      primaryRank: r0,
      tieBreaker,
      isBomb: false,
      label: `Flush ${CARD_SUIT_SYMBOLS[desc[0].suit]} (${desc[0].rank})`,
      cards: sorted,
    };
  }

  if (straightInfo) {
    return {
      type: 'straight',
      cardCount: 5,
      fiveCardTier: 1,
      primaryRank: straightInfo.order,
      tieBreaker: CAPSA_SUIT_VALUE[straightInfo.topCard.suit],
      isBomb: false,
      label: `Straight (${straightInfo.topCard.rank}${CARD_SUIT_SYMBOLS[straightInfo.topCard.suit]})`,
      cards: straightInfo.orderedCards,
    };
  }

  return null;
}

export interface CapsaBeatCheckResult {
  valid: boolean;
  isBombCut: boolean;
  reason?: string;
}

/**
 * Mengecek apakah kombinasi kandidat sah untuk membanting kombinasi yang sedang ada di meja.
 * Termasuk aturan BOM: Four of a Kind (+1) atau Straight Flush dapat memotong Single 2.
 */
export function canBeatCapsaCombo(
  candidate: CapsaEvaluatedCombo,
  current: CapsaEvaluatedCombo | null
): CapsaBeatCheckResult {
  if (!current) {
    return { valid: true, isBombCut: false };
  }

  // Aturan BOM: Four of a Kind (+1) atau Straight Flush bisa memotong Single 2 (semua bunga)
  if (
    current.type === 'single' &&
    current.cards[0]?.rank === '2' &&
    candidate.isBomb
  ) {
    return { valid: true, isBombCut: true };
  }

  if (candidate.cardCount !== current.cardCount) {
    return {
      valid: false,
      isBombCut: false,
      reason:
        current.type === 'single' && current.cards[0]?.rank === '2'
          ? 'Harus membanting 1 kartu lebih tinggi, atau Bom (Four of a Kind +1 / Straight Flush).'
          : `Harus membanting ${current.cardCount} kartu yang lebih tinggi.`,
    };
  }

  if (candidate.cardCount === 5) {
    if (candidate.fiveCardTier > current.fiveCardTier) {
      return { valid: true, isBombCut: false };
    }
    if (candidate.fiveCardTier < current.fiveCardTier) {
      return {
        valid: false,
        isBombCut: false,
        reason: `${candidate.label} lebih rendah dari ${current.label}.`,
      };
    }
  }

  if (candidate.primaryRank > current.primaryRank) {
    return { valid: true, isBombCut: false };
  }
  if (candidate.primaryRank < current.primaryRank) {
    return {
      valid: false,
      isBombCut: false,
      reason: `${candidate.label} tidak cukup kuat untuk mengalahkan ${current.label}.`,
    };
  }

  if (candidate.tieBreaker > current.tieBreaker) {
    return { valid: true, isBombCut: false };
  }

  return {
    valid: false,
    isBombCut: false,
    reason: `${candidate.label} kalah bunga/tie-breaker dari ${current.label}.`,
  };
}

/**
 * Validasi penuh sebuah percobaan bantingan (termasuk syarat 3♦ pada pembukaan ronde).
 */
export function validateCapsaPlay(
  selectedCards: PlayingCard[],
  currentCombo: CapsaEvaluatedCombo | null,
  isFirstMoveOfRound: boolean
): {
  ok: boolean;
  combo?: CapsaEvaluatedCombo;
  isBombCut: boolean;
  error?: string;
} {
  const combo = evaluateCapsaCombo(selectedCards);
  if (!combo) {
    return {
      ok: false,
      isBombCut: false,
      error: 'Kombinasi kartu tidak sah (pilih 1, 2 kembar, 3 kembar, atau 5 kartu sah).',
    };
  }

  if (isFirstMoveOfRound && !selectedCards.some(isThreeOfDiamonds)) {
    return {
      ok: false,
      isBombCut: false,
      error: 'Bantingan pembuka ronde wajib menyertakan 3♦ (Wajik).',
    };
  }

  const beat = canBeatCapsaCombo(combo, currentCombo);
  if (!beat.valid) {
    return {
      ok: false,
      isBombCut: false,
      error: beat.reason || 'Kombinasi tidak cukup kuat untuk mengalahkan meja.',
    };
  }

  return { ok: true, combo, isBombCut: beat.isBombCut };
}

/**
 * Menghasilkan semua kombinasi sah (1, 2, 3, dan 5 kartu) dari suatu tangan.
 * Berguna untuk AI dan analisis tangan.
 */
export function generateAllCapsaCombos(hand: PlayingCard[]): CapsaEvaluatedCombo[] {
  const sorted = sortCapsaCards(hand, 'rank');
  const results: CapsaEvaluatedCombo[] = [];

  // 1. Singles
  for (const c of sorted) {
    const combo = evaluateCapsaCombo([c]);
    if (combo) results.push(combo);
  }

  // Group by rank
  const byRank = new Map<CardRank, PlayingCard[]>();
  for (const c of sorted) {
    const arr = byRank.get(c.rank);
    if (arr) arr.push(c);
    else byRank.set(c.rank, [c]);
  }

  // 2. Pairs & 3. Tris
  const allPairs: PlayingCard[][] = [];
  const allTrips: PlayingCard[][] = [];
  const allQuads: PlayingCard[][] = [];

  for (const group of byRank.values()) {
    if (group.length >= 2) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          allPairs.push([group[i], group[j]]);
          const combo = evaluateCapsaCombo([group[i], group[j]]);
          if (combo) results.push(combo);
        }
      }
    }
    if (group.length >= 3) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          for (let k = j + 1; k < group.length; k++) {
            allTrips.push([group[i], group[j], group[k]]);
            const combo = evaluateCapsaCombo([group[i], group[j], group[k]]);
            if (combo) results.push(combo);
          }
        }
      }
    }
    if (group.length === 4) {
      allQuads.push([...group]);
    }
  }

  // Deduplikasi 5-card combos via sorted card IDs
  const seen5 = new Set<string>();
  const push5 = (cards: PlayingCard[]) => {
    const key = cards
      .map((c) => c.id)
      .sort()
      .join('|');
    if (seen5.has(key)) return;
    seen5.add(key);
    const combo = evaluateCapsaCombo(cards);
    if (combo) results.push(combo);
  };

  // 4. Straights & Straight Flushes
  for (const seq of VALID_STRAIGHT_SEQUENCES) {
    const buckets = seq.map((r) => byRank.get(r) ?? []);
    if (buckets.some((b) => b.length === 0)) continue;

    // Utamakan straight flush terlebih dahulu, lalu kombinasi straight non-flush (maksimum terkendali)
    for (const c0 of buckets[0]) {
      for (const c1 of buckets[1]) {
        for (const c2 of buckets[2]) {
          for (const c3 of buckets[3]) {
            for (const c4 of buckets[4]) {
              push5([c0, c1, c2, c3, c4]);
            }
          }
        }
      }
    }
  }

  // 5. Flushes (per suit, pilih kombinasi 5 kartu)
  const bySuit = new Map<string, PlayingCard[]>();
  for (const c of sorted) {
    const arr = bySuit.get(c.suit);
    if (arr) arr.push(c);
    else bySuit.set(c.suit, [c]);
  }
  for (const suitCards of bySuit.values()) {
    if (suitCards.length < 5) continue;
    const n = suitCards.length;
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        for (let c = b + 1; c < n; c++) {
          for (let d = c + 1; d < n; d++) {
            for (let e = d + 1; e < n; e++) {
              push5([
                suitCards[a],
                suitCards[b],
                suitCards[c],
                suitCards[d],
                suitCards[e],
              ]);
            }
          }
        }
      }
    }
  }

  // 6. Full Houses (Trip + Pair dari rank berbeda)
  for (const trip of allTrips) {
    for (const pair of allPairs) {
      if (trip[0].rank === pair[0].rank) continue;
      push5([...trip, ...pair]);
    }
  }

  // 7. Four of a Kind + 1 kicker
  for (const quad of allQuads) {
    for (const kicker of sorted) {
      if (kicker.rank === quad[0].rank) continue;
      push5([...quad, kicker]);
    }
  }

  return results;
}

/**
 * Menghasilkan seluruh bantingan sah yang dapat dilakukan saat ini.
 */
export function generateLegalCapsaPlays(
  hand: PlayingCard[],
  currentCombo: CapsaEvaluatedCombo | null,
  isFirstMoveOfRound: boolean
): CapsaEvaluatedCombo[] {
  const all = generateAllCapsaCombos(hand);
  return all.filter((combo) => {
    if (isFirstMoveOfRound && !combo.cards.some(isThreeOfDiamonds)) {
      return false;
    }
    return canBeatCapsaCombo(combo, currentCombo).valid;
  });
}

/**
 * Urutan kekuatan total dalam grup kombinasi sejenis (untuk mengurutkan kandidat dari lemah ke kuat).
 */
export function compareComboStrengthAsc(
  a: CapsaEvaluatedCombo,
  b: CapsaEvaluatedCombo
): number {
  if (a.fiveCardTier !== b.fiveCardTier) return a.fiveCardTier - b.fiveCardTier;
  if (a.primaryRank !== b.primaryRank) return a.primaryRank - b.primaryRank;
  return a.tieBreaker - b.tieBreaker;
}
