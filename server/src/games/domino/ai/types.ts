import {
  CpuDifficulty,
  DominoLegalMove,
  DominoPip,
  DominoPlacedTile,
  DominoTile,
  SeatIndex,
} from '@3dgames/shared';

export interface DominoAiContext {
  seatIndex: SeatIndex;
  hand: readonly DominoTile[];
  legalMoves: readonly DominoLegalMove[];
  chain: readonly DominoPlacedTile[];
  leftEnd: DominoPip | null;
  rightEnd: DominoPip | null;
  boneyardCount: number;
  activeSeats: readonly SeatIndex[];
  opponentTileCounts: Record<SeatIndex, number>;
  opponentPassedNumbers: Record<SeatIndex, readonly DominoPip[]>;
  recommendedOpeningTileId: string | null;
  rng: () => number;
}

export interface DominoBotStrategy {
  readonly difficulty: CpuDifficulty;
  chooseMove(ctx: DominoAiContext): DominoLegalMove | null;
}
