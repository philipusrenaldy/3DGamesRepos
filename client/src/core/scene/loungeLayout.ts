import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  COLOR_CARDS_GAME_ID,
  CONNECT_FOUR_GAME_ID,
  DOMINO_GAME_ID,
  LUDO_GAME_ID,
  MAHJONG_GAME_ID,
  OTHELLO_GAME_ID,
  POKER_GAME_ID,
  SNAKES_LADDERS_GAME_ID,
} from '@3dgames/shared';
import type { RoomId, TableSummary } from '@3dgames/shared';

export interface RoomCameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface RoomWalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomDimensions {
  halfW: number;
  halfD: number;
  height: number;
  spawn: { x: number; z: number; rotationY: number };
}

/** Unified Grand Open-Plan Luxury Hall dimensions (matching grand_hall.glb & hall_colliders.json) */
export const GRAND_HALL_HALF_W = 28.0;
export const GRAND_HALL_HALF_D = 20.0;
export const GRAND_HALL_HEIGHT = 12.6;

export const GRAND_HALL_WALK_BOUNDS: RoomWalkBounds = {
  minX: -GRAND_HALL_HALF_W + 1.4,
  maxX: GRAND_HALL_HALF_W - 1.4,
  minZ: -GRAND_HALL_HALF_D + 1.4,
  maxZ: GRAND_HALL_HALF_D - 1.4,
};

export const GRAND_HALL_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -GRAND_HALL_HALF_W + 1.0,
  maxX: GRAND_HALL_HALF_W - 1.0,
  minY: 0.75,
  maxY: GRAND_HALL_HEIGHT - 1.2,
  minZ: -GRAND_HALL_HALF_D + 1.0,
  maxZ: GRAND_HALL_HALF_D - 1.0,
};

/** Zone spawn points inside the single Grand Open-Plan Hall (used by Quick Zone Teleport) */
export const ROOM_DIMENSIONS: Record<RoomId, RoomDimensions> = {
  grand_atrium: {
    halfW: GRAND_HALL_HALF_W,
    halfD: GRAND_HALL_HALF_D,
    height: GRAND_HALL_HEIGHT,
    spawn: { x: 0, z: 5.5, rotationY: Math.PI },
  },
  classic_board_lounge: {
    halfW: GRAND_HALL_HALF_W,
    halfD: GRAND_HALL_HALF_D,
    height: GRAND_HALL_HEIGHT,
    spawn: { x: -12.6, z: 9.2, rotationY: -Math.PI / 2 },
  },
  board_games_room: {
    halfW: GRAND_HALL_HALF_W,
    halfD: GRAND_HALL_HALF_D,
    height: GRAND_HALL_HEIGHT,
    spawn: { x: -8.6, z: -10.0, rotationY: -Math.PI / 2 },
  },
  card_club_room: {
    halfW: GRAND_HALL_HALF_W,
    halfD: GRAND_HALL_HALF_D,
    height: GRAND_HALL_HEIGHT,
    spawn: { x: 10.6, z: 9.6, rotationY: Math.PI / 2 },
  },
  vip_casino_room: {
    halfW: GRAND_HALL_HALF_W,
    halfD: GRAND_HALL_HALF_D,
    height: GRAND_HALL_HEIGHT,
    spawn: { x: 10.8, z: -9.0, rotationY: Math.PI / 2 },
  },
};

export const SOLO_HALF_W = 12;
export const SOLO_HALF_D = 12;
export const SOLO_HEIGHT = 7.6;

export const SOLO_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -SOLO_HALF_W + 1.2,
  maxX: SOLO_HALF_W - 1.2,
  minY: 0.75,
  maxY: SOLO_HEIGHT - 1.2,
  minZ: -SOLO_HALF_D + 1.2,
  maxZ: SOLO_HALF_D - 1.2,
};

export function getRoomCameraBounds(_roomId: RoomId): RoomCameraBounds {
  return GRAND_HALL_CAMERA_BOUNDS;
}

export function getRoomWalkBounds(_roomId: RoomId): RoomWalkBounds {
  return GRAND_HALL_WALK_BOUNDS;
}

export interface RoomPortalDef {
  id: string;
  fromRoomId: RoomId;
  targetRoomId: RoomId;
  title: string;
  subtitle: string;
  badge: string;
  position: [number, number, number];
  rotationY: number;
  glowColor: string;
  frameColor: string;
  isCasino?: boolean;
  arrivalSpawn?: { x: number; z: number; rotationY: number };
}

/** Open-Plan Hall has ZERO closed-door portals (all wings directly walkable!) */
export const ROOM_PORTALS: Record<RoomId, readonly RoomPortalDef[]> = {
  grand_atrium: [],
  classic_board_lounge: [],
  card_club_room: [],
  board_games_room: [],
  vip_casino_room: [],
};

/** Central Atrium Cashier / Top-Up Desk (height = 0.90 m) */
export const CASHIER_DESK_POS: [number, number, number] = [0.0, 0.0, -10.6];
export const CASHIER_COLLISION_RADIUS = 1.95;
export const CASHIER_INTERACT_RADIUS = 3.9;

/** Main North Wall Live Big Win Screen position (flush inside grand_hall.glb North frame) */
export const LIVE_WIN_BOARD_POS: [number, number, number] = [0.0, 3.7, -19.3];

/** Open Velvet-Rope VIP Casino Gate & 2 Security Bodyguard positions */
export const VIP_GATE_X = 8.4;
export const VIP_GATE_Z_MIN = -11.4;
export const VIP_GATE_Z_MAX = -6.6;
export const VIP_WING_MAX_Z = 0.2;

export const ATRIUM_GUARD_POSITIONS: readonly [number, number, number][] = [
  [7.75, 0.0, -11.4],
  [7.75, 0.0, -6.6],
];

/** Potted plant positions across the Grand Hall (clear of marble columns & tables) */
export const GRAND_HALL_PLANT_POSITIONS: readonly [number, number, number][] = [
  [-5.6, 0, -10.6],
  [5.6, 0, -10.6],
  [-6.8, 0, 15.6],
  [6.8, 0, 15.6],
  [-23.2, 0, 17.6],
  [-23.2, 0, -17.6],
  [23.2, 0, 17.6],
  [23.2, 0, -17.6],
];

export const VIP_DOOR_GUARD_POSITIONS = ATRIUM_GUARD_POSITIONS;

export const VIP_POKER_PREVIEW_POSITIONS: readonly [number, number, number][] = [
  [14.2, 0.0, -5.6],
  [21.8, 0.0, -5.6],
];

export const BOARD_GAMES_SNAKES_SLOTS: readonly [number, number, number][] = [
  [-15.4, 0.0, -13.8],
  [-15.4, 0.0, -6.2],
];

export const BOARD_GAMES_OTHELLO_SLOTS: readonly [number, number, number][] = [
  [-8.8, 0.0, -13.8],
  [-8.8, 0.0, -6.2],
];

export const ATRIUM_MINI_BAR_POS: [number, number, number] = [0.0, 0.0, -10.6];

export const ATRIUM_SOFA_LOUNGES: readonly {
  id: string;
  position: [number, number, number];
  rotationY: number;
  seatWorldPos: [number, number, number];
  seatRotationY: number;
}[] = [
  {
    id: 'atrium-sofa-west',
    position: [-3.8, 0, 15.6],
    rotationY: Math.PI,
    seatWorldPos: [-3.8, 0.06, 15.4],
    seatRotationY: Math.PI,
  },
  {
    id: 'atrium-sofa-east',
    position: [3.8, 0, 15.6],
    rotationY: Math.PI,
    seatWorldPos: [3.8, 0.06, 15.4],
    seatRotationY: Math.PI,
  },
];

export const GAME_LABELS_ID: Record<string, string> = {
  [MAHJONG_GAME_ID]: 'Mahjong',
  [BLACKJACK_GAME_ID]: 'Blackjack',
  [POKER_GAME_ID]: "Texas Hold'em Poker",
  [CAPSA_BANTING_GAME_ID]: 'Capsa Banting',
  [COLOR_CARDS_GAME_ID]: '3D Kartu Warna',
  [CHESS_GAME_ID]: 'Catur',
  [LUDO_GAME_ID]: '3D Ludo',
  [SNAKES_LADDERS_GAME_ID]: '3D Ular Tangga',
  [OTHELLO_GAME_ID]: '3D Othello',
  [CONNECT_FOUR_GAME_ID]: '3D Connect Four',
  [DOMINO_GAME_ID]: '3D Domino Gaple',
};

/**
 * Exact 3D positions of all 22 game tables inside the unified Grand Open-Plan Hall
 * (aligned 1:1 with hall_colliders.json & grand_hall.glb):
 *  - Classic Lounge (Left-Front) : 2 Mahjong + 2 Chess + 2 Domino Gaple
 *  - Board Games (Left-Back)     : 2 Ludo + 2 Snakes & Ladders + 2 Othello + 2 Connect Four
 *  - Card Club (Right-Front)     : 2 Capsa Banting + 2 Color Cards (UNO-style)
 *  - VIP Casino Wing (Right-Back): 2 Blackjack + 2 Poker (open velvet-rope gate)
 */
const GRAND_HALL_TABLE_SLOTS: Record<string, [number, number, number][]> = {
  [MAHJONG_GAME_ID]: [
    [-22.2, 0, 5.0],
    [-22.2, 0, 13.4],
  ],
  [CHESS_GAME_ID]: [
    [-15.6, 0, 5.0],
    [-15.6, 0, 13.4],
  ],
  [DOMINO_GAME_ID]: [
    [-9.6, 0, 5.0],
    [-9.6, 0, 13.4],
  ],
  [LUDO_GAME_ID]: [
    [-22.4, 0, -13.8],
    [-22.4, 0, -6.2],
  ],
  [SNAKES_LADDERS_GAME_ID]: [
    [-15.4, 0, -13.8],
    [-15.4, 0, -6.2],
  ],
  [OTHELLO_GAME_ID]: [
    [-8.8, 0, -13.8],
    [-8.8, 0, -6.2],
  ],
  [CONNECT_FOUR_GAME_ID]: [
    [-12.1, 0, -10.0],
    [-18.9, 0, -10.0],
  ],
  [CAPSA_BANTING_GAME_ID]: [
    [13.8, 0, 5.2],
    [21.6, 0, 5.2],
  ],
  [COLOR_CARDS_GAME_ID]: [
    [13.8, 0, 13.4],
    [21.6, 0, 13.4],
  ],
  [BLACKJACK_GAME_ID]: [
    [14.2, 0, -13.6],
    [21.8, 0, -13.6],
  ],
  [POKER_GAME_ID]: [
    [14.2, 0, -5.6],
    [21.8, 0, -5.6],
  ],
};

export interface TablePlacement {
  table: TableSummary;
  position: [number, number, number];
  collisionRadius: number;
}

/**
 * Places ALL game tables simultaneously in the unified Grand Open-Plan Hall,
 * or 1 centered table when inside a Solo VS CPU room.
 */
export function computeRoomTablePlacements(
  tables: TableSummary[],
  _roomId: RoomId,
  activeSoloTable: TableSummary | null
): TablePlacement[] {
  if (activeSoloTable?.isSoloTable) {
    return [
      {
        table: activeSoloTable,
        position: [0, 0, 0],
        collisionRadius: 2.65,
      },
    ];
  }

  const perGameCounter = new Map<string, number>();
  const placements: TablePlacement[] = [];

  for (const table of tables) {
    const idx = perGameCounter.get(table.gameId) ?? 0;
    perGameCounter.set(table.gameId, idx + 1);

    const slots = GRAND_HALL_TABLE_SLOTS[table.gameId];
    const pos: [number, number, number] = slots?.[idx] ?? [(idx - 0.5) * 6.5, 0, 0];

    const collisionRadius =
      table.gameId === BLACKJACK_GAME_ID || table.gameId === POKER_GAME_ID
        ? 2.55
        : table.gameId === CHESS_GAME_ID ||
          table.gameId === OTHELLO_GAME_ID ||
          table.gameId === CONNECT_FOUR_GAME_ID
        ? 2.15
        : 2.4;

    placements.push({ table, position: pos, collisionRadius });
  }

  return placements;
}

export interface StaticObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const GRAND_HALL_CIRCLE_OBSTACLES: readonly StaticObstacle[] = [
  // 12 Marble Columns
  { x: -7.4, z: -1.6, radius: 0.65 },
  { x: 7.4, z: -1.6, radius: 0.65 },
  { x: -7.4, z: 2.2, radius: 0.65 },
  { x: 7.4, z: 2.2, radius: 0.65 },
  { x: -7.4, z: 15.8, radius: 0.65 },
  { x: 7.4, z: 15.8, radius: 0.65 },
  { x: -25.2, z: -17.2, radius: 0.65 },
  { x: 25.2, z: -17.2, radius: 0.65 },
  { x: -25.2, z: 17.2, radius: 0.65 },
  { x: 25.2, z: 17.2, radius: 0.65 },
  { x: -25.2, z: 0.0, radius: 0.65 },
  { x: 25.2, z: 0.0, radius: 0.65 },
  // Cashier Desk, Atrium Sofas & all 8 Potted Plants
  { x: CASHIER_DESK_POS[0], z: CASHIER_DESK_POS[2], radius: CASHIER_COLLISION_RADIUS },
  { x: -3.8, z: 15.6, radius: 1.4 },
  { x: 3.8, z: 15.6, radius: 1.4 },
  ...GRAND_HALL_PLANT_POSITIONS.map(([x, , z]) => ({ x, z, radius: 0.55 })),
];

/** Low wood wing divider & VIP velvet rope barriers (gate Z in [-11.4, -6.6] stays OPEN!) */
export const GRAND_HALL_BOX_OBSTACLES: readonly BoxObstacle[] = [
  { minX: -24.0, maxX: -9.2, minZ: -0.15, maxZ: 0.55 },
  { minX: 8.1, maxX: 8.7, minZ: -19.0, maxZ: -11.4 },
  { minX: 8.1, maxX: 8.7, minZ: -6.6, maxZ: 0.45 },
  { minX: 8.1, maxX: 27.2, minZ: -0.15, maxZ: 0.55 },
];

export function getRoomStaticObstacles(_roomId: RoomId): StaticObstacle[] {
  return [...GRAND_HALL_CIRCLE_OBSTACLES];
}

export function isInsideVipCasinoWing(x: number, z: number): boolean {
  return x >= 8.2 && z <= VIP_WING_MAX_Z;
}

/** Detect which open wing / zone the player is currently walking in */
export function detectZoneAtPosition(x: number, z: number): RoomId {
  if (x >= 8.2 && z <= 0.2) return 'vip_casino_room';
  if (x >= 8.2 && z > 0.2) return 'card_club_room';
  if (x <= -7.2 && z > 0.2) return 'classic_board_lounge';
  if (x <= -7.2 && z <= 0.2) return 'board_games_room';
  return 'grand_atrium';
}

export type NearbyInteractable =
  | {
      kind: 'table';
      tableId: string;
      label: string;
      sublabel: string;
    }
  | {
      kind: 'portal';
      portalId: string;
      targetRoomId: RoomId;
      label: string;
      sublabel: string;
      isCasino?: boolean;
      arrivalSpawn?: { x: number; z: number; rotationY: number };
    }
  | {
      kind: 'cashier';
      label: string;
      sublabel: string;
    };

export const TABLE_INTERACT_RADIUS = 4.1;
export const PORTAL_INTERACT_RADIUS = 3.5;

export function findNearestInteractable(
  px: number,
  pz: number,
  _roomId: RoomId,
  placements: TablePlacement[]
): NearbyInteractable | null {
  let best: NearbyInteractable | null = null;
  let bestDist = Infinity;

  // 1. Central Atrium Counter Top Up
  const cashierDist = Math.hypot(px - CASHIER_DESK_POS[0], pz - CASHIER_DESK_POS[2]);
  if (cashierDist <= CASHIER_INTERACT_RADIUS && cashierDist < bestDist) {
    bestDist = cashierDist;
    best = {
      kind: 'cashier',
      label: 'Counter Top Up (Simulasi)',
      sublabel: 'Isi Chip Gratis · Hiburan',
    };
  }

  // 2. Nearest Game Table across the entire Grand Open-Plan Hall
  for (const p of placements) {
    const dist = Math.hypot(px - p.position[0], pz - p.position[2]);
    if (dist <= TABLE_INTERACT_RADIUS && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'table',
        tableId: p.table.tableId,
        label: p.table.name,
        sublabel: `${GAME_LABELS_ID[p.table.gameId] ?? p.table.gameId} (${p.table.seatedCount}/${p.table.maxSeats})`,
      };
    }
  }

  return best;
}
