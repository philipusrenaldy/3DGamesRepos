import type { CpuDifficulty } from '../../core/bot';
import type { SeatIndex } from '../../core/types';

export type CardColor = 'red' | 'blue' | 'green' | 'yellow';

export type CardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface ColorCard {
  id: string;
  color: CardColor | 'wild';
  value: CardValue;
}

/** 1 = Searah jarum jam (0 -> 1 -> 2 -> 3), -1 = Berlawanan jarum jam (0 -> 3 -> 2 -> 1) */
export type TurnDirection = 1 | -1;

export type ColorCardsEffectType =
  | 'normal'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'draw2_stack'
  | 'wild'
  | 'wild4'
  | 'uno_called'
  | 'uno_caught'
  | 'reshuffle';

export type ColorCardsAction =
  | {
      type: 'play';
      cardId: string;
      chosenColor?: CardColor;
      callUno?: boolean;
    }
  | {
      type: 'draw';
    }
  | {
      type: 'pass_drawn';
    }
  | {
      type: 'call_uno';
    }
  | {
      type: 'catch_uno';
      targetSeat: SeatIndex;
    };

export interface ColorCardsUnoAlert {
  seatIndex: SeatIndex;
  nickname: string;
  /** Timestamp (ms) akhir jendela 3 detik untuk menekan "UNO!" */
  deadline: number;
  /** True jika pemain sudah aman menekan UNO! */
  called: boolean;
  /** True jika 3 detik lewat & belum menekan UNO! sehingga bisa ditangkap lawan */
  catchable: boolean;
}

export interface ColorCardsMoveRecord {
  moveSeq: number;
  seatIndex: SeatIndex;
  nickname: string;
  card: ColorCard;
  activeColor: CardColor;
  effect: ColorCardsEffectType;
  targetSeat?: SeatIndex;
  penaltyCards?: number;
  direction: TurnDirection;
  message: string;
}

export interface ColorCardsSeatView {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isActive: boolean;
  handCount: number;
  /** Privasi ketat: hanya terisi untuk viewerSeat sendiri atau saat round_end */
  hand: ColorCard[];
  score: number;
  wins: number;
  unoSafe: boolean;
  unoCatchable: boolean;
  lastActionText: string | null;
}

export interface ColorCardsStandingEntry {
  seatIndex: SeatIndex;
  nickname: string;
  isBot: boolean;
  remainingCards: number;
  remainingPoints: number;
  totalScore: number;
  wins: number;
  isWinner: boolean;
}

export interface ColorCardsRoundSummary {
  roundNumber: number;
  winnerSeat: SeatIndex;
  winnerName: string;
  pointsEarned: number;
  standings: ColorCardsStandingEntry[];
  message: string;
}

export interface ColorCardsClientState {
  gameId: 'color-cards';
  tableId: string;
  phase: 'waiting' | 'playing' | 'round_end';
  roundNumber: number;
  turnCount: number;
  activeSeats: SeatIndex[];
  direction: TurnDirection;
  currentTurn: SeatIndex;
  activeColor: CardColor;
  topDiscard: ColorCard | null;
  /** Hingga 8 kartu terakhir di Discard Pile untuk tumpukan 3D realistis */
  discardPreview: ColorCard[];
  discardCount: number;
  drawPileCount: number;
  /** Jika > 0, pemain berikutnya sedang terkena tumpukan +2 dan boleh stack +2 atau ambil semua */
  pendingDrawStack: number;
  /** ID kartu yang baru diambil viewerSeat dan sah dimainkan (boleh mainkan langsung atau Pass) */
  drawnPlayableCardId: string | null;
  /** ID kartu yang sah dimainkan oleh viewerSeat saat ini */
  playableCardIds: string[];
  canDraw: boolean;
  canPassDrawn: boolean;
  /** Daftar kursi yang sedang dalam jendela 3 detik UNO! atau sudah lupa & bisa ditangkap */
  unoAlerts: ColorCardsUnoAlert[];
  /** Nomor urut animasi Reverse agar panah 3D memicu efek putar dramatis */
  reverseSeq: number;
  /** Nomor urut animasi efek khusus (+2 / +4 / UNO / Tangkap) */
  effectSeq: number;
  lastEffect: ColorCardsEffectType | null;
  lastMove: ColorCardsMoveRecord | null;
  lastEventText: string | null;
  seats: Record<SeatIndex, ColorCardsSeatView>;
  viewerSeat: SeatIndex | null;
  roundSummary: ColorCardsRoundSummary | null;
  turnDeadline: number | null;
  turnDurationMs: number;
  isPaused: boolean;
  pausedRemainingMs: number | null;
  pauseReason?: string;
}
