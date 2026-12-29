import type { CpuDifficulty, SeatIndex } from '@3dgames/shared';

export interface SnakesAiContext {
  seatIndex: SeatIndex;
  fromSquare: number;
  diceValue: number;
  rerollCardsLeft: number;
  bonusRollsUsed: number;
  /** Posisi petak (0..100) dari seluruh lawan yang aktif di meja */
  opponentPositions: number[];
  rng: () => number;
}

export interface SnakesBotStrategy {
  readonly difficulty: CpuDifficulty;
  shouldUseReroll(ctx: SnakesAiContext): boolean;
}
