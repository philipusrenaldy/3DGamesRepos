import {
  BaseGameEngine,
  CARD_SUIT_SYMBOLS,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  PlayingCard,
  POKER_BIG_BLIND,
  POKER_DEFAULT_BOT_CHIPS,
  POKER_GAME_ID,
  POKER_SMALL_BLIND,
  POKER_TURN_TIME_MS,
  PokerAction,
  PokerAvailableActions,
  PokerClientState,
  PokerHandEvaluation,
  PokerPotPayout,
  PokerPotSegment,
  PokerSeatActionTag,
  PokerSeatView,
  PokerStreet,
  SeatIndex,
  SeatInfo,
  VisiblePlayingCard,
} from '@3dgames/shared';
import {
  getPokerBotStrategy,
  OpponentReadStats,
  TablePositionClass,
} from './ai';
import { IPokerDeck, StandardPokerDeck } from './deck';
import { evaluatePokerHand } from './handEvaluator';
import { calculateSidePots, PotContributor, settleShowdownPots } from './pots';

interface InternalPokerSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  chips: number;
  inHand: boolean;
  folded: boolean;
  allIn: boolean;
  currentStreetBet: number;
  totalRoundBet: number;
  cards: PlayingCard[];
  lastAction: PokerSeatActionTag;
  lastActionAmount: number;
  roundPayout: number;
  roundNetProfit: number;
  isWinner: boolean;
  roundsWon: number;
  roundsPlayed: number;
  netSessionProfit: number;
  // Statistik perilaku untuk dibaca AI Unbeatable
  vpipCount: number;
  vpipRecordedThisHand: boolean;
  aggressiveActions: number;
  totalVoluntaryActions: number;
}

export interface PokerEngineOptions {
  /** Mode instan (tanpa setTimeout delay) untuk pengujian otomatis & simulasi AI */
  instantMode?: boolean;
  /** Override deck deterministik untuk pengujian */
  deck?: IPokerDeck;
  /** Override chip awal bot (default $40) */
  initialBotChips?: number;
  /** Auto-rebuy untuk bot yang bangkrut antar ronde (default true; bisa dimatikan saat simulasi) */
  autoRebuyBots?: boolean;
  /** RNG opsional untuk AI */
  rng?: () => number;
}

const ALL_SEATS: readonly SeatIndex[] = [0, 1, 2, 3] as const;

function formatCardShort(card: PlayingCard): string {
  return `${card.rank}${CARD_SUIT_SYMBOLS[card.suit]}`;
}

export class PokerEngine implements BaseGameEngine<PokerAction, PokerClientState> {
  readonly gameId = POKER_GAME_ID;

  private tableId: string;
  private callbacks: EngineCallbacks;
  private instantMode: boolean;
  private initialBotChips: number;
  private autoRebuyBots: boolean;
  private rng: () => number;

  private deck: IPokerDeck;
  private street: PokerStreet = 'waiting';
  private roundNumber = 0;

  private seats: InternalPokerSeat[];
  private communityCards: PlayingCard[] = [];

  private dealerSeat: SeatIndex | null = null;
  private smallBlindSeat: SeatIndex | null = null;
  private bigBlindSeat: SeatIndex | null = null;

  private currentBet = 0;
  private minRaiseIncrement = POKER_BIG_BLIND;
  private activeTurnSeat: SeatIndex | null = null;
  private actedThisStreet = new Set<SeatIndex>();
  private closedRaiseSeats = new Set<SeatIndex>();
  private raisesThisStreet = 0;
  private deadPotChips = 0;
  private deadPotContributors: Array<{ seatIndex: SeatIndex; totalRoundBet: number }> = [];
  private bankruptTriggeredIds = new Set<string>();

  private showdownRevealed = false;
  private settledPots: PokerPotSegment[] = [];
  private settledPayouts: PokerPotPayout[] = [];
  private showdownEvaluations = new Map<SeatIndex, PokerHandEvaluation>();

  private lastEventText: string | null = null;

  private turnTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private runoutTimer: NodeJS.Timeout | null = null;

  private turnDeadlineAt: number | null = null;
  private pausedRemainingMs: number | null = null;
  private isPaused = false;
  private pauseReason?: string;

  constructor(
    tableId: string,
    callbacks: EngineCallbacks,
    options?: PokerEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.initialBotChips = options?.initialBotChips ?? POKER_DEFAULT_BOT_CHIPS;
    this.autoRebuyBots = options?.autoRebuyBots ?? true;
    this.rng = options?.rng ?? Math.random;
    this.deck = options?.deck ?? new StandardPokerDeck(this.rng);

    this.seats = ALL_SEATS.map((seatIndex) => this.createEmptySeat(seatIndex));
  }

  private createEmptySeat(seatIndex: SeatIndex): InternalPokerSeat {
    return {
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botDifficulty: undefined,
      botTakeover: false,
      connected: false,
      chips: this.initialBotChips,
      inHand: false,
      folded: false,
      allIn: false,
      currentStreetBet: 0,
      totalRoundBet: 0,
      cards: [],
      lastAction: 'none',
      lastActionAmount: 0,
      roundPayout: 0,
      roundNetProfit: 0,
      isWinner: false,
      roundsWon: 0,
      roundsPlayed: 0,
      netSessionProfit: 0,
      vpipCount: 0,
      vpipRecordedThisHand: false,
      aggressiveActions: 0,
      totalVoluntaryActions: 0,
    };
  }

  getPhase(): 'waiting' | 'playing' | 'round_end' {
    if (this.street === 'waiting') return 'waiting';
    if (this.street === 'round_end') return 'round_end';
    return 'playing';
  }

  getStreet(): PokerStreet {
    return this.street;
  }

  getScores(): Record<SeatIndex, number> {
    return {
      0: this.seats[0].chips,
      1: this.seats[1].chips,
      2: this.seats[2].chips,
      3: this.seats[3].chips,
    };
  }

  private get hasCentralWallet(): boolean {
    return Boolean(this.callbacks.getPlayerChips && this.callbacks.setPlayerChips);
  }

  private syncHumanWallet(seat: InternalPokerSeat): void {
    if (!this.hasCentralWallet || seat.isBot || !seat.playerId) return;
    this.callbacks.setPlayerChips?.(seat.playerId, Math.max(0, Math.floor(seat.chips)));
  }

  syncWalletBalance(playerId: string, balance: number): void {
    const normalized = Math.max(0, Math.floor(balance));
    if (normalized > 0) {
      this.bankruptTriggeredIds.delete(playerId);
    }
    let changed = false;
    for (const seat of this.seats) {
      if (!seat.isBot && seat.playerId === playerId) {
        seat.chips = normalized;
        changed = true;
      }
    }
    if (changed) {
      this.emitState();
    }
  }

  private isBotControlled(seat: InternalPokerSeat): boolean {
    return seat.playerId !== null && (seat.isBot || seat.botTakeover);
  }

  private clearTimers(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.runoutTimer) {
      clearTimeout(this.runoutTimer);
      this.runoutTimer = null;
    }
    this.turnDeadlineAt = null;
  }

  private emitState(): void {
    this.callbacks.onStateChange();
  }

  syncSeats(incomingSeats: SeatInfo[]): void {
    for (const info of incomingSeats) {
      const target = this.seats[info.seatIndex];
      if (!target) continue;

      const prevPlayerId = target.playerId;
      const isSameOccupant = prevPlayerId !== null && prevPlayerId === info.playerId;

      if (info.playerId === null) {
        if (prevPlayerId !== null) {
          this.bankruptTriggeredIds.delete(prevPlayerId);
        }
        // Pertahankan kontribusi chip ke pot jika kursi dikosongkan di tengah ronde aktif
        if (this.getPhase() === 'playing' && target.totalRoundBet > 0) {
          this.deadPotChips += target.totalRoundBet;
          this.deadPotContributors.push({
            seatIndex: info.seatIndex,
            totalRoundBet: target.totalRoundBet,
          });
        }
        // Jika kursi dikosongkan di tengah ronde aktif, fold kursi tersebut
        if (target.inHand && !target.folded && this.getPhase() === 'playing') {
          target.folded = true;
          target.lastAction = 'fold';
        }
        Object.assign(target, this.createEmptySeat(info.seatIndex));
        continue;
      }

      if (!isSameOccupant) {
        if (prevPlayerId !== null) {
          this.bankruptTriggeredIds.delete(prevPlayerId);
        }
        const wasBotTakeoverConversion =
          prevPlayerId !== null && !target.isBot && info.isBot && this.street !== 'waiting';

        if (!wasBotTakeoverConversion) {
          const startingChips =
            !info.isBot && this.callbacks.getPlayerChips
              ? this.callbacks.getPlayerChips(info.playerId)
              : this.initialBotChips;
          if (!info.isBot && startingChips > 0) {
            this.bankruptTriggeredIds.delete(info.playerId);
          }

          Object.assign(target, this.createEmptySeat(info.seatIndex), {
            chips: startingChips,
          });
        }
      } else if (
        !info.isBot &&
        this.callbacks.getPlayerChips &&
        (this.street === 'waiting' || this.street === 'round_end')
      ) {
        target.chips = this.callbacks.getPlayerChips(info.playerId);
        if (target.chips > 0) {
          this.bankruptTriggeredIds.delete(info.playerId);
        }
      }

      target.playerId = info.playerId;
      target.nickname = info.nickname;
      target.isBot = info.isBot;
      target.botTakeover = info.botTakeover;
      target.botDifficulty = info.botDifficulty;
      target.connected = info.connected;
    }

    // Jika ronde sedang berjalan dan tersisa <= 1 pemain aktif atau pemain giliran keluar, segera selesaikan
    if (this.getPhase() === 'playing') {
      const contending = this.getContendingSeats();
      if (contending.length === 0) {
        this.clearTimers();
        this.street = 'waiting';
        this.activeTurnSeat = null;
        this.deadPotChips = 0;
        this.deadPotContributors = [];
        this.lastEventText = 'Semua pemain meninggalkan meja — ronde dihentikan.';
        this.emitState();
      } else if (
        contending.length <= 1 ||
        (this.activeTurnSeat !== null && this.seats[this.activeTurnSeat].playerId === null)
      ) {
        this.advanceTurnOrStreet();
      }
    }
  }

  canStart(): boolean {
    const eligible = this.seats.filter(
      (s) => s.playerId !== null && (s.chips > 0 || (s.isBot && this.autoRebuyBots))
    );
    return eligible.length >= 2;
  }

  startGame(): void {
    this.startNewHand();
  }

  startNextRound(): void {
    this.startNewHand();
  }

  reset(): void {
    this.clearTimers();
    this.street = 'waiting';
    this.roundNumber = 0;
    this.communityCards = [];
    this.dealerSeat = null;
    this.smallBlindSeat = null;
    this.bigBlindSeat = null;
    this.currentBet = 0;
    this.minRaiseIncrement = POKER_BIG_BLIND;
    this.activeTurnSeat = null;
    this.actedThisStreet.clear();
    this.closedRaiseSeats.clear();
    this.raisesThisStreet = 0;
    this.deadPotChips = 0;
    this.deadPotContributors = [];
    this.bankruptTriggeredIds.clear();
    this.showdownRevealed = false;
    this.settledPots = [];
    this.settledPayouts = [];
    this.showdownEvaluations.clear();
    this.lastEventText = null;
    this.isPaused = false;
    this.pauseReason = undefined;
    this.pausedRemainingMs = null;

    for (const seat of this.seats) {
      seat.inHand = false;
      seat.folded = false;
      seat.allIn = false;
      seat.currentStreetBet = 0;
      seat.totalRoundBet = 0;
      seat.cards = [];
      seat.lastAction = 'none';
      seat.lastActionAmount = 0;
      seat.roundPayout = 0;
      seat.roundNetProfit = 0;
      seat.isWinner = false;
      if (seat.playerId !== null) {
        seat.chips =
          !seat.isBot && this.callbacks.getPlayerChips
            ? this.callbacks.getPlayerChips(seat.playerId)
            : this.initialBotChips;
      }
    }
  }

  destroy(): void {
    this.clearTimers();
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.getPhase() !== 'playing') return;
    if (this.activeTurnSeat === seatIndex && isBotControlled && !this.isPaused) {
      this.scheduleActiveBotAction();
    }
  }

  setTimerPaused(paused: boolean, reason?: string): void {
    if (this.isPaused === paused && this.pauseReason === reason) return;
    this.isPaused = paused;
    this.pauseReason = paused ? reason : undefined;

    if (paused) {
      if (this.turnDeadlineAt !== null) {
        this.pausedRemainingMs = Math.max(1000, this.turnDeadlineAt - Date.now());
      }
      this.clearTimers();
      this.emitState();
      return;
    }

    // Lanjutkan timer giliran atau bot setelah unpause
    if (this.getPhase() === 'playing') {
      if (this.activeTurnSeat !== null) {
        const remaining = this.pausedRemainingMs ?? POKER_TURN_TIME_MS;
        this.pausedRemainingMs = null;
        this.armTurnTimer(remaining);
        const activeSeat = this.seats[this.activeTurnSeat];
        if (activeSeat && this.isBotControlled(activeSeat)) {
          this.scheduleActiveBotAction();
        }
      } else if (this.street !== 'showdown') {
        // Sedang dalam fase runout all-in
        this.scheduleAllInRunoutStep();
      }
    }
    this.emitState();
  }

  private getOccupiedActiveSeats(): SeatIndex[] {
    return this.seats
      .filter((s) => s.playerId !== null && s.inHand)
      .map((s) => s.seatIndex);
  }

  private getContendingSeats(): InternalPokerSeat[] {
    return this.seats.filter((s) => s.inHand && !s.folded);
  }

  private buildPotContributors(): PotContributor[] {
    const contributors: PotContributor[] = this.seats.map((s) => ({
      seatIndex: s.seatIndex,
      totalRoundBet: s.totalRoundBet,
      folded: s.folded,
      inHand: s.inHand,
    }));
    for (const dead of this.deadPotContributors) {
      contributors.push({
        seatIndex: dead.seatIndex,
        totalRoundBet: dead.totalRoundBet,
        folded: true,
        inHand: false,
      });
    }
    return contributors;
  }

  private findNextSeatClockwise(
    fromSeat: SeatIndex,
    predicate: (seat: InternalPokerSeat) => boolean
  ): SeatIndex | null {
    for (let offset = 1; offset <= 4; offset++) {
      const idx = ((fromSeat + offset) % 4) as SeatIndex;
      const seat = this.seats[idx];
      if (seat && predicate(seat)) {
        return idx;
      }
    }
    return null;
  }

  private startNewHand(): void {
    this.clearTimers();
    this.pausedRemainingMs = null;

    // Sinkronkan wallet manusia & auto-rebuy bot jika saldo bot $0
    for (const seat of this.seats) {
      seat.inHand = false;
      seat.folded = false;
      seat.allIn = false;
      seat.currentStreetBet = 0;
      seat.totalRoundBet = 0;
      seat.cards = [];
      seat.lastAction = 'none';
      seat.lastActionAmount = 0;
      seat.roundPayout = 0;
      seat.roundNetProfit = 0;
      seat.isWinner = false;
      seat.vpipRecordedThisHand = false;

      if (seat.playerId === null) continue;

      if (!seat.isBot && this.callbacks.getPlayerChips) {
        seat.chips = this.callbacks.getPlayerChips(seat.playerId);
      }

      if (seat.isBot && seat.chips <= 0 && this.autoRebuyBots) {
        seat.chips = this.initialBotChips;
      }

      if (seat.chips > 0) {
        seat.inHand = true;
        if (!seat.isBot && seat.playerId) {
          this.bankruptTriggeredIds.delete(seat.playerId);
        }
      } else if (!seat.isBot && seat.playerId) {
        // Pemain manusia saldo $0 tidak cukup bayar blind -> picu event 2 Bodyguard
        this.triggerHumanBankrupt(seat);
      }
    }

    this.deadPotChips = 0;
    this.deadPotContributors = [];

    const activeSeats = this.getOccupiedActiveSeats();
    if (activeSeats.length < 2) {
      this.street = 'waiting';
      this.activeTurnSeat = null;
      this.lastEventText = 'Menunggu minimal 2 pemain dengan chip aktif untuk mulai ronde.';
      this.emitState();
      return;
    }

    this.roundNumber += 1;
    this.deck.reset(this.roundNumber);
    this.communityCards = [];
    this.showdownRevealed = false;
    this.settledPots = [];
    this.settledPayouts = [];
    this.showdownEvaluations.clear();
    this.actedThisStreet.clear();
    this.closedRaiseSeats.clear();
    this.raisesThisStreet = 0;
    this.minRaiseIncrement = POKER_BIG_BLIND;

    // 1. Rotasi Tombol Dealer (D) searah jarum jam
    if (this.dealerSeat === null) {
      this.dealerSeat = activeSeats[0];
    } else {
      const nextD = this.findNextSeatClockwise(
        this.dealerSeat,
        (s) => s.playerId !== null && s.inHand
      );
      this.dealerSeat = nextD ?? activeSeats[0];
    }

    // 2. Penentuan Small Blind ($1) & Big Blind ($2)
    if (activeSeats.length === 2) {
      // Aturan resmi Heads-Up: Dealer = Small Blind, lawan = Big Blind
      this.smallBlindSeat = this.dealerSeat;
      this.bigBlindSeat =
        this.findNextSeatClockwise(this.dealerSeat, (s) => s.inHand) ?? activeSeats[1];
    } else {
      this.smallBlindSeat =
        this.findNextSeatClockwise(this.dealerSeat, (s) => s.inHand) ?? activeSeats[0];
      this.bigBlindSeat =
        this.findNextSeatClockwise(this.smallBlindSeat, (s) => s.inHand) ?? activeSeats[1];
    }

    // 3. Tarik Small Blind ($1) & Big Blind ($2)
    const sbSeatObj = this.seats[this.smallBlindSeat];
    const bbSeatObj = this.seats[this.bigBlindSeat];

    const sbAmount = this.commitChips(sbSeatObj, POKER_SMALL_BLIND);
    sbSeatObj.lastAction = sbSeatObj.allIn ? 'all_in' : 'sb';
    sbSeatObj.lastActionAmount = sbAmount;

    const bbAmount = this.commitChips(bbSeatObj, POKER_BIG_BLIND);
    bbSeatObj.lastAction = bbSeatObj.allIn ? 'all_in' : 'bb';
    bbSeatObj.lastActionAmount = bbAmount;

    this.currentBet = Math.max(POKER_BIG_BLIND, sbAmount, bbAmount);
    this.minRaiseIncrement = POKER_BIG_BLIND;

    // 4. Bagikan 2 Hole Cards privat ke setiap pemain aktif
    for (let cardPass = 0; cardPass < 2; cardPass++) {
      let cursor = this.smallBlindSeat;
      for (let i = 0; i < activeSeats.length; i++) {
        this.seats[cursor].cards.push(this.deck.draw());
        const next = this.findNextSeatClockwise(cursor, (s) => s.inHand);
        if (next === null) break;
        cursor = next;
      }
    }

    this.street = 'preflop';

    const dealerName = this.seats[this.dealerSeat].nickname ?? `Kursi ${this.dealerSeat + 1}`;
    const sbName = sbSeatObj.nickname ?? `Kursi ${sbSeatObj.seatIndex + 1}`;
    const bbName = bbSeatObj.nickname ?? `Kursi ${bbSeatObj.seatIndex + 1}`;

    this.lastEventText = `Ronde #${this.roundNumber} · Dealer: ${dealerName} | SB $${sbAmount} (${sbName}) · BB $${bbAmount} (${bbName})`;
    this.callbacks.onSystemMessage(this.lastEventText);

    // 5. Tentukan pemain pertama yang bertindak di Pre-Flop
    // Heads-up: Dealer (SB) bertindak pertama; 3-4 pemain: UTG (sebelah kiri BB)
    const firstTurnCandidate =
      activeSeats.length === 2
        ? this.findFirstActableSeatFrom(this.smallBlindSeat, true)
        : this.findNextSeatClockwise(
            this.bigBlindSeat,
            (s) => s.inHand && !s.folded && !s.allIn
          );

    const canActPlayers = this.seats.filter((s) => s.inHand && !s.folded && !s.allIn);
    if (canActPlayers.length <= 1 || firstTurnCandidate === null) {
      // Langsung runout bila semua pemain sudah all-in dari blind
      this.activeTurnSeat = null;
      this.emitState();
      this.scheduleAllInRunoutStep();
      return;
    }

    this.activeTurnSeat = firstTurnCandidate;
    if (!this.isPaused) {
      this.armTurnTimer(POKER_TURN_TIME_MS);
    }
    this.emitState();

    if (!this.isPaused && this.isBotControlled(this.seats[this.activeTurnSeat])) {
      this.scheduleActiveBotAction();
    }
  }

  private findFirstActableSeatFrom(
    startSeat: SeatIndex,
    inclusive: boolean
  ): SeatIndex | null {
    const startOffset = inclusive ? 0 : 1;
    for (let offset = startOffset; offset < startOffset + 4; offset++) {
      const idx = ((startSeat + offset) % 4) as SeatIndex;
      const s = this.seats[idx];
      if (s.inHand && !s.folded && !s.allIn) {
        return idx;
      }
    }
    return null;
  }

  private commitChips(seat: InternalPokerSeat, requested: number): number {
    const amount = Math.max(0, Math.min(seat.chips, Math.floor(requested)));
    seat.chips -= amount;
    seat.currentStreetBet += amount;
    seat.totalRoundBet += amount;
    if (seat.chips === 0) {
      seat.allIn = true;
    }
    this.syncHumanWallet(seat);
    return amount;
  }

  private getPotTotal(): number {
    return this.seats.reduce((acc, s) => acc + s.totalRoundBet, 0) + this.deadPotChips;
  }

  private computeAvailableActionsForSeat(seatIndex: SeatIndex | null): PokerAvailableActions {
    const none: PokerAvailableActions = {
      canFold: false,
      canCheck: false,
      canCall: false,
      callAmount: 0,
      canRaise: false,
      minRaiseTo: 0,
      maxRaiseTo: 0,
      canAllIn: false,
      allInAmount: 0,
    };

    if (
      seatIndex === null ||
      this.getPhase() !== 'playing' ||
      this.street === 'showdown' ||
      this.isPaused ||
      this.activeTurnSeat !== seatIndex
    ) {
      return none;
    }

    const seat = this.seats[seatIndex];
    if (!seat || !seat.inHand || seat.folded || seat.allIn) {
      return none;
    }

    const toCallRaw = Math.max(0, this.currentBet - seat.currentStreetBet);
    const callAmount = Math.min(seat.chips, toCallRaw);
    const canCheck = toCallRaw === 0;
    const canCall = toCallRaw > 0 && seat.chips > 0;
    const maxRaiseTo = seat.currentStreetBet + seat.chips;

    // Bisa raise jika punya lebih dari cukup chip untuk sekadar call, masih ada minimal 1 lawan non-all-in, dan tidak terkunci oleh short all-in
    const otherActiveNonFolded = this.seats.filter(
      (s) => s.seatIndex !== seatIndex && s.inHand && !s.folded
    );
    const someoneElseCanAct = otherActiveNonFolded.some((s) => !s.allIn);
    const canRaise =
      seat.chips > toCallRaw &&
      someoneElseCanAct &&
      !this.closedRaiseSeats.has(seatIndex);

    const standardMinRaiseTo =
      this.currentBet === 0
        ? POKER_BIG_BLIND
        : this.currentBet + Math.max(POKER_BIG_BLIND, this.minRaiseIncrement);

    const minRaiseTo = canRaise ? Math.min(standardMinRaiseTo, maxRaiseTo) : maxRaiseTo;

    return {
      canFold: true,
      canCheck,
      canCall,
      callAmount,
      canRaise,
      minRaiseTo,
      maxRaiseTo,
      canAllIn: seat.chips > 0 && (canRaise || seat.chips <= toCallRaw),
      allInAmount: seat.chips,
    };
  }

  handleAction(seatIndex: SeatIndex, action: PokerAction): GameActionResult {
    const seat = this.seats[seatIndex];
    if (!seat || seat.playerId === null) {
      return { ok: false, error: 'Kursi tidak valid atau kosong.' };
    }

    if (this.isPaused) {
      return { ok: false, error: 'Timer sedang dijeda.' };
    }

    if (this.getPhase() !== 'playing' || this.street === 'showdown') {
      return { ok: false, error: 'Tidak ada putaran taruhan yang aktif.' };
    }

    if (this.activeTurnSeat !== seatIndex) {
      return { ok: false, error: 'Belum giliran Anda.' };
    }

    const avail = this.computeAvailableActionsForSeat(seatIndex);
    const playerName = seat.nickname ?? `Kursi ${seatIndex + 1}`;

    if (action.type === 'fold') {
      if (!avail.canFold) return { ok: false, error: 'Tidak dapat Fold saat ini.' };
      this.clearTimers();
      seat.folded = true;
      seat.lastAction = 'fold';
      seat.lastActionAmount = 0;
      this.actedThisStreet.add(seatIndex);
      this.lastEventText = `${playerName} Fold.`;
      this.advanceTurnOrStreet();
      return { ok: true };
    }

    if (action.type === 'check') {
      if (!avail.canCheck) {
        return {
          ok: false,
          error: `Tidak dapat Check — perlu Call $${avail.callAmount} atau Fold.`,
        };
      }
      this.clearTimers();
      seat.lastAction = 'check';
      seat.lastActionAmount = 0;
      seat.totalVoluntaryActions += 1;
      this.actedThisStreet.add(seatIndex);
      this.lastEventText = `${playerName} Check.`;
      this.advanceTurnOrStreet();
      return { ok: true };
    }

    if (action.type === 'call') {
      if (!avail.canCall) {
        if (avail.canCheck) {
          return this.handleAction(seatIndex, { type: 'check' });
        }
        return { ok: false, error: 'Tidak ada taruhan yang perlu di-Call.' };
      }
      this.clearTimers();
      const paid = this.commitChips(seat, avail.callAmount);
      seat.lastAction = seat.allIn ? 'all_in' : 'call';
      seat.lastActionAmount = paid;
      seat.totalVoluntaryActions += 1;
      if (!seat.vpipRecordedThisHand) {
        seat.vpipRecordedThisHand = true;
        seat.vpipCount += 1;
      }
      this.actedThisStreet.add(seatIndex);
      this.lastEventText = seat.allIn
        ? `${playerName} Call ALL-IN ($${paid})!`
        : `${playerName} Call $${paid}.`;
      this.advanceTurnOrStreet();
      return { ok: true };
    }

    if (action.type === 'all_in') {
      if (!avail.canAllIn) {
        return { ok: false, error: 'Saldo chip habis.' };
      }
      return this.executeRaiseOrAllIn(seatIndex, avail.maxRaiseTo, true);
    }

    if (action.type === 'raise') {
      if (!avail.canRaise) {
        return { ok: false, error: 'Tidak dapat Raise saat ini.' };
      }
      const targetBet = Math.floor(action.amount);
      if (!Number.isFinite(targetBet) || targetBet < avail.minRaiseTo || targetBet > avail.maxRaiseTo) {
        return {
          ok: false,
          error: `Nominal Raise harus antara $${avail.minRaiseTo} hingga $${avail.maxRaiseTo}.`,
        };
      }
      return this.executeRaiseOrAllIn(seatIndex, targetBet, targetBet === avail.maxRaiseTo);
    }

    return { ok: false, error: 'Aksi Poker tidak dikenali.' };
  }

  private executeRaiseOrAllIn(
    seatIndex: SeatIndex,
    targetStreetBet: number,
    isAllInRequested: boolean
  ): GameActionResult {
    const seat = this.seats[seatIndex];
    const playerName = seat.nickname ?? `Kursi ${seatIndex + 1}`;
    const needed = Math.max(0, targetStreetBet - seat.currentStreetBet);

    if (needed <= 0 || needed > seat.chips) {
      return { ok: false, error: 'Nominal taruhan melebihi saldo chip.' };
    }

    this.clearTimers();
    const prevCurrentBet = this.currentBet;
    const paid = this.commitChips(seat, needed);
    const newStreetBet = seat.currentStreetBet;

    seat.totalVoluntaryActions += 1;
    if (!seat.vpipRecordedThisHand) {
      seat.vpipRecordedThisHand = true;
      seat.vpipCount += 1;
    }

    if (newStreetBet > prevCurrentBet) {
      const raiseDelta = newStreetBet - prevCurrentBet;
      const isFullRaise = raiseDelta >= this.minRaiseIncrement;

      this.currentBet = newStreetBet;
      if (isFullRaise) {
        this.minRaiseIncrement = raiseDelta;
        this.actedThisStreet.clear();
        this.closedRaiseSeats.clear();
      } else {
        // Short All-In: pemain yang sudah bertindak tetap terkunci dari re-raise (hanya Call/Fold)
        for (const s of this.seats) {
          if (s.inHand && !s.folded && !s.allIn && s.currentStreetBet < this.currentBet) {
            if (this.actedThisStreet.has(s.seatIndex)) {
              this.closedRaiseSeats.add(s.seatIndex);
            }
            this.actedThisStreet.delete(s.seatIndex);
          }
        }
      }

      this.raisesThisStreet += 1;
      seat.aggressiveActions += 1;
      seat.lastAction = seat.allIn || isAllInRequested ? 'all_in' : 'raise';
      seat.lastActionAmount = newStreetBet;
      this.actedThisStreet.add(seatIndex);

      if (seat.allIn) {
        this.lastEventText = `${playerName} ALL-IN ke $${newStreetBet}!`;
      } else if (prevCurrentBet === 0) {
        this.lastEventText = `${playerName} Bet $${newStreetBet}.`;
      } else {
        this.lastEventText = `${playerName} Raise ke $${newStreetBet}.`;
      }
    } else {
      // All-in yang nominalnya <= currentBet (short call all-in)
      seat.lastAction = 'all_in';
      seat.lastActionAmount = paid;
      this.actedThisStreet.add(seatIndex);
      this.lastEventText = `${playerName} Call ALL-IN ($${paid})!`;
    }

    this.advanceTurnOrStreet();
    return { ok: true };
  }

  private advanceTurnOrStreet(): void {
    const nonFolded = this.seats.filter((s) => s.inHand && !s.folded);

    // 1. Jika tersisa hanya 1 pemain (semua lawan Fold) -> langsung menang pot tanpa showdown!
    if (nonFolded.length === 1) {
      this.resolveFoldWin(nonFolded[0]);
      return;
    }

    // 2. Cek apakah putaran taruhan street saat ini sudah selesai
    const canAct = nonFolded.filter((s) => !s.allIn);
    const allMatchedAndActed = canAct.every(
      (s) => this.actedThisStreet.has(s.seatIndex) && s.currentStreetBet === this.currentBet
    );

    if (canAct.length === 0 || allMatchedAndActed) {
      this.advanceToNextStreet();
      return;
    }

    // 3. Cari pemain aktif berikutnya searah jarum jam yang belum all-in & belum selesai bertindak
    const from = this.activeTurnSeat ?? this.dealerSeat ?? 0;
    const nextSeat = this.findNextSeatClockwise(
      from,
      (s) =>
        s.inHand &&
        !s.folded &&
        !s.allIn &&
        (!this.actedThisStreet.has(s.seatIndex) || s.currentStreetBet < this.currentBet)
    );

    if (nextSeat === null) {
      this.advanceToNextStreet();
      return;
    }

    this.activeTurnSeat = nextSeat;
    if (!this.isPaused) {
      this.armTurnTimer(POKER_TURN_TIME_MS);
    }
    this.emitState();

    if (!this.isPaused && this.isBotControlled(this.seats[nextSeat])) {
      this.scheduleActiveBotAction();
    }
  }

  private advanceToNextStreet(): void {
    this.clearTimers();

    // Reset taruhan street & status aksi untuk street baru
    for (const s of this.seats) {
      s.currentStreetBet = 0;
      if (s.inHand && !s.folded && !s.allIn) {
        s.lastAction = 'none';
        s.lastActionAmount = 0;
      }
    }
    this.currentBet = 0;
    this.minRaiseIncrement = POKER_BIG_BLIND;
    this.actedThisStreet.clear();
    this.closedRaiseSeats.clear();
    this.raisesThisStreet = 0;

    if (this.street === 'preflop') {
      // Flop: buka 3 community cards
      this.communityCards.push(this.deck.draw(), this.deck.draw(), this.deck.draw());
      this.street = 'flop';
      const flopStr = this.communityCards.map(formatCardShort).join(' ');
      this.lastEventText = `FLOP dibuka: ${flopStr}`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else if (this.street === 'flop') {
      // Turn: buka kartu ke-4
      const card = this.deck.draw();
      this.communityCards.push(card);
      this.street = 'turn';
      this.lastEventText = `TURN dibuka: ${formatCardShort(card)}`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else if (this.street === 'turn') {
      // River: buka kartu ke-5
      const card = this.deck.draw();
      this.communityCards.push(card);
      this.street = 'river';
      this.lastEventText = `RIVER dibuka: ${formatCardShort(card)}`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else {
      // Selesai River -> Showdown!
      this.resolveShowdown();
      return;
    }

    // Jika <= 1 pemain masih bisa bertindak (lainnya All-In), lanjutkan otomatis runout community cards!
    const nonFoldedCanAct = this.seats.filter((s) => s.inHand && !s.folded && !s.allIn);
    if (nonFoldedCanAct.length <= 1) {
      this.activeTurnSeat = null;
      this.emitState();
      this.scheduleAllInRunoutStep();
      return;
    }

    // Post-flop: giliran pertama selalu dimulai dari pemain aktif pertama di kiri Dealer
    const startFrom = this.dealerSeat ?? 0;
    const firstPostFlop = this.findNextSeatClockwise(
      startFrom,
      (s) => s.inHand && !s.folded && !s.allIn
    );

    if (firstPostFlop === null) {
      this.resolveShowdown();
      return;
    }

    this.activeTurnSeat = firstPostFlop;
    if (!this.isPaused) {
      this.armTurnTimer(POKER_TURN_TIME_MS);
    }
    this.emitState();

    if (!this.isPaused && this.isBotControlled(this.seats[firstPostFlop])) {
      this.scheduleActiveBotAction();
    }
  }

  private scheduleAllInRunoutStep(): void {
    if (this.instantMode) {
      this.advanceToNextStreet();
      return;
    }
    if (this.isPaused) return;
    this.runoutTimer = setTimeout(() => {
      this.runoutTimer = null;
      if (!this.isPaused && this.getPhase() === 'playing') {
        this.advanceToNextStreet();
      }
    }, 850);
  }

  private resolveFoldWin(winner: InternalPokerSeat): void {
    this.clearTimers();
    this.activeTurnSeat = null;
    this.showdownRevealed = false;

    const potTotal = this.getPotTotal();
    winner.chips += potTotal;
    winner.roundPayout = potTotal;
    winner.isWinner = true;
    winner.roundsWon += 1;
    this.syncHumanWallet(winner);

    for (const s of this.seats) {
      if (!s.inHand) continue;
      s.roundsPlayed += 1;
      s.roundNetProfit = s.roundPayout - s.totalRoundBet;
      s.netSessionProfit += s.roundNetProfit;
    }

    this.settledPots = [
      {
        potIndex: 0,
        amount: potTotal,
        eligibleSeats: [winner.seatIndex],
        isSidePot: false,
      },
    ];
    this.settledPayouts = [
      {
        potIndex: 0,
        amount: potTotal,
        winners: [winner.seatIndex],
        share: potTotal,
        oddChipSeat: null,
        handLabel: 'Lawan Fold',
      },
    ];

    this.street = 'round_end';
    const winnerName = winner.nickname ?? `Kursi ${winner.seatIndex + 1}`;
    this.lastEventText = `${winnerName} memenangkan Pot $${potTotal} (semua lawan Fold)!`;
    this.callbacks.onSystemMessage(this.lastEventText);
    this.callbacks.onResortAnnouncement?.({
      gameId: this.gameId,
      winnerName,
      isBot: Boolean(winner.isBot),
      detail: `Pot +$${potTotal} (Lawan Fold)`,
      accentColor: '#D4AF37',
    });
    this.emitState();

    this.checkBankruptHumansAfterRound();
  }

  private resolveShowdown(): void {
    this.clearTimers();
    this.activeTurnSeat = null;
    this.showdownRevealed = true;

    // Pastikan tepat 5 community cards sudah terbuka
    while (this.communityCards.length < 5) {
      this.communityCards.push(this.deck.draw());
    }

    // Evaluasi seluruh pemain yang masih inHand dan tidak Fold
    this.showdownEvaluations.clear();
    for (const s of this.seats) {
      if (s.inHand && !s.folded && s.cards.length === 2) {
        const ev = evaluatePokerHand([...s.cards, ...this.communityCards]);
        this.showdownEvaluations.set(s.seatIndex, ev);
      }
    }

    const contributors = this.buildPotContributors();

    const settlement = settleShowdownPots(
      contributors,
      this.showdownEvaluations,
      this.dealerSeat ?? 0
    );

    this.settledPots = settlement.pots;
    this.settledPayouts = settlement.payouts;

    const winnerSummaries: string[] = [];
    let topWinner: { winnerName: string; isBot: boolean; payout: number; handLabel: string } | null = null;
    for (const s of this.seats) {
      if (!s.inHand) continue;
      const payout = settlement.payoutBySeat[s.seatIndex] ?? 0;
      s.chips += payout;
      s.roundPayout = payout;
      s.roundNetProfit = payout - s.totalRoundBet;
      s.netSessionProfit += s.roundNetProfit;
      s.roundsPlayed += 1;

      if (payout > 0) {
        s.isWinner = true;
        s.roundsWon += 1;
        const ev = this.showdownEvaluations.get(s.seatIndex);
        const name = s.nickname ?? `Kursi ${s.seatIndex + 1}`;
        const handLabel = ev?.label ?? 'Showdown';
        winnerSummaries.push(`${name} (+$${payout}, ${handLabel})`);
        if (!topWinner || payout > topWinner.payout) {
          topWinner = {
            winnerName: name,
            isBot: Boolean(s.isBot),
            payout,
            handLabel,
          };
        }
      }

      this.syncHumanWallet(s);
    }

    this.street = 'round_end';
    const isSplit = settlement.payouts.some((p) => p.winners.length > 1);
    const hasSidePot = settlement.pots.length > 1;
    const prefix = isSplit
      ? 'SHOWDOWN (SPLIT POT)'
      : hasSidePot
      ? 'SHOWDOWN (SIDE POT)'
      : 'SHOWDOWN';

    this.lastEventText = `${prefix}: ${winnerSummaries.join(' · ')}`;
    this.callbacks.onSystemMessage(this.lastEventText);

    if (topWinner) {
      this.callbacks.onResortAnnouncement?.({
        gameId: this.gameId,
        winnerName: topWinner.winnerName,
        isBot: topWinner.isBot,
        detail: `${topWinner.handLabel} (+$${topWinner.payout})`,
        accentColor: '#D4AF37',
      });
    }

    this.emitState();

    this.checkBankruptHumansAfterRound();
  }

  private triggerHumanBankrupt(seat: InternalPokerSeat): void {
    if (seat.isBot || !seat.playerId) return;
    if (this.bankruptTriggeredIds.has(seat.playerId)) return;
    this.bankruptTriggeredIds.add(seat.playerId);
    this.callbacks.onPlayerBankrupt?.({
      playerId: seat.playerId,
      tableId: this.tableId,
      gameId: this.gameId,
      seatIndex: seat.seatIndex,
      nickname: seat.nickname ?? `Kursi ${seat.seatIndex + 1}`,
      balance: 0,
    });
  }

  private checkBankruptHumansAfterRound(): void {
    for (const seat of this.seats) {
      if (!seat.inHand || seat.isBot || !seat.playerId) continue;
      if (seat.chips <= 0) {
        this.triggerHumanBankrupt(seat);
      }
    }
  }

  private armTurnTimer(durationMs: number): void {
    if (this.instantMode) return;
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }

    const expectedSeat = this.activeTurnSeat;
    if (expectedSeat === null) return;

    this.turnDeadlineAt = Date.now() + durationMs;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      this.turnDeadlineAt = null;
      if (this.isPaused || this.getPhase() !== 'playing' || this.activeTurnSeat !== expectedSeat) {
        return;
      }

      const avail = this.computeAvailableActionsForSeat(expectedSeat);
      const seatName = this.seats[expectedSeat].nickname ?? `Kursi ${expectedSeat + 1}`;
      if (avail.canCheck) {
        this.callbacks.onSystemMessage(`Waktu habis untuk ${seatName} — otomatis Check.`);
        this.handleAction(expectedSeat, { type: 'check' });
      } else {
        this.callbacks.onSystemMessage(`Waktu habis untuk ${seatName} — otomatis Fold.`);
        this.handleAction(expectedSeat, { type: 'fold' });
      }
    }, durationMs);
  }

  private computeTablePosition(seatIndex: SeatIndex): TablePositionClass {
    if (seatIndex === this.dealerSeat) return 'late';
    if (seatIndex === this.smallBlindSeat || seatIndex === this.bigBlindSeat) return 'blinds';

    const active = this.seats.filter((s) => s.inHand && !s.folded);
    if (active.length <= 2) return seatIndex === this.dealerSeat ? 'late' : 'blinds';

    // Cutoff (sebelah kanan Dealer) dianggap late/middle
    const nextToDealer = this.findNextSeatClockwise(seatIndex, (s) => s.inHand && !s.folded);
    if (nextToDealer === this.dealerSeat) return 'late';
    return 'early';
  }

  private computeOpponentReadStats(mySeat: SeatIndex): OpponentReadStats {
    const opponents = this.seats.filter(
      (s) => s.seatIndex !== mySeat && s.inHand && !s.folded
    );

    if (opponents.length === 0) {
      return {
        avgOpponentVpip: 0.4,
        avgOpponentAggression: 0.25,
        raisesThisStreet: this.raisesThisStreet,
      };
    }

    let vpipSum = 0;
    let aggrSum = 0;
    for (const opp of opponents) {
      const rounds = Math.max(1, opp.roundsPlayed + 1);
      vpipSum += opp.vpipCount / rounds;
      aggrSum += opp.aggressiveActions / Math.max(1, opp.totalVoluntaryActions);
    }

    return {
      avgOpponentVpip: vpipSum / opponents.length,
      avgOpponentAggression: aggrSum / opponents.length,
      raisesThisStreet: this.raisesThisStreet,
    };
  }

  private executeBotTurn(seatIndex: SeatIndex): void {
    if (this.isPaused || this.getPhase() !== 'playing' || this.activeTurnSeat !== seatIndex) {
      return;
    }
    const seat = this.seats[seatIndex];
    if (!seat || !this.isBotControlled(seat)) return;

    const avail = this.computeAvailableActionsForSeat(seatIndex);
    const difficulty = seat.botDifficulty ?? 'medium';
    const strategy = getPokerBotStrategy(difficulty);

    const activeOpponents = this.seats.filter(
      (s) => s.seatIndex !== seatIndex && s.inHand && !s.folded
    ).length;

    const chosen = strategy.chooseAction({
      seatIndex,
      difficulty,
      street: this.street,
      holeCards: seat.cards,
      communityCards: this.communityCards,
      potTotal: this.getPotTotal(),
      currentBet: this.currentBet,
      myStreetBet: seat.currentStreetBet,
      myChips: seat.chips,
      available: avail,
      activeOpponents,
      position: this.computeTablePosition(seatIndex),
      opponentStats: this.computeOpponentReadStats(seatIndex),
      rng: this.rng,
    });

    const res = this.handleAction(seatIndex, chosen);
    if (!res.ok) {
      // Fallback aman agar permainan tidak pernah macet
      if (avail.canCheck) {
        this.handleAction(seatIndex, { type: 'check' });
      } else if (avail.canCall) {
        this.handleAction(seatIndex, { type: 'call' });
      } else {
        this.handleAction(seatIndex, { type: 'fold' });
      }
    }
  }

  private scheduleActiveBotAction(): void {
    const targetSeat = this.activeTurnSeat;
    if (targetSeat === null) return;

    if (this.instantMode) {
      this.executeBotTurn(targetSeat);
      return;
    }

    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }

    const delayMs = 650 + Math.floor(Math.random() * 550);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.executeBotTurn(targetSeat);
    }, delayMs);
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): PokerClientState {
    const livePots =
      this.street === 'round_end'
        ? this.settledPots
        : calculateSidePots(this.buildPotContributors());

    const seatsView: PokerSeatView[] = this.seats.map((seat) => {
      const canSeeCards =
        seat.seatIndex === viewerSeat ||
        (this.showdownRevealed && seat.inHand && !seat.folded);

      const visibleCards: VisiblePlayingCard[] = seat.cards.map((card, idx) => {
        if (!canSeeCards) {
          return {
            id: `pk-hidden-r${this.roundNumber}-s${seat.seatIndex}-${idx}`,
            hidden: true as const,
          };
        }
        return { ...card };
      });

      let handEvaluation: PokerHandEvaluation | null = null;
      if (this.showdownRevealed && this.showdownEvaluations.has(seat.seatIndex)) {
        handEvaluation = this.showdownEvaluations.get(seat.seatIndex)!;
      } else if (
        seat.seatIndex === viewerSeat &&
        seat.inHand &&
        !seat.folded &&
        seat.cards.length === 2
      ) {
        handEvaluation = evaluatePokerHand([...seat.cards, ...this.communityCards]);
      }

      return {
        seatIndex: seat.seatIndex,
        playerId: seat.playerId,
        nickname: seat.nickname,
        isBot: seat.isBot,
        botDifficulty: seat.botDifficulty,
        botTakeover: seat.botTakeover,
        connected: seat.connected,
        chips: seat.chips,
        inHand: seat.inHand,
        folded: seat.folded,
        allIn: seat.allIn,
        currentStreetBet: seat.currentStreetBet,
        totalRoundBet: seat.totalRoundBet,
        cards: visibleCards,
        lastAction: seat.lastAction,
        lastActionAmount: seat.lastActionAmount,
        handEvaluation,
        roundPayout: seat.roundPayout,
        roundNetProfit: seat.roundNetProfit,
        isWinner: seat.isWinner,
        roundsWon: seat.roundsWon,
        roundsPlayed: seat.roundsPlayed,
        netSessionProfit: seat.netSessionProfit,
      };
    });

    const turnRemainingMs = this.isPaused
      ? this.pausedRemainingMs
      : this.turnDeadlineAt !== null
      ? Math.max(0, this.turnDeadlineAt - Date.now())
      : null;

    return {
      gameId: POKER_GAME_ID,
      tableId: this.tableId,
      phase: this.getPhase(),
      street: this.street,
      roundNumber: this.roundNumber,
      smallBlind: POKER_SMALL_BLIND,
      bigBlind: POKER_BIG_BLIND,
      dealerSeat: this.dealerSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      communityCards: this.communityCards.map((c) => ({ ...c })),
      potTotal: this.getPotTotal(),
      pots: livePots,
      payouts: this.settledPayouts,
      currentBet: this.currentBet,
      minRaiseIncrement: this.minRaiseIncrement,
      activeTurnSeat: this.activeTurnSeat,
      seats: seatsView,
      availableActions: this.computeAvailableActionsForSeat(viewerSeat),
      turnDeadlineAt: this.turnDeadlineAt,
      turnRemainingMs,
      isPaused: this.isPaused,
      pauseReason: this.pauseReason,
      lastEventText: this.lastEventText,
      viewerSeat,
    };
  }
}
