import {
  CpuDifficulty,
  createDominoDeck,
  DominoLegalMove,
  DominoPip,
  DominoTile,
  getDominoPipSum,
  getHandPipTotal,
  isDominoDouble,
  orientDominoForEnd,
  SeatIndex,
} from '@3dgames/shared';
import { DominoAiContext, DominoBotStrategy } from './types';

/**
 * Hitung jumlah batu yang sudah terlihat (di rantai meja + di tangan sendiri) per angka pip 0..6.
 * Dalam set 28 batu standar, setiap angka pip muncul pada tepat 7 batu (6 non-balak + 1 balak).
 */
function countPipOccurrences(tiles: readonly DominoTile[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const t of tiles) {
    counts[t.a] += 1;
    if (t.b !== t.a) {
      counts[t.b] += 1;
    }
  }
  return counts;
}

function getNextActiveSeat(
  activeSeats: readonly SeatIndex[],
  currentSeat: SeatIndex
): SeatIndex | null {
  if (activeSeats.length <= 1) return null;
  const idx = activeSeats.indexOf(currentSeat);
  if (idx === -1) return activeSeats[0] ?? null;
  return activeSeats[(idx + 1) % activeSeats.length];
}

function simulateMoveEnds(
  tile: DominoTile,
  move: DominoLegalMove,
  leftEnd: DominoPip | null,
  rightEnd: DominoPip | null
): { newLeft: DominoPip; newRight: DominoPip } {
  const oriented = orientDominoForEnd(tile, move.end, leftEnd, rightEnd);
  if (!oriented) {
    return { newLeft: tile.a, newRight: tile.b };
  }
  if (leftEnd === null || rightEnd === null) {
    return { newLeft: oriented.leftValue, newRight: oriented.rightValue };
  }
  if (move.end === 'left') {
    return { newLeft: oriented.leftValue, newRight: rightEnd };
  }
  return { newLeft: leftEnd, newRight: oriented.rightValue };
}

function getUnseenTiles(ctx: DominoAiContext): DominoTile[] {
  const seen = new Set<string>();
  for (const placed of ctx.chain) {
    seen.add(placed.tile.id);
  }
  for (const tile of ctx.hand) {
    seen.add(tile.id);
  }
  return createDominoDeck().filter((t) => !seen.has(t.id));
}

/**
 * Tier 1 — Easy: langkah valid acak
 */
const easyStrategy: DominoBotStrategy = {
  difficulty: 'easy',
  chooseMove(ctx) {
    if (ctx.legalMoves.length === 0) return null;
    if (ctx.chain.length === 0 && ctx.recommendedOpeningTileId) {
      const opening = ctx.legalMoves.find((m) => m.tileId === ctx.recommendedOpeningTileId);
      if (opening) return opening;
    }
    const idx = Math.floor(ctx.rng() * ctx.legalMoves.length);
    return ctx.legalMoves[Math.min(ctx.legalMoves.length - 1, idx)];
  },
};

/**
 * Tier 2 — Medium: utamakan buang batu pip besar (kurangi beban titik di tangan)
 */
const mediumStrategy: DominoBotStrategy = {
  difficulty: 'medium',
  chooseMove(ctx) {
    if (ctx.legalMoves.length === 0) return null;
    if (ctx.chain.length === 0 && ctx.recommendedOpeningTileId) {
      const opening = ctx.legalMoves.find((m) => m.tileId === ctx.recommendedOpeningTileId);
      if (opening) return opening;
    }

    const tileById = new Map(ctx.hand.map((t) => [t.id, t]));
    let bestMove = ctx.legalMoves[0];
    let bestScore = -Infinity;

    for (const move of ctx.legalMoves) {
      const tile = tileById.get(move.tileId);
      if (!tile) continue;

      const remaining = ctx.hand.filter((t) => t.id !== tile.id);
      const { newLeft, newRight } = simulateMoveEnds(tile, move, ctx.leftEnd, ctx.rightEnd);
      const pipSum = getDominoPipSum(tile);

      // Utamakan buang pip besar; bonus kecil untuk balak dan ujung yang masih dimiliki di tangan
      let score = pipSum * 10;
      if (isDominoDouble(tile)) score += 6;

      const coversLeft = remaining.some((t) => t.a === newLeft || t.b === newLeft);
      const coversRight = remaining.some((t) => t.a === newRight || t.b === newRight);
      if (coversLeft) score += 3;
      if (coversRight) score += 3;

      // Sedikit noise agar tidak terlalu kaku pada skor setara
      score += ctx.rng() * 0.5;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
    return bestMove;
  },
};

/**
 * Tier 3 — Hard: hitung angka yang sudah keluar, jaga variasi angka di tangan,
 * hindari balak mati, dan kendalikan ujung rantai.
 */
const hardStrategy: DominoBotStrategy = {
  difficulty: 'hard',
  chooseMove(ctx) {
    if (ctx.legalMoves.length === 0) return null;
    if (ctx.chain.length === 0 && ctx.recommendedOpeningTileId) {
      const opening = ctx.legalMoves.find((m) => m.tileId === ctx.recommendedOpeningTileId);
      if (opening) return opening;
    }

    const tileById = new Map(ctx.hand.map((t) => [t.id, t]));
    const playedTiles = ctx.chain.map((c) => c.tile);
    const playedCounts = countPipOccurrences(playedTiles);

    let bestMove = ctx.legalMoves[0];
    let bestScore = -Infinity;

    for (const move of ctx.legalMoves) {
      const tile = tileById.get(move.tileId);
      if (!tile) continue;

      const remaining = ctx.hand.filter((t) => t.id !== tile.id);
      if (remaining.length === 0) {
        // Langkah langsung menang (habis batu)!
        return move;
      }

      const { newLeft, newRight } = simulateMoveEnds(tile, move, ctx.leftEnd, ctx.rightEnd);
      const remCounts = countPipOccurrences(remaining);

      // 1. Variasi angka di tangan (semakin banyak angka unik dimiliki, semakin kecil peluang Pass)
      let distinctSuits = 0;
      for (let p = 0; p <= 6; p++) {
        if (remCounts[p] > 0) distinctSuits += 1;
      }

      // 2. Buang pip besar lebih awal & hindari terjebak balak mati
      const pipSum = getDominoPipSum(tile);
      let score = pipSum * 4.2 + distinctSuits * 14;

      if (isDominoDouble(tile)) {
        const playedOnThisSuit = playedCounts[tile.a];
        // Semakin banyak angka balak ini sudah keluar, semakin mendesak dibuang agar tidak mati!
        score += 12 + playedOnThisSuit * 4.5;
      }

      // 3. Cek apakah masih ada balak rawan (tanpa batu pendukung lain) di tangan sisa
      for (const remTile of remaining) {
        if (isDominoDouble(remTile) && remCounts[remTile.a] === 1) {
          const unseenOfSuit = Math.max(0, 7 - playedCounts[remTile.a] - 1);
          score -= 10 + (6 - unseenOfSuit) * 3;
        }
      }

      // 4. Kontrol kedua ujung terbuka: prioritaskan ujung yang kita miliki & sedikit tersisa di luar
      const myCoverLeft = remCounts[newLeft];
      const myCoverRight = remCounts[newRight];
      const unseenLeft = Math.max(
        0,
        7 - (playedCounts[newLeft] + (tile.a === newLeft || tile.b === newLeft ? 1 : 0)) - myCoverLeft
      );
      const unseenRight = Math.max(
        0,
        7 -
          (playedCounts[newRight] + (tile.a === newRight || tile.b === newRight ? 1 : 0)) -
          myCoverRight
      );

      score += myCoverLeft * 8 + myCoverRight * 8;
      if (myCoverLeft === 0 && myCoverRight === 0) {
        score -= 22; // Sangat berisiko karena kita tidak bisa menjawab kedua ujung
      }
      // Jika kita pegang banyak angka ujung & sedikit di luar, lawan cenderung kesulitan
      if (myCoverLeft > 0) score += (7 - unseenLeft) * 2.2;
      if (myCoverRight > 0) score += (7 - unseenRight) * 2.2;

      score += ctx.rng() * 0.2;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove;
  },
};

/**
 * Tier 4 — Unbeatable:
 * - Lacak angka yang sudah keluar + angka yang dilewati (Pass) oleh setiap lawan
 * - Simulasikan blokir angka lawan (terutama lawan berikutnya & lawan dengan sedikit batu)
 * - Simpan balak yang aman sebagai jangkar kontrol, segera buang balak rawan mati
 * - Deteksi & paksa Deadlock (Gaple) menguntungkan bila total pip kita lebih kecil dari estimasi lawan
 * - 2-ply lookahead terhadap respons terbaik lawan berikutnya dari pool batu tak terlihat
 */
const unbeatableStrategy: DominoBotStrategy = {
  difficulty: 'unbeatable',
  chooseMove(ctx) {
    if (ctx.legalMoves.length === 0) return null;
    if (ctx.chain.length === 0 && ctx.recommendedOpeningTileId) {
      const opening = ctx.legalMoves.find((m) => m.tileId === ctx.recommendedOpeningTileId);
      if (opening) return opening;
    }

    const tileById = new Map(ctx.hand.map((t) => [t.id, t]));
    const playedTiles = ctx.chain.map((c) => c.tile);
    const playedCounts = countPipOccurrences(playedTiles);
    const unseenTiles = getUnseenTiles(ctx);
    const nextSeat = getNextActiveSeat(ctx.activeSeats, ctx.seatIndex);
    const opponents = ctx.activeSeats.filter((s) => s !== ctx.seatIndex);

    // Estimasi rata-rata pip batu yang belum terlihat untuk kalkulasi deadlock Gaple
    const totalUnseenPips = unseenTiles.reduce((acc, t) => acc + t.a + t.b, 0);
    const avgUnseenPip = unseenTiles.length > 0 ? totalUnseenPips / unseenTiles.length : 6;

    const estimateMinOpponentPips = (): number => {
      let minEst = Infinity;
      for (const opp of opponents) {
        const cnt = ctx.opponentTileCounts[opp] ?? 0;
        const passed = new Set(ctx.opponentPassedNumbers[opp] ?? []);
        // Filter pool batu yang mungkin dipegang lawan ini (tidak mengandung angka yg sudah di-pass)
        const plausible = unseenTiles.filter((t) => !passed.has(t.a) && !passed.has(t.b));
        const oppAvg =
          plausible.length > 0
            ? plausible.reduce((acc, t) => acc + t.a + t.b, 0) / plausible.length
            : avgUnseenPip;
        const est = cnt * oppAvg;
        if (est < minEst) minEst = est;
      }
      return Number.isFinite(minEst) ? minEst : 20;
    };

    const minOppEstimatedPips = estimateMinOpponentPips();

    let bestMove = ctx.legalMoves[0];
    let bestScore = -Infinity;

    for (const move of ctx.legalMoves) {
      const tile = tileById.get(move.tileId);
      if (!tile) continue;

      const remaining = ctx.hand.filter((t) => t.id !== tile.id);
      if (remaining.length === 0) {
        return move; // Menang instan!
      }

      const { newLeft, newRight } = simulateMoveEnds(tile, move, ctx.leftEnd, ctx.rightEnd);
      const nextPlayedCounts = [...playedCounts];
      nextPlayedCounts[tile.a] += 1;
      if (tile.b !== tile.a) nextPlayedCounts[tile.b] += 1;

      const remCounts = countPipOccurrences(remaining);
      const myRemPips = getHandPipTotal(remaining);

      // Hitung jumlah batu tak terlihat yang bisa menyambung newLeft / newRight
      const unseenLeft = Math.max(0, 7 - nextPlayedCounts[newLeft] - remCounts[newLeft]);
      const unseenRight = Math.max(0, 7 - nextPlayedCounts[newRight] - remCounts[newRight]);

      // Cek apakah langkah ini LANGSUNG memaksa Deadlock (Gaple)!
      // Terjadi jika boneyard kosong dan tidak ada batu di luar maupun di tangan yg bisa menjawab kedua ujung
      const nobodyOutsideCanPlay = ctx.boneyardCount === 0 && unseenLeft === 0 && unseenRight === 0;
      const iCannotPlayNext = remCounts[newLeft] === 0 && remCounts[newRight] === 0;

      let score = 0;

      if (nobodyOutsideCanPlay && iCannotPlayNext) {
        // Deadlock absolut! Bandingkan total pip kita vs estimasi lawan
        const pipMargin = minOppEstimatedPips - myRemPips;
        if (pipMargin > 1.5) {
          score += 650 + pipMargin * 25;
        } else if (pipMargin >= -1.0) {
          score += 40;
        } else {
          score -= 500 + Math.abs(pipMargin) * 20;
        }
      } else if (nobodyOutsideCanPlay && !iCannotPlayNext) {
        // Luar biasa! Semua lawan PASTI Pass dan giliran langsung kembali ke kita terus-menerus!
        score += 420;
      }

      // 1. Blokir lawan berdasarkan riwayat Pass (prioritas tinggi pada lawan berikutnya & lawan hampir habis)
      for (const opp of opponents) {
        const passedSet = new Set(ctx.opponentPassedNumbers[opp] ?? []);
        const oppTiles = ctx.opponentTileCounts[opp] ?? 7;
        const urgency = opp === nextSeat ? 1.85 : 1.0;
        const dangerMult = oppTiles <= 2 ? 2.4 : oppTiles <= 4 ? 1.4 : 1.0;

        const blockedLeft = passedSet.has(newLeft);
        const blockedRight = passedSet.has(newRight);

        if (blockedLeft && blockedRight) {
          // Lawan ini 100% diblokir (akan Pass / terpaksa ambil boneyard)!
          score += 48 * urgency * dangerMult;
        } else if (blockedLeft || blockedRight) {
          score += 18 * urgency * dangerMult;
        }
      }

      // 2. Pengelolaan Balak (simpan balak aman jika masih punya >= 2 pendukung, buang balak rawan)
      if (isDominoDouble(tile)) {
        const supportInHand = remCounts[tile.a]; // setelah balak dibuang
        const unseenOfSuit = Math.max(0, 7 - nextPlayedCounts[tile.a] - supportInHand);
        if (supportInHand === 0 || unseenOfSuit <= 2 || tile.a >= 5) {
          // Balak rawan mati atau balak besar -> buang sekarang!
          score += 26 + tile.a * 4.5;
        } else {
          // Balak kecil/menengah yang aman (masih punya beberapa pendukung) -> boleh disimpan
          score += 4;
        }
      }

      // Penalti jika langkah ini membuat balak lain di tangan jadi sendirian/rawan mati
      for (const remTile of remaining) {
        if (isDominoDouble(remTile)) {
          const support = remCounts[remTile.a] - 1;
          const unseenSuit = Math.max(0, 7 - nextPlayedCounts[remTile.a] - remCounts[remTile.a]);
          if (support === 0) {
            score -= 18 + remTile.a * 2.8 + (6 - unseenSuit) * 3.5;
          }
        }
      }

      // 3. Keseimbangan variasi angka & kontrol ujung rantai
      let distinctSuits = 0;
      for (let p = 0; p <= 6; p++) {
        if (remCounts[p] > 0) distinctSuits += 1;
      }
      score += distinctSuits * 13;
      score += getDominoPipSum(tile) * 3.4;

      // Bonus memegang kontrol dominan pada kedua ujung (terutama mengunci ujung kembar saat pip rendah)
      if (newLeft === newRight) {
        if (remCounts[newLeft] >= 2) {
          score += 22;
        } else if (myRemPips < minOppEstimatedPips - 4 && unseenLeft <= 2) {
          score += 34; // Dorong menuju Gaple yang menguntungkan
        } else if (remCounts[newLeft] === 0) {
          score -= 26;
        }
      }

      if (remCounts[newLeft] > 0) score += 9 + (7 - unseenLeft) * 2.4;
      if (remCounts[newRight] > 0) score += 9 + (7 - unseenRight) * 2.4;
      if (remCounts[newLeft] === 0 && remCounts[newRight] === 0) {
        score -= 30;
      }

      // 4. 2-Ply Lookahead ringan terhadap langkah balasan lawan berikutnya
      if (nextSeat !== null && ctx.boneyardCount === 0) {
        const nextPassed = new Set(ctx.opponentPassedNumbers[nextSeat] ?? []);
        const oppPlayable = unseenTiles.filter(
          (t) =>
            !nextPassed.has(t.a) &&
            !nextPassed.has(t.b) &&
            (t.a === newLeft || t.b === newLeft || t.a === newRight || t.b === newRight)
        );

        if (oppPlayable.length === 0) {
          score += 36; // Lawan berikutnya hampir pasti Pass
        } else {
          // Cek seberapa sering kita masih punya jawaban setelah balasan lawan
          let answeredReplies = 0;
          for (const reply of oppPlayable) {
            const endsToCheck: Array<{ l: DominoPip; r: DominoPip }> = [];
            if (reply.a === newLeft) endsToCheck.push({ l: reply.b, r: newRight });
            else if (reply.b === newLeft) endsToCheck.push({ l: reply.a, r: newRight });
            if (reply.a === newRight) endsToCheck.push({ l: newLeft, r: reply.b });
            else if (reply.b === newRight) endsToCheck.push({ l: newLeft, r: reply.a });

            const canAnswer = endsToCheck.some(
              ({ l, r }) => remCounts[l] > 0 || remCounts[r] > 0
            );
            if (canAnswer) answeredReplies += 1;
          }
          const replyCoverage = answeredReplies / oppPlayable.length;
          score += replyCoverage * 18;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove;
  },
};

export function getDominoBotStrategy(difficulty: CpuDifficulty = 'medium'): DominoBotStrategy {
  switch (difficulty) {
    case 'easy':
      return easyStrategy;
    case 'hard':
      return hardStrategy;
    case 'unbeatable':
      return unbeatableStrategy;
    case 'medium':
    default:
      return mediumStrategy;
  }
}
