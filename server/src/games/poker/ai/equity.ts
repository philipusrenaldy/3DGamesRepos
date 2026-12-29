import { PlayingCard } from '@3dgames/shared';
import { rankToValue } from '../deck';
import { encodeCard, evaluateCodesFast } from '../handEvaluator';

/**
 * Skor Chen Formula untuk kekuatan 2 kartu awal Pre-Flop (rentang ~ -1 hingga 20).
 * Referensi klasik Bill Chen (Mathematics of Poker):
 * - AA = 20, KK = 16, QQ = 14, AKs = 12, AKo = 10, 72o = -1.
 */
export function evaluateChenScore(c1: PlayingCard, c2: PlayingCard): number {
  const v1 = rankToValue(c1.rank);
  const v2 = rankToValue(c2.rank);
  const high = Math.max(v1, v2);
  const low = Math.min(v1, v2);
  const suited = c1.suit === c2.suit;

  // 1. Base score kartu tertinggi
  let score: number;
  if (high === 14) score = 10;
  else if (high === 13) score = 8;
  else if (high === 12) score = 7;
  else if (high === 11) score = 6;
  else score = high / 2;

  // 2. Pocket pair: x2 (min 5), 55 dapat bonus +1
  if (high === low) {
    score = Math.max(5, score * 2);
    if (high === 5) score += 1;
    return score;
  }

  // 3. Bonus suited
  if (suited) score += 2;

  // 4. Penalti gap antar kartu
  const gap = high - low - 1;
  if (gap === 1) score -= 1;
  else if (gap === 2) score -= 2;
  else if (gap === 3) score -= 4;
  else if (gap >= 4) score -= 5;

  // 5. Bonus konektor rendah berpotensi straight (gap 0 atau 1, keduanya < Q)
  if (gap <= 1 && high < 12) {
    score += 1;
  }

  return Math.ceil(score);
}

export interface DrawAnalysis {
  hasFlushDraw: boolean;
  hasOpenEndedStraightDraw: boolean;
  hasGutshotStraightDraw: boolean;
  hasOvercards: boolean;
  drawOuts: number;
}

/**
 * Mendeteksi potensi Flush Draw, Open-Ended Straight Draw, Gutshot, & Overcards pada Flop/Turn.
 */
export function detectDraws(
  holeCards: PlayingCard[],
  communityCards: PlayingCard[]
): DrawAnalysis {
  if (communityCards.length < 3 || communityCards.length >= 5) {
    return {
      hasFlushDraw: false,
      hasOpenEndedStraightDraw: false,
      hasGutshotStraightDraw: false,
      hasOvercards: false,
      drawOuts: 0,
    };
  }

  const all = [...holeCards, ...communityCards];

  // Flush draw: 4 kartu dengan suit sama (minimal 1 dari hole cards)
  const suitCounts: Record<string, number> = {};
  for (const c of all) {
    suitCounts[c.suit] = (suitCounts[c.suit] ?? 0) + 1;
  }
  const hasFlushDraw = Object.entries(suitCounts).some(
    ([suit, cnt]) => cnt === 4 && holeCards.some((h) => h.suit === suit)
  );

  // Straight draw: cek setiap jendela 5-rank berurutan (termasuk A-2-3-4-5)
  const valSet = new Set(all.map((c) => rankToValue(c.rank)));
  if (valSet.has(14)) valSet.add(1); // Ace low

  const holeVals = new Set(holeCards.map((c) => rankToValue(c.rank)));
  if (holeVals.has(14)) holeVals.add(1);

  let missingRanks = new Set<number>();
  for (let start = 1; start <= 10; start++) {
    let hit = 0;
    let holeInWindow = false;
    let missing = -1;
    for (let r = start; r < start + 5; r++) {
      if (valSet.has(r)) {
        hit += 1;
        if (holeVals.has(r)) holeInWindow = true;
      } else {
        missing = r;
      }
    }
    if (hit === 4 && holeInWindow && missing !== -1) {
      missingRanks.add(missing === 1 ? 14 : missing);
    }
  }

  const hasOpenEndedStraightDraw = missingRanks.size >= 2;
  const hasGutshotStraightDraw = missingRanks.size === 1;

  const boardMax = Math.max(...communityCards.map((c) => rankToValue(c.rank)));
  const hasOvercards =
    holeCards.length === 2 &&
    rankToValue(holeCards[0].rank) > boardMax &&
    rankToValue(holeCards[1].rank) > boardMax;

  let drawOuts = 0;
  if (hasFlushDraw) drawOuts += 9;
  if (hasOpenEndedStraightDraw) drawOuts += 8;
  else if (hasGutshotStraightDraw) drawOuts += 4;
  if (hasOvercards) drawOuts += 3;

  return {
    hasFlushDraw,
    hasOpenEndedStraightDraw,
    hasGutshotStraightDraw,
    hasOvercards,
    drawOuts,
  };
}

// 52 kode kartu standar: (value << 2) | suit, value 2..14, suit 0..3
const ALL_52_CODES: number[] = [];
for (let v = 2; v <= 14; v++) {
  for (let s = 0; s < 4; s++) {
    ALL_52_CODES.push((v << 2) | s);
  }
}

/**
 * Estimasi cepat Win/Tie Equity melalui simulasi Monte Carlo terhadap N lawan aktif.
 * Menggunakan evaluator 7-kartu numerik tanpa alokasi objek sehingga 120 iterasi < 1.5 ms.
 */
export function estimateHandEquity(
  holeCards: PlayingCard[],
  communityCards: PlayingCard[],
  opponentsCount: number,
  iterations = 100,
  rng: () => number = Math.random
): number {
  if (holeCards.length < 2) return 0.25;
  const opp = Math.max(1, Math.min(3, opponentsCount));

  const heroCodes = holeCards.map(encodeCard);
  const boardCodes = communityCards.map(encodeCard);
  const dead = new Set<number>([...heroCodes, ...boardCodes]);
  const deck = ALL_52_CODES.filter((code) => !dead.has(code));

  const missingBoard = Math.max(0, 5 - boardCodes.length);
  const drawNeeded = missingBoard + opp * 2;
  if (drawNeeded > deck.length) return 0.5;

  let equitySum = 0;
  const pool = [...deck];
  const hero7 = new Array<number>(7);
  const opp7 = new Array<number>(7);

  for (let it = 0; it < iterations; it++) {
    // Partial Fisher-Yates hanya sebanyak drawNeeded kartu
    for (let i = 0; i < drawNeeded; i++) {
      const j = i + Math.floor(rng() * (pool.length - i));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    // Susun 5 community cards
    let bIdx = 0;
    for (let i = 0; i < boardCodes.length; i++) {
      hero7[bIdx] = boardCodes[i];
      opp7[bIdx] = boardCodes[i];
      bIdx++;
    }
    for (let i = 0; i < missingBoard; i++) {
      const c = pool[i];
      hero7[bIdx] = c;
      opp7[bIdx] = c;
      bIdx++;
    }

    hero7[5] = heroCodes[0];
    hero7[6] = heroCodes[1];
    const heroScore = evaluateCodesFast(hero7);

    let beaten = false;
    let ties = 0;
    for (let o = 0; o < opp; o++) {
      const base = missingBoard + o * 2;
      opp7[5] = pool[base];
      opp7[6] = pool[base + 1];
      const oScore = evaluateCodesFast(opp7);
      if (oScore > heroScore) {
        beaten = true;
        break;
      }
      if (oScore === heroScore) {
        ties += 1;
      }
    }

    if (!beaten) {
      equitySum += ties > 0 ? 1 / (ties + 1) : 1;
    }
  }

  return equitySum / iterations;
}
