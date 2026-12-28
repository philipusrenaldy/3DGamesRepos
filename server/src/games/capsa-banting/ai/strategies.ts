import {
  CAPSA_RANK_VALUE,
  CapsaEvaluatedCombo,
  compareComboStrengthAsc,
  CpuDifficulty,
  generateLegalCapsaPlays,
  IBotStrategy,
  isThreeOfDiamonds,
  PlayingCard,
} from '@3dgames/shared';
import {
  CapsaCardCounter,
  decomposeHand,
  removeCardsFromHand,
} from './handDecomposition';
import type { CapsaBotContext, CapsaBotDecision } from './types';

function comboContainsTwo(combo: CapsaEvaluatedCombo): boolean {
  return combo.cards.some((c) => c.rank === '2');
}

function getOpponentCounts(ctx: CapsaBotContext): {
  nextOpp: number;
  minOpp: number;
  maxOpp: number;
  lastPlayerCount: number;
} {
  const nextSeat = (ctx.seatIndex + 1) % 4;
  let minOpp = 13;
  let maxOpp = 0;
  for (let i = 0; i < 4; i++) {
    if (i === ctx.seatIndex) continue;
    const c = ctx.seatCardCounts[i];
    if (c < minOpp) minOpp = c;
    if (c > maxOpp) maxOpp = c;
  }
  const lastPlayerCount =
    ctx.lastPlayedSeat !== null && ctx.lastPlayedSeat !== ctx.seatIndex
      ? ctx.seatCardCounts[ctx.lastPlayedSeat]
      : 13;
  return {
    nextOpp: ctx.seatCardCounts[nextSeat],
    minOpp,
    maxOpp,
    lastPlayerCount,
  };
}

/**
 * LEVEL 1 — EASY:
 * Banting kombinasi sah pertama/acak yang ketemu, boros kartu 2, dan kadang Pass acak.
 */
export class EasyCapsaBot implements IBotStrategy<CapsaBotContext, CapsaBotDecision> {
  readonly difficulty: CpuDifficulty = 'easy';

  decideAction(ctx: CapsaBotContext): CapsaBotDecision {
    const legal = generateLegalCapsaPlays(
      ctx.hand,
      ctx.isFreeTurn ? null : ctx.currentCombo,
      ctx.isFirstMoveOfRound
    );

    if (legal.length === 0) {
      return { type: 'pass' };
    }

    // Jika sedang merespons (bukan control), kadang Pass acak (30%) walau punya kartu sah
    if (!ctx.isFreeTurn && !ctx.isFirstMoveOfRound && Math.random() < 0.3) {
      return { type: 'pass' };
    }

    // Boros kartu 2: jika punya legal play berisi kartu 2, kadang langsung dibanting
    const playsWithTwo = legal.filter((c) => comboContainsTwo(c));
    if (playsWithTwo.length > 0 && Math.random() < 0.45) {
      const pick = playsWithTwo[Math.floor(Math.random() * playsWithTwo.length)];
      return { type: 'play', cards: pick.cards };
    }

    // Banting kombinasi sah pertama atau acak di antara beberapa opsi awal
    const pool = legal.slice(0, Math.min(legal.length, 6));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return { type: 'play', cards: chosen.cards };
  }
}

/**
 * LEVEL 2 — MEDIUM:
 * Buang kartu kecil duluan, simpan angka 2 dan kombinasi 5 kartu untuk fase akhir.
 */
export class MediumCapsaBot implements IBotStrategy<CapsaBotContext, CapsaBotDecision> {
  readonly difficulty: CpuDifficulty = 'medium';

  decideAction(ctx: CapsaBotContext): CapsaBotDecision {
    const legal = generateLegalCapsaPlays(
      ctx.hand,
      ctx.isFreeTurn ? null : ctx.currentCombo,
      ctx.isFirstMoveOfRound
    );

    if (legal.length === 0) {
      return { type: 'pass' };
    }

    // Menang langsung jika bisa menghabiskan seluruh kartu
    const winningPlay = legal.find((c) => c.cards.length === ctx.hand.length);
    if (winningPlay) {
      return { type: 'play', cards: winningPlay.cards };
    }

    const { minOpp } = getOpponentCounts(ctx);
    const lateGame = ctx.hand.length <= 7 || minOpp <= 4;

    if (ctx.isFreeTurn || ctx.isFirstMoveOfRound) {
      // Fase akhir: boleh keluarkan kombinasi 5 kartu lebih dulu untuk cepat habis
      if (lateGame) {
        const fiveCards = legal
          .filter((c) => c.cardCount === 5 && !c.isBomb)
          .sort(compareComboStrengthAsc);
        if (fiveCards.length > 0) {
          return { type: 'play', cards: fiveCards[0].cards };
        }
      }

      // Fase awal/tengah: buang kombinasi 1/2/3 kartu paling kecil tanpa memakai kartu 2
      const safeSmall = legal
        .filter((c) => c.cardCount <= 3 && !comboContainsTwo(c))
        .sort((a, b) => {
          if (a.primaryRank !== b.primaryRank) return a.primaryRank - b.primaryRank;
          // Prefer pair/tris kecil bila rank sama untuk mempercepat habis
          if (a.cardCount !== b.cardCount) return b.cardCount - a.cardCount;
          return a.tieBreaker - b.tieBreaker;
        });

      if (safeSmall.length > 0) {
        return { type: 'play', cards: safeSmall[0].cards };
      }

      // Fallback: kombinasi terlemah apa saja
      const sorted = [...legal].sort(compareComboStrengthAsc);
      return { type: 'play', cards: sorted[0].cards };
    }

    // Merespons bantingan lawan:
    const nonBombs = legal.filter((c) => !c.isBomb).sort(compareComboStrengthAsc);
    const nonTwos = nonBombs.filter((c) => !comboContainsTwo(c));

    if (nonTwos.length > 0) {
      return { type: 'play', cards: nonTwos[0].cards };
    }

    // Simpan kartu 2 di awal permainan kecuali lawan mulai kritis atau meja sudah tinggi (K/A/2)
    const tableRank = ctx.currentCombo?.primaryRank ?? 0;
    if (lateGame || tableRank >= CAPSA_RANK_VALUE['K'] || ctx.hand.length <= 5) {
      if (nonBombs.length > 0) {
        return { type: 'play', cards: nonBombs[0].cards };
      }
      const bombs = legal.filter((c) => c.isBomb).sort(compareComboStrengthAsc);
      if (bombs.length > 0 && minOpp <= 5) {
        return { type: 'play', cards: bombs[0].cards };
      }
    }

    return { type: 'pass' };
  }
}

/**
 * LEVEL 3 — HARD:
 * Melakukan Hand Decomposition 13 kartu, menjaga control, dan tidak asal memecah Full House/Straight.
 */
export class HardCapsaBot implements IBotStrategy<CapsaBotContext, CapsaBotDecision> {
  readonly difficulty: CpuDifficulty = 'hard';

  decideAction(ctx: CapsaBotContext): CapsaBotDecision {
    const legal = generateLegalCapsaPlays(
      ctx.hand,
      ctx.isFreeTurn ? null : ctx.currentCombo,
      ctx.isFirstMoveOfRound
    );

    if (legal.length === 0) {
      return { type: 'pass' };
    }

    // Menang langsung
    const winningPlay = legal.find((c) => c.cards.length === ctx.hand.length);
    if (winningPlay) {
      return { type: 'play', cards: winningPlay.cards };
    }

    const baseDecomp = decomposeHand(ctx.hand);
    const { minOpp } = getOpponentCounts(ctx);

    if (ctx.isFreeTurn || ctx.isFirstMoveOfRound) {
      // Pada pembukaan 3♦, cari grup dekomposisi yang mengandung 3♦
      if (ctx.isFirstMoveOfRound) {
        const decompWith3D = baseDecomp.groups.find((g) => g.cards.some(isThreeOfDiamonds));
        if (decompWith3D) {
          return { type: 'play', cards: decompWith3D.cards };
        }
        // Fallback: pilih legal play 3♦ yang paling baik skor dekomposisi sisanya
        return { type: 'play', cards: this.pickBestByPostDecomp(ctx.hand, legal).cards };
      }

      // Jika tinggal 2 giliran dan ada kartu sangat kuat (2 / Pair 2 / Bom), banting kartu kuat dulu untuk kunci kemenangan
      if (baseDecomp.groups.length === 2) {
        const strongGroup = baseDecomp.groups.find(
          (g) =>
            g.isBomb ||
            (g.type === 'single' && g.cards[0].rank === '2') ||
            (g.type === 'pair' && g.cards[0].rank === '2')
        );
        if (strongGroup) {
          return { type: 'play', cards: strongGroup.cards };
        }
      }

      // Prioritaskan membuang grup terlemah dari dekomposisi (5-kartu/Tris/Pair/Single lemah, simpan kartu 2 untuk control)
      const nonControlGroups = baseDecomp.groups.filter(
        (g) => !g.isBomb && !comboContainsTwo(g)
      );
      if (nonControlGroups.length > 0) {
        // Buang 5-kartu lemah atau tris/pair/single terlemah
        const sortedLead = [...nonControlGroups].sort((a, b) => {
          // Utamakan membuang kombinasi 5 kartu non-bom lebih dulu saat pegang control
          if (a.cardCount === 5 && b.cardCount !== 5) return -1;
          if (b.cardCount === 5 && a.cardCount !== 5) return 1;
          if (a.primaryRank !== b.primaryRank) return a.primaryRank - b.primaryRank;
          return b.cardCount - a.cardCount;
        });
        return { type: 'play', cards: sortedLead[0].cards };
      }

      return { type: 'play', cards: baseDecomp.groups[0].cards };
    }

    // Merespons bantingan lawan:
    // 1. Cari apakah ada grup utuh dalam dekomposisi yang bisa langsung membanting meja (tidak memecah Full House/Straight!)
    const exactDecompIds = new Set(
      baseDecomp.groups.map((g) => g.cards.map((c) => c.id).sort().join('|'))
    );
    const cleanPlays = legal.filter((c) =>
      exactDecompIds.has(c.cards.map((x) => x.id).sort().join('|'))
    );

    if (cleanPlays.length > 0) {
      const sortedClean = [...cleanPlays].sort((a, b) => {
        if (a.isBomb !== b.isBomb) return a.isBomb ? 1 : -1;
        return compareComboStrengthAsc(a, b);
      });
      const bestClean = sortedClean[0];

      // Jika hanya punya Bom untuk memotong Single 2, pakai jika lawan <= 6 kartu atau sisa giliran kita <= 3
      if (bestClean.isBomb && minOpp > 6 && baseDecomp.turns > 3) {
        return { type: 'pass' };
      }
      return { type: 'play', cards: bestClean.cards };
    }

    // 2. Tidak ada grup utuh -> evaluasi apakah layak memecah struktur (hanya bila tidak merusak turns/Full House/Straight secara fatal)
    const bestPlay = this.pickBestByPostDecomp(ctx.hand, legal);
    const postDecomp = decomposeHand(removeCardsFromHand(ctx.hand, bestPlay.cards));

    // Jika memecah kartu justru menambah jumlah giliran (mis. merusak Full House/Straight/Tris), pilih Pass kecuali lawan sudah kritis!
    if (postDecomp.turns > baseDecomp.turns && minOpp > 3) {
      return { type: 'pass' };
    }
    if (postDecomp.score > baseDecomp.score + 4 && minOpp > 4) {
      return { type: 'pass' };
    }

    return { type: 'play', cards: bestPlay.cards };
  }

  private pickBestByPostDecomp(
    hand: PlayingCard[],
    candidates: CapsaEvaluatedCombo[]
  ): CapsaEvaluatedCombo {
    let best = candidates[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const c of candidates) {
      const rem = removeCardsFromHand(hand, c.cards);
      const decomp = decomposeHand(rem);
      // Penalti kecil untuk membuang kartu terlalu besar bila skor dekomposisi setara
      const spendPenalty =
        c.primaryRank * 0.18 + (comboContainsTwo(c) ? 1.8 : 0) + (c.isBomb ? 4 : 0);
      const total = decomp.score + spendPenalty;
      if (total < bestScore) {
        bestScore = total;
        best = c;
      }
    }
    return best;
  }
}

/**
 * LEVEL 4 — UNBEATABLE:
 * Optimal Hand Decomposition + 52-Card Counting (Boss Card Tracking) +
 * Taktik Defensif Otomatis memblokir lawan yang sisa kartunya tinggal 1–2 lembar.
 */
export class UnbeatableCapsaBot
  implements IBotStrategy<CapsaBotContext, CapsaBotDecision>
{
  readonly difficulty: CpuDifficulty = 'unbeatable';

  decideAction(ctx: CapsaBotContext): CapsaBotDecision {
    const legal = generateLegalCapsaPlays(
      ctx.hand,
      ctx.isFreeTurn ? null : ctx.currentCombo,
      ctx.isFirstMoveOfRound
    );

    if (legal.length === 0) {
      return { type: 'pass' };
    }

    // 1. Cek kemenangan instan (habiskan semua kartu dalam 1 bantingan)
    const winNow = legal.find((c) => c.cards.length === ctx.hand.length);
    if (winNow) {
      return { type: 'play', cards: winNow.cards };
    }

    const { nextOpp, minOpp, maxOpp, lastPlayerCount } = getOpponentCounts(ctx);
    const counter = new CapsaCardCounter(ctx.playedCards, ctx.hand, maxOpp);
    const isBoss = (combo: CapsaEvaluatedCombo) => counter.isBossCombo(combo, maxOpp);
    const baseDecomp = decomposeHand(ctx.hand, isBoss);

    // =========================================================================
    // FASE A: FREE TURN / PEMBUKAAN RONDE (MEMEGANG CONTROL)
    // =========================================================================
    if (ctx.isFreeTurn || ctx.isFirstMoveOfRound) {
      // A1. Cek Kemenangan Pasti (Guaranteed Run-Out):
      // Jika nonBossTurns <= 1, semua grup lain adalah BOSS -> banting BOSS dulu satu per satu, lalu tutup dengan grup terakhir!
      if (!ctx.isFirstMoveOfRound && baseDecomp.nonBossTurns <= 1 && baseDecomp.bossCount >= 1) {
        const bossGroup = baseDecomp.groups.find((g) => isBoss(g));
        if (bossGroup) {
          return { type: 'play', cards: bossGroup.cards };
        }
      }

      // A2. Pembukaan 3♦: evaluasi semua legal play 3♦ berdasarkan post-decomposition + boss preservation
      if (ctx.isFirstMoveOfRound) {
        return {
          type: 'play',
          cards: this.evaluateLeadCandidates(ctx.hand, legal, isBoss, minOpp, nextOpp).cards,
        };
      }

      // A3. Taktik Defensif saat ada lawan sisa 1 kartu!
      if (minOpp === 1) {
        // Jangan pernah buka Single kecil! Utamakan 5-kartu, Tris, atau Pair agar lawan 1 kartu tidak bisa jalan.
        const multiGroups = baseDecomp.groups.filter((g) => g.cardCount >= 2);
        if (multiGroups.length > 0) {
          const sorted = [...multiGroups].sort((a, b) => {
            const aBoss = isBoss(a) ? 1 : 0;
            const bBoss = isBoss(b) ? 1 : 0;
            // Jika hanya tinggal 2 grup, buka Boss dulu
            if (baseDecomp.turns <= 2 && aBoss !== bBoss) return bBoss - aBoss;
            if (a.cardCount !== b.cardCount) return b.cardCount - a.cardCount;
            return compareComboStrengthAsc(a, b);
          });
          return { type: 'play', cards: sorted[0].cards };
        }
        // Jika di tangan hanya tersisa Singles, wajib banting Single TERBESAR (atau Boss) untuk blokir lawan 1 kartu!
        const singlesDesc = legal
          .filter((c) => c.cardCount === 1)
          .sort((a, b) => compareComboStrengthAsc(b, a));
        if (singlesDesc.length > 0) {
          return { type: 'play', cards: singlesDesc[0].cards };
        }
      }

      // A4. Taktik Defensif saat ada lawan sisa 2 kartu!
      if (minOpp === 2) {
        // Utamakan 5-kartu / Tris, atau Single jika lawan bukan 1 kartu, hindari buka Pair lemah
        const safeNonPair = baseDecomp.groups.filter(
          (g) => g.cardCount === 5 || g.cardCount === 3
        );
        if (safeNonPair.length > 0) {
          safeNonPair.sort(compareComboStrengthAsc);
          return { type: 'play', cards: safeNonPair[0].cards };
        }
        // Jika punya Boss Pair, boleh buka Boss Pair; jika tidak, buka Single lemah
        const nonBossSingles = baseDecomp.groups
          .filter((g) => g.cardCount === 1 && !isBoss(g))
          .sort(compareComboStrengthAsc);
        if (nonBossSingles.length > 0) {
          return { type: 'play', cards: nonBossSingles[0].cards };
        }
        const bossPairs = baseDecomp.groups.filter((g) => g.cardCount === 2 && isBoss(g));
        if (bossPairs.length > 0) {
          return { type: 'play', cards: bossPairs[0].cards };
        }
      }

      // A5. Lead Normal Optimal: evaluasi grup dekomposisi (utamakan membuang loser 5-kartu/Tris/Pair/Single lemah, simpan Boss!)
      return {
        type: 'play',
        cards: this.evaluateLeadCandidates(
          ctx.hand,
          baseDecomp.groups,
          isBoss,
          minOpp,
          nextOpp
        ).cards,
      };
    }

    // =========================================================================
    // FASE B: MERESPONS BANTINGAN LAWAN
    // =========================================================================
    const current = ctx.currentCombo!;

    // B1. Cek apakah ada play yang langsung membuat sisa tangan menjadi Guaranteed Run-Out (nonBossTurns <= 1)!
    let guaranteedFinisher: CapsaEvaluatedCombo | null = null;
    for (const c of legal) {
      const rem = removeCardsFromHand(ctx.hand, c.cards);
      const post = decomposeHand(rem, isBoss);
      if (post.nonBossTurns <= 1 && isBoss(c)) {
        if (!guaranteedFinisher || compareComboStrengthAsc(c, guaranteedFinisher) < 0) {
          guaranteedFinisher = c;
        }
      }
    }
    if (guaranteedFinisher) {
      return { type: 'play', cards: guaranteedFinisher.cards };
    }

    // B2. TAKTIK DEFENSIF OTOMATIS: Lawan sisa 1 kartu & meja adalah Single!
    if (minOpp === 1 && current.type === 'single') {
      // Wajib blokir dengan Single TERKUAT (atau Boss / Bom potong 2) agar lawan 1 kartu tidak dapat giliran ringan!
      const nonBombDesc = legal
        .filter((c) => !c.isBomb)
        .sort((a, b) => compareComboStrengthAsc(b, a));
      if (nonBombDesc.length > 0) {
        return { type: 'play', cards: nonBombDesc[0].cards };
      }
      // Jika meja Single 2 dan kita punya Bom, potong!
      const bombs = legal.filter((c) => c.isBomb).sort(compareComboStrengthAsc);
      if (bombs.length > 0) {
        return { type: 'play', cards: bombs[0].cards };
      }
    }

    // B3. TAKTIK DEFENSIF OTOMATIS: Lawan sisa 2 kartu & meja adalah Pair!
    if (minOpp === 2 && current.type === 'pair') {
      const pairsDesc = legal
        .filter((c) => c.type === 'pair')
        .sort((a, b) => compareComboStrengthAsc(b, a));
      if (pairsDesc.length > 0) {
        return { type: 'play', cards: pairsDesc[0].cards };
      }
    }

    // B4. Evaluasi semua kandidat legal berbasis Clean Decomposition + Card Counting + Tempo Control
    const urgent = minOpp <= 3 || lastPlayerCount <= 4;
    const antiPenaltyUrgent = ctx.hand.length >= 9 && minOpp <= 6;
    const hasMultiWaiting = baseDecomp.groups.some(
      (g) => (g.cardCount === 5 && !g.isBomb) || g.cardCount === 3
    );

    const exactDecompIds = new Set(
      baseDecomp.groups.map((g) => g.cards.map((c) => c.id).sort().join('|'))
    );

    let bestCandidate: CapsaEvaluatedCombo | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const c of legal) {
      const rem = removeCardsFromHand(ctx.hand, c.cards);
      const post = decomposeHand(rem, isBoss);
      const isCleanGroup = exactDecompIds.has(
        c.cards.map((x) => x.id).sort().join('|')
      );
      const comboIsBoss = isBoss(c);
      const usesTwo = comboContainsTwo(c);

      // Dasar evaluasi: kualitas sisa tangan setelah membanting kartu ini
      let score = post.score - baseDecomp.score;

      // Sangat utamakan memakai grup utuh agar tidak memecah Full House/Straight/Pair
      if (isCleanGroup) {
        score -= 4.5;
      } else {
        // Memecah struktur hanya layak jika tidak memperburuk jumlah giliran
        const turnIncrease = post.turns - baseDecomp.turns;
        score += turnIncrease > 0 ? 7.5 + turnIncrease * 5.0 : 2.2;
      }

      // Evaluasi penggunaan BOM (Four of a Kind +1 / Straight Flush memotong Single 2)
      if (c.isBomb) {
        if (lastPlayerCount <= 5 || minOpp <= 4 || post.nonBossTurns <= 2) {
          score -= 12.0; // Ambil alih control & gagalkan lawan!
        } else if (antiPenaltyUrgent) {
          score -= 4.0;
        } else {
          score += 10.0;
        }
      }

      // Evaluasi penggunaan Boss / Kartu 2 untuk merebut Control
      if (comboIsBoss) {
        if (urgent) {
          score -= 9.0; // Wajib rebut control saat lawan kritis
        } else if (hasMultiWaiting || post.nonBossTurns <= 2) {
          // Sangat bernilai: rebut control agar bisa langsung banting 5-kartu/Tris!
          score -= 6.5;
        } else if (current.primaryRank >= CAPSA_RANK_VALUE['J']) {
          // Worth it: potong kartu besar (J/Q/K/A/2)
          score -= 3.5;
        } else if (antiPenaltyUrgent) {
          // Jangan sampai tertahan dengan 2 saat lawan hampir habis (penalti 2x!)
          score -= 3.0;
        } else {
          // Masih awal & meja kartu kecil (3..10): sedikit tahan Boss, tapi tetap bisa dimainkan bila bersih
          score += 1.8;
        }
      } else {
        // Hemat kartu: jika sama-sama bukan Boss, pilih yang paling kecil kekuatannya
        score += c.primaryRank * 0.28 + c.tieBreaker * 0.04;
        if (usesTwo && !urgent && !antiPenaltyUrgent && current.primaryRank < CAPSA_RANK_VALUE['Q']) {
          score += 3.5;
        }
      }

      // Jika lawan berikutnya hampir habis (1-2 kartu), dorong kartu lebih kuat agar sulit dibanting
      if (nextOpp <= 2 && current.type === 'single') {
        score -= c.primaryRank * 0.85;
      }

      if (score < bestScore) {
        bestScore = score;
        bestCandidate = c;
      }
    }

    if (!bestCandidate) {
      return { type: 'pass' };
    }

    // Ambang Pass: hanya Pass jika seluruh kandidat benar-benar merusak struktur tangan
    const passThreshold = urgent ? 14.0 : antiPenaltyUrgent ? 8.5 : ctx.hand.length <= 6 ? 7.0 : 4.5;
    if (bestScore > passThreshold) {
      return { type: 'pass' };
    }

    return { type: 'play', cards: bestCandidate.cards };
  }

  private evaluateLeadCandidates(
    hand: PlayingCard[],
    candidates: CapsaEvaluatedCombo[],
    isBoss: (c: CapsaEvaluatedCombo) => boolean,
    minOpp: number,
    nextOpp: number
  ): CapsaEvaluatedCombo {
    let best = candidates[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const c of candidates) {
      const rem = removeCardsFromHand(hand, c.cards);
      const post = decomposeHand(rem, isBoss);
      const comboBoss = isBoss(c);

      let score = post.score;

      // Saat pegang control, buang kombinasi multi-kartu (5-kartu non-bom, Tris, Pair lemah) secepat mungkin!
      if (c.cardCount === 5 && !c.isBomb) score -= 5.8;
      else if (c.cardCount === 3) score -= 3.4;
      else if (c.cardCount === 2 && minOpp !== 2) score -= 1.8;

      // Simpan Boss & Bom selama masih ada non-boss loser yang perlu dibuang dulu
      if (comboBoss && post.nonBossTurns >= 2) score += 6.5;
      if (c.isBomb && post.nonBossTurns >= 1) score += 11.0;

      // Jika lawan berikutnya tinggal 1-2 kartu, hindari buka Single kecil
      if (nextOpp <= 2 && c.cardCount === 1 && !comboBoss) {
        score += 9.0 - c.primaryRank * 0.6;
      } else {
        score += c.primaryRank * 0.4 + c.tieBreaker * 0.05;
      }

      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return best;
  }
}
