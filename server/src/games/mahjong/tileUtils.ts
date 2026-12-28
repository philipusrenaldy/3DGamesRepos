import { DragonType, Tile, TileCode, TileSuit, WindType } from '@3dgames/shared';

export const ALL_TILE_CODES: readonly TileCode[] = [
  'man-1', 'man-2', 'man-3', 'man-4', 'man-5', 'man-6', 'man-7', 'man-8', 'man-9',
  'sou-1', 'sou-2', 'sou-3', 'sou-4', 'sou-5', 'sou-6', 'sou-7', 'sou-8', 'sou-9',
  'pin-1', 'pin-2', 'pin-3', 'pin-4', 'pin-5', 'pin-6', 'pin-7', 'pin-8', 'pin-9',
  'wind-east', 'wind-south', 'wind-west', 'wind-north',
  'dragon-red', 'dragon-green', 'dragon-white',
];

export const TILE_CODE_TO_INDEX: Record<TileCode, number> = ALL_TILE_CODES.reduce(
  (acc, code, idx) => {
    acc[code] = idx;
    return acc;
  },
  {} as Record<TileCode, number>
);

export function parseTileCode(code: TileCode): {
  suit: TileSuit;
  value: number | WindType | DragonType;
} {
  const [suit, rawValue] = code.split('-') as [TileSuit, string];
  if (suit === 'man' || suit === 'sou' || suit === 'pin') {
    return { suit, value: Number.parseInt(rawValue, 10) };
  }
  return { suit, value: rawValue as WindType | DragonType };
}

export function createFullDeck(): Tile[] {
  const tiles: Tile[] = [];
  for (const code of ALL_TILE_CODES) {
    const { suit, value } = parseTileCode(code);
    for (let copy = 0; copy < 4; copy++) {
      tiles.push({
        id: `${code}-${copy}`,
        code,
        suit,
        value,
      });
    }
  }
  return tiles;
}

export function shuffleTiles(tiles: Tile[]): Tile[] {
  const arr = [...tiles];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => {
    const diff = TILE_CODE_TO_INDEX[a.code] - TILE_CODE_TO_INDEX[b.code];
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function isSuited(suit: TileSuit): boolean {
  return suit === 'man' || suit === 'sou' || suit === 'pin';
}

export function getSuitedNeighborCode(code: TileCode, delta: number): TileCode | null {
  const { suit, value } = parseTileCode(code);
  if (!isSuited(suit) || typeof value !== 'number') return null;
  const nextVal = value + delta;
  if (nextVal < 1 || nextVal > 9) return null;
  return `${suit}-${nextVal}` as TileCode;
}
