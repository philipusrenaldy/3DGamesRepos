import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type { PlayingCard, VisiblePlayingCard } from '../blackjack/types';
import type { POKER_GAME_ID, PokerHandCategory } from './constants';

export type PokerStreet =
  | 'waiting'
  | 'preflop'
  | 'flop'
  | 'turn'
  | 'river'
  | 'showdown'
  | 'round_end';

export type PokerSeatActionTag =
  | 'none'
  | 'sb'
  | 'bb'
  | 'fold'
  | 'check'
  | 'call'
  | 'raise'
  | 'all_in';

export interface PokerHandEvaluation {
  category: PokerHandCategory;
  categoryRank: number;
  /** Skor numerik tunggal yang monotonik untuk pembandingan tangan secara presisi */
  score: number;
  tiebreakers: number[];
  bestFiveIds: string[];
  label: string;
  description: string;
}

export interface PokerPotSegment {
  potIndex: number;
  amount: number;
  eligibleSeats: SeatIndex[];
  isSidePot: boolean;
}

export interface PokerPotPayout {
  potIndex: number;
  amount: number;
  winners: SeatIndex[];
  share: number;
  oddChipSeat: SeatIndex | null;
  handLabel: string;
}

export interface PokerSeatView {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  chips: number;
  /** Sedang ikut ronde aktif (mendapat hole cards) */
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  /** Total taruhan kursi ini pada street berjalan */
  currentStreetBet: number;
  /** Total kontribusi kursi ini ke pot sepanjang ronde */
  totalRoundBet: number;
  /** Hole cards: selalu disembunyikan (HiddenPlayingCard) untuk lawan sampai showdown */
  cards: VisiblePlayingCard[];
  lastAction: PokerSeatActionTag;
  lastActionAmount: number;
  handEvaluation: PokerHandEvaluation | null;
  roundPayout: number;
  roundNetProfit: number;
  isWinner: boolean;
  roundsWon: number;
  roundsPlayed: number;
  netSessionProfit: number;
}

export interface PokerAvailableActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canRaise: boolean;
  /** Total taruhan street minimum untuk Raise legal (atau all-in total bila stack < minRaise) */
  minRaiseTo: number;
  /** Total taruhan street maksimum (= currentStreetBet + chips) */
  maxRaiseTo: number;
  canAllIn: boolean;
  allInAmount: number;
}

export interface PokerClientState {
  gameId: typeof POKER_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  street: PokerStreet;
  roundNumber: number;
  smallBlind: number;
  bigBlind: number;
  dealerSeat: SeatIndex | null;
  smallBlindSeat: SeatIndex | null;
  bigBlindSeat: SeatIndex | null;
  communityCards: PlayingCard[];
  potTotal: number;
  pots: PokerPotSegment[];
  payouts: PokerPotPayout[];
  currentBet: number;
  minRaiseIncrement: number;
  activeTurnSeat: SeatIndex | null;
  seats: PokerSeatView[];
  availableActions: PokerAvailableActions;
  turnDeadlineAt: number | null;
  turnRemainingMs: number | null;
  isPaused: boolean;
  pauseReason?: string;
  lastEventText: string | null;
  viewerSeat: SeatIndex | null;
}

export type PokerAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; amount: number }
  | { type: 'all_in' };
