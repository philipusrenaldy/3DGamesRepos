import { BLACKJACK_GAME_ID } from '../games/blackjack/constants';
import { CAPSA_BANTING_GAME_ID } from '../games/capsa-banting/constants';
import { CHESS_GAME_ID } from '../games/chess/constants';
import { COLOR_CARDS_GAME_ID } from '../games/color-cards/constants';
import { CONNECT_FOUR_GAME_ID } from '../games/connect-four/constants';
import { DOMINO_GAME_ID } from '../games/domino/constants';
import { LUDO_GAME_ID } from '../games/ludo/constants';
import { MAHJONG_GAME_ID } from '../games/mahjong/constants';
import { OTHELLO_GAME_ID } from '../games/othello/constants';
import { POKER_GAME_ID } from '../games/poker/constants';
import { SNAKES_LADDERS_GAME_ID } from '../games/snakes-ladders/constants';

export type RoomId =
  | 'grand_atrium'
  | 'classic_board_lounge'
  | 'card_club_room'
  | 'board_games_room'
  | 'vip_casino_room';

export const DEFAULT_ROOM_ID: RoomId = 'grand_atrium';

export interface ResortRoomMeta {
  id: RoomId;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  isCasino: boolean;
  badgeText: string;
  accentColor: string;
  games: readonly string[];
}

export const RESORT_ROOMS: readonly ResortRoomMeta[] = [
  {
    id: 'grand_atrium',
    name: 'Grand Atrium',
    shortName: 'Atrium',
    subtitle: 'Lobi Utama & Counter Top Up',
    description:
      'Pusat Grand Resort Hub terang elegan dengan akses ke 4 ruangan permainan serta Counter Top Up simulasi.',
    isCasino: false,
    badgeText: 'LOBI UTAMA',
    accentColor: '#D4AF37',
    games: [],
  },
  {
    id: 'classic_board_lounge',
    name: 'Classic Board Lounge',
    shortName: 'Board Lounge',
    subtitle: 'Catur, Mahjong & Domino Gaple · Gratis',
    description:
      'Ruangan kafe kayu hangat yang tenang berisi 2 Meja Catur, 2 Meja Mahjong, dan 2 Meja 3D Domino Gaple gratis (non-judi).',
    isCasino: false,
    badgeText: 'GRATIS · NON-JUDI',
    accentColor: '#1B6E52',
    games: [CHESS_GAME_ID, MAHJONG_GAME_ID, DOMINO_GAME_ID],
  },
  {
    id: 'card_club_room',
    name: 'Card Club Room',
    shortName: 'Card Club',
    subtitle: 'Capsa Banting & 3D Kartu Warna · Gratis',
    description:
      'Ruang santai klub kartu berisi 2 Meja Capsa Banting dan 2 Meja 3D Kartu Warna (gaya UNO) gratis (non-judi).',
    isCasino: false,
    badgeText: 'GRATIS · NON-JUDI',
    accentColor: '#9E2A2B',
    games: [CAPSA_BANTING_GAME_ID, COLOR_CARDS_GAME_ID],
  },
  {
    id: 'board_games_room',
    name: 'Board Games Room',
    shortName: 'Board Games',
    subtitle: '3D Ludo, Ular Tangga, Othello & Connect Four · Gratis',
    description:
      'Family Board Game Cafe cerah bergaya kayu hangat berisi Meja 3D Ludo, Ular Tangga, Othello, dan 3D Connect Four (Empat Berderet) gratis.',
    isCasino: false,
    badgeText: 'GRATIS · NON-JUDI',
    accentColor: '#0D9488',
    games: [LUDO_GAME_ID, SNAKES_LADDERS_GAME_ID, OTHELLO_GAME_ID, CONNECT_FOUR_GAME_ID],
  },
  {
    id: 'vip_casino_room',
    name: 'VIP Casino Room',
    shortName: 'VIP Casino',
    subtitle: "Blackjack & Texas Hold'em Poker · Memakai Chip",
    description:
      "Kasino mewah terang beraksen emas berisi 2 Meja Blackjack dan 2 Meja Texas Hold'em Poker 3D (chip simulasi hiburan).",
    isCasino: true,
    badgeText: 'MEMAKAI CHIP',
    accentColor: '#1D4E89',
    games: [BLACKJACK_GAME_ID, POKER_GAME_ID],
  },
] as const;

export const VALID_ROOM_IDS = new Set<RoomId>(RESORT_ROOMS.map((r) => r.id));

export function isValidRoomId(raw: unknown): raw is RoomId {
  return typeof raw === 'string' && VALID_ROOM_IDS.has(raw as RoomId);
}

export function getRoomMeta(roomId: RoomId): ResortRoomMeta {
  return RESORT_ROOMS.find((r) => r.id === roomId) ?? RESORT_ROOMS[0];
}

export function getRoomForGame(gameId: string): RoomId {
  if (gameId === CHESS_GAME_ID || gameId === MAHJONG_GAME_ID || gameId === DOMINO_GAME_ID) {
    return 'classic_board_lounge';
  }
  if (gameId === CAPSA_BANTING_GAME_ID || gameId === COLOR_CARDS_GAME_ID) {
    return 'card_club_room';
  }
  if (
    gameId === LUDO_GAME_ID ||
    gameId === SNAKES_LADDERS_GAME_ID ||
    gameId === OTHELLO_GAME_ID ||
    gameId === CONNECT_FOUR_GAME_ID
  ) {
    return 'board_games_room';
  }
  if (gameId === BLACKJACK_GAME_ID || gameId === POKER_GAME_ID) {
    return 'vip_casino_room';
  }
  return 'grand_atrium';
}
