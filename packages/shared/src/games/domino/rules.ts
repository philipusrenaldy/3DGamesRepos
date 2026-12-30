import { SeatIndex } from '../../core/types';
import { DominoEnd, DominoLegalMove, DominoPip, DominoTile } from './types';

export const DOMINO_PIPS: readonly DominoPip[] = [0, 1, 2, 3, 4, 5, 6] as const;

/** Bangun set 28 batu domino standar (0-0 sampai 6-6) */
export function createDominoDeck(): DominoTile[] {
  const deck: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({
        id: `${a}-${b}`,
        a: a as DominoPip,
        b: b as DominoPip,
      });
    }
  }
  return deck;
}

export function getDominoPipSum(tile: DominoTile): number {
  return tile.a + tile.b;
}

export function getHandPipTotal(hand: readonly DominoTile[]): number {
  let total = 0;
  for (const tile of hand) {
    total += tile.a + tile.b;
  }
  return total;
}

export function isDominoDouble(tile: DominoTile): boolean {
  return tile.a === tile.b;
}

/** Urutkan batu di tangan agar mudah dibaca (balak & total pip rendah ke tinggi) */
export function sortDominoHand(hand: readonly DominoTile[]): DominoTile[] {
  return [...hand].sort((t1, t2) => {
    const sumDiff = t1.a + t1.b - (t2.a + t2.b);
    if (sumDiff !== 0) return sumDiff;
    if (t1.a !== t2.a) return t1.a - t2.a;
    return t1.b - t2.b;
  });
}

/** Cek apakah batu dapat dipasang pada ujung kiri/kanan rantai */
export function canPlayTileOnEnd(
  tile: DominoTile,
  end: DominoEnd,
  leftEnd: DominoPip | null,
  rightEnd: DominoPip | null
): boolean {
  if (leftEnd === null || rightEnd === null) {
    return true;
  }
  const target = end === 'left' ? leftEnd : rightEnd;
  return tile.a === target || tile.b === target;
}

/**
 * Tentukan orientasi pip (leftValue, rightValue) saat batu diletakkan di ujung kiri atau kanan.
 * - Ujung kiri: sisi kanan batu baru menempel ke leftEnd lama, sehingga rightValue === leftEnd.
 * - Ujung kanan: sisi kiri batu baru menempel ke rightEnd lama, sehingga leftValue === rightEnd.
 */
export function orientDominoForEnd(
  tile: DominoTile,
  end: DominoEnd,
  leftEnd: DominoPip | null,
  rightEnd: DominoPip | null
): { leftValue: DominoPip; rightValue: DominoPip } | null {
  if (leftEnd === null || rightEnd === null) {
    return { leftValue: tile.a, rightValue: tile.b };
  }
  if (end === 'left') {
    if (tile.b === leftEnd) return { leftValue: tile.a, rightValue: tile.b };
    if (tile.a === leftEnd) return { leftValue: tile.b, rightValue: tile.a };
    return null;
  }
  // end === 'right'
  if (tile.a === rightEnd) return { leftValue: tile.a, rightValue: tile.b };
  if (tile.b === rightEnd) return { leftValue: tile.b, rightValue: tile.a };
  return null;
}

/** Daftar seluruh langkah valid (kombinasi batu + ujung kiri/kanan) untuk tangan pemain */
export function getLegalDominoMoves(
  hand: readonly DominoTile[],
  leftEnd: DominoPip | null,
  rightEnd: DominoPip | null
): DominoLegalMove[] {
  const moves: DominoLegalMove[] = [];
  if (leftEnd === null || rightEnd === null) {
    for (const tile of hand) {
      moves.push({ tileId: tile.id, end: 'left' });
    }
    return moves;
  }

  for (const tile of hand) {
    if (tile.a === leftEnd || tile.b === leftEnd) {
      moves.push({ tileId: tile.id, end: 'left' });
    }
    if (tile.a === rightEnd || tile.b === rightEnd) {
      moves.push({ tileId: tile.id, end: 'right' });
    }
  }
  return moves;
}

/**
 * Tentukan pemain pembuka ronde pertama:
 * Prioritas 1: pemegang balak tertinggi (6-6, 5-5, 4-4, 3-3, 2-2, 1-1, 0-0).
 * Prioritas 2 (fallback bila 2–3 pemain dan semua balak kebetulan ada di boneyard):
 *   pemegang batu dengan total pip tertinggi (tie-breaker: nilai b tertinggi).
 */
export function findDominoOpeningSeat(
  hands: Map<SeatIndex, readonly DominoTile[]>,
  activeSeats: readonly SeatIndex[]
): { seatIndex: SeatIndex; tile: DominoTile | null } {
  // Cari balak tertinggi 6-6 .. 0-0
  for (let pip = 6; pip >= 0; pip--) {
    for (const seat of activeSeats) {
      const hand = hands.get(seat) ?? [];
      const found = hand.find((t) => t.a === pip && t.b === pip);
      if (found) {
        return { seatIndex: seat, tile: found };
      }
    }
  }

  // Fallback jika tidak ada balak sama sekali di tangan seluruh pemain
  let bestSeat: SeatIndex = activeSeats[0] ?? 0;
  let bestTile: DominoTile | null = null;
  let bestScore = -1;

  for (const seat of activeSeats) {
    const hand = hands.get(seat) ?? [];
    for (const tile of hand) {
      const score = (tile.a + tile.b) * 10 + tile.b;
      if (score > bestScore) {
        bestScore = score;
        bestSeat = seat;
        bestTile = tile;
      }
    }
  }

  return { seatIndex: bestSeat, tile: bestTile };
}
