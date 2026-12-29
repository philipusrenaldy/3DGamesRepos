import {
  PokerHandEvaluation,
  PokerPotPayout,
  PokerPotSegment,
  SeatIndex,
} from '@3dgames/shared';

export interface PotContributor {
  seatIndex: SeatIndex;
  totalRoundBet: number;
  folded: boolean;
  inHand: boolean;
}

/**
 * Menghitung Main Pot & Side Pot secara eksak saat ada pemain All-In dengan stack berbeda.
 * Kontribusi pemain yang sudah Fold tetap masuk ke pot, tetapi tidak eligible sebagai pemenang.
 * Segment berturut-turut dengan daftar eligibleSeats yang identik digabung menjadi satu pot.
 */
export function calculateSidePots(contributors: PotContributor[]): PokerPotSegment[] {
  const active = contributors.filter((c) => c.totalRoundBet > 0);
  if (active.length === 0) return [];

  const levels = Array.from(new Set(active.map((c) => c.totalRoundBet))).sort((a, b) => a - b);

  const rawSegments: Array<{ amount: number; eligibleSeats: SeatIndex[] }> = [];
  let prevLevel = 0;

  for (const level of levels) {
    const sliceHeight = level - prevLevel;
    if (sliceHeight <= 0) continue;

    let sliceAmount = 0;
    const eligible: SeatIndex[] = [];

    for (const c of active) {
      if (c.totalRoundBet > prevLevel) {
        sliceAmount += Math.min(c.totalRoundBet, level) - prevLevel;
      }
      if (!c.folded && c.inHand && c.totalRoundBet >= level) {
        eligible.push(c.seatIndex);
      }
    }

    if (sliceAmount > 0) {
      const sortedEligible = [...eligible].sort((a, b) => a - b);
      const last = rawSegments[rawSegments.length - 1];
      const sameEligible =
        last &&
        last.eligibleSeats.length === sortedEligible.length &&
        last.eligibleSeats.every((s, idx) => s === sortedEligible[idx]);

      if (sameEligible) {
        last.amount += sliceAmount;
      } else {
        rawSegments.push({ amount: sliceAmount, eligibleSeats: sortedEligible });
      }
    }

    prevLevel = level;
  }

  return rawSegments.map((seg, idx) => ({
    potIndex: idx,
    amount: seg.amount,
    eligibleSeats: seg.eligibleSeats,
    isSidePot: idx > 0,
  }));
}

/**
 * Urutan clockwise mulai dari kursi pertama di sebelah kiri Dealer (D + 1) untuk pembagian odd chip.
 */
function clockwiseDistanceFromDealer(seat: SeatIndex, dealerSeat: SeatIndex): number {
  return (seat - dealerSeat - 1 + 4) % 4;
}

export interface SettlePotsResult {
  pots: PokerPotSegment[];
  payouts: PokerPotPayout[];
  payoutBySeat: Record<SeatIndex, number>;
}

/**
 * Membagikan seluruh Main Pot & Side Pot pada Showdown, termasuk Split Pot & aturan Odd Chip.
 */
export function settleShowdownPots(
  contributors: PotContributor[],
  evaluations: Map<SeatIndex, PokerHandEvaluation>,
  dealerSeat: SeatIndex
): SettlePotsResult {
  const pots = calculateSidePots(contributors);
  const payouts: PokerPotPayout[] = [];
  const payoutBySeat: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

  for (const pot of pots) {
    if (pot.amount <= 0) continue;

    // Filter kursi yang punya evaluasi tangan
    const contenders = pot.eligibleSeats.filter((s) => evaluations.has(s));
    if (contenders.length === 0) {
      // Fallback pengaman: kembalikan ke kursi non-folded mana pun
      const fallback = contributors.find((c) => c.inHand && !c.folded);
      if (fallback) {
        payoutBySeat[fallback.seatIndex] += pot.amount;
        payouts.push({
          potIndex: pot.potIndex,
          amount: pot.amount,
          winners: [fallback.seatIndex],
          share: pot.amount,
          oddChipSeat: null,
          handLabel: 'Menang',
        });
      }
      continue;
    }

    let bestScore = -1;
    let winners: SeatIndex[] = [];

    for (const seat of contenders) {
      const ev = evaluations.get(seat)!;
      if (ev.score > bestScore) {
        bestScore = ev.score;
        winners = [seat];
      } else if (ev.score === bestScore) {
        winners.push(seat);
      }
    }

    // Urutkan pemenang searah jarum jam dari kiri Dealer untuk penentuan odd chip
    winners.sort(
      (a, b) =>
        clockwiseDistanceFromDealer(a, dealerSeat) -
        clockwiseDistanceFromDealer(b, dealerSeat)
    );

    const share = Math.floor(pot.amount / winners.length);
    const remainder = pot.amount % winners.length;
    let oddChipSeat: SeatIndex | null = null;

    for (let i = 0; i < winners.length; i++) {
      const seat = winners[i];
      const extra = i < remainder ? 1 : 0;
      if (extra > 0 && oddChipSeat === null) {
        oddChipSeat = seat;
      }
      payoutBySeat[seat] += share + extra;
    }

    const bestEval = evaluations.get(winners[0])!;
    payouts.push({
      potIndex: pot.potIndex,
      amount: pot.amount,
      winners,
      share,
      oddChipSeat,
      handLabel: bestEval.description,
    });
  }

  return { pots, payouts, payoutBySeat };
}
