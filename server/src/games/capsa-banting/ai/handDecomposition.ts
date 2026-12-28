import {
  CAPSA_RANK_VALUE,
  CAPSA_SUIT_VALUE,
  CARD_RANKS,
  CARD_SUITS,
  CapsaEvaluatedCombo,
  compareComboStrengthAsc,
  evaluateCapsaCombo,
  generateAllCapsaCombos,
  getCapsaCardStrength,
  PlayingCard,
  sortCapsaCards,
} from '@3dgames/shared';

export interface HandDecomposition {
  groups: CapsaEvaluatedCombo[];
  turns: number;
  bossCount: number;
  nonBossTurns: number;
  score: number;
}

/**
 * Pelacak 52 kartu (Card Counting) untuk AI level Unbeatable.
 * Menghitung kartu tersisa di tangan lawan untuk mendeteksi boss card & ancaman bom.
 */
export class CapsaCardCounter {
  readonly unseenCards: PlayingCard[];
  readonly highestUnseenSingleStrength: number;
  readonly highestUnseenPairKey: number;
  readonly highestUnseenTrisRank: number;
  readonly opponentCanHaveBomb: boolean;
  readonly highestUnseenFiveTier: number;

  constructor(
    playedCards: PlayingCard[],
    myHand: PlayingCard[],
    maxOpponentHandCount: number
  ) {
    const knownKeys = new Set<string>();
    for (const c of playedCards) knownKeys.add(`${c.rank}:${c.suit}`);
    for (const c of myHand) knownKeys.add(`${c.rank}:${c.suit}`);

    const unseen: PlayingCard[] = [];
    for (const suit of CARD_SUITS) {
      for (const rank of CARD_RANKS) {
        const k = `${rank}:${suit}`;
        if (!knownKeys.has(k)) {
          unseen.push({ id: `u-${suit[0]}-${rank}`, suit, rank });
        }
      }
    }
    this.unseenCards = unseen;

    // 1. Highest unseen single
    let maxSingle = -1;
    const byRank = new Map<string, PlayingCard[]>();
    const bySuit = new Map<string, PlayingCard[]>();

    for (const c of unseen) {
      const s = getCapsaCardStrength(c.rank, c.suit);
      if (s > maxSingle) maxSingle = s;

      const rList = byRank.get(c.rank);
      if (rList) rList.push(c);
      else byRank.set(c.rank, [c]);

      const sList = bySuit.get(c.suit);
      if (sList) sList.push(c);
      else bySuit.set(c.suit, [c]);
    }
    this.highestUnseenSingleStrength = maxSingle;

    // 2. Highest unseen pair & tris (bila ada lawan pegang >= 2 / >= 3 kartu)
    let maxPairKey = -1;
    let maxTrisRank = -1;
    let hasUnseenQuad = false;
    let hasUnseenPair = false;
    let hasUnseenTrip = false;

    for (const group of byRank.values()) {
      const rVal = CAPSA_RANK_VALUE[group[0].rank];
      if (group.length >= 2) {
        hasUnseenPair = true;
        if (maxOpponentHandCount >= 2) {
          let maxSuit = 0;
          for (const c of group) {
            const sv = CAPSA_SUIT_VALUE[c.suit];
            if (sv > maxSuit) maxSuit = sv;
          }
          const key = rVal * 4 + maxSuit;
          if (key > maxPairKey) maxPairKey = key;
        }
      }
      if (group.length >= 3) {
        hasUnseenTrip = true;
        if (maxOpponentHandCount >= 3 && rVal > maxTrisRank) {
          maxTrisRank = rVal;
        }
      }
      if (group.length === 4) {
        hasUnseenQuad = true;
      }
    }
    this.highestUnseenPairKey = maxPairKey;
    this.highestUnseenTrisRank = maxTrisRank;

    // 3. Cek kemungkinan bom & tier 5-kartu tertinggi yang mungkin dibentuk lawan
    let hasUnseenStraightFlush = false;
    let hasUnseenFlush = false;
    if (maxOpponentHandCount >= 5) {
      for (const sCards of bySuit.values()) {
        if (sCards.length >= 5) {
          hasUnseenFlush = true;
          const ranks = new Set(sCards.map((c) => c.rank));
          const seqs: readonly (readonly string[])[] = [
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
          ];
          if (seqs.some((seq) => seq.every((r) => ranks.has(r as PlayingCard['rank'])))) {
            hasUnseenStraightFlush = true;
          }
        }
      }
    }

    this.opponentCanHaveBomb =
      maxOpponentHandCount >= 5 && (hasUnseenQuad || hasUnseenStraightFlush);

    if (maxOpponentHandCount < 5) {
      this.highestUnseenFiveTier = 0;
    } else if (hasUnseenStraightFlush) {
      this.highestUnseenFiveTier = 5;
    } else if (hasUnseenQuad) {
      this.highestUnseenFiveTier = 4;
    } else if (hasUnseenTrip && hasUnseenPair) {
      this.highestUnseenFiveTier = 3;
    } else if (hasUnseenFlush) {
      this.highestUnseenFiveTier = 2;
    } else {
      this.highestUnseenFiveTier = 1;
    }
  }

  /**
   * Menilai apakah kombinasi ini adalah "Boss" (hampir pasti / 100% tidak bisa dibanting lawan).
   */
  isBossCombo(combo: CapsaEvaluatedCombo, maxOpponentHandCount: number): boolean {
    if (combo.cardCount === 1) {
      const card = combo.cards[0];
      const str = getCapsaCardStrength(card.rank, card.suit);
      return str > this.highestUnseenSingleStrength;
    }

    if (combo.cardCount === 2) {
      if (maxOpponentHandCount < 2) return true;
      const key = combo.primaryRank * 4 + combo.tieBreaker;
      return key > this.highestUnseenPairKey;
    }

    if (combo.cardCount === 3) {
      if (maxOpponentHandCount < 3) return true;
      return combo.primaryRank > this.highestUnseenTrisRank;
    }

    // 5 kartu
    if (maxOpponentHandCount < 5) return true;
    if (combo.fiveCardTier > this.highestUnseenFiveTier) return true;
    if (combo.type === 'straight_flush' && combo.primaryRank >= 8) return true;
    if (combo.type === 'four_of_a_kind' && this.highestUnseenFiveTier <= 4 && combo.primaryRank >= 10) {
      return true;
    }
    if (combo.type === 'full_house' && this.highestUnseenFiveTier <= 3 && combo.primaryRank >= 11) {
      return true;
    }
    return false;
  }
}

export type BossChecker = (combo: CapsaEvaluatedCombo) => boolean;

/**
 * Mengelompokkan sisa kartu (tanpa 5-kartu) menjadi Tris, Pair, dan Single.
 */
function decomposeRemainderWithoutFiveCard(cards: PlayingCard[]): CapsaEvaluatedCombo[] {
  const sorted = sortCapsaCards(cards, 'rank');
  const byRank = new Map<string, PlayingCard[]>();
  for (const c of sorted) {
    const arr = byRank.get(c.rank);
    if (arr) arr.push(c);
    else byRank.set(c.rank, [c]);
  }

  const groups: CapsaEvaluatedCombo[] = [];
  for (const group of byRank.values()) {
    if (group[0].rank === '2' && cards.length > 4) {
      // Dalam Capsa Banting, kartu 2 jauh lebih kuat dipisah sebagai kontrol Boss individual daripada dikunci jadi Pair/Tris
      for (const c of group) {
        const single = evaluateCapsaCombo([c]);
        if (single) groups.push(single);
      }
      continue;
    }

    if (group.length === 4) {
      // Tanpa kicker (<=4 kartu sisa), 4 kembar bisa dipecah jadi 2 pair (2 giliran) atau tris + single (2 giliran)
      const p1 = evaluateCapsaCombo([group[0], group[1]]);
      const p2 = evaluateCapsaCombo([group[2], group[3]]);
      if (p1 && p2) {
        groups.push(p1, p2);
      }
    } else if (group.length === 3) {
      const tris = evaluateCapsaCombo(group);
      if (tris) groups.push(tris);
    } else if (group.length === 2) {
      const pair = evaluateCapsaCombo(group);
      if (pair) groups.push(pair);
    } else if (group.length === 1) {
      const single = evaluateCapsaCombo(group);
      if (single) groups.push(single);
    }
  }
  return groups;
}

function scoreDecomposition(
  groups: CapsaEvaluatedCombo[],
  isBoss?: BossChecker
): HandDecomposition {
  let bossCount = 0;
  let fiveCardBonus = 0;
  let multiBonus = 0;
  let weakSinglePenalty = 0;
  let wastedTwoPenalty = 0;

  for (const g of groups) {
    const boss = isBoss
      ? isBoss(g)
      : (g.type === 'single' && g.cards[0].rank === '2') ||
        (g.type === 'pair' && g.cards[0].rank === '2') ||
        g.isBomb;

    if (boss) bossCount += 1;

    if (g.cardCount === 5) {
      fiveCardBonus += 2.4 + g.fiveCardTier * 0.45;
      // Jangan boroskan kartu 2 dalam Straight atau Flush lemah kecuali sangat menguntungkan
      if (g.type === 'straight' || g.type === 'flush') {
        const twoCount = g.cards.filter((c) => c.rank === '2').length;
        wastedTwoPenalty += twoCount * 3.2;
      }
    } else if (g.cardCount === 3) {
      multiBonus += 1.25;
    } else if (g.cardCount === 2) {
      multiBonus += 0.65;
    } else if (g.cardCount === 1) {
      // Single kecil yang bukan boss adalah "loser" yang butuh control untuk dibuang
      if (!boss && g.primaryRank <= 7) {
        weakSinglePenalty += 0.9 - g.primaryRank * 0.06;
      }
    }
  }

  const turns = groups.length;
  const nonBossTurns = Math.max(0, turns - bossCount);
  const totalCards = groups.reduce((acc, g) => acc + g.cardCount, 0);

  // Semakin rendah score, semakin optimal dekomposisi tangan (sedikit giliran non-boss + cepat mengurangi jumlah kartu)
  const score =
    nonBossTurns * 11.5 +
    turns * 3.8 +
    totalCards * 1.35 -
    bossCount * 4.2 -
    fiveCardBonus -
    multiBonus +
    weakSinglePenalty +
    wastedTwoPenalty;

  return {
    groups,
    turns,
    bossCount,
    nonBossTurns,
    score,
  };
}

/**
 * Memilih kandidat kombinasi 5-kartu terbaik yang terbatas (pruning cepat < 1ms)
 * agar pencarian dekomposisi tangan tetap instan sekaligus mencakup opsi optimal.
 */
function selectPrunedFiveCardCandidates(cards: PlayingCard[]): CapsaEvaluatedCombo[] {
  if (cards.length < 5) return [];
  const all5 = generateAllCapsaCombos(cards).filter((c) => c.cardCount === 5);
  if (all5.length <= 24) return all5;

  // Pertahankan kandidat terbaik & terbersih (minim memakai angka 2) per tipe 5-kartu
  const buckets = new Map<string, CapsaEvaluatedCombo[]>();
  for (const combo of all5) {
    const key = `${combo.type}:${combo.primaryRank}`;
    const arr = buckets.get(key);
    if (arr) arr.push(combo);
    else buckets.set(key, [combo]);
  }

  const chosen: CapsaEvaluatedCombo[] = [];
  for (const list of buckets.values()) {
    list.sort((a, b) => {
      const aTwos = a.cards.filter((c) => c.rank === '2').length;
      const bTwos = b.cards.filter((c) => c.rank === '2').length;
      if (aTwos !== bTwos) return aTwos - bTwos;
      // Untuk Full House / Four of a Kind, utamakan pair/kicker terkecil agar kartu besar tetap bebas
      if (a.type === 'full_house' || a.type === 'four_of_a_kind') {
        return a.tieBreaker - b.tieBreaker;
      }
      // Untuk Straight/Flush, utamakan jumlah kekuatan kartu yang terkecil agar tidak membakar A/K bila bisa pakai kartu kecil
      const sumA = a.cards.reduce((s, c) => s + CAPSA_RANK_VALUE[c.rank], 0);
      const sumB = b.cards.reduce((s, c) => s + CAPSA_RANK_VALUE[c.rank], 0);
      if (sumA !== sumB) return sumA - sumB;
      return compareComboStrengthAsc(a, b);
    });
    chosen.push(list[0]);
    if (list.length > 1 && chosen.length < 36) {
      const last = list[list.length - 1];
      if (last !== list[0]) chosen.push(last);
    }
  }

  // Batasi maksimal 28 kandidat paling bernilai
  chosen.sort((a, b) => b.fiveCardTier - a.fiveCardTier || a.primaryRank - b.primaryRank);
  return chosen.slice(0, 28);
}

/**
 * Melakukan Hand Decomposition optimal: memecah tangan (hingga 13 kartu) menjadi kelompok
 * kombinasi saling lepas dengan jumlah giliran keluar & kartu loser seminimal mungkin.
 */
export function decomposeHand(
  hand: PlayingCard[],
  isBoss?: BossChecker
): HandDecomposition {
  if (hand.length === 0) {
    return { groups: [], turns: 0, bossCount: 0, nonBossTurns: 0, score: 0 };
  }

  // Baseline: tanpa kombinasi 5 kartu
  let best = scoreDecomposition(decomposeRemainderWithoutFiveCard(hand), isBoss);

  if (hand.length < 5) {
    return best;
  }

  const candidates1 = selectPrunedFiveCardCandidates(hand);

  for (let i = 0; i < candidates1.length; i++) {
    const c1 = candidates1[i];
    const used1 = new Set(c1.cards.map((c) => c.id));
    const rem1 = hand.filter((c) => !used1.has(c.id));

    // Opsi 1 kombinasi 5-kartu + sisa
    const eval1 = scoreDecomposition(
      [c1, ...decomposeRemainderWithoutFiveCard(rem1)],
      isBoss
    );
    if (eval1.score < best.score) {
      best = eval1;
    }

    // Opsi 2 kombinasi 5-kartu (mungkin bila sisa >= 5 kartu)
    if (rem1.length >= 5) {
      const candidates2 = selectPrunedFiveCardCandidates(rem1);
      for (const c2 of candidates2) {
        const used2 = new Set(c2.cards.map((c) => c.id));
        const rem2 = rem1.filter((c) => !used2.has(c.id));
        const eval2 = scoreDecomposition(
          [c1, c2, ...decomposeRemainderWithoutFiveCard(rem2)],
          isBoss
        );
        if (eval2.score < best.score) {
          best = eval2;
        }
      }
    }
  }

  // Urutkan groups dari yang paling lemah ke terkuat untuk memudahkan pemilihan lead
  best.groups.sort((a, b) => {
    if (a.cardCount !== b.cardCount) return b.cardCount - a.cardCount;
    return compareComboStrengthAsc(a, b);
  });

  return best;
}

export function removeCardsFromHand(
  hand: PlayingCard[],
  toRemove: PlayingCard[]
): PlayingCard[] {
  const ids = new Set(toRemove.map((c) => c.id));
  return hand.filter((c) => !ids.has(c.id));
}
