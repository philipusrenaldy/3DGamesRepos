import { GameCatalogItem, SeatIndex, SeatInfo } from './types';

export interface EngineCallbacks {
  onStateChange: () => void;
  onSystemMessage: (text: string) => void;
}

export interface GameActionResult {
  ok: boolean;
  error?: string;
}

export interface BaseGameEngine<TAction = unknown, TClientView = unknown> {
  readonly gameId: string;
  getPhase(): 'waiting' | 'playing' | 'round_end';
  syncSeats(seats: SeatInfo[]): void;
  canStart(): boolean;
  startGame(): void;
  startNextRound(): void;
  handleAction(seatIndex: SeatIndex, action: TAction): GameActionResult;
  getClientStateForViewer(viewerSeat: SeatIndex | null): TClientView;
  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void;
  setTimerPaused?(paused: boolean, reason?: string): void;
  getScores(): Record<SeatIndex, number>;
  reset(): void;
  destroy(): void;
}

export interface GameDefinition {
  meta: GameCatalogItem;
  createEngine: (tableId: string, callbacks: EngineCallbacks) => BaseGameEngine;
}
