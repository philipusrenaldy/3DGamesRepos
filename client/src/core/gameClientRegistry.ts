import type React from 'react';
import type { ChatMessage, CpuDifficulty, SeatIndex, TableSummary } from '@3dgames/shared';
import type { CameraMode } from './usePlatformStore';

export interface ClientTable3DProps {
  table: TableSummary;
  position: [number, number, number];
  isActiveTable: boolean;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  isTouchDevice?: boolean;
  gameState: unknown | null;
  onSit: (tableId: string, seatIndex: SeatIndex) => void;
  onAction: (action: unknown) => void;
  selectedTileId: string | null;
  onSelectTile: (tileId: string | null) => void;
  onDragStateChange: (dragging: boolean) => void;
}

export interface ClientTableHUDProps {
  table: TableSummary;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  onToggleCameraMode: () => void;
  preferredCpuDifficulty: CpuDifficulty;
  onChangeCpuDifficulty: (difficulty: CpuDifficulty) => void;
  gameState: unknown | null;
  chatMessages: ChatMessage[];
  selectedTileId: string | null;
  onSelectTile: (tileId: string | null) => void;
  onAction: (action: unknown) => void;
  onFillBots: (tableId: string, difficulty?: CpuDifficulty) => void;
  onSetTimerPaused: (paused: boolean, reason?: string) => void;
  onStartNextRound: () => void;
  onLeaveTable: () => void;
  onBackToHub: () => void;
  onSendChat: (text: string) => void;
}

export interface ClientGamePlugin {
  gameId: string;
  Table3D: React.FC<ClientTable3DProps>;
  TableHUD: React.FC<ClientTableHUDProps>;
}

const registry = new Map<string, ClientGamePlugin>();

export function registerClientGame(plugin: ClientGamePlugin): void {
  registry.set(plugin.gameId, plugin);
}

export function getClientGame(gameId: string): ClientGamePlugin | undefined {
  return registry.get(gameId);
}
