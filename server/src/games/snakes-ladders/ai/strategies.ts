import {
  isBigSnakePortal,
  simulateSnakesRoll,
  SNAKES_MAX_BONUS_ROLLS,
  SNAKES_MAX_SQUARE,
} from '@3dgames/shared';
import type { SnakesAiContext, SnakesBotStrategy } from './types';

/** Bonus nilai EV kasar saat angka 6 memberikan lemparan ekstra (dipakai evaluasi Hard EV) */
const BONUS_ROLL_SQUARE_PREMIUM = 3.5;

/**
 * Menghitung skor petak tujuan untuk 1 lemparan tertentu (dipakai CPU Hard).
 * Memperhitungkan pantulan >100, tangga, ular, kemenangan instan di 100, serta bonus lempar angka 6.
 */
export function evaluateRollOutcomeValue(
  fromSquare: number,
  diceValue: number,
  bonusRollsUsed: number
): number {
  const sim = simulateSnakesRoll(fromSquare, diceValue);
  if (sim.finalSquare === SNAKES_MAX_SQUARE) {
    return 112; // Prioritas tertinggi mencapai petak 100
  }
  const bonusPremium =
    diceValue === 6 && bonusRollsUsed < SNAKES_MAX_BONUS_ROLLS
      ? BONUS_ROLL_SQUARE_PREMIUM
      : 0;
  return sim.finalSquare + bonusPremium;
}

/**
 * Menghitung rata-rata Expected Value (EV) lemparan ulang 1–6 dari `fromSquare`.
 */
export function computeRerollExpectedValue(
  fromSquare: number,
  bonusRollsUsed: number
): number {
  let sum = 0;
  for (let d = 1; d <= 6; d += 1) {
    sum += evaluateRollOutcomeValue(fromSquare, d, bonusRollsUsed);
  }
  return sum / 6;
}

/**
 * Tabel Markov exact expected turns menuju petak 100 untuk setiap (square: 0..100, bonusRollsUsed: 0..2).
 * Dihitung sekali dengan Value Iteration (konvergen < 1e-6 dalam ~80 iterasi).
 */
type ExpectedTurnsTable = number[][];

let cachedExpectedTurnsTable: ExpectedTurnsTable | null = null;

export function getExpectedTurnsTable(): ExpectedTurnsTable {
  if (cachedExpectedTurnsTable) return cachedExpectedTurnsTable;

  const states = SNAKES_MAX_SQUARE + 1; // 0..100
  const maxB = SNAKES_MAX_BONUS_ROLLS; // 2
  let table: number[][] = Array.from({ length: states }, (_, sq) =>
    Array.from({ length: maxB + 1 }, () => (sq === SNAKES_MAX_SQUARE ? 0 : (SNAKES_MAX_SQUARE - sq) / 3.5))
  );

  for (let iter = 0; iter < 140; iter += 1) {
    let maxDiff = 0;
    const next: number[][] = Array.from({ length: states }, () => new Array(maxB + 1).fill(0));

    for (let sq = 0; sq < SNAKES_MAX_SQUARE; sq += 1) {
      for (let b = 0; b <= maxB; b += 1) {
        let ev = 0;
        for (let d = 1; d <= 6; d += 1) {
          const sim = simulateSnakesRoll(sq, d);
          const dest = sim.finalSquare;
          if (dest === SNAKES_MAX_SQUARE) {
            // Menang pada giliran ini (biaya 1 giliran jika ini lemparan utama, 0 jika dalam bonus)
            ev += b === 0 ? 1 : 0;
          } else if (d === 6 && b < maxB) {
            // Bonus lempar lagi dalam giliran yang sama!
            ev += table[dest][b + 1];
          } else {
            // Giliran selesai, lanjut giliran berikutnya
            ev += 1 + table[dest][0];
          }
        }
        const val = ev / 6;
        next[sq][b] = val;
        const diff = Math.abs(val - table[sq][b]);
        if (diff > maxDiff) maxDiff = diff;
      }
    }

    table = next;
    if (maxDiff < 1e-6) break;
  }

  cachedExpectedTurnsTable = table;
  return table;
}

/**
 * Sisa giliran rata-rata menuju 100 apabila pemain MENERIMA hasil lemparan `diceValue` dari `fromSquare`.
 */
export function evaluateOutcomeExpectedTurns(
  fromSquare: number,
  diceValue: number,
  bonusRollsUsed: number
): number {
  const table = getExpectedTurnsTable();
  const sim = simulateSnakesRoll(fromSquare, diceValue);
  const dest = sim.finalSquare;
  if (dest === SNAKES_MAX_SQUARE) {
    return 0;
  }
  if (diceValue === 6 && bonusRollsUsed < SNAKES_MAX_BONUS_ROLLS) {
    return table[dest][bonusRollsUsed + 1];
  }
  return 1 + table[dest][0];
}

/**
 * Rata-rata sisa giliran menuju 100 apabila pemain MEMAKAI REROLL (mengulang dadu 1..6).
 */
export function computeRerollExpectedTurns(
  fromSquare: number,
  bonusRollsUsed: number
): number {
  let total = 0;
  for (let d = 1; d <= 6; d += 1) {
    total += evaluateOutcomeExpectedTurns(fromSquare, d, bonusRollsUsed);
  }
  return total / 6;
}

/**
 * 1. EASY: Memakai Kartu Reroll secara acak (~28%) tanpa melihat posisi ular maupun tangga.
 */
export const easySnakesStrategy: SnakesBotStrategy = {
  difficulty: 'easy',
  shouldUseReroll(ctx: SnakesAiContext): boolean {
    if (ctx.rerollCardsLeft <= 0) return false;
    const sim = simulateSnakesRoll(ctx.fromSquare, ctx.diceValue);
    if (sim.finalSquare === SNAKES_MAX_SQUARE) return false;
    return ctx.rng() < 0.28;
  },
};

/**
 * 2. MEDIUM: Memakai Kartu Reroll HANYA jika mendarat tepat di kepala ular besar (turun >= 25 petak).
 */
export const mediumSnakesStrategy: SnakesBotStrategy = {
  difficulty: 'medium',
  shouldUseReroll(ctx: SnakesAiContext): boolean {
    if (ctx.rerollCardsLeft <= 0) return false;
    const sim = simulateSnakesRoll(ctx.fromSquare, ctx.diceValue);
    return isBigSnakePortal(sim.portal);
  },
};

/**
 * 3. HARD: Menghitung Expected Value (EV) petak tujuan vs rata-rata lemparan ulang 1–6.
 * Menghindari semua ular dan memanfaatkan peluang mengejar tangga dekat.
 */
export const hardSnakesStrategy: SnakesBotStrategy = {
  difficulty: 'hard',
  shouldUseReroll(ctx: SnakesAiContext): boolean {
    if (ctx.rerollCardsLeft <= 0) return false;
    const sim = simulateSnakesRoll(ctx.fromSquare, ctx.diceValue);
    if (sim.finalSquare === SNAKES_MAX_SQUARE) return false;

    const currentVal = evaluateRollOutcomeValue(
      ctx.fromSquare,
      ctx.diceValue,
      ctx.bonusRollsUsed
    );
    const rerollEV = computeRerollExpectedValue(ctx.fromSquare, ctx.bonusRollsUsed);

    // Hindari SEMUA ular selama EV lemparan ulang lebih baik
    if (sim.portal?.type === 'snake') {
      return rerollEV > currentVal;
    }

    // Jika mendarat di tangga, jangan reroll kecuali sangat merugikan (praktis tidak)
    if (sim.portal?.type === 'ladder') {
      return rerollEV - currentVal >= 6.0;
    }

    // Manfaatkan peluang mengejar tangga dekat (atau menghindari pantulan buruk di dekat 100)
    return rerollEV - currentVal >= 2.2;
  },
};

/**
 * 4. UNBEATABLE: Perhitungan EV optimal berbasis Markov Expected Turns + posisi lawan.
 * Menyimpan Kartu Reroll untuk momen krusial di zona 70–99 atau menghindari ular panjang
 * yang bisa membuat lawan menyalip menuju petak 100.
 */
export const unbeatableSnakesStrategy: SnakesBotStrategy = {
  difficulty: 'unbeatable',
  shouldUseReroll(ctx: SnakesAiContext): boolean {
    if (ctx.rerollCardsLeft <= 0) return false;
    const sim = simulateSnakesRoll(ctx.fromSquare, ctx.diceValue);
    if (sim.finalSquare === SNAKES_MAX_SQUARE) return false;

    const currentTurns = evaluateOutcomeExpectedTurns(
      ctx.fromSquare,
      ctx.diceValue,
      ctx.bonusRollsUsed
    );
    const rerollTurns = computeRerollExpectedTurns(ctx.fromSquare, ctx.bonusRollsUsed);
    const turnsSaved = currentTurns - rerollTurns;

    // Tidak pernah reroll jika secara matematis tidak menghemat giliran
    if (turnsSaved <= 0.15) return false;

    const maxOppSquare =
      ctx.opponentPositions.length > 0 ? Math.max(...ctx.opponentPositions) : 0;
    const inCrucialZone = ctx.fromSquare >= 70;
    const isSnake = sim.portal?.type === 'snake';
    const snakeDrop = isSnake && sim.portal ? sim.portal.from - sim.portal.to : 0;
    const isLongSnake = snakeDrop >= 28;

    // Cek apakah jatuh ke ular ini membuat lawan bisa menyalip atau memperlebar jarak ke 100
    const oppCanOvertake =
      isSnake &&
      (maxOppSquare >= sim.finalSquare || maxOppSquare >= 65) &&
      maxOppSquare - sim.finalSquare >= 10;

    // Zona krusial 70–99: agresif lindungi posisi, hindari ular, & kejar 100 / tangga 72->91
    if (inCrucialZone) {
      // Dekat garis finish (94..99) dan lawan sudah mengancam (>= 82): kejar kemenangan 100!
      if (ctx.fromSquare >= 94 && maxOppSquare >= 82 && turnsSaved >= 0.25) {
        return true;
      }
      // Di zona 70–99, hindari ular atau manfaatkan tangga / cegah pantulan merugikan
      if (isSnake && turnsSaved >= 0.35) {
        return true;
      }
      // Peluang mengejar tangga 72->91 atau langkah optimal di zona akhir
      const zoneThreshold = ctx.rerollCardsLeft >= 2 ? 0.45 : 0.65;
      return turnsSaved >= zoneThreshold;
    }

    // Di bawah petak 70: HEMAT Kartu Reroll kecuali menghadapi ular panjang berbahaya
    if (isLongSnake) {
      if (oppCanOvertake || maxOppSquare >= 55) {
        return turnsSaved >= 1.0;
      }
      return ctx.rerollCardsLeft >= 2 ? turnsSaved >= 1.3 : turnsSaved >= 1.9;
    }

    // Di bawah petak 70 & bukan ular panjang (mis. ular kecil 17->7 atau sekadar mengejar tangga awal):
    // Simpan kartu untuk zona 70–99 kecuali penghematan giliran luar biasa besar saat masih punya 2 kartu
    if (ctx.rerollCardsLeft >= 2 && maxOppSquare >= 68 && turnsSaved >= 1.65) {
      return true;
    }
    return false;
  },
};
