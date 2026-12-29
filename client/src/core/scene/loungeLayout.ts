import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  MAHJONG_GAME_ID,
} from '@3dgames/shared';
import type { TableSummary } from '@3dgames/shared';

export interface RoomCameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export const LOUNGE_HALF_W = 22;
export const LOUNGE_HALF_D = 17;
export const LOUNGE_HEIGHT = 8.8;

export const SOLO_HALF_W = 12;
export const SOLO_HALF_D = 12;
export const SOLO_HEIGHT = 7.6;

/** Margin 0.85 unit dari dinding agar kamera tidak menembus tembok namun selalu lebih luas dari walk bounds */
export const LOUNGE_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -LOUNGE_HALF_W + 0.85,
  maxX: LOUNGE_HALF_W - 0.85,
  minY: 0.75,
  maxY: LOUNGE_HEIGHT - 1.2,
  minZ: -LOUNGE_HALF_D + 0.85,
  maxZ: LOUNGE_HALF_D - 0.85,
};

export const SOLO_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -SOLO_HALF_W + 1.2,
  maxX: SOLO_HALF_W - 1.2,
  minY: 0.75,
  maxY: SOLO_HEIGHT - 1.2,
  minZ: -SOLO_HALF_D + 1.2,
  maxZ: SOLO_HALF_D - 1.2,
};

/** Walk bounds selalu >= 0.55 unit lebih dalam dari LOUNGE_CAMERA_BOUNDS agar kamera FPV 360° bebas di dekat tembok */
export const LOUNGE_WALK_BOUNDS = {
  minX: -LOUNGE_HALF_W + 1.4,
  maxX: LOUNGE_HALF_W - 1.4,
  minZ: -LOUNGE_HALF_D + 1.4,
  maxZ: LOUNGE_HALF_D - 1.4,
};

export interface LoungeZoneDef {
  gameId: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  center: [number, number];
  carpetSize: [number, number];
  carpetColor: string;
  borderColor: string;
  accentHex: string;
  bannerBg: string;
  teleport: { x: number; z: number; rotationY: number };
  tableSlots: [number, number, number][];
}

export const LOUNGE_ZONES: readonly LoungeZoneDef[] = [
  {
    gameId: MAHJONG_GAME_ID,
    title: 'ZONA MAHJONG',
    shortTitle: 'Mahjong',
    subtitle: '136 Ubin · 4 Pemain',
    center: [-11.5, -8.0],
    carpetSize: [13.2, 9.2],
    carpetColor: '#1B6E52',
    borderColor: '#D4AF37',
    accentHex: '#10B981',
    bannerBg: '#16533E',
    teleport: { x: -11.5, z: -2.4, rotationY: Math.PI },
    tableSlots: [
      [-15.0, 0, -8.0],
      [-8.0, 0, -8.0],
    ],
  },
  {
    gameId: BLACKJACK_GAME_ID,
    title: 'ZONA BLACKJACK',
    shortTitle: 'Blackjack',
    subtitle: 'Casino 6-Deck · 3:2',
    center: [11.5, -8.0],
    carpetSize: [13.2, 9.2],
    carpetColor: '#1D4E89',
    borderColor: '#D4AF37',
    accentHex: '#3B82F6',
    bannerBg: '#173E6E',
    teleport: { x: 11.5, z: -2.4, rotationY: Math.PI },
    tableSlots: [
      [8.0, 0, -8.0],
      [15.0, 0, -8.0],
    ],
  },
  {
    gameId: CAPSA_BANTING_GAME_ID,
    title: 'ZONA CAPSA BANTING',
    shortTitle: 'Capsa Banting',
    subtitle: 'Big Two · 13 Kartu',
    center: [-11.5, 8.0],
    carpetSize: [13.2, 9.2],
    carpetColor: '#8C3130',
    borderColor: '#D4AF37',
    accentHex: '#E11D48',
    bannerBg: '#6F2424',
    teleport: { x: -11.5, z: 2.4, rotationY: 0 },
    tableSlots: [
      [-15.0, 0, 8.0],
      [-8.0, 0, 8.0],
    ],
  },
  {
    gameId: CHESS_GAME_ID,
    title: 'ZONA CATUR',
    shortTitle: 'Catur',
    subtitle: 'FIDE Klasik · 1v1',
    center: [11.5, 8.0],
    carpetSize: [13.2, 9.2],
    carpetColor: '#C5A47E',
    borderColor: '#8B5A2B',
    accentHex: '#D97706',
    bannerBg: '#7A5028',
    teleport: { x: 11.5, z: 2.4, rotationY: 0 },
    tableSlots: [
      [8.0, 0, 8.0],
      [15.0, 0, 8.0],
    ],
  },
] as const;

export const GAME_LABELS_ID: Record<string, string> = {
  [MAHJONG_GAME_ID]: 'Mahjong',
  [BLACKJACK_GAME_ID]: 'Blackjack',
  [CAPSA_BANTING_GAME_ID]: 'Capsa Banting',
  [CHESS_GAME_ID]: 'Catur',
};

export interface TablePlacement {
  table: TableSummary;
  position: [number, number, number];
  collisionRadius: number;
}

/**
 * Menghitung posisi dunia 3D untuk setiap meja di Bright Luxury Casino Lounge.
 * Jika meja adalah Solo VS CPU, diletakkan di tengah ruangan VIP [0, 0, 0].
 */
export function computeLoungeTablePlacements(
  tables: TableSummary[],
  activeSoloTable: TableSummary | null
): TablePlacement[] {
  if (activeSoloTable?.isSoloTable) {
    return [
      {
        table: activeSoloTable,
        position: [0, 0, 0],
        collisionRadius: 2.55,
      },
    ];
  }

  const perGameCounter = new Map<string, number>();
  const placements: TablePlacement[] = [];

  for (const table of tables) {
    const idx = perGameCounter.get(table.gameId) ?? 0;
    perGameCounter.set(table.gameId, idx + 1);

    const zone = LOUNGE_ZONES.find((z) => z.gameId === table.gameId);
    let pos: [number, number, number];
    if (zone && zone.tableSlots[idx]) {
      pos = zone.tableSlots[idx];
    } else if (zone) {
      pos = [zone.center[0] + (idx - 0.5) * 6.5, 0, zone.center[1]];
    } else {
      pos = [0, 0, 0];
    }

    const collisionRadius =
      table.gameId === BLACKJACK_GAME_ID
        ? 2.6
        : table.gameId === CHESS_GAME_ID
        ? 2.3
        : 2.45;

    placements.push({ table, position: pos, collisionRadius });
  }

  return placements;
}

export const TABLE_INTERACT_RADIUS = 4.1;

export function findNearestTablePlacement(
  px: number,
  pz: number,
  placements: TablePlacement[],
  maxRadius = TABLE_INTERACT_RADIUS
): TablePlacement | null {
  let best: TablePlacement | null = null;
  let bestDist = maxRadius;

  for (const p of placements) {
    const dist = Math.hypot(px - p.position[0], pz - p.position[2]);
    if (dist <= bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}
