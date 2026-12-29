import type {
  CpuDifficulty,
  LudoLegalMove,
  SeatIndex,
} from '@3dgames/shared';

export interface LudoAiPawnSnapshot {
  seatIndex: SeatIndex;
  pawnIndex: 0 | 1 | 2 | 3;
  progress: number;
  trackIndex: number | null;
}

export interface LudoBotContext {
  seatIndex: SeatIndex;
  diceValue: number;
  consecutiveSixes: number;
  activeSeats: SeatIndex[];
  legalMoves: LudoLegalMove[];
  /** Semua pion aktif dari seluruh kursi */
  allPawns: LudoAiPawnSnapshot[];
  rng: () => number;
}

export interface LudoBotStrategy {
  readonly difficulty: CpuDifficulty;
  chooseMove(ctx: LudoBotContext): LudoLegalMove;
}
