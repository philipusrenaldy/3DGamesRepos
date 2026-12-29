import type { AvatarConfig } from './avatar';
import type { CpuDifficulty } from './bot';
import type { RoomId } from './rooms';

export type SeatIndex = 0 | 1 | 2 | 3;

export type TableStatus = 'empty' | 'waiting' | 'playing' | 'round_end';

export type TableMode = 'multiplayer' | 'vs_cpu';

export interface PlayerIdentity {
  playerId: string;
  nickname: string;
  avatarConfig?: AvatarConfig;
  casinoChips: number;
}

export interface LobbyPlayerState {
  playerId: string;
  nickname: string;
  avatarConfig: AvatarConfig;
  roomId: RoomId;
  x: number;
  z: number;
  rotationY: number;
  isMoving: boolean;
  inTable: boolean;
}

export interface SeatInfo {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botTakeover: boolean;
  botDifficulty?: CpuDifficulty;
  connected: boolean;
  score: number;
}

export interface TableSummary {
  tableId: string;
  name: string;
  gameId: string;
  mode: TableMode;
  cpuDifficulty?: CpuDifficulty;
  isSoloTable?: boolean;
  status: TableStatus;
  seats: SeatInfo[];
  seatedCount: number;
  humanCount: number;
  botCount: number;
  maxSeats: number;
  spectatorCount: number;
}

export interface GameCatalogItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  status: 'active' | 'coming_soon';
  seatsPerTable: number;
  minPlayers: number;
  maxPlayers: number;
  badge: string;
  accentColor: string;
}

export interface SessionOverview {
  sessionId: string;
  tables: TableSummary[];
  totalPlayers: number;
  totalSeated: number;
  maxSeats: number;
  totalSpectators: number;
  catalog: GameCatalogItem[];
}

export interface ChatMessage {
  id: string;
  tableId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface TableJoinedPayload {
  tableId: string;
  gameId: string;
  seatIndex: SeatIndex | null;
  isSpectator: boolean;
  table: TableSummary;
  chatHistory: ChatMessage[];
  /** Snapshot state game terbaru agar client tidak kehilangan paket game:state awal sebelum ACK */
  gameState?: unknown;
}
