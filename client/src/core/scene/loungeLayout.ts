import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  getRoomForGame,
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

export const ROOM_DIMENSIONS: Record<RoomId, RoomDimensions> = {
  grand_atrium: {
    halfW: 14,
    halfD: 12,
    height: 8.4,
    spawn: { x: 0, z: 2.2, rotationY: Math.PI },
  },
  classic_board_lounge: {
    halfW: 15,
    halfD: 11.5,
    height: 7.8,
    spawn: { x: 0, z: 7.4, rotationY: Math.PI },
  },
  card_club_room: {
    halfW: 13,
    halfD: 10.5,
    height: 7.8,
    spawn: { x: 0, z: 6.4, rotationY: Math.PI },
  },
  board_games_room: {
    halfW: 18,
    halfD: 12.5,
    height: 8.0,
    spawn: { x: 0, z: 8.6, rotationY: Math.PI },
  },
  vip_casino_room: {
    halfW: 16,
    halfD: 12.5,
    height: 8.8,
    spawn: { x: 0, z: 7.8, rotationY: Math.PI },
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

export function getRoomCameraBounds(roomId: RoomId): RoomCameraBounds {
  const dim = ROOM_DIMENSIONS[roomId];
  return {
    minX: -dim.halfW + 0.85,
    maxX: dim.halfW - 0.85,
    minY: 0.75,
    maxY: dim.height - 1.2,
    minZ: -dim.halfD + 0.85,
    maxZ: dim.halfD - 0.85,
  };
}

export function getRoomWalkBounds(roomId: RoomId): RoomWalkBounds {
  const dim = ROOM_DIMENSIONS[roomId];
  return {
    minX: -dim.halfW + 1.35,
    maxX: dim.halfW - 1.35,
    minZ: -dim.halfD + 1.35,
    maxZ: dim.halfD - 1.35,
  };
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
  /** Posisi spawn pemain ketika melewati portal ini menuju targetRoomId */
  arrivalSpawn?: { x: number; z: number; rotationY: number };
}

export const ROOM_PORTALS: Record<RoomId, readonly RoomPortalDef[]> = {
  grand_atrium: [
    {
      id: 'portal-atrium-to-vip',
      fromRoomId: 'grand_atrium',
      targetRoomId: 'vip_casino_room',
      title: 'VIP CASINO ROOM',
      subtitle: 'Blackjack · Poker Area',
      badge: 'MEMAKAI CHIP',
      position: [0, 0, -11.6],
      rotationY: 0,
      glowColor: '#F59E0B',
      frameColor: '#D4AF37',
      isCasino: true,
      arrivalSpawn: { x: 0, z: 8.2, rotationY: Math.PI },
    },
    {
      id: 'portal-atrium-to-board',
      fromRoomId: 'grand_atrium',
      targetRoomId: 'classic_board_lounge',
      title: 'CLASSIC BOARD LOUNGE',
      subtitle: 'Catur & Mahjong',
      badge: 'GRATIS · NON-JUDI',
      position: [-13.6, 0, 0],
      rotationY: Math.PI / 2,
      glowColor: '#10B981',
      frameColor: '#8B5E3C',
      arrivalSpawn: { x: 0, z: 7.4, rotationY: Math.PI },
    },
    {
      id: 'portal-atrium-to-card',
      fromRoomId: 'grand_atrium',
      targetRoomId: 'card_club_room',
      title: 'CARD CLUB ROOM',
      subtitle: 'Capsa Banting',
      badge: 'GRATIS · NON-JUDI',
      position: [13.6, 0, 0],
      rotationY: -Math.PI / 2,
      glowColor: '#E11D48',
      frameColor: '#9E2A2B',
      arrivalSpawn: { x: 0, z: 6.4, rotationY: Math.PI },
    },
    {
      id: 'portal-atrium-to-board-games',
      fromRoomId: 'grand_atrium',
      targetRoomId: 'board_games_room',
      title: 'BOARD GAMES ROOM',
      subtitle: '3D Ludo · Ular Tangga · Othello',
      badge: 'GRATIS · NON-JUDI',
      position: [0, 0, 11.6],
      rotationY: Math.PI,
      glowColor: '#14B8A6',
      frameColor: '#0F766E',
      arrivalSpawn: { x: 0, z: 8.6, rotationY: Math.PI },
    },
  ],
  classic_board_lounge: [
    {
      id: 'portal-board-to-atrium',
      fromRoomId: 'classic_board_lounge',
      targetRoomId: 'grand_atrium',
      title: 'GRAND ATRIUM',
      subtitle: 'Lobi Utama & Counter Top Up',
      badge: 'KELUAR RUANGAN',
      position: [0, 0, 11.1],
      rotationY: Math.PI,
      glowColor: '#D4AF37',
      frameColor: '#C8A27A',
      arrivalSpawn: { x: -9.8, z: 0, rotationY: Math.PI / 2 },
    },
  ],
  card_club_room: [
    {
      id: 'portal-card-to-atrium',
      fromRoomId: 'card_club_room',
      targetRoomId: 'grand_atrium',
      title: 'GRAND ATRIUM',
      subtitle: 'Lobi Utama & Counter Top Up',
      badge: 'KELUAR RUANGAN',
      position: [0, 0, 10.1],
      rotationY: Math.PI,
      glowColor: '#D4AF37',
      frameColor: '#C8A27A',
      arrivalSpawn: { x: 9.8, z: 0, rotationY: -Math.PI / 2 },
    },
  ],
  board_games_room: [
    {
      id: 'portal-board-games-to-atrium',
      fromRoomId: 'board_games_room',
      targetRoomId: 'grand_atrium',
      title: 'GRAND ATRIUM',
      subtitle: 'Kembali ke Lobi Utama & Counter Top Up',
      badge: 'KELUAR RUANGAN',
      position: [0, 0, 12.1],
      rotationY: Math.PI,
      glowColor: '#D4AF37',
      frameColor: '#C8A27A',
      arrivalSpawn: { x: 0, z: 7.4, rotationY: Math.PI },
    },
  ],
  vip_casino_room: [
    {
      id: 'portal-vip-to-atrium',
      fromRoomId: 'vip_casino_room',
      targetRoomId: 'grand_atrium',
      title: 'GRAND ATRIUM',
      subtitle: 'Kembali ke Lobi & Counter Top Up',
      badge: 'KELUAR KASINO',
      position: [0, 0, 12.1],
      rotationY: Math.PI,
      glowColor: '#D4AF37',
      frameColor: '#D4AF37',
      arrivalSpawn: { x: 0, z: -6.2, rotationY: 0 },
    },
  ],
};

/** Posisi Counter Top Up (Cashier Desk) di Grand Atrium tepat sebelah pintu VIP Casino Room */
export const CASHIER_DESK_POS: [number, number, number] = [-5.4, 0, -9.3];
export const CASHIER_COLLISION_RADIUS = 1.75;
export const CASHIER_INTERACT_RADIUS = 3.6;

/** Area siap 2 Meja Poker di VIP Casino Room */
export const VIP_POKER_PREVIEW_POSITIONS: readonly [number, number, number][] = [
  [-8.0, 0, 4.2],
  [8.0, 0, 4.2],
];

/** Ruang kosong siap pakai untuk 2 Meja Ular Tangga & 2 Meja Othello di Board Games Room */
export const BOARD_GAMES_SNAKES_SLOTS: readonly [number, number, number][] = [
  [0, 0, -4.4],
  [0, 0, 2.2],
];

export const BOARD_GAMES_OTHELLO_SLOTS: readonly [number, number, number][] = [
  [10.4, 0, -4.4],
  [10.4, 0, 3.0],
];

/** Posisi 2 Security Bodyguard di pintu VIP Casino (Grand Atrium & VIP Casino Room) */
export const ATRIUM_GUARD_POSITIONS: readonly [number, number, number][] = [
  [-2.35, 0, -10.15],
  [2.35, 0, -10.15],
];

export const VIP_DOOR_GUARD_POSITIONS: readonly [number, number, number][] = [
  [-2.35, 0, 10.65],
  [2.35, 0, 10.65],
];

export const GAME_LABELS_ID: Record<string, string> = {
  [MAHJONG_GAME_ID]: 'Mahjong',
  [BLACKJACK_GAME_ID]: 'Blackjack',
  [POKER_GAME_ID]: "Texas Hold'em Poker",
  [CAPSA_BANTING_GAME_ID]: 'Capsa Banting',
  [CHESS_GAME_ID]: 'Catur',
  [LUDO_GAME_ID]: '3D Ludo',
  [SNAKES_LADDERS_GAME_ID]: '3D Ular Tangga',
  [OTHELLO_GAME_ID]: '3D Othello',
};

const ROOM_TABLE_SLOTS: Record<string, [number, number, number][]> = {
  [CHESS_GAME_ID]: [
    [-7.6, 0, -3.6],
    [-7.6, 0, 3.2],
  ],
  [MAHJONG_GAME_ID]: [
    [7.6, 0, -3.6],
    [7.6, 0, 3.2],
  ],
  [CAPSA_BANTING_GAME_ID]: [
    [-5.4, 0, -1.6],
    [5.4, 0, -1.6],
  ],
  [LUDO_GAME_ID]: [
    [-10.4, 0, -4.4],
    [-10.4, 0, 3.0],
  ],
  [SNAKES_LADDERS_GAME_ID]: [
    [0, 0, -4.4],
    [0, 0, 2.2],
  ],
  [OTHELLO_GAME_ID]: [
    [10.4, 0, -4.4],
    [10.4, 0, 3.0],
  ],
  [BLACKJACK_GAME_ID]: [
    [-6.6, 0, -4.4],
    [6.6, 0, -4.4],
  ],
  [POKER_GAME_ID]: [
    [-7.6, 0, 4.2],
    [7.6, 0, 4.2],
  ],
};

export interface TablePlacement {
  table: TableSummary;
  position: [number, number, number];
  collisionRadius: number;
}

/**
 * Menghitung posisi 3D seluruh meja yang berada di ruangan aktif saat ini.
 * Jika meja adalah Solo VS CPU, ditempatkan di pusat ruangan solo [0, 0, 0].
 */
export function computeRoomTablePlacements(
  tables: TableSummary[],
  roomId: RoomId,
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
    if (getRoomForGame(table.gameId) !== roomId) continue;

    const idx = perGameCounter.get(table.gameId) ?? 0;
    perGameCounter.set(table.gameId, idx + 1);

    const slots = ROOM_TABLE_SLOTS[table.gameId];
    const pos: [number, number, number] = slots?.[idx] ?? [(idx - 0.5) * 6.5, 0, -2];

    const collisionRadius =
      table.gameId === BLACKJACK_GAME_ID || table.gameId === POKER_GAME_ID
        ? 2.65
        : table.gameId === CHESS_GAME_ID || table.gameId === OTHELLO_GAME_ID
        ? 2.3
        : 2.45;

    placements.push({ table, position: pos, collisionRadius });
  }

  return placements;
}

export interface StaticObstacle {
  x: number;
  z: number;
  radius: number;
}

/** Koordinat dekorasi Bright Luxury Resort di Grand Atrium (juga dipakai NPC & collision) */
export const ATRIUM_MINI_BAR_POS: [number, number, number] = [7.2, 0, -9.2];
export const ATRIUM_SOFA_LOUNGES: readonly {
  id: string;
  position: [number, number, number];
  rotationY: number;
  seatWorldPos: [number, number, number];
  seatRotationY: number;
}[] = [
  {
    id: 'atrium-sofa-west',
    position: [-8.2, 0, 6.4],
    rotationY: -Math.PI * 0.22,
    seatWorldPos: [-8.38, 0.06, 6.62],
    seatRotationY: Math.PI - Math.PI * 0.22,
  },
  {
    id: 'atrium-sofa-east',
    position: [8.2, 0, 6.4],
    rotationY: Math.PI * 0.22,
    seatWorldPos: [8.38, 0.06, 6.62],
    seatRotationY: Math.PI + Math.PI * 0.22,
  },
];

export function getRoomStaticObstacles(roomId: RoomId): StaticObstacle[] {
  if (roomId === 'grand_atrium') {
    return [
      { x: CASHIER_DESK_POS[0], z: CASHIER_DESK_POS[2], radius: CASHIER_COLLISION_RADIUS },
      { x: ATRIUM_MINI_BAR_POS[0], z: ATRIUM_MINI_BAR_POS[2], radius: 2.05 },
      { x: -8.2, z: 6.1, radius: 2.15 }, // Set sofa lounge Barat
      { x: 8.2, z: 6.1, radius: 2.15 }, // Set sofa lounge Timur
      { x: 0, z: -2.2, radius: 0.75 }, // Tiang petunjuk arah tengah Atrium
    ];
  }
  if (roomId === 'board_games_room') {
    return [
      { x: -16.8, z: -10.2, radius: 1.35 },
      { x: 16.8, z: -10.2, radius: 1.35 },
      { x: -5.4, z: -11.4, radius: 1.35 },
      { x: 5.4, z: -11.4, radius: 1.35 },
    ];
  }
  if (roomId === 'vip_casino_room') {
    return [
      { x: 0, z: -10.5, radius: 1.5 }, // Mini cocktail lounge utara VIP Casino
    ];
  }
  return [];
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
  roomId: RoomId,
  placements: TablePlacement[]
): NearbyInteractable | null {
  let best: NearbyInteractable | null = null;
  let bestDist = Infinity;

  // 1. Cek Counter Top Up di Grand Atrium
  if (roomId === 'grand_atrium') {
    const dist = Math.hypot(px - CASHIER_DESK_POS[0], pz - CASHIER_DESK_POS[2]);
    if (dist <= CASHIER_INTERACT_RADIUS && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'cashier',
        label: 'Counter Top Up (Simulasi)',
        sublabel: 'Isi Chip Gratis · Hiburan',
      };
    }
  }

  // 2. Cek Meja Permainan di ruangan aktif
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

  // 3. Cek Portal Ruangan di ruangan aktif
  for (const portal of ROOM_PORTALS[roomId]) {
    const dist = Math.hypot(px - portal.position[0], pz - portal.position[2]);
    if (dist <= PORTAL_INTERACT_RADIUS && dist < bestDist) {
      bestDist = dist;
      best = {
        kind: 'portal',
        portalId: portal.id,
        targetRoomId: portal.targetRoomId,
        label: `Masuk ${portal.title}`,
        sublabel: portal.subtitle,
        isCasino: portal.isCasino,
        arrivalSpawn: portal.arrivalSpawn,
      };
    }
  }

  return best;
}
