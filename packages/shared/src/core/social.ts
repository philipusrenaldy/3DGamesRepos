import type { RoomId } from './rooms';

export interface ResortAnnouncement {
  id: string;
  gameId: string;
  tableId: string;
  tableName: string;
  roomId: RoomId;
  winnerName: string;
  isBot: boolean;
  headline: string;
  detail: string;
  accentColor: string;
  timestamp: number;
}

export interface ResortAnnouncementInput {
  gameId: string;
  winnerName: string;
  isBot: boolean;
  detail: string;
  accentColor?: string;
}

export interface VoiceOfferPayload {
  tableId: string;
  targetPlayerId: string;
  fromPlayerId?: string;
  sdp: unknown;
}

export interface VoiceAnswerPayload {
  tableId: string;
  targetPlayerId: string;
  fromPlayerId?: string;
  sdp: unknown;
}

export interface VoiceIceCandidatePayload {
  tableId: string;
  targetPlayerId: string;
  fromPlayerId?: string;
  candidate: unknown;
}

export interface VoiceSpeakingPayload {
  tableId: string;
  playerId?: string;
  isSpeaking: boolean;
}
