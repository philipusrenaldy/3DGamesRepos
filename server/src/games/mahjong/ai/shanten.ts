import type { Meld, SeatIndex, Tile } from '@3dgames/shared';
import { TILE_CODE_TO_INDEX } from '../tileUtils';

export function tilesToCounts(tiles: Tile[]): number[] {
  const counts = new Array<number>(34).fill(0);
  for (const t of tiles) {
    counts[TILE_CODE_TO_INDEX[t.code]] += 1;
  }
  return counts;
}

export function buildVisibleCounts(
  hand: Tile[],
  allDiscards: Record<SeatIndex, Tile[]>,
  allMelds: Record<SeatIndex, Meld[]>
): number[] {
  const counts = tilesToCounts(hand);
  for (const seat of [0, 1, 2, 3] as SeatIndex[]) {
    for (const tile of allDiscards[seat] ?? []) {
      counts[TILE_CODE_TO_INDEX[tile.code]] += 1;
    }
    for (const meld of allMelds[seat] ?? []) {
      for (const tile of meld.tiles) {
        counts[TILE_CODE_TO_INDEX[tile.code]] += 1;
      }
    }
  }
  return counts;
}

/**
 * Untuk satu suit (9 indeks: 0..8), hitung array bestTaatsu[mentsu] (panjang 5)
 * yang menyatakan jumlah taatsu maksimum yang bisa dibentuk untuk setiap jumlah mentsu (0..4).
 */
function solveSuit(
  counts: number[],
  offset: number,
  lockedQuadIdx: number
): number[] {
  const best = [-1, -1, -1, -1, -1];
  const s = counts.slice(offset, offset + 9);

  function dfs(idx: number, mentsu: number, taatsu: number): void {
    while (idx < 9 && s[idx] === 0) {
      idx += 1;
    }
    if (idx === 9) {
      if (taatsu > best[mentsu]) {
        best[mentsu] = taatsu;
      }
      return;
    }

    // 1. Coba Triplet (Pong)
    if (s[idx] >= 3) {
      s[idx] -= 3;
      dfs(idx, mentsu + 1, taatsu);
      s[idx] += 3;
    }

    // 2. Coba Sequence (Chow)
    if (idx <= 6 && s[idx + 1] > 0 && s[idx + 2] > 0) {
      s[idx] -= 1;
      s[idx + 1] -= 1;
      s[idx + 2] -= 1;
      dfs(idx, mentsu + 1, taatsu);
      s[idx] += 1;
      s[idx + 1] += 1;
      s[idx + 2] += 1;
    }

    // 3. Coba Pair sebagai Taatsu (kecuali jika 2 ubin lain sudah dipakai sebagai head dari 4-of-a-kind)
    if (s[idx] >= 2 && !(idx === lockedQuadIdx && s[idx] === 2)) {
      s[idx] -= 2;
      dfs(idx, mentsu, taatsu + 1);
      s[idx] += 2;
    }

    // 4. Coba Ryanmen / Penchan (idx, idx+1)
    if (idx <= 7 && s[idx + 1] > 0) {
      s[idx] -= 1;
      s[idx + 1] -= 1;
      dfs(idx, mentsu, taatsu + 1);
      s[idx] += 1;
      s[idx + 1] += 1;
    }

    // 5. Coba Kanchan (idx, idx+2)
    if (idx <= 6 && s[idx + 2] > 0) {
      s[idx] -= 1;
      s[idx + 2] -= 1;
      dfs(idx, mentsu, taatsu + 1);
      s[idx] += 1;
      s[idx + 2] += 1;
    }

    // 6. Lewati 1 ubin di idx sebagai ubin terisolasi
    s[idx] -= 1;
    dfs(idx, mentsu, taatsu);
    s[idx] += 1;
  }

  dfs(0, 0, 0);
  return best;
}

function solveHonors(counts: number[], lockedQuadIdx: number): { mentsu: number; taatsu: number } {
  let mentsu = 0;
  let taatsu = 0;
  for (let i = 27; i < 34; i++) {
    const c = counts[i];
    if (c >= 3) {
      mentsu += 1;
    } else if (c === 2 && i !== lockedQuadIdx) {
      taatsu += 1;
    }
  }
  return { mentsu, taatsu };
}

function combineBestShanten(
  suitA: number[],
  suitB: number[],
  suitC: number[],
  honors: { mentsu: number; taatsu: number },
  setsNeeded: number,
  hasPair: number
): number {
  let minShanten = 8;
  for (let mA = 0; mA <= 4; mA++) {
    const tA = suitA[mA];
    if (tA < 0) continue;
    for (let mB = 0; mB <= 4 - mA; mB++) {
      const tB = suitB[mB];
      if (tB < 0) continue;
      for (let mC = 0; mC <= 4 - mA - mB; mC++) {
        const tC = suitC[mC];
        if (tC < 0) continue;

        const totalMentsu = Math.min(setsNeeded, mA + mB + mC + honors.mentsu);
        const totalTaatsu = tA + tB + tC + honors.taatsu;
        const usableTaatsu = Math.min(totalTaatsu, setsNeeded - totalMentsu);
        const shanten = 2 * setsNeeded - 2 * totalMentsu - usableTaatsu - hasPair;
        if (shanten < minShanten) {
          minShanten = shanten;
        }
      }
    }
  }
  return minShanten;
}

/**
 * Menghitung Shanten standar (jarak ubin menuju menang 4 set + 1 pasang).
 * -1 = Menang (Hu), 0 = Tenpai (tinggal 1 ubin), 1 = 1-shanten, dst.
 */
export function calculateShanten(counts: number[], openMeldCount: number): number {
  const setsNeeded = Math.max(0, 4 - openMeldCount);
  const baseMan = solveSuit(counts, 0, -1);
  const baseSou = solveSuit(counts, 9, -1);
  const basePin = solveSuit(counts, 18, -1);
  const baseHonors = solveHonors(counts, -1);

  // Kasus tanpa pasangan (hasPair = 0)
  let minShanten = combineBestShanten(
    baseMan,
    baseSou,
    basePin,
    baseHonors,
    setsNeeded,
    0
  );

  // Kasus dengan setiap kemungkinan pasangan sebagai head (hasPair = 1)
  for (let i = 0; i < 34; i++) {
    if (counts[i] < 2) continue;
    const wasQuad = counts[i] === 4;
    counts[i] -= 2;

    let shanten: number;
    if (i < 9) {
      const man = solveSuit(counts, 0, wasQuad ? i : -1);
      shanten = combineBestShanten(man, baseSou, basePin, baseHonors, setsNeeded, 1);
    } else if (i < 18) {
      const sou = solveSuit(counts, 9, wasQuad ? i - 9 : -1);
      shanten = combineBestShanten(baseMan, sou, basePin, baseHonors, setsNeeded, 1);
    } else if (i < 27) {
      const pin = solveSuit(counts, 18, wasQuad ? i - 18 : -1);
      shanten = combineBestShanten(baseMan, baseSou, pin, baseHonors, setsNeeded, 1);
    } else {
      const honors = solveHonors(counts, wasQuad ? i : -1);
      shanten = combineBestShanten(baseMan, baseSou, basePin, honors, setsNeeded, 1);
    }

    counts[i] += 2;

    if (shanten < minShanten) {
      minShanten = shanten;
      if (minShanten === -1) return -1;
    }
  }

  return minShanten;
}

export interface UkeireResult {
  shanten: number;
  ukeire: number;
  acceptedIndices: number[];
}

/**
 * Menghitung Ukeire (jumlah salinan ubin tersisa yang menurunkan shanten)
 * untuk tangan berisi (3 * setsNeeded + 1) ubin.
 */
export function calculateUkeire(
  handCounts: number[],
  openMeldCount: number,
  visibleCounts: number[]
): UkeireResult {
  const baseShanten = calculateShanten(handCounts, openMeldCount);
  let ukeire = 0;
  const acceptedIndices: number[] = [];

  for (let i = 0; i < 34; i++) {
    const remaining = 4 - (visibleCounts[i] ?? 0);
    if (remaining <= 0) continue;

    handCounts[i] += 1;
    const nextShanten = calculateShanten(handCounts, openMeldCount);
    handCounts[i] -= 1;

    if (nextShanten < baseShanten) {
      ukeire += remaining;
      acceptedIndices.push(i);
    }
  }

  return { shanten: baseShanten, ukeire, acceptedIndices };
}
