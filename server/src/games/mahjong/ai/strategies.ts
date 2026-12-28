import type {
  ClaimOption,
  CpuDifficulty,
  IBotStrategy,
  MahjongAction,
  Meld,
  SeatIndex,
  Tile,
} from '@3dgames/shared';
import {
  ALL_TILE_CODES,
  getSuitedNeighborCode,
  isSuited,
  TILE_CODE_TO_INDEX,
} from '../tileUtils';
import { buildVisibleCounts, calculateShanten, calculateUkeire, tilesToCounts } from './shanten';
import type { MahjongBotDecisionContext } from './types';

function pickUniqueTilesByCode(hand: Tile[]): Tile[] {
  const seen = new Set<string>();
  const unique: Tile[] = [];
  for (const tile of hand) {
    if (!seen.has(tile.code)) {
      seen.add(tile.code);
      unique.push(tile);
    }
  }
  return unique;
}

/**
 * Evaluasi sinergi sederhana per ubin (digunakan Medium & tie-break Hard/Unbeatable).
 */
function tileConnectivityScore(counts: number[], tileIdx: number): number {
  let score = 0;
  const c = counts[tileIdx];
  if (c >= 3) score += 16;
  else if (c === 2) score += 9;

  if (tileIdx < 27) {
    const pos = tileIdx % 9;
    if (pos >= 1 && counts[tileIdx - 1] > 0) score += 6;
    if (pos <= 7 && counts[tileIdx + 1] > 0) score += 6;
    if (pos >= 2 && counts[tileIdx - 2] > 0) score += 2.5;
    if (pos <= 6 && counts[tileIdx + 2] > 0) score += 2.5;
    // Ubin tengah (3-7) lebih fleksibel daripada terminal (1, 9)
    if (pos >= 2 && pos <= 6) score += 2;
    else if (pos === 1 || pos === 7) score += 1;
  } else {
    if (c === 1) score -= 3;
  }
  return score;
}

function handShapeScore(counts: number[]): number {
  let total = 0;
  for (let i = 0; i < 34; i++) {
    if (counts[i] > 0) {
      total += tileConnectivityScore(counts, i) * counts[i];
    }
  }
  return total;
}

/**
 * Estimasi tingkat bahaya membuang ubin `tileIdx` terhadap 3 lawan (untuk Unbeatable AI).
 * Nilai 0 = sangat aman (genbutsu / sudah 4 terlihat), nilai tinggi = berbahaya (potensi Ron).
 */
function estimateDiscardDanger(
  tileIdx: number,
  seatIndex: SeatIndex,
  allDiscards: Record<SeatIndex, Tile[]>,
  allMelds: Record<SeatIndex, Meld[]>,
  visibleCounts: number[],
  wallRemaining: number
): number {
  const visible = visibleCounts[tileIdx] ?? 0;
  // Jika sudah 3 salinan terlihat (termasuk ubin di tangan kita = semua 4 diketahui), tidak mungkin diklaim Ron
  if (visible >= 4) return 0;

  const progress = Math.max(0, Math.min(1, (83 - wallRemaining) / 83));
  let totalDanger = 0;

  for (const opp of [0, 1, 2, 3] as SeatIndex[]) {
    if (opp === seatIndex) continue;

    const oppDiscards = allDiscards[opp] ?? [];
    const oppMelds = allMelds[opp] ?? [];

    // Genbutsu: lawan sudah pernah membuang ubin ini -> sangat aman terhadap lawan ini
    const isGenbutsu = oppDiscards.some((t) => TILE_CODE_TO_INDEX[t.code] === tileIdx);
    if (isGenbutsu) continue;

    // Ancaman lawan meningkat jika punya banyak open meld atau ronde sudah larut
    const threat = 0.35 + progress * 0.9 + oppMelds.length * 0.65;

    let baseDanger = 1.0;
    if (tileIdx < 27) {
      const suitOffset = Math.floor(tileIdx / 9) * 9;
      const pos = tileIdx % 9; // 0..8 merepresentasikan angka 1..9

      // Ubin tengah (4,5,6) paling sering menjadi tunggu ryanmen
      if (pos >= 3 && pos <= 5) baseDanger = 2.6;
      else if (pos === 2 || pos === 6) baseDanger = 2.0;
      else if (pos === 1 || pos === 7) baseDanger = 1.5;
      else baseDanger = 1.0; // terminal 1 & 9

      // Cek Suji: jika lawan membuang pos-3 atau pos+3, risiko ryanmen turun drastis
      const oppDiscardSet = new Set(oppDiscards.map((t) => TILE_CODE_TO_INDEX[t.code]));
      const lowerSuji = pos >= 3 ? oppDiscardSet.has(suitOffset + pos - 3) : true;
      const upperSuji = pos <= 5 ? oppDiscardSet.has(suitOffset + pos + 3) : true;
      if (lowerSuji && upperSuji) {
        baseDanger *= 0.35;
      } else if ((pos >= 3 && lowerSuji) || (pos <= 5 && upperSuji)) {
        baseDanger *= 0.65;
      }

      // Cek Kabe / No-Chance: jika ubin tetangga sudah terlihat 4x, urutan di sisi itu mustahil
      const leftWall = pos >= 1 && (visibleCounts[tileIdx - 1] ?? 0) >= 4;
      const rightWall = pos <= 7 && (visibleCounts[tileIdx + 1] ?? 0) >= 4;
      if (leftWall && rightWall) {
        baseDanger *= 0.3;
      } else if (leftWall || rightWall) {
        baseDanger *= 0.72;
      }

      // Deteksi lawan mengejar Flush (semua open meld di suit yang sama)
      if (oppMelds.length >= 2) {
        const meldSuits = new Set(
          oppMelds
            .map((m) => m.tiles[0]?.suit)
            .filter((s) => s === 'man' || s === 'sou' || s === 'pin')
        );
        const tileSuit = ALL_TILE_CODES[tileIdx].split('-')[0];
        if (meldSuits.size === 1 && meldSuits.has(tileSuit as 'man' | 'sou' | 'pin')) {
          baseDanger *= 2.1;
        }
      }
    } else {
      // Ubin Honor (Angin / Naga)
      if (visible === 1) {
        // Belum pernah dibuang siapa pun (live honor)
        baseDanger = 1.6 + progress * 0.9;
      } else if (visible === 2) {
        baseDanger = 0.75;
      } else {
        baseDanger = 0.25;
      }
    }

    totalDanger += baseDanger * threat;
  }

  return totalDanger;
}

/**
 * 1. EASY: Buang ubin acak, jarang klaim Pong/Chow.
 */
export class EasyBotStrategy implements IBotStrategy<MahjongBotDecisionContext, MahjongAction> {
  readonly difficulty: CpuDifficulty = 'easy';

  decideAction(ctx: MahjongBotDecisionContext): MahjongAction {
    if (ctx.phase === 'claim') {
      const options = ctx.availableClaims ?? [];
      const hu = options.find((o) => o.type === 'hu');
      if (hu && Math.random() < 0.85) {
        return { type: 'claim', claimType: 'hu' };
      }

      const kong = options.find((o) => o.type === 'kong');
      if (kong && Math.random() < 0.15) {
        return { type: 'claim', claimType: 'kong' };
      }

      const pong = options.find((o) => o.type === 'pong');
      if (pong && Math.random() < 0.15) {
        return { type: 'claim', claimType: 'pong' };
      }

      const chow = options.find((o) => o.type === 'chow');
      if (chow && chow.chowCombos && chow.chowCombos.length > 0 && Math.random() < 0.1) {
        const combo = chow.chowCombos[Math.floor(Math.random() * chow.chowCombos.length)];
        return { type: 'claim', claimType: 'chow', chowTileIds: combo };
      }

      return { type: 'claim', claimType: 'pass' };
    }

    // Phase discard
    if (ctx.canSelfHu) {
      return { type: 'self_hu' };
    }

    const randomTile = ctx.hand[Math.floor(Math.random() * ctx.hand.length)];
    return { type: 'discard', tileId: randomTile.id };
  }
}

/**
 * 2. MEDIUM: Pertahankan pasangan/urutan dasar, klaim Pong/Hu jika tersedia.
 */
export class MediumBotStrategy implements IBotStrategy<MahjongBotDecisionContext, MahjongAction> {
  readonly difficulty: CpuDifficulty = 'medium';

  decideAction(ctx: MahjongBotDecisionContext): MahjongAction {
    if (ctx.phase === 'claim') {
      const options = ctx.availableClaims ?? [];
      const hu = options.find((o) => o.type === 'hu');
      if (hu) return { type: 'claim', claimType: 'hu' };

      const kong = options.find((o) => o.type === 'kong');
      if (kong) return { type: 'claim', claimType: 'kong' };

      const pong = options.find((o) => o.type === 'pong');
      if (pong) return { type: 'claim', claimType: 'pong' };

      const chow = options.find((o) => o.type === 'chow');
      if (chow && chow.chowCombos && chow.chowCombos.length > 0) {
        const countByCode = new Map<string, number>();
        for (const t of ctx.hand) {
          countByCode.set(t.code, (countByCode.get(t.code) ?? 0) + 1);
        }
        const tileById = new Map(ctx.hand.map((t) => [t.id, t]));
        const cleanCombo = chow.chowCombos.find(([id1, id2]) => {
          const t1 = tileById.get(id1);
          const t2 = tileById.get(id2);
          if (!t1 || !t2) return false;
          return (countByCode.get(t1.code) ?? 0) === 1 && (countByCode.get(t2.code) ?? 0) === 1;
        });

        if (cleanCombo) {
          return { type: 'claim', claimType: 'chow', chowTileIds: cleanCombo };
        }
        if (Math.random() < 0.35) {
          return { type: 'claim', claimType: 'chow', chowTileIds: chow.chowCombos[0] };
        }
      }

      return { type: 'claim', claimType: 'pass' };
    }

    // Phase discard
    if (ctx.canSelfHu) {
      return { type: 'self_hu' };
    }

    const countByCode = new Map<string, number>();
    for (const t of ctx.hand) {
      countByCode.set(t.code, (countByCode.get(t.code) ?? 0) + 1);
    }

    let worstTile = ctx.hand[0];
    let worstScore = Number.POSITIVE_INFINITY;

    for (const tile of ctx.hand) {
      let score = 0;
      const sameCount = countByCode.get(tile.code) ?? 1;

      if (sameCount >= 3) score += 60;
      else if (sameCount === 2) score += 32;

      if (isSuited(tile.suit)) {
        const m1 = getSuitedNeighborCode(tile.code, -1);
        const p1 = getSuitedNeighborCode(tile.code, 1);
        const m2 = getSuitedNeighborCode(tile.code, -2);
        const p2 = getSuitedNeighborCode(tile.code, 2);

        if (m1 && countByCode.has(m1)) score += 14;
        if (p1 && countByCode.has(p1)) score += 14;
        if (m2 && countByCode.has(m2)) score += 6;
        if (p2 && countByCode.has(p2)) score += 6;

        if (typeof tile.value === 'number' && tile.value >= 3 && tile.value <= 7) {
          score += 3;
        }
      } else if (sameCount === 1) {
        score -= 4;
      }

      score += Math.random() * 1.5;

      if (score < worstScore) {
        worstScore = score;
        worstTile = tile;
      }
    }

    return { type: 'discard', tileId: worstTile.id };
  }
}

/**
 * 3. HARD: Hitung Shanten (jarak menuju menang) dan buang ubin dengan efisiensi terendah.
 */
export class HardBotStrategy implements IBotStrategy<MahjongBotDecisionContext, MahjongAction> {
  readonly difficulty: CpuDifficulty = 'hard';

  private pickBestDiscardByShanten(hand: Tile[], openMeldCount: number): {
    tile: Tile;
    shanten: number;
    efficiency: number;
  } {
    const counts = tilesToCounts(hand);
    const uniqueTiles = pickUniqueTilesByCode(hand);

    let bestTile = uniqueTiles[0];
    let bestShanten = Number.POSITIVE_INFINITY;
    let bestEfficiency = Number.NEGATIVE_INFINITY;

    for (const tile of uniqueTiles) {
      const idx = TILE_CODE_TO_INDEX[tile.code];
      counts[idx] -= 1;

      const shanten = calculateShanten(counts, openMeldCount);
      // Hard: evaluasi shanten + efisiensi konektivitas ubin (tanpa perhitungan ukeire live wall)
      const efficiency = handShapeScore(counts) - tileConnectivityScore(counts, idx);

      counts[idx] += 1;

      if (
        shanten < bestShanten ||
        (shanten === bestShanten && efficiency > bestEfficiency)
      ) {
        bestShanten = shanten;
        bestEfficiency = efficiency;
        bestTile = tile;
      }
    }

    return { tile: bestTile, shanten: bestShanten, efficiency: bestEfficiency };
  }

  decideAction(ctx: MahjongBotDecisionContext): MahjongAction {
    const openMeldCount = ctx.melds.length;

    if (ctx.phase === 'claim') {
      const options = ctx.availableClaims ?? [];
      const hu = options.find((o) => o.type === 'hu');
      if (hu) return { type: 'claim', claimType: 'hu' };

      if (!ctx.lastDiscard) return { type: 'claim', claimType: 'pass' };

      const baseCounts = tilesToCounts(ctx.hand);
      const baseShanten = calculateShanten(baseCounts, openMeldCount);

      let bestChoice: MahjongAction = { type: 'claim', claimType: 'pass' };
      let bestPostShanten = baseShanten;
      let bestPostEff = -1;

      for (const opt of options) {
        if (opt.type === 'kong') {
          const remaining = ctx.hand.filter((t) => t.code !== ctx.lastDiscard!.tile.code);
          const postShanten = calculateShanten(tilesToCounts(remaining), openMeldCount + 1);
          if (postShanten < bestPostShanten) {
            bestPostShanten = postShanten;
            bestPostEff = 999;
            bestChoice = { type: 'claim', claimType: 'kong' };
          }
        } else if (opt.type === 'pong') {
          let removed = 0;
          const remaining = ctx.hand.filter((t) => {
            if (t.code === ctx.lastDiscard!.tile.code && removed < 2) {
              removed += 1;
              return false;
            }
            return true;
          });
          if (remaining.length > 0) {
            const evalRes = this.pickBestDiscardByShanten(remaining, openMeldCount + 1);
            if (
              evalRes.shanten < bestPostShanten ||
              (evalRes.shanten === bestPostShanten &&
                evalRes.shanten < baseShanten &&
                evalRes.efficiency > bestPostEff)
            ) {
              bestPostShanten = evalRes.shanten;
              bestPostEff = evalRes.efficiency;
              bestChoice = { type: 'claim', claimType: 'pong' };
            }
          }
        } else if (opt.type === 'chow' && opt.chowCombos) {
          for (const combo of opt.chowCombos) {
            const [id1, id2] = combo;
            const remaining = ctx.hand.filter((t) => t.id !== id1 && t.id !== id2);
            if (remaining.length > 0) {
              const evalRes = this.pickBestDiscardByShanten(remaining, openMeldCount + 1);
              if (
                evalRes.shanten < bestPostShanten ||
                (evalRes.shanten === bestPostShanten &&
                  evalRes.shanten < baseShanten &&
                  evalRes.efficiency > bestPostEff)
              ) {
                bestPostShanten = evalRes.shanten;
                bestPostEff = evalRes.efficiency;
                bestChoice = { type: 'claim', claimType: 'chow', chowTileIds: combo };
              }
            }
          }
        }
      }

      return bestChoice;
    }

    // Phase discard
    if (ctx.canSelfHu) {
      return { type: 'self_hu' };
    }

    const best = this.pickBestDiscardByShanten(ctx.hand, openMeldCount);

    // Pertimbangkan concealed kong hanya jika tidak memperburuk shanten
    for (const code of ctx.concealedKongCodes) {
      const remaining = ctx.hand.filter((t) => t.code !== code);
      const kongShanten = calculateShanten(tilesToCounts(remaining), openMeldCount + 1);
      if (kongShanten <= best.shanten) {
        return { type: 'concealed_kong', tileCode: code };
      }
    }

    return { type: 'discard', tileId: best.tile.id };
  }
}

/**
 * 4. UNBEATABLE: Evaluasi Shanten + Ukeire (ubin efektif tersisa di wall)
 *    + Pertahanan dinamis terhadap ubin berbahaya agar menang secepat mungkin.
 */
export class UnbeatableBotStrategy
  implements IBotStrategy<MahjongBotDecisionContext, MahjongAction>
{
  readonly difficulty: CpuDifficulty = 'unbeatable';

  private evaluateDiscardCandidates(
    hand: Tile[],
    openMeldCount: number,
    visibleCounts: number[],
    ctx: MahjongBotDecisionContext
  ): {
    tile: Tile;
    shanten: number;
    ukeire: number;
    score: number;
  } {
    const counts = tilesToCounts(hand);
    const uniqueTiles = pickUniqueTilesByCode(hand);

    // Hitung tingkat ancaman maksimum dari lawan (berapa banyak meld terbuka + sisa wall)
    let maxOppMelds = 0;
    for (const opp of [0, 1, 2, 3] as SeatIndex[]) {
      if (opp === ctx.seatIndex) continue;
      maxOppMelds = Math.max(maxOppMelds, (ctx.allMelds[opp] ?? []).length);
    }
    const lateGame = ctx.wallRemaining < 35;

    let minShanten = Number.POSITIVE_INFINITY;
    const candidates: Array<{
      tile: Tile;
      shanten: number;
      ukeire: number;
      shape: number;
      danger: number;
    }> = [];

    for (const tile of uniqueTiles) {
      const idx = TILE_CODE_TO_INDEX[tile.code];
      counts[idx] -= 1;

      const { shanten, ukeire } = calculateUkeire(counts, openMeldCount, visibleCounts);
      const shape = handShapeScore(counts);
      const danger = estimateDiscardDanger(
        idx,
        ctx.seatIndex,
        ctx.allDiscards,
        ctx.allMelds,
        visibleCounts,
        ctx.wallRemaining
      );

      counts[idx] += 1;

      if (shanten < minShanten) minShanten = shanten;
      candidates.push({ tile, shanten, ukeire, shape, danger });
    }

    // Bobot pertahanan dinamis:
    // - Prioritas utama: menang secepat mungkin (shanten minimum + ukeire live tertinggi)
    // - Hindari membuang ubin berbahaya saat efisiensi setara atau saat lawan hampir menang
    // - Hanya lakukan full-fold (korbankan shanten) di akhir ronde ketika tangan masih sangat jauh (>= 3 shanten)
    const isHopelessLate = minShanten >= 3 && ctx.wallRemaining < 20 && maxOppMelds >= 2;
    const dangerWeight = isHopelessLate
      ? 95
      : lateGame || maxOppMelds >= 2
      ? 14
      : 5;

    let best = candidates[0];
    let bestScore = Number.NEGATIVE_INFINITY;

    for (const c of candidates) {
      // Penalti ekstra jika ukeire 0 (dead wait / tidak ada ubin tersisa di wall!)
      const deadPenalty = c.ukeire === 0 ? -5000 : 0;
      const ukeireWeight = c.shanten === 0 ? 220 : 120;
      const shantenScore = isHopelessLate ? -c.shanten * 120 : -c.shanten * 10000;

      const score =
        shantenScore +
        c.ukeire * ukeireWeight +
        c.shape * 1.8 -
        c.danger * dangerWeight +
        deadPenalty;

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return {
      tile: best.tile,
      shanten: best.shanten,
      ukeire: best.ukeire,
      score: bestScore,
    };
  }

  decideAction(ctx: MahjongBotDecisionContext): MahjongAction {
    const openMeldCount = ctx.melds.length;
    const visibleCounts = buildVisibleCounts(ctx.hand, ctx.allDiscards, ctx.allMelds);

    if (ctx.phase === 'claim') {
      const options = ctx.availableClaims ?? [];
      const hu = options.find((o) => o.type === 'hu');
      if (hu) return { type: 'claim', claimType: 'hu' };

      if (!ctx.lastDiscard) return { type: 'claim', claimType: 'pass' };

      const baseCounts = tilesToCounts(ctx.hand);
      const baseEval = calculateUkeire(baseCounts, openMeldCount, visibleCounts);

      let bestChoice: MahjongAction = { type: 'claim', claimType: 'pass' };
      let bestShanten = baseEval.shanten;
      let bestUkeire = baseEval.ukeire;

      const tryAcceptClaim = (
        postShanten: number,
        postUkeire: number,
        action: MahjongAction
      ) => {
        // Jangan pernah klaim menuju dead-end (0 ukeire)
        if (postUkeire <= 0) return;

        // Klaim jika secara ketat menurunkan shanten (menang lebih cepat!)
        // Atau jika sudah Tenpai dan klaim meningkatkan ukeire secara signifikan
        const improvesShanten = postShanten < bestShanten;
        const sameBetterShanten =
          postShanten === bestShanten &&
          postShanten < baseEval.shanten &&
          postUkeire > bestUkeire;
        const tenpaiUpgrade =
          baseEval.shanten === 0 &&
          postShanten === 0 &&
          postUkeire >= bestUkeire + 3;

        if (improvesShanten || sameBetterShanten || tenpaiUpgrade) {
          bestShanten = postShanten;
          bestUkeire = postUkeire;
          bestChoice = action;
        }
      };

      for (const opt of options) {
        if (opt.type === 'kong') {
          const remaining = ctx.hand.filter((t) => t.code !== ctx.lastDiscard!.tile.code);
          const postEval = calculateUkeire(
            tilesToCounts(remaining),
            openMeldCount + 1,
            visibleCounts
          );
          if (postEval.shanten <= baseEval.shanten && postEval.ukeire > 0) {
            tryAcceptClaim(postEval.shanten, postEval.ukeire + 2, {
              type: 'claim',
              claimType: 'kong',
            });
          }
        } else if (opt.type === 'pong') {
          let removed = 0;
          const remaining = ctx.hand.filter((t) => {
            if (t.code === ctx.lastDiscard!.tile.code && removed < 2) {
              removed += 1;
              return false;
            }
            return true;
          });
          if (remaining.length > 0) {
            const evalRes = this.evaluateDiscardCandidates(
              remaining,
              openMeldCount + 1,
              visibleCounts,
              ctx
            );
            tryAcceptClaim(evalRes.shanten, evalRes.ukeire, {
              type: 'claim',
              claimType: 'pong',
            });
          }
        } else if (opt.type === 'chow' && opt.chowCombos) {
          for (const combo of opt.chowCombos) {
            const [id1, id2] = combo;
            const remaining = ctx.hand.filter((t) => t.id !== id1 && t.id !== id2);
            if (remaining.length > 0) {
              const evalRes = this.evaluateDiscardCandidates(
                remaining,
                openMeldCount + 1,
                visibleCounts,
                ctx
              );
              tryAcceptClaim(evalRes.shanten, evalRes.ukeire, {
                type: 'claim',
                claimType: 'chow',
                chowTileIds: combo,
              });
            }
          }
        }
      }

      return bestChoice;
    }

    // Phase discard
    if (ctx.canSelfHu) {
      return { type: 'self_hu' };
    }

    const best = this.evaluateDiscardCandidates(
      ctx.hand,
      openMeldCount,
      visibleCounts,
      ctx
    );

    // Cek concealed kong: ambil hanya jika mempertahankan/memperbaiki shanten & ukeire bagus
    for (const code of ctx.concealedKongCodes) {
      const remaining = ctx.hand.filter((t) => t.code !== code);
      const kongEval = calculateUkeire(
        tilesToCounts(remaining),
        openMeldCount + 1,
        visibleCounts
      );
      if (kongEval.shanten <= best.shanten && kongEval.ukeire >= Math.max(1, best.ukeire - 2)) {
        return { type: 'concealed_kong', tileCode: code };
      }
    }

    return { type: 'discard', tileId: best.tile.id };
  }
}

export function pickFallbackClaim(options: ClaimOption[]): MahjongAction {
  if (options.some((o) => o.type === 'hu')) {
    return { type: 'claim', claimType: 'hu' };
  }
  return { type: 'claim', claimType: 'pass' };
}
