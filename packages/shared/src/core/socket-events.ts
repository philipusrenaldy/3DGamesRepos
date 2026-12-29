import { AvatarConfig } from './avatar';
import { CpuDifficulty } from './bot';
import { CasinoTopupPackage } from './casino';
import { PlayerEmotePayload, QuickEmoteId } from './emotes';
import { GameActionResult } from './game-plugin';
import { RoomId } from './rooms';
import {
  ResortAnnouncement,
  VoiceAnswerPayload,
  VoiceIceCandidatePayload,
  VoiceOfferPayload,
  VoiceSpeakingPayload,
} from './social';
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

export interface BankruptKickPayload {
  playerId: string;
  tableId: string;
  gameId: string;
  seatIndex: SeatIndex;
  nickname: string;
  balance: number;
  message: string;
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
      announcements?: ResortAnnouncement[];
      roomId?: RoomId;
      error?: string;
    }) => void
  ) => void;
  'player:update_avatar': (
    payload: { nickname?: string; avatarConfig: AvatarConfig },
    ack?: (res: { ok: boolean; player?: PlayerIdentity; error?: string }) => void
  ) => void;
  'player:emote': (
    payload: { emoteId: QuickEmoteId; tableId?: string | null; roomId?: RoomId },
    ack?: (res: { ok: boolean; error?: string }) => void
  ) => void;
  'lobby:move': (payload: {
    x: number;
    z: number;
    rotationY: number;
    isMoving: boolean;
    roomId?: RoomId;
  }) => void;
  'lobby:change_room': (
    payload: { roomId: RoomId },
    ack?: (res: {
      ok: boolean;
      roomId?: RoomId;
      blockedBySecurity?: boolean;
      error?: string;
    }) => void
  ) => void;
  'lobby:leave': (ack?: (res: { ok: boolean }) => void) => void;
  'wallet:get': (ack?: (res: { ok: boolean; casinoChips: number }) => void) => void;
  'wallet:topup': (
    payload: { amount: CasinoTopupPackage; acknowledgedWarning: boolean },
    ack?: (res: { ok: boolean; casinoChips?: number; added?: number; error?: string }) => void
  ) => void;
  'hall:join': (ack?: (overview: SessionOverview) => void) => void;
  'table:sit': (
    payload: { tableId: string; seatIndex?: SeatIndex },
    ack?: (res: {
      ok: boolean;
      joined?: TableJoinedPayload;
      blockedBySecurity?: boolean;
      error?: string;
    }) => void
  ) => void;
  'table:quick_join': (
    payload: { gameId?: string },
    ack?: (res: {
      ok: boolean;
      joined?: TableJoinedPayload;
      blockedBySecurity?: boolean;
      error?: string;
    }) => void
  ) => void;
  'table:start_solo': (
    payload: {
      gameId?: string;
      difficulty: CpuDifficulty;
      preferredSeat?: SeatIndex;
      cpuCount?: number;
    },
    ack?: (res: {
      ok: boolean;
      joined?: TableJoinedPayload;
      blockedBySecurity?: boolean;
      error?: string;
    }) => void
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
  'voice:offer': (payload: VoiceOfferPayload) => void;
  'voice:answer': (payload: VoiceAnswerPayload) => void;
  'voice:ice-candidate': (payload: VoiceIceCandidatePayload) => void;
  'voice:speaking': (payload: VoiceSpeakingPayload) => void;
}

export interface ServerToClientEvents {
  'hall:overview': (overview: SessionOverview) => void;
  'table:update': (table: TableSummary) => void;
  'table:chat': (message: ChatMessage) => void;
  'player:emote': (emote: PlayerEmotePayload) => void;
  'resort:announcement': (announcement: ResortAnnouncement) => void;
  'resort:announcements': (announcements: ResortAnnouncement[]) => void;
  'voice:offer': (payload: VoiceOfferPayload & { fromPlayerId: string }) => void;
  'voice:answer': (payload: VoiceAnswerPayload & { fromPlayerId: string }) => void;
  'voice:ice-candidate': (payload: VoiceIceCandidatePayload & { fromPlayerId: string }) => void;
  'voice:speaking': (payload: { tableId: string; playerId: string; isSpeaking: boolean }) => void;
  'game:state': (payload: GameStatePayload) => void;
  'lobby:players': (players: LobbyPlayerState[]) => void;
  'lobby:player_update': (player: LobbyPlayerState) => void;
  'lobby:player_leave': (payload: { playerId: string }) => void;
  'wallet:update': (payload: { casinoChips: number; reason?: string }) => void;
  'casino:bankrupt_kick': (payload: BankruptKickPayload) => void;
  'platform:error': (payload: { message: string }) => void;
}
