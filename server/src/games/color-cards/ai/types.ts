import type {
  CardColor,
  ColorCard,
  ColorCardsAction,
  CpuDifficulty,
  SeatIndex,
  TurnDirection,
} from '@3dgames/shared';

export interface ColorCardsBotOpponentInfo {
  seatIndex: SeatIndex;
  handCount: number;
  /** Warna yang diperkirakan kosong (void) berdasarkan histori ambil kartu lawan */
  estimatedVoidColors: readonly CardColor[];
  unoSafe: boolean;
}

export interface ColorCardsBotContext {
  seatIndex: SeatIndex;
  difficulty: CpuDifficulty;
  hand: readonly ColorCard[];
  playableCards: readonly ColorCard[];
  topDiscard: ColorCard | null;
  activeColor: CardColor;
  direction: TurnDirection;
  activeSeats: readonly SeatIndex[];
  nextSeat: SeatIndex;
  prevSeat: SeatIndex;
  pendingDrawStack: number;
  drawnPlayableCardId: string | null;
  opponents: readonly ColorCardsBotOpponentInfo[];
  /** Semua kartu yang sudah terlihat di Discard Pile ronde ini (untuk card-counting Unbeatable) */
  seenDiscards: readonly ColorCard[];
  drawPileCount: number;
  rng: () => number;
}

export interface ColorCardsBotStrategy {
  readonly difficulty: CpuDifficulty;
  chooseAction(ctx: ColorCardsBotContext): ColorCardsAction;
  /** Apakah CPU ingat menekan "UNO!" saat kartunya tersisa 1 lembar */
  shouldRememberUno(rng: () => number): boolean;
  /** Peluang CPU menekan "Tangkap!" ketika lawan lupa menekan "UNO!" */
  shouldCatchForgotUno(rng: () => number): boolean;
}
