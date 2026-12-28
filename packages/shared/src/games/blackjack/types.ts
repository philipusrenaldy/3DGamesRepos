import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';
import type { BLACKJACK_GAME_ID, CardRank, CardSuit } from './constants';

export interface PlayingCard {
  id: string;
  suit: CardSuit;
  rank: CardRank;
}

export interface HiddenPlayingCard {
  id: string;
  hidden: true;
}

export type VisiblePlayingCard = PlayingCard | HiddenPlayingCard;

export function isHiddenCard(card: VisiblePlayingCard): card is HiddenPlayingCard {
  return 'hidden' in card && card.hidden === true;
}

export type BlackjackSubPhase =
  | 'waiting'
  | 'betting'
  | 'player_turn'
  | 'dealer_turn'
  | 'round_end';

export type BlackjackHandOutcome =
  | 'pending'
  | 'blackjack'
  | 'win'
  | 'lose'
  | 'push'
  | 'bust';

export interface BlackjackHandView {
  handIndex: number;
  cards: PlayingCard[];
  bet: number;
  total: number;
  isSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
  isDoubled: boolean;
  isSplitHand: boolean;
  isStood: boolean;
  outcome: BlackjackHandOutcome;
  /** Total chip yang dikembalikan ke pemain (0 jika kalah, bet jika push, 2*bet menang, 2.5*bet blackjack) */
  payout: number;
  /** Keuntungan bersih ronde (payout - bet) */
  netProfit: number;
}

export interface BlackjackSeatView {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  chips: number;
  pendingBet: number;
  lastBet: number;
  betConfirmed: boolean;
  participating: boolean;
  hands: BlackjackHandView[];
  activeHandIndex: number;
  roundsWon: number;
  roundsPlayed: number;
  netSessionProfit: number;
  rebuyCount: number;
}

export interface BlackjackDealerView {
  cards: VisiblePlayingCard[];
  holeRevealed: boolean;
  visibleTotal: number;
  visibleIsSoft: boolean;
  isBust: boolean;
  isBlackjack: boolean;
}

export interface BlackjackAvailableActions {
  canHit: boolean;
  canStand: boolean;
  canDouble: boolean;
  canSplit: boolean;
}

export interface BlackjackClientState {
  gameId: typeof BLACKJACK_GAME_ID;
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  subPhase: BlackjackSubPhase;
  roundNumber: number;
  shoeRemaining: number;
  shoeTotal: number;
  cutCardRemaining: number;
  reshuffleNotice: boolean;
  /** Hi-Lo running count dari kartu yang sudah terbuka secara publik di shoe saat ini */
  runningCount: number;
  /** Hi-Lo true count = runningCount / decksRemaining */
  trueCount: number;
  dealer: BlackjackDealerView;
  seats: BlackjackSeatView[];
  activeTurnSeat: SeatIndex | null;
  activeHandIndex: number;
  availableActions: BlackjackAvailableActions;
  turnDeadlineAt: number | null;
  turnRemainingMs: number | null;
  isPaused: boolean;
  pauseReason?: string;
  lastEventText: string | null;
  viewerSeat: SeatIndex | null;
}

export type BlackjackAction =
  | { type: 'place_bet'; amount: number }
  | { type: 'clear_bet' }
  | { type: 'rebet' }
  | { type: 'confirm_bet' }
  | { type: 'hit' }
  | { type: 'stand' }
  | { type: 'double' }
  | { type: 'split' }
  | { type: 'rebuy' };
