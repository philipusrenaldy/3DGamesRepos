import { ClaimOption, Meld, Tile } from '@3dgames/shared';
import { getSuitedNeighborCode, isSuited } from './tileUtils';

export function chooseBestDiscard(hand: Tile[]): string {
  if (hand.length === 0) {
    throw new Error('Hand kosong saat Bot memilih buangan.');
  }

  const countByCode = new Map<string, number>();
  for (const t of hand) {
    countByCode.set(t.code, (countByCode.get(t.code) ?? 0) + 1);
  }

  let worstTile = hand[0];
  let worstScore = Number.POSITIVE_INFINITY;

  for (const tile of hand) {
    let score = 0;
    const sameCount = countByCode.get(tile.code) ?? 1;

    // Nilai sinergi duplikat
    if (sameCount >= 3) score += 60;
    else if (sameCount === 2) score += 32;

    // Nilai sinergi urutan (suited tiles)
    if (isSuited(tile.suit)) {
      const m1 = getSuitedNeighborCode(tile.code, -1);
      const p1 = getSuitedNeighborCode(tile.code, 1);
      const m2 = getSuitedNeighborCode(tile.code, -2);
      const p2 = getSuitedNeighborCode(tile.code, 2);

      if (m1 && countByCode.has(m1)) score += 14;
      if (p1 && countByCode.has(p1)) score += 14;
      if (m2 && countByCode.has(m2)) score += 6;
      if (p2 && countByCode.has(p2)) score += 6;

      // Ubin tengah sedikit lebih bernilai daripada terminal 1/9
      if (typeof tile.value === 'number' && tile.value >= 3 && tile.value <= 7) {
        score += 3;
      }
    } else {
      // Honor terisolasi lebih mudah dibuang
      if (sameCount === 1) score -= 4;
    }

    // Sedikit variasi acak kecil agar perilaku bot terasa natural
    score += Math.random() * 1.5;

    if (score < worstScore) {
      worstScore = score;
      worstTile = tile;
    }
  }

  return worstTile.id;
}

export function chooseBestClaim(
  hand: Tile[],
  _melds: Meld[],
  options: ClaimOption[]
): { claimType: 'hu' | 'kong' | 'pong' | 'chow' | 'pass'; chowTileIds?: [string, string] } {
  const hu = options.find((o) => o.type === 'hu');
  if (hu) return { claimType: 'hu' };

  const kong = options.find((o) => o.type === 'kong');
  if (kong) return { claimType: 'kong' };

  const pong = options.find((o) => o.type === 'pong');
  if (pong) return { claimType: 'pong' };

  const chow = options.find((o) => o.type === 'chow');
  if (chow && chow.chowCombos && chow.chowCombos.length > 0) {
    // Hindari memecah pasangan jika memungkinkan
    const countByCode = new Map<string, number>();
    for (const t of hand) {
      countByCode.set(t.code, (countByCode.get(t.code) ?? 0) + 1);
    }
    const tileById = new Map(hand.map((t) => [t.id, t]));

    const cleanCombo = chow.chowCombos.find(([id1, id2]) => {
      const t1 = tileById.get(id1);
      const t2 = tileById.get(id2);
      if (!t1 || !t2) return false;
      return (countByCode.get(t1.code) ?? 0) === 1 && (countByCode.get(t2.code) ?? 0) === 1;
    });

    if (cleanCombo) {
      return { claimType: 'chow', chowTileIds: cleanCombo };
    }
    if (Math.random() < 0.45) {
      return { claimType: 'chow', chowTileIds: chow.chowCombos[0] };
    }
  }

  return { claimType: 'pass' };
}
