import {
  CpuDifficulty,
  PlayingCard,
  POKER_BIG_BLIND,
  PokerAction,
  PokerAvailableActions,
  PokerStreet,
  SeatIndex,
} from '@3dgames/shared';
import { evaluatePokerHand } from '../handEvaluator';
import { detectDraws, estimateHandEquity, evaluateChenScore } from './equity';

export type TablePositionClass = 'early' | 'middle' | 'late' | 'blinds';

export interface OpponentReadStats {
  /** Rasio tangan di mana lawan aktif ikut pot (VPIP) */
  avgOpponentVpip: number;
  /** Rasio agresi (raise / total aksi non-fold) dari lawan aktif */
  avgOpponentAggression: number;
  /** Jumlah raise yang terjadi pada street ini */
  raisesThisStreet: number;
}

export interface PokerBotContext {
  seatIndex: SeatIndex;
  difficulty: CpuDifficulty;
  street: PokerStreet;
  holeCards: PlayingCard[];
  communityCards: PlayingCard[];
  potTotal: number;
  currentBet: number;
  myStreetBet: number;
  myChips: number;
  available: PokerAvailableActions;
  activeOpponents: number;
  position: TablePositionClass;
  opponentStats: OpponentReadStats;
  rng?: () => number;
}

export interface PokerBotStrategy {
  chooseAction(ctx: PokerBotContext): PokerAction;
}

function clampRaiseTo(target: number, avail: PokerAvailableActions): number {
  const rounded = Math.round(target);
  return Math.max(avail.minRaiseTo, Math.min(avail.maxRaiseTo, rounded));
}

function safeCallOrCheck(avail: PokerAvailableActions): PokerAction {
  if (avail.canCheck) return { type: 'check' };
  if (avail.canCall) return { type: 'call' };
  return { type: 'fold' };
}

function safeRaise(target: number, avail: PokerAvailableActions): PokerAction {
  if (!avail.canRaise) {
    return safeCallOrCheck(avail);
  }
  const amount = clampRaiseTo(target, avail);
  if (amount >= avail.maxRaiseTo && avail.canAllIn) {
    return { type: 'all_in' };
  }
  return { type: 'raise', amount };
}

/**
 * LEVEL 1 — EASY:
 * Sering call dengan kartu lemah (calling station), jarang menghitung peluang / pot odds,
 * dan sesekali melakukan bluff acak.
 */
class EasyPokerStrategy implements PokerBotStrategy {
  chooseAction(ctx: PokerBotContext): PokerAction {
    const rng = ctx.rng ?? Math.random;
    const { available, potTotal, holeCards, communityCards, myChips } = ctx;
    const r = rng();

    // Evaluasi kasar: apakah punya minimal Pair?
    const evalNow = evaluatePokerHand([...holeCards, ...communityCards]);
    const hasPairOrBetter = evalNow.categoryRank >= 1;

    if (available.canCheck) {
      // Sesekali bet/bluff acak meski lemah
      if (available.canRaise && (r < 0.22 || (hasPairOrBetter && r < 0.45))) {
        const size = available.minRaiseTo + Math.floor(rng() * Math.max(2, potTotal * 0.4));
        return safeRaise(size, available);
      }
      return { type: 'check' };
    }

    // Menghadapi taruhan: sering call dengan kartu lemah!
    const betRatio = available.callAmount / Math.max(1, myChips);

    // Sesekali bluff raise acak
    if (available.canRaise && r < 0.14) {
      return safeRaise(available.minRaiseTo + Math.floor(rng() * 4), available);
    }

    // Hanya kadang-kadang fold jika taruhan sangat besar dan benar-benar kosong
    if (!hasPairOrBetter && betRatio > 0.65 && r < 0.35) {
      return { type: 'fold' };
    }

    if (available.canCall && r < 0.84) {
      return { type: 'call' };
    }

    return hasPairOrBetter ? safeCallOrCheck(available) : { type: 'fold' };
  }
}

/**
 * LEVEL 2 — MEDIUM:
 * Menggunakan skor Chen pre-flop & kategori tangan jadi di Flop/Turn/River.
 * Fold bila taruhan terlalu besar dengan tangan lemah; bet saat tangan bagus.
 */
class MediumPokerStrategy implements PokerBotStrategy {
  chooseAction(ctx: PokerBotContext): PokerAction {
    const rng = ctx.rng ?? Math.random;
    const { available, potTotal, street, holeCards, communityCards, myChips } = ctx;
    const potOdds = available.callAmount / Math.max(1, potTotal + available.callAmount);

    if (street === 'preflop') {
      const chen = holeCards.length === 2 ? evaluateChenScore(holeCards[0], holeCards[1]) : 4;

      if (chen >= 11) {
        // Premium hand (AA, KK, QQ, JJ, AK, AQs) -> raise
        if (available.canRaise && rng() < 0.85) {
          return safeRaise(Math.max(available.minRaiseTo, POKER_BIG_BLIND * 3), available);
        }
        return safeCallOrCheck(available);
      }
      if (chen >= 7) {
        // Playable hand
        if (available.canCheck) {
          if (available.canRaise && rng() < 0.35) {
            return safeRaise(available.minRaiseTo, available);
          }
          return { type: 'check' };
        }
        // Fold jika menghadapi raise raksasa > 45% stack
        if (available.callAmount > myChips * 0.45 && chen < 9) {
          return { type: 'fold' };
        }
        return safeCallOrCheck(available);
      }

      // Kartu awal lemah (chen < 7)
      if (available.canCheck) return { type: 'check' };
      if (available.callAmount <= POKER_BIG_BLIND && chen >= 5 && rng() < 0.45) {
        return { type: 'call' };
      }
      return { type: 'fold' };
    }

    // Post-flop: evaluasi tangan jadi + cek draw sederhana
    const ev = evaluatePokerHand([...holeCards, ...communityCards]);
    const draws = detectDraws(holeCards, communityCards);
    const rank = ev.categoryRank; // 0=High, 1=Pair, 2=TwoPair, 3+=Strong

    if (rank >= 3) {
      // Three of a Kind ke atas -> value bet / raise
      if (available.canRaise && rng() < 0.82) {
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.65));
        return safeRaise(target, available);
      }
      return safeCallOrCheck(available);
    }

    if (rank === 2) {
      // Two Pair
      if (available.canCheck) {
        if (available.canRaise && rng() < 0.72) {
          return safeRaise(ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.5)), available);
        }
        return { type: 'check' };
      }
      if (available.canRaise && potOdds < 0.25 && rng() < 0.4) {
        return safeRaise(available.minRaiseTo, available);
      }
      return safeCallOrCheck(available);
    }

    if (rank === 1) {
      // One Pair: cek apakah pair tinggi (tiebreaker >= 10)
      const isTopishPair = (ev.tiebreakers[0] ?? 0) >= 10;
      if (available.canCheck) {
        if (isTopishPair && available.canRaise && rng() < 0.45) {
          return safeRaise(ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.4)), available);
        }
        return { type: 'check' };
      }
      // Fold jika taruhan terlalu besar untuk pair rendah
      if (!isTopishPair && potOdds > 0.3) {
        return { type: 'fold' };
      }
      if (potOdds > 0.44) {
        return { type: 'fold' };
      }
      return safeCallOrCheck(available);
    }

    // High Card: hanya lanjut jika punya draw kuat & taruhan terjangkau
    if (available.canCheck) {
      return { type: 'check' };
    }
    if ((draws.hasFlushDraw || draws.hasOpenEndedStraightDraw) && potOdds <= 0.28) {
      return { type: 'call' };
    }
    return { type: 'fold' };
  }
}

/**
 * LEVEL 3 — HARD:
 * Menghitung Hand Equity lewat Monte Carlo cepat vs Pot Odds,
 * melakukan Value Bet saat equity unggul, dan Semi-Bluff saat memegang Flush/Straight Draw.
 */
class HardPokerStrategy implements PokerBotStrategy {
  chooseAction(ctx: PokerBotContext): PokerAction {
    const rng = ctx.rng ?? Math.random;
    const { available, potTotal, street, holeCards, communityCards, activeOpponents } = ctx;

    const equity = estimateHandEquity(holeCards, communityCards, activeOpponents, 90, rng);
    const potOdds = available.callAmount / Math.max(1, potTotal + available.callAmount);
    const draws = detectDraws(holeCards, communityCards);
    const fairShare = 1 / Math.max(2, activeOpponents + 1);

    // Value bet kuat bila equity jauh melampaui fair share
    if (equity >= Math.max(0.62, fairShare + 0.24)) {
      if (available.canRaise) {
        const betFactor = equity >= 0.78 ? 0.78 : 0.55;
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND * 2, Math.round(potTotal * betFactor));
        if (ctx.opponentStats.raisesThisStreet >= 2 && equity < 0.74) {
          return safeCallOrCheck(available);
        }
        return safeRaise(target, available);
      }
      return safeCallOrCheck(available);
    }

    // Semi-bluff pada Flop/Turn saat punya Flush Draw atau Open-Ended Straight Draw
    const strongDraw = draws.hasFlushDraw || draws.hasOpenEndedStraightDraw;
    if (
      (street === 'flop' || street === 'turn') &&
      strongDraw &&
      available.canRaise &&
      ctx.opponentStats.raisesThisStreet === 0
    ) {
      if (available.canCheck && rng() < 0.55) {
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.52));
        return safeRaise(target, available);
      }
      if (!available.canCheck && potOdds < 0.3 && rng() < 0.28) {
        return safeRaise(available.minRaiseTo + Math.round(potTotal * 0.35), available);
      }
    }

    if (available.canCheck) {
      // Thin value bet jika equity cukup di atas rata-rata
      if (equity >= fairShare + 0.14 && available.canRaise && rng() < 0.45) {
        return safeRaise(ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.4)), available);
      }
      return { type: 'check' };
    }

    // Implied odds kecil untuk draw kuat
    const impliedBonus = strongDraw && street !== 'river' ? 0.08 : draws.hasGutshotStraightDraw ? 0.03 : 0;
    if (equity + impliedBonus >= potOdds + 0.015) {
      return { type: 'call' };
    }

    return { type: 'fold' };
  }
}

/**
 * LEVEL 4 — UNBEATABLE:
 * Kombinasi Hand Equity (Monte Carlo presisi tinggi) + Pot Odds + Analisis Posisi Meja
 * (late position steal/aggression) + Balanced Bluffing (berbasis blocker/draw) +
 * Membaca pola taruhan lawan (VPIP & Agresi) untuk memaksimalkan EV jangka panjang.
 */
class UnbeatablePokerStrategy implements PokerBotStrategy {
  chooseAction(ctx: PokerBotContext): PokerAction {
    const rng = ctx.rng ?? Math.random;
    const {
      available,
      potTotal,
      street,
      holeCards,
      communityCards,
      activeOpponents,
      position,
      opponentStats,
      myChips,
    } = ctx;

    // 1. Estimasi equity presisi lebih tinggi
    const rawEquity = estimateHandEquity(holeCards, communityCards, activeOpponents, 150, rng);
    const draws = detectDraws(holeCards, communityCards);
    const ev = evaluatePokerHand([...holeCards, ...communityCards]);
    const potOdds = available.callAmount / Math.max(1, potTotal + available.callAmount);
    const fairShare = 1 / Math.max(2, activeOpponents + 1);

    // 2. Penyesuaian terhadap pola lawan (Exploitative Read):
    // - Lawan sangat agresif / sering bluff -> panggil lebih ringan (turunkan threshold) & trap monster
    // - Lawan sangat pasif / ketat tapi tiba-tiba raise -> hormati range kuat mereka
    const isOpponentManiac = opponentStats.avgOpponentAggression > 0.42 || opponentStats.avgOpponentVpip > 0.68;
    const isOpponentNit = opponentStats.avgOpponentAggression < 0.16 && opponentStats.avgOpponentVpip < 0.35;

    let adjustedEquity = rawEquity;
    if (isOpponentManiac && opponentStats.raisesThisStreet >= 1) {
      // Range lawan lebih lebar -> equity efektif kita naik sedikit
      adjustedEquity = Math.min(0.98, rawEquity + 0.06);
    } else if (isOpponentNit && opponentStats.raisesThisStreet >= 1) {
      // Range lawan sangat ketat -> equity efektif kita turun
      adjustedEquity = Math.max(0.02, rawEquity - 0.07);
    }

    // 3. Keunggulan Posisi (Late Position Aggression)
    const positionBonus =
      position === 'late' ? 0.055 : position === 'middle' ? 0.015 : position === 'blinds' ? -0.015 : -0.03;

    const effectiveStrength = adjustedEquity + positionBonus;
    const spr = myChips / Math.max(1, potTotal); // Stack-to-Pot Ratio

    // 4. Monster Hand (>= 0.78 equity atau Two Pair+ dengan SPR rendah) -> Maksimalkan EV
    if (adjustedEquity >= 0.78 || (ev.categoryRank >= 3 && adjustedEquity >= 0.68)) {
      // Kadang slow-play di Flop melawan lawan agresif agar mereka terus bluff
      if (
        street === 'flop' &&
        available.canCheck &&
        isOpponentManiac &&
        !draws.hasFlushDraw &&
        rng() < 0.25
      ) {
        return { type: 'check' };
      }

      if (available.canRaise) {
        // Jika SPR rendah (< 1.4) atau sangat dominan di river -> jam / value bet besar
        if (spr <= 1.35 && available.canAllIn && adjustedEquity >= 0.72) {
          return { type: 'all_in' };
        }
        const sizeFactor = isOpponentManiac ? 0.85 : street === 'river' ? 0.75 : 0.65;
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND * 2, Math.round(potTotal * sizeFactor));
        return safeRaise(target, available);
      }
      return safeCallOrCheck(available);
    }

    // 5. Strong Value Range (0.58 .. 0.78)
    if (effectiveStrength >= Math.max(0.58, fairShare + 0.2)) {
      if (available.canCheck) {
        if (available.canRaise) {
          const betFactor = position === 'late' ? 0.62 : 0.52;
          const target = ctx.currentBet + Math.max(POKER_BIG_BLIND * 2, Math.round(potTotal * betFactor));
          return safeRaise(target, available);
        }
        return { type: 'check' };
      }
      // Menghadapi taruhan: re-raise jika lawan belum re-raise dan equity kuat
      if (
        available.canRaise &&
        opponentStats.raisesThisStreet <= 1 &&
        adjustedEquity >= 0.64 &&
        rng() < 0.68
      ) {
        const target = available.minRaiseTo + Math.round(potTotal * 0.45);
        return safeRaise(target, available);
      }
      if (adjustedEquity >= potOdds) {
        return { type: 'call' };
      }
      return { type: 'fold' };
    }

    // 6. Pre-Flop Late Position Steal & Isolation
    if (street === 'preflop') {
      const chen = holeCards.length === 2 ? evaluateChenScore(holeCards[0], holeCards[1]) : 0;
      if (
        position === 'late' &&
        opponentStats.raisesThisStreet === 0 &&
        available.canRaise &&
        chen >= 6 &&
        rng() < 0.62
      ) {
        // Steal blinds dengan ukuran efisien 2.5x–3x BB
        return safeRaise(Math.max(available.minRaiseTo, POKER_BIG_BLIND * 3), available);
      }
      // Jangan mudah buang chip dengan sampah pre-flop
      if (chen <= 3 && !available.canCheck) {
        return { type: 'fold' };
      }
    }

    // 7. Balanced Bluffing / Semi-Bluffing (berbasis draw atau Ace/King blocker di posisi akhir)
    const hasHighBlocker = holeCards.some((c) => c.rank === 'A' || c.rank === 'K');
    const strongDraw = draws.hasFlushDraw || draws.hasOpenEndedStraightDraw;

    if (available.canCheck && available.canRaise) {
      // Semi-bluff dengan strong draw di Flop/Turn
      if ((street === 'flop' || street === 'turn') && strongDraw && rng() < 0.65) {
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.55));
        return safeRaise(target, available);
      }
      // Balanced polar bluff di posisi akhir dengan blocker bila lawan pasif
      if (
        position === 'late' &&
        hasHighBlocker &&
        !isOpponentManiac &&
        opponentStats.raisesThisStreet === 0 &&
        rng() < 0.18
      ) {
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.5));
        return safeRaise(target, available);
      }
      // Thin value bet bila unggul tipis di posisi bagus
      if (effectiveStrength >= fairShare + 0.12 && rng() < 0.5) {
        const target = ctx.currentBet + Math.max(POKER_BIG_BLIND, Math.round(potTotal * 0.38));
        return safeRaise(target, available);
      }
      return { type: 'check' };
    }

    // 8. Menghadapi taruhan: keputusan ketat berbasis Pot Odds + Implied Odds
    const impliedBonus =
      street === 'river'
        ? 0
        : strongDraw
        ? 0.09
        : draws.hasGutshotStraightDraw && position === 'late'
        ? 0.04
        : 0;

    // Jika equity + implied odds menguntungkan secara matematis (EV > 0), call!
    if (adjustedEquity + impliedBonus >= potOdds + 0.01) {
      // Sesekali check-raise semi-bluff dengan combo draw besar
      if (
        strongDraw &&
        draws.drawOuts >= 12 &&
        available.canRaise &&
        opponentStats.raisesThisStreet === 1 &&
        rng() < 0.45
      ) {
        return safeRaise(available.minRaiseTo + Math.round(potTotal * 0.5), available);
      }
      return { type: 'call' };
    }

    return { type: 'fold' };
  }
}

const STRATEGIES: Record<CpuDifficulty, PokerBotStrategy> = {
  easy: new EasyPokerStrategy(),
  medium: new MediumPokerStrategy(),
  hard: new HardPokerStrategy(),
  unbeatable: new UnbeatablePokerStrategy(),
};

export function getPokerBotStrategy(difficulty: CpuDifficulty = 'medium'): PokerBotStrategy {
  return STRATEGIES[difficulty] ?? STRATEGIES.medium;
}
