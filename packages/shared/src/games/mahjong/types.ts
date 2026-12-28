import { SeatIndex } from '../../core/types';

export type TileSuit = 'man' | 'sou' | 'pin' | 'wind' | 'dragon';
export type WindType = 'east' | 'south' | 'west' | 'north';
export type DragonType = 'red' | 'green' | 'white';

export type TileCode =
  | 'man-1'
  | 'man-2'
  | 'man-3'
  | 'man-4'
  | 'man-5'
  | 'man-6'
  | 'man-7'
  | 'man-8'
  | 'man-9'
  | 'sou-1'
  | 'sou-2'
  | 'sou-3'
  | 'sou-4'
  | 'sou-5'
  | 'sou-6'
  | 'sou-7'
  | 'sou-8'
  | 'sou-9'
  | 'pin-1'
  | 'pin-2'
  | 'pin-3'
  | 'pin-4'
  | 'pin-5'
  | 'pin-6'
  | 'pin-7'
  | 'pin-8'
  | 'pin-9'
  | 'wind-east'
  | 'wind-south'
  | 'wind-west'
  | 'wind-north'
  | 'dragon-red'
  | 'dragon-green'
  | 'dragon-white';

export interface Tile {
  id: string;
  code: TileCode;
  suit: TileSuit;
  value: number | WindType | DragonType;
}

export type MeldType = 'chow' | 'pong' | 'kong' | 'concealed_kong';

export interface Meld {
  type: MeldType;
  tiles: Tile[];
  fromSeat?: SeatIndex;
}

export interface ClaimOption {
  type: 'hu' | 'kong' | 'pong' | 'chow';
  chowCombos?: [string, string][];
}

export type MahjongAction =
  | { type: 'discard'; tileId: string }
  | {
      type: 'claim';
      claimType: 'hu' | 'kong' | 'pong' | 'chow' | 'pass';
      chowTileIds?: [string, string];
    }
  | { type: 'self_hu' }
  | { type: 'concealed_kong'; tileCode: TileCode };

export interface MahjongSeatView {
  seatIndex: SeatIndex;
  wind: WindType;
  /** Kosong untuk pemain lain selama phase === 'playing' (Anti-Cheat) */
  hand: Tile[];
  handCount: number;
  melds: Meld[];
  discards: Tile[];
  score: number;
  lastDrawnTileId: string | null;
}

export interface ScoreBonus {
  label: string;
  points: number;
}

export interface RoundResult {
  reason: 'hu_self' | 'hu_discard' | 'wall_draw';
  winnerSeat: SeatIndex | null;
  loserSeat: SeatIndex | null;
  winningTile: Tile | null;
  bonuses: ScoreBonus[];
  scoreDeltas: Record<SeatIndex, number>;
  totals: Record<SeatIndex, number>;
}

export interface MahjongClientState {
  phase: 'waiting' | 'playing' | 'round_end';
  subPhase: 'idle' | 'discard' | 'claim';
  roundNumber: number;
  dealerSeat: SeatIndex;
  currentTurn: SeatIndex;
  wallRemaining: number;
  lastDiscard: { tile: Tile; fromSeat: SeatIndex } | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused?: boolean;
  pauseReason?: string | null;
  pausedRemainingMs?: number | null;
  seats: MahjongSeatView[];
  canSelfHu: boolean;
  concealedKongCodes: TileCode[];
  availableClaims: ClaimOption[] | null;
  hasRespondedClaim: boolean;
  roundResult: RoundResult | null;
}
