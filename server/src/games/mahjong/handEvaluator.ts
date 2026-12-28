import { ClaimOption, Meld, ScoreBonus, SeatIndex, Tile, TileCode } from '@3dgames/shared';
import { ALL_TILE_CODES, getSuitedNeighborCode, isSuited, TILE_CODE_TO_INDEX } from './tileUtils';

function buildCounts(tiles: Tile[]): number[] {
  const counts = new Array<number>(34).fill(0);
  for (const t of tiles) {
    counts[TILE_CODE_TO_INDEX[t.code]] += 1;
  }
  return counts;
}

function canFormSets(counts: number[], setsRemaining: number): boolean {
  if (setsRemaining === 0) {
    return counts.every((c) => c === 0);
  }

  let first = -1;
  for (let i = 0; i < 34; i++) {
    if (counts[i] > 0) {
      first = i;
      break;
    }
  }
  if (first === -1) return false;

  // Coba bentuk Pong (3 ubin identik)
  if (counts[first] >= 3) {
    counts[first] -= 3;
    if (canFormSets(counts, setsRemaining - 1)) {
      counts[first] += 3;
      return true;
    }
    counts[first] += 3;
  }

  // Coba bentuk Chow (3 ubin berurutan pada suit angka: 0..8 Man, 9..17 Sou, 18..26 Pin)
  if (first < 27) {
    const posInSuit = first % 9;
    if (posInSuit <= 6 && counts[first + 1] > 0 && counts[first + 2] > 0) {
      counts[first] -= 1;
      counts[first + 1] -= 1;
      counts[first + 2] -= 1;
      if (canFormSets(counts, setsRemaining - 1)) {
        counts[first] += 1;
        counts[first + 1] += 1;
        counts[first + 2] += 1;
        return true;
      }
      counts[first] += 1;
      counts[first + 1] += 1;
      counts[first + 2] += 1;
    }
  }

  return false;
}

/**
 * Syarat menang standar kasual: 4 set (Pong/Kong/Chow) + 1 pasang.
 */
export function canFormWinningHand(concealedTiles: Tile[], openMeldCount: number): boolean {
  const setsNeeded = 4 - openMeldCount;
  if (setsNeeded < 0) return false;
  if (concealedTiles.length !== setsNeeded * 3 + 2) return false;

  const counts = buildCounts(concealedTiles);

  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      const ok = canFormSets(counts, setsNeeded);
      counts[i] += 2;
      if (ok) return true;
    }
  }
  return false;
}

export function getChowCombinations(hand: Tile[], discardTile: Tile): [string, string][] {
  if (!isSuited(discardTile.suit)) return [];

  const firstByCode = new Map<TileCode, Tile>();
  for (const t of hand) {
    if (!firstByCode.has(t.code)) {
      firstByCode.set(t.code, t);
    }
  }

  const patterns: [number, number][] = [
    [-2, -1],
    [-1, 1],
    [1, 2],
  ];
  const combos: [string, string][] = [];

  for (const [d1, d2] of patterns) {
    const c1 = getSuitedNeighborCode(discardTile.code, d1);
    const c2 = getSuitedNeighborCode(discardTile.code, d2);
    if (!c1 || !c2) continue;
    const t1 = firstByCode.get(c1);
    const t2 = firstByCode.get(c2);
    if (t1 && t2) {
      combos.push([t1.id, t2.id]);
    }
  }

  return combos;
}

export function getAvailableClaims(
  hand: Tile[],
  melds: Meld[],
  discardTile: Tile,
  isNextSeat: boolean,
  wallRemaining: number
): ClaimOption[] {
  const options: ClaimOption[] = [];

  // Hu (Menang dari buangan)
  if (canFormWinningHand([...hand, discardTile], melds.length)) {
    options.push({ type: 'hu' });
  }

  const matchingCount = hand.filter((t) => t.code === discardTile.code).length;

  // Kong (3 ubin sama di tangan + wall masih ada)
  if (matchingCount >= 3 && wallRemaining > 0) {
    options.push({ type: 'kong' });
  }

  // Pong (2 ubin sama di tangan)
  if (matchingCount >= 2) {
    options.push({ type: 'pong' });
  }

  // Chow (hanya pemain giliran berikutnya)
  if (isNextSeat) {
    const chowCombos = getChowCombinations(hand, discardTile);
    if (chowCombos.length > 0) {
      options.push({ type: 'chow', chowCombos });
    }
  }

  return options;
}

export function getConcealedKongCodes(hand: Tile[], wallRemaining: number): TileCode[] {
  if (wallRemaining <= 0) return [];
  const counts = buildCounts(hand);
  const result: TileCode[] = [];
  for (let i = 0; i < 34; i++) {
    if (counts[i] === 4) {
      result.push(ALL_TILE_CODES[i]);
    }
  }
  return result;
}

export function calculateRoundScore(params: {
  reason: 'hu_self' | 'hu_discard';
  winnerSeat: SeatIndex;
  loserSeat: SeatIndex | null;
  hand: Tile[];
  melds: Meld[];
}): { bonuses: ScoreBonus[]; scoreDeltas: Record<SeatIndex, number> } {
  const { reason, winnerSeat, loserSeat, hand, melds } = params;
  const bonuses: ScoreBonus[] = [];

  const allTiles: Tile[] = [...hand];
  for (const meld of melds) {
    allTiles.push(...meld.tiles);
  }

  // Bonus 1: Tangan Tertutup (Menzenchin)
  const hasOpenMeld = melds.some((m) => m.type !== 'concealed_kong');
  if (!hasOpenMeld) {
    bonuses.push({ label: 'Tangan Tertutup (Menzenchin)', points: 8 });
  }

  // Bonus 2: Satu Suit (Qingyise)
  const nonHonorSuits = new Set(allTiles.filter((t) => isSuited(t.suit)).map((t) => t.suit));
  const hasHonors = allTiles.some((t) => !isSuited(t.suit));
  if (nonHonorSuits.size === 1 && !hasHonors) {
    bonuses.push({ label: 'Satu Jenis (Full Flush)', points: 12 });
  }

  // Bonus 3: Semua Pong/Kong (Toitoi)
  const allOpenTriplets = melds.every((m) => m.type !== 'chow');
  if (allOpenTriplets && isAllTripletsOrQuads(hand)) {
    bonuses.push({ label: 'Semua Tris (Toitoi)', points: 10 });
  }

  // Bonus 4: Kong bonus
  const kongCount = melds.filter((m) => m.type === 'kong' || m.type === 'concealed_kong').length;
  if (kongCount > 0) {
    bonuses.push({ label: `Kong x${kongCount}`, points: kongCount * 4 });
  }

  const bonusTotal = bonuses.reduce((sum, b) => sum + b.points, 0);
  const scoreDeltas: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

  if (reason === 'hu_self') {
    const perOpponent = 10 + Math.ceil(bonusTotal / 3);
    for (const s of [0, 1, 2, 3] as SeatIndex[]) {
      if (s === winnerSeat) {
        scoreDeltas[s] = perOpponent * 3;
      } else {
        scoreDeltas[s] = -perOpponent;
      }
    }
  } else if (loserSeat !== null) {
    const total = 24 + bonusTotal;
    scoreDeltas[winnerSeat] = total;
    scoreDeltas[loserSeat] = -total;
  }

  return { bonuses, scoreDeltas };
}

function isAllTripletsOrQuads(concealedTiles: Tile[]): boolean {
  const counts = buildCounts(concealedTiles);
  let pairs = 0;
  for (const c of counts) {
    if (c === 0 || c === 3) continue;
    if (c === 2) {
      pairs += 1;
      continue;
    }
    return false;
  }
  return pairs === 1;
}
