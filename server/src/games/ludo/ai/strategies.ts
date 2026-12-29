import {
  isLudoSafeTrackIndex,
  LUDO_BASE_PROGRESS,
  LUDO_FINISH_PROGRESS,
  LUDO_HOME_START_PROGRESS,
  LUDO_START_TRACK_INDEX,
  LUDO_TRACK_EXIT_PROGRESS,
  ludoTrackForwardDistance,
  SeatIndex,
} from '@3dgames/shared';
import type { LudoLegalMove } from '@3dgames/shared';
import type { LudoAiPawnSnapshot, LudoBotContext, LudoBotStrategy } from './types';

/**
 * Menghitung jumlah pion lawan di lintasan luar yang berada 1..6 langkah di belakang
 * suatu petak `trackIndex` (dan masih bisa melaju sampai petak itu tanpa belok ke Home Stretch mereka).
 */
function countImmediateThreatsAt(
  trackIndex: number | null,
  mySeat: SeatIndex,
  allPawns: LudoAiPawnSnapshot[]
): { threatCount: number; threatProbability: number; maxAttackerProgress: number } {
  if (trackIndex === null || isLudoSafeTrackIndex(trackIndex)) {
    return { threatCount: 0, threatProbability: 0, maxAttackerProgress: 0 };
  }

  let threatCount = 0;
  let maxAttackerProgress = 0;
  // Hitung peluang selamat dari masing-masing lawan (per kursi lawan, 1 lemparan dadu 1..6)
  const hitDiceBySeat = new Map<SeatIndex, Set<number>>();
  const baseExitThreatSeats = new Set<SeatIndex>();

  for (const pawn of allPawns) {
    if (pawn.seatIndex === mySeat) continue;

    // Ancaman dari markas: jika petak berada tepat di start lawan atau 1..6 langkah setelah start lawan
    // (lawan bisa lempar 6 keluar markas lalu lempar 1..6 lagi -> peluang 1/36)
    if (pawn.progress === LUDO_BASE_PROGRESS) {
      const oppStart = LUDO_START_TRACK_INDEX[pawn.seatIndex];
      const distFromStart = ludoTrackForwardDistance(oppStart, trackIndex);
      if (distFromStart >= 1 && distFromStart <= 6) {
        baseExitThreatSeats.add(pawn.seatIndex);
      }
      continue;
    }

    if (pawn.trackIndex === null || pawn.progress > LUDO_TRACK_EXIT_PROGRESS) continue;

    const dist = ludoTrackForwardDistance(pawn.trackIndex, trackIndex);
    if (dist >= 1 && dist <= 6) {
      // Pastikan pion lawan tidak belok ke jalur rumah SEBELUM mencapai petak ini
      if (pawn.progress + dist <= LUDO_TRACK_EXIT_PROGRESS) {
        threatCount += 1;
        if (pawn.progress > maxAttackerProgress) {
          maxAttackerProgress = pawn.progress;
        }
        let diceSet = hitDiceBySeat.get(pawn.seatIndex);
        if (!diceSet) {
          diceSet = new Set<number>();
          hitDiceBySeat.set(pawn.seatIndex, diceSet);
        }
        diceSet.add(dist);
      }
    }
  }

  // Simulasi probabilitas gabungan: P(tertangkap oleh setidaknya 1 lawan dalam 1 putaran)
  let survivalProb = 1;
  const oppSeats = new Set<SeatIndex>([...hitDiceBySeat.keys(), ...baseExitThreatSeats]);
  for (const oppSeat of oppSeats) {
    const directDice = hitDiceBySeat.get(oppSeat)?.size ?? 0;
    const baseBonus = baseExitThreatSeats.has(oppSeat) ? 1 / 36 : 0;
    const seatHitProb = Math.min(0.95, directDice / 6 + baseBonus * (1 - directDice / 6));
    survivalProb *= 1 - seatHitProb;
  }

  return {
    threatCount,
    threatProbability: 1 - survivalProb,
    maxAttackerProgress,
  };
}

/**
 * Menghitung potensi berburu / mengancam pion lawan terdepan dari petak tujuan `toTrack`.
 */
function evaluateStalkingAndBlocking(
  toTrack: number | null,
  toProgress: number,
  mySeat: SeatIndex,
  allPawns: LudoAiPawnSnapshot[]
): number {
  if (toTrack === null || toProgress > LUDO_TRACK_EXIT_PROGRESS) return 0;

  let bonus = 0;
  for (const opp of allPawns) {
    if (opp.seatIndex === mySeat) continue;
    if (opp.trackIndex === null || opp.progress < 0 || opp.progress > LUDO_TRACK_EXIT_PROGRESS) {
      continue;
    }
    if (isLudoSafeTrackIndex(opp.trackIndex)) continue;

    const distToOpp = ludoTrackForwardDistance(toTrack, opp.trackIndex);
    if (distToOpp >= 1 && distToOpp <= 6 && toProgress + distToOpp <= LUDO_TRACK_EXIT_PROGRESS) {
      // Berada 1..6 langkah di belakang pion lawan non-safe = menekan & siap menendang
      const oppValue = 1 + opp.progress / 30;
      const distFactor = distToOpp <= 4 ? 1.15 : 0.9;
      bonus += 14 * oppValue * distFactor;
    }
  }
  return bonus;
}

/**
 * 1. EASY AI: Pilih pion legal secara acak.
 */
class EasyLudoStrategy implements LudoBotStrategy {
  readonly difficulty = 'easy' as const;

  chooseMove(ctx: LudoBotContext): LudoLegalMove {
    const idx = Math.floor(ctx.rng() * ctx.legalMoves.length);
    return ctx.legalMoves[Math.min(idx, ctx.legalMoves.length - 1)];
  }
}

/**
 * 2. MEDIUM AI: Prioritaskan keluar dari markas saat dapat 6, lalu pilih pion paling depan.
 */
class MediumLudoStrategy implements LudoBotStrategy {
  readonly difficulty = 'medium' as const;

  chooseMove(ctx: LudoBotContext): LudoLegalMove {
    // Prioritas 1: Keluar markas saat dapat 6
    const exitMoves = ctx.legalMoves.filter((m) => m.isExitBase);
    if (exitMoves.length > 0) {
      return exitMoves[0];
    }

    // Prioritas 2: Pilih pion paling depan (progress tertinggi)
    let best = ctx.legalMoves[0];
    let bestScore = -Infinity;
    for (const move of ctx.legalMoves) {
      let score = move.fromProgress * 10;
      if (move.isFinish) score += 250;
      if (move.captures.length > 0) score += 80;
      if (move.landsOnSafe) score += 25;
      score += ctx.rng() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best;
  }
}

/**
 * 3. HARD AI: Evaluasi prioritas:
 * Finish > Tendang pion lawan > Masuk Safe Zone > Keluar markas > Hindari petak rawan dikejar lawan.
 */
class HardLudoStrategy implements LudoBotStrategy {
  readonly difficulty = 'hard' as const;

  chooseMove(ctx: LudoBotContext): LudoLegalMove {
    const pawnMap = new Map<string, LudoAiPawnSnapshot>();
    for (const p of ctx.allPawns) {
      pawnMap.set(`${p.seatIndex}-${p.pawnIndex}`, p);
    }

    let best = ctx.legalMoves[0];
    let bestScore = -Infinity;

    for (const move of ctx.legalMoves) {
      let score = 0;

      // 1. Finish (prioritas tertinggi)
      if (move.isFinish) {
        score += 1000;
      }

      // 2. Tendang pion lawan (makin tinggi progress lawan, makin bernilai)
      if (move.captures.length > 0) {
        let victimWeight = 0;
        for (const cap of move.captures) {
          const victim = pawnMap.get(`${cap.seatIndex}-${cap.pawnIndex}`);
          victimWeight += 1 + (victim?.progress ?? 0) / 40;
        }
        score += 650 * victimWeight;
      }

      // 3. Masuk Jalur Rumah (home stretch 100% aman) atau mendarat di Safe Zone
      if (move.isEnteringHome) {
        score += 460;
      } else if (move.landsOnSafe && !move.isExitBase) {
        score += 360;
      }

      // 4. Keluar dari markas
      if (move.isExitBase) {
        score += 290;
      }

      // 5. Hindari petak rawan dikejar lawan & kabur dari ancaman
      const dangerBefore = countImmediateThreatsAt(move.fromTrackIndex, ctx.seatIndex, ctx.allPawns);
      const dangerAfter = countImmediateThreatsAt(move.toTrackIndex, ctx.seatIndex, ctx.allPawns);
      const progressFactor = 1 + Math.max(0, move.fromProgress) / 32;

      // Bonus kabur dari ancaman
      score += dangerBefore.threatCount * 85 * progressFactor;
      // Penalti mendarat di petak rawan
      score -= dangerAfter.threatCount * 110 * progressFactor;

      // Penalti kecil bila meninggalkan Safe Zone menuju petak non-safe yang terancam
      if (
        isLudoSafeTrackIndex(move.fromTrackIndex) &&
        !move.landsOnSafe &&
        !move.isEnteringHome &&
        !move.isFinish
      ) {
        score -= dangerAfter.threatCount > 0 ? 75 : 18;
      }

      // Bonus progres maju menuju Finish
      score += move.toProgress * 2.2;
      score += ctx.rng() * 0.25;

      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }

    return best;
  }
}

/**
 * 4. UNBEATABLE AI:
 * Heuristik penuh dengan simulasi probabilitas ancaman dadu (1–6) dari seluruh pion lawan di belakang,
 * optimasi posisi Safe Zone, pemblokiran/pemburuan pion lawan terdepan, dan manajemen jarak optimal menuju Finish.
 */
class UnbeatableLudoStrategy implements LudoBotStrategy {
  readonly difficulty = 'unbeatable' as const;

  chooseMove(ctx: LudoBotContext): LudoLegalMove {
    const pawnMap = new Map<string, LudoAiPawnSnapshot>();
    const myPawns: LudoAiPawnSnapshot[] = [];
    for (const p of ctx.allPawns) {
      pawnMap.set(`${p.seatIndex}-${p.pawnIndex}`, p);
      if (p.seatIndex === ctx.seatIndex) {
        myPawns.push(p);
      }
    }

    const activeOnBoardCount = myPawns.filter(
      (p) => p.progress >= 0 && p.progress < LUDO_FINISH_PROGRESS
    ).length;

    let best = ctx.legalMoves[0];
    let bestScore = -Infinity;

    for (const move of ctx.legalMoves) {
      let score = 0;

      // Evaluasi probabilitas risiko SEBELUM vs SESUDAH pindah
      const beforeThreat = countImmediateThreatsAt(move.fromTrackIndex, ctx.seatIndex, ctx.allPawns);
      const afterThreat = countImmediateThreatsAt(move.toTrackIndex, ctx.seatIndex, ctx.allPawns);

      // Nilai pion yang sedang dipertaruhkan (makin dekat rumah, makin mahal jika ditendang!)
      const pawnRiskValue = 120 + Math.max(0, move.fromProgress) * 5.2;
      const newPawnRiskValue = 120 + Math.max(0, move.toProgress) * 5.4;

      const expectedLossBefore = beforeThreat.threatProbability * pawnRiskValue;
      const expectedLossAfter = afterThreat.threatProbability * newPawnRiskValue;

      // Delta pengurangan ekspektasi kerugian karena tertendang
      score += (expectedLossBefore - expectedLossAfter) * 1.45;

      // 1. Finish: sangat tinggi (dan mengamankan kemenangan instan jika pion ke-4!)
      if (move.isFinish) {
        const finishedNow = myPawns.filter((p) => p.progress === LUDO_FINISH_PROGRESS).length;
        score += finishedNow === 3 ? 100_000 : 880;
      }

      // 2. Tendang pion lawan: nilai besar + bonus ekstra untuk menghentikan pion lawan terdepan
      if (move.captures.length > 0) {
        let captureValue = 0;
        for (const cap of move.captures) {
          const victim = pawnMap.get(`${cap.seatIndex}-${cap.pawnIndex}`);
          const vProg = victim?.progress ?? 0;
          // Menendang pion lawan di progress 45+ menghancurkan ~85% usahanya
          captureValue += 440 + vProg * 11.5;
        }
        // Perhitungkan juga bonus giliran tambahan hasil menendang!
        score += captureValue + 130;
      }

      // 3. Masuk Jalur Rumah (home stretch = permanen aman!)
      if (move.isEnteringHome) {
        score += 540 + (beforeThreat.threatProbability > 0 ? 180 : 0);
      }

      // 4. Optimasi posisi Safe Zone
      if (move.landsOnSafe && !move.isExitBase) {
        // Makin banyak lawan di belakang, makin bernilai mengunci posisi Safe Zone
        score += 290 + beforeThreat.threatProbability * 160;
      }

      // Hindari keluar dari Safe Zone ke petak berbahaya kecuali ada alasan kuat (capture / home)
      if (
        isLudoSafeTrackIndex(move.fromTrackIndex) &&
        !move.landsOnSafe &&
        !move.isEnteringHome &&
        !move.isFinish &&
        move.captures.length === 0
      ) {
        score -= 45 + afterThreat.threatProbability * 260;
      }

      // 5. Keluar dari markas (sangat strategis di awal untuk fleksibilitas 2-3 pion aktif)
      if (move.isExitBase) {
        if (activeOnBoardCount === 0) {
          score += 620;
        } else if (activeOnBoardCount === 1) {
          score += 420;
        } else if (activeOnBoardCount === 2) {
          score += 280;
        } else {
          score += 210;
        }
      }

      // 6. Pemblokiran & pemburuan pion lawan terdepan
      score += evaluateStalkingAndBlocking(
        move.toTrackIndex,
        move.toProgress,
        ctx.seatIndex,
        ctx.allPawns
      );

      // 7. Manajemen jarak optimal menuju Finish (home stretch spacing)
      if (move.toProgress >= LUDO_HOME_START_PROGRESS && move.toProgress < LUDO_FINISH_PROGRESS) {
        const remainingToFinish = LUDO_FINISH_PROGRESS - move.toProgress;
        // Cek apakah sudah ada pion sendiri di jarak yang sama (hindari butuh angka dadu identik)
        const sameDistOwn = myPawns.some(
          (p) =>
            p.pawnIndex !== move.pawnIndex &&
            p.progress >= LUDO_HOME_START_PROGRESS &&
            p.progress < LUDO_FINISH_PROGRESS &&
            LUDO_FINISH_PROGRESS - p.progress === remainingToFinish
        );
        if (sameDistOwn) {
          score -= 35;
        } else {
          score += 28;
        }
        // Prioritaskan majukan pion di jalur rumah saat pion lintasan luar sedang aman
        score += (LUDO_HOME_START_PROGRESS - remainingToFinish) * 1.4;
      }

      // 8. Jika 2 pion sendiri bertumpuk di petak non-safe, beri sedikit penalti risiko ganda
      if (move.toTrackIndex !== null && !move.landsOnSafe && afterThreat.threatProbability > 0) {
        const ownAtTarget = myPawns.filter(
          (p) => p.pawnIndex !== move.pawnIndex && p.trackIndex === move.toTrackIndex
        ).length;
        if (ownAtTarget > 0) {
          score -= 75 * afterThreat.threatProbability;
        }
      }

      // 9. Kemajuan umum (lebih condong memajukan pion yang sudah jauh agar cepat masuk zona aman)
      const stepDelta = move.isExitBase ? 4 : move.toProgress - move.fromProgress;
      score += stepDelta * 6 + Math.max(0, move.toProgress) * 2.8;

      // Jika sudah 2x angka 6 berturut-turut, lebih konservatif: utamakan posisi aman
      if (ctx.consecutiveSixes === 2 && !move.landsOnSafe && !move.isEnteringHome && !move.isFinish) {
        score -= afterThreat.threatProbability * 90;
      }

      // Tie-breaker halus deterministik-ish
      score += ctx.rng() * 0.1;

      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }

    return best;
  }
}

export const easyLudoStrategy = new EasyLudoStrategy();
export const mediumLudoStrategy = new MediumLudoStrategy();
export const hardLudoStrategy = new HardLudoStrategy();
export const unbeatableLudoStrategy = new UnbeatableLudoStrategy();
