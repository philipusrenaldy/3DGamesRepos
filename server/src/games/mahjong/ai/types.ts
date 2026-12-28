import type {
  ClaimOption,
  Meld,
  SeatIndex,
  Tile,
  TileCode,
} from '@3dgames/shared';

export interface MahjongBotDecisionContext {
  phase: 'discard' | 'claim';
  seatIndex: SeatIndex;
  hand: Tile[];
  melds: Meld[];
  allDiscards: Record<SeatIndex, Tile[]>;
  allMelds: Record<SeatIndex, Meld[]>;
  wallRemaining: number;
  lastDiscard: { tile: Tile; fromSeat: SeatIndex } | null;
  canSelfHu: boolean;
  concealedKongCodes: TileCode[];
  availableClaims: ClaimOption[] | null;
}
