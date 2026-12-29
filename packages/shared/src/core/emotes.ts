import type { RoomId } from './rooms';
import type { SeatIndex } from './types';

export type AvatarReactionType = 'wave' | 'celebrate' | 'shake' | 'interact';

export type QuickEmoteId =
  | 'laugh'
  | 'shock'
  | 'clap'
  | 'think'
  | 'fire'
  | 'angry'
  | 'gaskeun'
  | 'waduh'
  | 'santai'
  | 'gg';

export interface QuickEmoteDef {
  id: QuickEmoteId;
  kind: 'icon' | 'text';
  icon?: string;
  label: string;
  bubbleText: string;
  reaction: AvatarReactionType;
  shortcut: string;
}

export const QUICK_EMOTES: readonly QuickEmoteDef[] = [
  {
    id: 'laugh',
    kind: 'icon',
    icon: '😂',
    label: '😂',
    bubbleText: '😂',
    reaction: 'celebrate',
    shortcut: '1',
  },
  {
    id: 'shock',
    kind: 'icon',
    icon: '😱',
    label: '😱',
    bubbleText: '😱',
    reaction: 'shake',
    shortcut: '2',
  },
  {
    id: 'clap',
    kind: 'icon',
    icon: '👏',
    label: '👏',
    bubbleText: '👏',
    reaction: 'celebrate',
    shortcut: '3',
  },
  {
    id: 'think',
    kind: 'icon',
    icon: '🤔',
    label: '🤔',
    bubbleText: '🤔',
    reaction: 'interact',
    shortcut: '4',
  },
  {
    id: 'fire',
    kind: 'icon',
    icon: '🔥',
    label: '🔥',
    bubbleText: '🔥',
    reaction: 'celebrate',
    shortcut: '5',
  },
  {
    id: 'angry',
    kind: 'icon',
    icon: '😤',
    label: '😤',
    bubbleText: '😤',
    reaction: 'shake',
    shortcut: '6',
  },
  {
    id: 'gaskeun',
    kind: 'text',
    label: 'Gaskeun!',
    bubbleText: 'Gaskeun! 🔥',
    reaction: 'celebrate',
    shortcut: '7',
  },
  {
    id: 'waduh',
    kind: 'text',
    label: 'Waduh!',
    bubbleText: 'Waduh! 😱',
    reaction: 'shake',
    shortcut: '8',
  },
  {
    id: 'santai',
    kind: 'text',
    label: 'Santai bos',
    bubbleText: 'Santai bos 😎',
    reaction: 'wave',
    shortcut: '9',
  },
  {
    id: 'gg',
    kind: 'text',
    label: 'GG!',
    bubbleText: 'GG! 👏',
    reaction: 'celebrate',
    shortcut: '0',
  },
] as const;

export const QUICK_EMOTE_MAP: Record<QuickEmoteId, QuickEmoteDef> = QUICK_EMOTES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<QuickEmoteId, QuickEmoteDef>
);

export function isValidQuickEmoteId(raw: unknown): raw is QuickEmoteId {
  return typeof raw === 'string' && raw in QUICK_EMOTE_MAP;
}

export interface PlayerEmotePayload {
  id: string;
  playerId: string;
  nickname: string;
  emoteId: QuickEmoteId;
  bubbleText: string;
  kind: 'icon' | 'text';
  reaction: AvatarReactionType;
  tableId: string | null;
  roomId: RoomId;
  seatIndex: SeatIndex | null;
  timestamp: number;
}
