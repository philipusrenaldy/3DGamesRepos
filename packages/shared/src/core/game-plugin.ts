import { ResortAnnouncementInput } from './social';
import { GameCatalogItem, SeatIndex, SeatInfo } from './types';

export interface PlayerBankruptEvent {
  playerId: string;
  tableId: string;
  gameId: string;
  seatIndex: SeatIndex;
  nickname: string;
  balance: number;
}

export interface EngineCallbacks {
  onStateChange: () => void;
  onSystemMessage: (text: string) => void;
  /** Ambil saldo chip kasino terpusat untuk pemain manusia (dipakai Blackjack, Poker, dll.) */
  getPlayerChips?: (playerId: string) => number;
  /** Sinkronkan perubahan saldo chip kasino ke wallet terpusat pemain */
  setPlayerChips?: (playerId: string, chips: number) => void;
  /** Hook reusable ketika saldo pemain manusia jatuh ke $0 setelah ronde berakhir */
  onPlayerBankrupt?: (event: PlayerBankruptEvent) => void;
  /** Siarkan pengumuman kemenangan ke papan Live Big Win Ticker di Grand Atrium */
  onResortAnnouncement?: (event: ResortAnnouncementInput) => void;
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
  /** Sinkronkan saldo wallet terbaru (mis. setelah top-up) ke kursi pemain aktif */
  syncWalletBalance?(playerId: string, balance: number): void;
  /** Kembalikan taruhan pending (mis. sebelum deal) saat pemain manusia meninggalkan meja */
  refundPendingBet?(playerId: string): void;
  getScores(): Record<SeatIndex, number>;
  reset(): void;
  destroy(): void;
}

export interface GameDefinition {
  meta: GameCatalogItem;
  createEngine: (tableId: string, callbacks: EngineCallbacks) => BaseGameEngine;
}
