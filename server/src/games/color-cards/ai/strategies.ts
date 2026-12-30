import {
  COLOR_CARD_COLORS,
  getColorCardPointValue,
  isWildCard,
} from '@3dgames/shared';
import type { CardColor, ColorCard, ColorCardsAction } from '@3dgames/shared';
import type {
  ColorCardsBotContext,
  ColorCardsBotOpponentInfo,
  ColorCardsBotStrategy,
} from './types';

function countColorsInHand(
  hand: readonly ColorCard[],
  excludeCardId?: string
): Record<CardColor, number> {
  const counts: Record<CardColor, number> = {
    red: 0,
    blue: 0,
    green: 0,
    yellow: 0,
  };
  for (const card of hand) {
    if (card.id === excludeCardId) continue;
    if (card.color !== 'wild') {
      counts[card.color] += 1;
    }
  }
  return counts;
}

function getDominantHandColor(
  hand: readonly ColorCard[],
  rng: () => number,
  excludeCardId?: string
): CardColor {
  const counts = countColorsInHand(hand, excludeCardId);
  let bestCount = -1;
  let bestColors: CardColor[] = [];
  for (const color of COLOR_CARD_COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColors = [color];
    } else if (counts[color] === bestCount) {
      bestColors.push(color);
    }
  }
  return bestColors[Math.floor(rng() * bestColors.length)] ?? 'red';
}

function getRandomColor(rng: () => number): CardColor {
  return COLOR_CARD_COLORS[Math.floor(rng() * COLOR_CARD_COLORS.length)] ?? 'red';
}

function getOpponentBySeat(
  ctx: ColorCardsBotContext,
  seatIndex: number
): ColorCardsBotOpponentInfo | undefined {
  return ctx.opponents.find((o) => o.seatIndex === seatIndex);
}

/**
 * Hitung jumlah kartu tersisa per warna di luar tangan kita dan Discard Pile (card counting).
 * Makin sedikit kartu suatu warna yang tersisa di dunia luar, makin kecil peluang lawan memegangnya!
 */
function countRemainingExternalByColor(
  hand: readonly ColorCard[],
  seenDiscards: readonly ColorCard[]
): Record<CardColor, number> {
  // Setiap warna punya 25 kartu di dek 108 (1×0 + 18×[1-9] + 6×aksi)
  const remaining: Record<CardColor, number> = {
    red: 25,
    blue: 25,
    green: 25,
    yellow: 25,
  };
  for (const c of hand) {
    if (c.color !== 'wild') {
      remaining[c.color] = Math.max(0, remaining[c.color] - 1);
    }
  }
  for (const c of seenDiscards) {
    if (c.color !== 'wild') {
      remaining[c.color] = Math.max(0, remaining[c.color] - 1);
    }
  }
  return remaining;
}

/**
 * Pilih warna Wild terbaik untuk level Unbeatable:
 * Prioritaskan warna yang kita pegang DAN merupakan void color lawan yang hampir menang
 * atau warna yang sudah paling banyak habis terbuang (card counting).
 */
function chooseUnbeatableWildColor(
  ctx: ColorCardsBotContext,
  playedCardId: string
): CardColor {
  const handCounts = countColorsInHand(ctx.hand, playedCardId);
  const externalRemaining = countRemainingExternalByColor(ctx.hand, ctx.seenDiscards);

  // Cari lawan paling berbahaya (kartu paling sedikit)
  const sortedOpponents = [...ctx.opponents].sort((a, b) => a.handCount - b.handCount);
  const primaryThreat = sortedOpponents[0];
  const nextOpp = getOpponentBySeat(ctx, ctx.nextSeat);

  let bestColor: CardColor = 'red';
  let bestScore = -Infinity;

  for (const color of COLOR_CARD_COLORS) {
    let score = 0;

    // 1. Punya kartu warna ini di tangan agar giliran berikut tetap fleksibel
    score += handCounts[color] * 14;
    if (handCounts[color] === 0 && ctx.hand.length > 1) {
      score -= 12;
    }

    // 2. Bonus besar jika warna ini adalah void color lawan yang hampir menang!
    if (primaryThreat) {
      const urgency = primaryThreat.handCount <= 1 ? 45 : primaryThreat.handCount === 2 ? 28 : 12;
      if (primaryThreat.estimatedVoidColors.includes(color)) {
        score += urgency;
      }
    }

    // 3. Bonus tambahan jika warna ini juga void color pemain persis setelah kita
    if (nextOpp && nextOpp.estimatedVoidColors.includes(color)) {
      score += nextOpp.handCount <= 2 ? 30 : 14;
    }

    // 4. Card counting: makin sedikit kartu warna ini tersisa di luar, makin sulit lawan menjawab
    const depletedRatio = (25 - externalRemaining[color]) / 25;
    score += depletedRatio * 18;

    // Tie-breaker halus deterministik/RNG
    score += ctx.rng() * 0.5;

    if (score > bestScore) {
      bestScore = score;
      bestColor = color;
    }
  }

  return bestColor;
}

/**
 * LEVEL 1 — EASY:
 * Mainkan kartu sah pertama, pilih warna Wild acak, kadang lupa menekan "UNO!".
 */
export const easyColorCardsBot: ColorCardsBotStrategy = {
  difficulty: 'easy',
  chooseAction(ctx) {
    if (ctx.playableCards.length === 0) {
      return ctx.drawnPlayableCardId ? { type: 'pass_drawn' } : { type: 'draw' };
    }
    const card = ctx.playableCards[0];
    return {
      type: 'play',
      cardId: card.id,
      chosenColor: isWildCard(card) ? getRandomColor(ctx.rng) : undefined,
    };
  },
  shouldRememberUno(rng) {
    // Easy sering lupa tekan UNO! (~45% lupa)
    return rng() < 0.55;
  },
  shouldCatchForgotUno(rng) {
    return rng() < 0.15;
  },
};

/**
 * LEVEL 2 — MEDIUM:
 * Simpan kartu Wild / Wild +4 untuk saat terdesak, pilih warna Wild sesuai warna terbanyak di tangan.
 */
export const mediumColorCardsBot: ColorCardsBotStrategy = {
  difficulty: 'medium',
  chooseAction(ctx) {
    if (ctx.playableCards.length === 0) {
      return ctx.drawnPlayableCardId ? { type: 'pass_drawn' } : { type: 'draw' };
    }

    const nonWilds = ctx.playableCards.filter((c) => !isWildCard(c));
    let chosen: ColorCard;

    if (nonWilds.length > 0) {
      // Utamakan kartu angka/aksi bernilai poin lebih tinggi atau warna dominan
      const colorCounts = countColorsInHand(ctx.hand);
      chosen = [...nonWilds].sort((a, b) => {
        const scoreA =
          getColorCardPointValue(a) + (a.color !== 'wild' ? colorCounts[a.color] * 3 : 0);
        const scoreB =
          getColorCardPointValue(b) + (b.color !== 'wild' ? colorCounts[b.color] * 3 : 0);
        return scoreB - scoreA;
      })[0];
    } else {
      // Terdesak hanya punya Wild: pakai Wild biasa dulu sebelum Wild +4
      const plainWild = ctx.playableCards.find((c) => c.value === 'wild');
      chosen = plainWild ?? ctx.playableCards[0];
    }

    return {
      type: 'play',
      cardId: chosen.id,
      chosenColor: isWildCard(chosen)
        ? getDominantHandColor(ctx.hand, ctx.rng, chosen.id)
        : undefined,
    };
  },
  shouldRememberUno(rng) {
    return rng() < 0.92;
  },
  shouldCatchForgotUno(rng) {
    return rng() < 0.55;
  },
};

/**
 * LEVEL 3 — HARD:
 * Mengelola warna dominan di tangan, menargetkan Skip / +2 / Wild +4 saat pemain berikutnya
 * tinggal 1–2 kartu, dan cepat menekan "Tangkap!" jika lawan lupa UNO!.
 */
export const hardColorCardsBot: ColorCardsBotStrategy = {
  difficulty: 'hard',
  chooseAction(ctx) {
    if (ctx.playableCards.length === 0) {
      return ctx.drawnPlayableCardId ? { type: 'pass_drawn' } : { type: 'draw' };
    }

    const nextOpp = getOpponentBySeat(ctx, ctx.nextSeat);
    const nextInDanger = Boolean(nextOpp && nextOpp.handCount <= 2);
    const colorCounts = countColorsInHand(ctx.hand);
    const isTwoPlayer = ctx.activeSeats.length === 2;

    let bestCard = ctx.playableCards[0];
    let bestScore = -Infinity;

    for (const card of ctx.playableCards) {
      let score = 0;

      // Jika ini kartu terakhir -> langsung mainkan untuk menang!
      if (ctx.hand.length === 1) {
        score += 1000;
      }

      // Serang lawan berikutnya jika tinggal 1–2 kartu
      if (nextInDanger) {
        const threatBoost = nextOpp!.handCount === 1 ? 2.0 : 1.3;
        if (card.value === 'wild4') score += 95 * threatBoost;
        else if (card.value === 'draw2') score += 88 * threatBoost;
        else if (card.value === 'skip') score += 74 * threatBoost;
        else if (card.value === 'reverse') {
          score += (isTwoPlayer ? 74 : 58) * threatBoost;
        }
      } else {
        // Saat tidak terancam, simpan Wild / Wild +4 & aksi defensif untuk nanti
        if (card.value === 'wild4') score -= 46;
        else if (card.value === 'wild') score -= 34;
        else if (card.value === 'draw2') score += ctx.pendingDrawStack > 0 ? 90 : 8;
        else if (card.value === 'skip') score += 14;
        else if (card.value === 'reverse') score += isTwoPlayer ? 18 : 6;
        else {
          // Buang angka tinggi lebih dulu agar poin & fleksibilitas optimal
          score += 22 + getColorCardPointValue(card) * 1.4;
        }
      }

      // Kelola warna dominan: prioritaskan pindah/bertahan di warna terbanyak di tangan
      if (card.color !== 'wild') {
        const remainingOfColor = Math.max(0, colorCounts[card.color] - 1);
        score += remainingOfColor * 7;
        if (card.color !== ctx.activeColor && remainingOfColor >= 2) {
          score += 10;
        }
      }

      score += ctx.rng() * 0.6;
      if (score > bestScore) {
        bestScore = score;
        bestCard = card;
      }
    }

    return {
      type: 'play',
      cardId: bestCard.id,
      chosenColor: isWildCard(bestCard)
        ? getDominantHandColor(ctx.hand, ctx.rng, bestCard.id)
        : undefined,
    };
  },
  shouldRememberUno(rng) {
    return rng() < 0.99;
  },
  shouldCatchForgotUno() {
    return true;
  },
};

/**
 * LEVEL 4 — UNBEATABLE:
 * - Pelacakan kartu yang sudah keluar (card counting)
 * - Memperkirakan warna kosong (void color) milik lawan yang hampir menang
 * - Sengaja memutar arah (Reverse) atau mengubah warna (Wild / Wild +4 / switch-color)
 *   ke warna yang tidak dimiliki lawan tersebut untuk memblokir kemenangannya!
 * - Optimasi drain tangan + proteksi aksi 2-pemain (Skip/Reverse chain).
 */
export const unbeatableColorCardsBot: ColorCardsBotStrategy = {
  difficulty: 'unbeatable',
  chooseAction(ctx) {
    if (ctx.playableCards.length === 0) {
      return ctx.drawnPlayableCardId ? { type: 'pass_drawn' } : { type: 'draw' };
    }

    const nextOpp = getOpponentBySeat(ctx, ctx.nextSeat);
    const prevOpp = getOpponentBySeat(ctx, ctx.prevSeat);
    const isTwoPlayer = ctx.activeSeats.length === 2;
    const colorCounts = countColorsInHand(ctx.hand);
    const externalRemaining = countRemainingExternalByColor(ctx.hand, ctx.seenDiscards);

    // Identifikasi ancaman utama di meja
    const sortedOpps = [...ctx.opponents].sort((a, b) => a.handCount - b.handCount);
    const topThreat = sortedOpps[0];
    const nextThreatLevel = nextOpp ? (nextOpp.handCount <= 1 ? 3 : nextOpp.handCount === 2 ? 2 : nextOpp.handCount === 3 ? 1 : 0) : 0;

    // Jika kita punya 2 kartu dan 1 di antaranya Skip/Reverse (di 2 pemain) atau Draw2/Wild4,
    // memainkan kartu aksi lebih dulu memberi kita 2 giliran beruntun untuk langsung MENANG!
    const canChainWinTwoPlayer =
      isTwoPlayer && ctx.hand.length === 2 && ctx.pendingDrawStack === 0;

    let bestCard = ctx.playableCards[0];
    let bestScore = -Infinity;

    for (const card of ctx.playableCards) {
      let score = 0;

      // 1. Kartu terakhir -> menang langsung!
      if (ctx.hand.length === 1) {
        score += 5000;
      }

      // 2. Combo chain-win pada 2 kartu tersisa (khususnya 1v1: Skip/Reverse/+2/+4 lalu tutup!)
      if (canChainWinTwoPlayer) {
        const otherCard = ctx.hand.find((c) => c.id !== card.id);
        if (otherCard) {
          const givesExtraTurn =
            card.value === 'skip' ||
            card.value === 'reverse' ||
            card.value === 'wild4' ||
            card.value === 'draw2';
          if (givesExtraTurn) {
            const nextColor =
              card.color !== 'wild'
                ? card.color
                : otherCard.color !== 'wild'
                ? otherCard.color
                : 'red';
            const otherWillBePlayable =
              isWildCard(otherCard) ||
              otherCard.color === nextColor ||
              otherCard.value === card.value;
            if (otherWillBePlayable) {
              score += 1200;
            }
          }
        }
      }

      // 3. Jika sedang menghadapi stack +2, wajib balas stack!
      if (ctx.pendingDrawStack > 0 && card.value === 'draw2') {
        score += 220 + (nextThreatLevel > 0 ? 80 : 0);
      }

      // 4. Blokir lawan berbahaya yang ada tepat di giliran berikutnya
      if (nextThreatLevel >= 2) {
        const mult = nextThreatLevel === 3 ? 2.4 : 1.5;
        if (card.value === 'wild4') {
          score += 140 * mult;
        } else if (card.value === 'draw2') {
          score += 130 * mult;
        } else if (card.value === 'skip') {
          score += 105 * mult;
        } else if (card.value === 'reverse') {
          // Di 3-4 pemain: Reverse sangat ampuh membalik arah menjauhi nextOpp ke prevOpp yang kartunya lebih banyak!
          if (isTwoPlayer) {
            score += 110 * mult;
          } else if (prevOpp && nextOpp && prevOpp.handCount > nextOpp.handCount) {
            score += (95 + (prevOpp.handCount - nextOpp.handCount) * 14) * mult;
          } else {
            score += 45 * mult;
          }
        } else if (card.value === 'wild') {
          // Wild bisa memaksa warna ke void color lawan berbahaya!
          const canHitVoid = Boolean(nextOpp && nextOpp.estimatedVoidColors.length > 0);
          score += (canHitVoid ? 92 : 40) * mult;
        }
      } else {
        // Fase reguler: jaga kartu Wild/+4 sebagai senjata pamungkas, buang kartu berisiko & angka tinggi
        if (card.value === 'wild4') score -= 68;
        else if (card.value === 'wild') score -= 52;
        else if (card.value === 'draw2') score += isTwoPlayer ? 36 : 16;
        else if (card.value === 'skip') score += isTwoPlayer ? 42 : 20;
        else if (card.value === 'reverse') {
          if (isTwoPlayer) {
            score += 42;
          } else if (prevOpp && nextOpp && prevOpp.handCount > nextOpp.handCount + 1) {
            score += 24;
          } else if (prevOpp && prevOpp.handCount <= 2) {
            // Jangan arahkan giliran ke prevOpp yang hampir menang!
            score -= 65;
          } else {
            score += 8;
          }
        } else {
          // Kartu angka: buang nilai poin lebih tinggi lebih awal
          score += 28 + getColorCardPointValue(card) * 1.6;
        }
      }

      // 5. Eksploitasi VOID COLOR lawan dengan kartu berwarna (switch color lewat angka sama)
      if (card.color !== 'wild') {
        if (nextOpp && nextOpp.estimatedVoidColors.includes(card.color)) {
          score += nextOpp.handCount <= 2 ? 95 : 32;
        }
        if (topThreat && topThreat.seatIndex !== ctx.nextSeat && topThreat.estimatedVoidColors.includes(card.color)) {
          score += topThreat.handCount <= 2 ? 42 : 12;
        }

        // Card counting: warna yang makin sedikit tersisa di luar lebih aman untuk dimainkan
        const depletedBonus = ((25 - externalRemaining[card.color]) / 25) * 20;
        score += depletedBonus;

        // Manajemen warna tangan: jaga warna terbanyak tetap hidup & hindari tersisa singleton terisolasi
        const remainingInColor = Math.max(0, colorCounts[card.color] - 1);
        score += remainingInColor * 9;

        // Jika kartu ini mengganti warna dari warna yang tidak kita punya lagi ke warna mayoritas kita
        if (card.color !== ctx.activeColor && colorCounts[ctx.activeColor] === 0 && remainingInColor >= 1) {
          score += 18;
        }

        // Jika kartu ini adalah angka dengan duplikat di tangan, lebih aman dibuang
        const sameValueCount = ctx.hand.filter((c) => c.value === card.value && c.id !== card.id).length;
        if (sameValueCount > 0) {
          score += 10;
        }
      }

      // Penalti jika di 3-4 pemain memainkan Reverse yang malah memberi giliran ke prevOpp yg tinggal 1 kartu
      if (!isTwoPlayer && card.value === 'reverse' && prevOpp && prevOpp.handCount <= 1) {
        score -= 180;
      }

      score += ctx.rng() * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestCard = card;
      }
    }

    // Pilih warna Wild optimal (eksploitasi void color + card counting + warna tangan)
    let chosenColor: CardColor | undefined;
    if (isWildCard(bestCard)) {
      if (canChainWinTwoPlayer) {
        const other = ctx.hand.find((c) => c.id !== bestCard.id);
        if (other && other.color !== 'wild') {
          chosenColor = other.color;
        }
      }
      if (!chosenColor) {
        chosenColor = chooseUnbeatableWildColor(ctx, bestCard.id);
      }
    }

    return {
      type: 'play',
      cardId: bestCard.id,
      chosenColor,
    };
  },
  shouldRememberUno() {
    return true;
  },
  shouldCatchForgotUno() {
    return true;
  },
};
