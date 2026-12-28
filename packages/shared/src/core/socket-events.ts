import { AvatarConfig } from './avatar';
import { CpuDifficulty } from './bot';
import { GameActionResult } from './game-plugin';
import {
  ChatMessage,
  LobbyPlayerState,
  PlayerIdentity,
  SeatIndex,
  SessionOverview,
  TableJoinedPayload,
  TableSummary,
} from './types';

export interface GameStatePayload {
  tableId: string;
  gameId: string;
  viewerSeat: SeatIndex | null;
  state: unknown;
}

export interface ClientToServerEvents {
  'player:register': (
    payload: { playerId: string; nickname: string; avatarConfig?: AvatarConfig },
    ack?: (res: {
      ok: boolean;
      player?: PlayerIdentity;
      overview?: SessionOverview;
      activeTable?: TableJoinedPayload | null;
      lobbyPlayers?: LobbyPlayerState[];
      error?: string;
    }) => void
  ) => void;
  'player:update_avatar': (
    payload: { nickname?: string; avatarConfig: AvatarConfig },
    ack?: (res: { ok: boolean; player?: PlayerIdentity; error?: string }) => void
  ) => void;
  'lobby:move': (payload: {
    x: number;
    z: number;
    rotationY: number;
    isMoving: boolean;
  }) => void;
  'lobby:leave': (ack?: (res: { ok: boolean }) => void) => void;
  'hall:join': (ack?: (overview: SessionOverview) => void) => void;
  'table:sit': (
    payload: { tableId: string; seatIndex?: SeatIndex },
    ack?: (res: { ok: boolean; joined?: TableJoinedPayload; error?: string }) => void
  ) => void;
  'table:quick_join': (
    payload: { gameId?: string },
    ack?: (res: { ok: boolean; joined?: TableJoinedPayload; error?: string }) => void
  ) => void;
  'table:start_solo': (
    payload: {
      gameId?: string;
      difficulty: CpuDifficulty;
      preferredSeat?: SeatIndex;
      cpuCount?: number;
    },
    ack?: (res: { ok: boolean; joined?: TableJoinedPayload; error?: string }) => void
  ) => void;
  'table:spectate': (
    payload: { tableId: string },
    ack?: (res: { ok: boolean; joined?: TableJoinedPayload; error?: string }) => void
  ) => void;
  'table:leave': (
    payload?: { tableId?: string },
    ack?: (res: { ok: boolean }) => void
  ) => void;
  'table:fill_bots': (
    payload: { tableId: string; difficulty?: CpuDifficulty },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'table:pause_timer': (
    payload: { tableId: string; paused: boolean; reason?: string },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'table:start_next_round': (
    payload: { tableId: string },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'table:chat': (
    payload: { tableId: string; text: string },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'game:action': (
    payload: { tableId: string; action: unknown },
    ack?: (res: GameActionResult) => void
  ) => void;
}

export interface ServerToClientEvents {
  'hall:overview': (overview: SessionOverview) => void;
  'table:update': (table: TableSummary) => void;
  'table:chat': (message: ChatMessage) => void;
  'game:state': (payload: GameStatePayload) => void;
  'lobby:players': (players: LobbyPlayerState[]) => void;
  'lobby:player_update': (player: LobbyPlayerState) => void;
  'lobby:player_leave': (payload: { playerId: string }) => void;
  'platform:error': (payload: { message: string }) => void;
}
