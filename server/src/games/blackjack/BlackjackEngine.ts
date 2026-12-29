import {
  BaseGameEngine,
  BLACKJACK_BETTING_TIME_MS,
  BLACKJACK_GAME_ID,
  BLACKJACK_INITIAL_CHIPS,
  BLACKJACK_MAX_BET,
  BLACKJACK_MAX_HANDS_PER_SEAT,
  BLACKJACK_MIN_BET,
  BLACKJACK_TURN_TIME_MS,
  BlackjackAction,
  BlackjackAvailableActions,
  BlackjackClientState,
  BlackjackHandOutcome,
  BlackjackHandView,
  BlackjackSeatView,
  BlackjackSubPhase,
  CARD_SUIT_SYMBOLS,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  PlayingCard,
  SeatIndex,
  SeatInfo,
  VisiblePlayingCard,
} from '@3dgames/shared';
import { getBlackjackBotStrategy } from './ai';
import { BlackjackShoe, evaluateBlackjackHand } from './deck';

interface InternalHand {
  cards: PlayingCard[];
  bet: number;
  isDoubled: boolean;
  isSplitHand: boolean;
  isStood: boolean;
  outcome: BlackjackHandOutcome;
  payout: number;
}

interface InternalBlackjackSeat {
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
  hands: InternalHand[];
  activeHandIndex: number;
  roundsWon: number;
  roundsPlayed: number;
  netSessionProfit: number;
  rebuyCount: number;
}

export interface BlackjackEngineOptions {
  /** Mode instan (tanpa delay setTimeout) untuk simulasi & pengujian otomatis */
  instantMode?: boolean;
  /** Override shoe untuk pengujian deterministik */
  shoe?: BlackjackShoe;
  /** Override chip awal jika diperlukan pada simulasi */
  initialChips?: number;
}

const ALL_SEATS: readonly SeatIndex[] = [0, 1, 2, 3] as const;

function formatCardShort(card: PlayingCard): string {
  return `${card.rank}${CARD_SUIT_SYMBOLS[card.suit]}`;
}

export class BlackjackEngine implements BaseGameEngine<BlackjackAction, BlackjackClientState> {
  readonly gameId = BLACKJACK_GAME_ID;

  private tableId: string;
  private callbacks: EngineCallbacks;
  private instantMode: boolean;
  private initialChips: number;

  private shoe: BlackjackShoe;
  private subPhase: BlackjackSubPhase = 'waiting';
  private roundNumber = 0;
  private reshuffleNotice = false;

  private seats: InternalBlackjackSeat[];
  private dealerCards: PlayingCard[] = [];
  private dealerHoleRevealed = false;

  private activeTurnSeat: SeatIndex | null = null;
  private activeHandIndex = 0;
  private lastEventText: string | null = null;

  private turnTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private dealerTimer: NodeJS.Timeout | null = null;

  private turnDeadlineAt: number | null = null;
  private pausedRemainingMs: number | null = null;
  private isPaused = false;
  private pauseReason?: string;
  private bankruptTriggeredIds = new Set<string>();

  constructor(
    tableId: string,
    callbacks: EngineCallbacks,
    options?: BlackjackEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.initialChips = options?.initialChips ?? BLACKJACK_INITIAL_CHIPS;
    this.shoe = options?.shoe ?? new BlackjackShoe();

    this.seats = ALL_SEATS.map((seatIndex) => this.createEmptySeat(seatIndex));
  }

  private createEmptySeat(seatIndex: SeatIndex): InternalBlackjackSeat {
    return {
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botDifficulty: undefined,
      botTakeover: false,
      connected: false,
      chips: this.initialChips,
      pendingBet: 0,
      lastBet: BLACKJACK_MIN_BET * 2,
      betConfirmed: false,
      participating: false,
      hands: [],
      activeHandIndex: 0,
      roundsWon: 0,
      roundsPlayed: 0,
      netSessionProfit: 0,
      rebuyCount: 0,
    };
  }

  getPhase(): 'waiting' | 'playing' | 'round_end' {
    if (this.subPhase === 'waiting') return 'waiting';
    if (this.subPhase === 'round_end') return 'round_end';
    return 'playing';
  }

  getSubPhase(): BlackjackSubPhase {
    return this.subPhase;
  }

  getShoe(): BlackjackShoe {
    return this.shoe;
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

  private syncHumanWallet(seat: InternalBlackjackSeat): void {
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

  refundPendingBet(playerId: string): void {
    if (this.subPhase !== 'betting') return;
    let refunded = false;
    for (const seat of this.seats) {
      if (!seat.isBot && seat.playerId === playerId && seat.pendingBet > 0) {
        seat.chips += seat.pendingBet;
        seat.pendingBet = 0;
        seat.betConfirmed = false;
        seat.participating = false;
        this.syncHumanWallet(seat);
        refunded = true;
      }
    }
    if (refunded) {
      if (!this.checkAllBetsConfirmed()) {
        this.emitState();
      }
    }
  }

  private triggerBankruptForZeroChipHumans(): void {
    if (!this.hasCentralWallet) return;
    for (const seat of this.seats) {
      if (seat.isBot || !seat.playerId) continue;
      if (seat.chips > 0) {
        this.bankruptTriggeredIds.delete(seat.playerId);
        continue;
      }
      if (this.bankruptTriggeredIds.has(seat.playerId)) continue;
      this.bankruptTriggeredIds.add(seat.playerId);
      seat.participating = false;
      this.callbacks.onPlayerBankrupt?.({
        playerId: seat.playerId,
        tableId: this.tableId,
        gameId: this.gameId,
        seatIndex: seat.seatIndex,
        nickname: seat.nickname || `Kursi ${seat.seatIndex + 1}`,
        balance: 0,
      });
    }
  }

  syncSeats(incomingSeats: SeatInfo[]): void {
    let newlyJoinedDuringBetting = false;

    for (const info of incomingSeats) {
      const target = this.seats[info.seatIndex];
      if (!target) continue;

      const prevPlayerId = target.playerId;
      const isSameOccupant = prevPlayerId !== null && prevPlayerId === info.playerId;

      if (info.playerId === null) {
        if (prevPlayerId !== null) {
          this.bankruptTriggeredIds.delete(prevPlayerId);
        }
        // Jika pemain manusia meninggalkan meja saat fase taruhan sebelum kartu dibagikan, kembalikan pendingBet ke wallet
        if (
          this.hasCentralWallet &&
          prevPlayerId !== null &&
          !target.isBot &&
          this.subPhase === 'betting' &&
          target.pendingBet > 0
        ) {
          this.callbacks.setPlayerChips?.(prevPlayerId, target.chips + target.pendingBet);
        }
        // Kursi dikosongkan
        Object.assign(target, this.createEmptySeat(info.seatIndex));
        continue;
      }

      if (!isSameOccupant) {
        if (prevPlayerId !== null) {
          this.bankruptTriggeredIds.delete(prevPlayerId);
        }
        // Pemain atau CPU baru duduk di kursi ini
        const wasBotTakeoverConversion =
          prevPlayerId !== null && !target.isBot && info.isBot && this.subPhase !== 'waiting';

        if (!wasBotTakeoverConversion) {
          const startingChips =
            !info.isBot && this.callbacks.getPlayerChips
              ? this.callbacks.getPlayerChips(info.playerId)
              : this.initialChips;
          if (!info.isBot && startingChips > 0) {
            this.bankruptTriggeredIds.delete(info.playerId);
          }
          target.chips = startingChips;
          target.pendingBet = 0;
          target.lastBet = Math.min(
            BLACKJACK_MIN_BET * 2,
            Math.max(BLACKJACK_MIN_BET, startingChips)
          );
          target.betConfirmed = false;
          target.participating = this.subPhase === 'betting' && startingChips > 0;
          target.hands = [];
          target.activeHandIndex = 0;
          target.roundsWon = 0;
          target.roundsPlayed = 0;
          target.netSessionProfit = 0;
          target.rebuyCount = 0;
          if (this.subPhase === 'betting' && target.participating) {
            newlyJoinedDuringBetting = true;
          }
        }
      } else if (!info.isBot && this.callbacks.getPlayerChips && this.subPhase === 'waiting') {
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

    if (this.subPhase === 'betting') {
      if (newlyJoinedDuringBetting) {
        this.scheduleBotBets();
      }
      this.checkAllBetsConfirmed();
    } else if (
      this.subPhase === 'player_turn' &&
      this.activeTurnSeat !== null &&
      this.seats[this.activeTurnSeat].playerId === null
    ) {
      this.advanceToNextTurn();
    }
  }

  canStart(): boolean {
    return this.seats.some((s) => s.playerId !== null);
  }

  startGame(): void {
    if (!this.canStart()) return;
    this.startRoundInternal();
  }

  startNextRound(): void {
    if (!this.canStart()) return;
    this.startRoundInternal();
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    const seat = this.seats[seatIndex];
    if (!seat || !isBotControlled || this.isPaused) return;

    if (this.subPhase === 'betting' && seat.participating && !seat.betConfirmed) {
      this.scheduleBotBets();
    } else if (this.subPhase === 'player_turn' && this.activeTurnSeat === seatIndex) {
      this.scheduleActiveBotAction();
    }
  }

  setTimerPaused(paused: boolean, reason?: string): void {
    if (paused === this.isPaused) {
      if (paused && reason !== this.pauseReason) {
        this.pauseReason = reason;
        this.emitState();
      }
      return;
    }

    if (paused) {
      this.isPaused = true;
      this.pauseReason = reason;
      if (this.turnDeadlineAt !== null) {
        this.pausedRemainingMs = Math.max(1000, this.turnDeadlineAt - Date.now());
      } else {
        this.pausedRemainingMs = null;
      }
      this.turnDeadlineAt = null;
      this.clearAllTimers();
      this.emitState();
    } else {
      this.isPaused = false;
      this.pauseReason = undefined;
      const resumeMs = this.pausedRemainingMs;
      this.pausedRemainingMs = null;

      if (this.subPhase === 'betting') {
        this.armBettingTimer(resumeMs ?? BLACKJACK_BETTING_TIME_MS);
        this.scheduleBotBets();
      } else if (this.subPhase === 'player_turn' && this.activeTurnSeat !== null) {
        this.armTurnTimer(resumeMs ?? BLACKJACK_TURN_TIME_MS);
        this.scheduleActiveBotAction();
      } else if (this.subPhase === 'dealer_turn') {
        if (!this.hasLiveNonBlackjackPlayerHand()) {
          if (this.instantMode) {
            this.settleRound();
            return;
          }
          this.dealerTimer = setTimeout(() => {
            this.dealerTimer = null;
            if (this.isPaused || this.subPhase !== 'dealer_turn') return;
            this.settleRound();
          }, 650);
        } else {
          this.scheduleDealerStep();
        }
      }
      this.emitState();
    }
  }

  reset(): void {
    this.clearAllTimers();
    this.subPhase = 'waiting';
    this.roundNumber = 0;
    this.reshuffleNotice = false;
    this.dealerCards = [];
    this.dealerHoleRevealed = false;
    this.activeTurnSeat = null;
    this.activeHandIndex = 0;
    this.turnDeadlineAt = null;
    this.pausedRemainingMs = null;
    this.isPaused = false;
    this.pauseReason = undefined;
    this.bankruptTriggeredIds.clear();
    this.lastEventText = null;
    this.shoe.reshuffle();
    for (const seat of this.seats) {
      seat.chips = this.initialChips;
      seat.pendingBet = 0;
      seat.lastBet = BLACKJACK_MIN_BET * 2;
      seat.betConfirmed = false;
      seat.participating = false;
      seat.hands = [];
      seat.activeHandIndex = 0;
      seat.roundsWon = 0;
      seat.roundsPlayed = 0;
      seat.netSessionProfit = 0;
      seat.rebuyCount = 0;
    }
    this.emitState();
  }

  destroy(): void {
    this.clearAllTimers();
  }

  private clearAllTimers(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.dealerTimer) {
      clearTimeout(this.dealerTimer);
      this.dealerTimer = null;
    }
  }

  private emitState(): void {
    this.callbacks.onStateChange();
  }

  private isBotControlled(seat: InternalBlackjackSeat): boolean {
    return seat.isBot || seat.botTakeover;
  }

  private startRoundInternal(): void {
    this.clearAllTimers();
    this.dealerCards = [];
    this.dealerHoleRevealed = false;
    this.activeTurnSeat = null;
    this.activeHandIndex = 0;
    this.reshuffleNotice = false;

    for (const seat of this.seats) {
      seat.hands = [];
      seat.activeHandIndex = 0;
      seat.pendingBet = 0;
      seat.betConfirmed = false;

      if (seat.playerId === null) {
        seat.participating = false;
        continue;
      }

      if (!seat.isBot && this.callbacks.getPlayerChips) {
        seat.chips = this.callbacks.getPlayerChips(seat.playerId);
        if (seat.chips <= 0) {
          seat.participating = false;
          continue;
        }
        this.bankruptTriggeredIds.delete(seat.playerId);
      } else if (seat.chips < BLACKJACK_MIN_BET) {
        // Isi ulang otomatis untuk CPU / mode standalone tanpa wallet terpusat
        seat.chips += this.initialChips;
        seat.rebuyCount += 1;
        this.callbacks.onSystemMessage(
          `${seat.nickname || `Kursi ${seat.seatIndex + 1}`} menerima isi ulang +${this.initialChips} chip.`
        );
      }

      seat.participating = true;
    }

    const activeSeats = this.seats.filter((s) => s.participating && s.playerId !== null);
    if (activeSeats.length === 0) {
      this.subPhase = 'waiting';
      this.turnDeadlineAt = null;
      this.lastEventText = 'Menunggu pemain dengan saldo chip aktif untuk memulai ronde.';
      this.emitState();
      this.triggerBankruptForZeroChipHumans();
      return;
    }

    this.roundNumber += 1;

    // Cek cut card shoe 6 deck (312 kartu)
    if (this.shoe.needsReshuffle()) {
      this.shoe.reshuffle();
      this.reshuffleNotice = true;
      this.callbacks.onSystemMessage(
        'Cut card tercapai — Shoe 6 deck (312 kartu) dikocok ulang otomatis!'
      );
    }

    this.subPhase = 'betting';
    this.lastEventText = this.reshuffleNotice
      ? 'Shoe 6 deck dikocok ulang! Pasang taruhan chip Anda.'
      : `Ronde #${this.roundNumber} — Pasang taruhan chip Anda!`;

    if (this.isPaused) {
      this.pausedRemainingMs = BLACKJACK_BETTING_TIME_MS;
      this.turnDeadlineAt = null;
    } else {
      this.armBettingTimer(BLACKJACK_BETTING_TIME_MS);
    }

    this.emitState();

    if (!this.isPaused) {
      this.scheduleBotBets();
    }
  }

  private armBettingTimer(durationMs: number): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.instantMode) {
      this.turnDeadlineAt = null;
      return;
    }
    this.turnDeadlineAt = Date.now() + durationMs;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.subPhase !== 'betting' || this.isPaused) return;
      this.autoConfirmRemainingBets();
    }, durationMs);
  }

  private armTurnTimer(durationMs: number): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.instantMode) {
      this.turnDeadlineAt = null;
      return;
    }
    this.turnDeadlineAt = Date.now() + durationMs;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.subPhase !== 'player_turn' || this.isPaused || this.activeTurnSeat === null) return;
      // Timeout giliran: auto-Stand agar permainan tidak terhenti
      const seat = this.seats[this.activeTurnSeat];
      this.lastEventText = `${seat.nickname || `Kursi ${seat.seatIndex + 1}`} kehabisan waktu — otomatis Stand.`;
      this.executePlayerActionInternal(this.activeTurnSeat, 'stand');
    }, durationMs);
  }

  private autoConfirmRemainingBets(): void {
    for (const seat of this.seats) {
      if (!seat.participating || seat.betConfirmed) continue;
      if (seat.pendingBet < BLACKJACK_MIN_BET && seat.chips > 0) {
        const autoAmt = Math.min(
          BLACKJACK_MAX_BET,
          Math.max(BLACKJACK_MIN_BET, seat.lastBet || BLACKJACK_MIN_BET),
          seat.chips + seat.pendingBet
        );
        const need = Math.max(0, autoAmt - seat.pendingBet);
        const take = Math.min(seat.chips, need);
        seat.chips -= take;
        seat.pendingBet += take;
        this.syncHumanWallet(seat);
      }
      if (seat.pendingBet >= BLACKJACK_MIN_BET || (seat.pendingBet > 0 && seat.chips === 0)) {
        seat.lastBet = seat.pendingBet;
        seat.betConfirmed = true;
      } else {
        seat.participating = false;
      }
    }
    this.checkAllBetsConfirmed();
  }

  private scheduleBotBets(): void {
    if (this.subPhase !== 'betting' || this.isPaused) return;

    const pendingBots = this.seats.filter(
      (s) => s.participating && !s.betConfirmed && this.isBotControlled(s)
    );
    if (pendingBots.length === 0) return;

    if (this.instantMode) {
      for (const bot of pendingBots) {
        this.applyBotBet(bot);
      }
      this.checkAllBetsConfirmed();
      return;
    }

    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }

    const nextBot = pendingBots[0];
    const delay = 420 + Math.floor(Math.random() * 340);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.subPhase !== 'betting' || this.isPaused) return;
      if (nextBot.participating && !nextBot.betConfirmed && this.isBotControlled(nextBot)) {
        this.applyBotBet(nextBot);
        if (!this.checkAllBetsConfirmed()) {
          this.emitState();
          this.scheduleBotBets();
        }
      } else {
        this.scheduleBotBets();
      }
    }, delay);
  }

  private applyBotBet(seat: InternalBlackjackSeat): void {
    const strategy = getBlackjackBotStrategy(seat.botDifficulty ?? 'medium');
    const available = seat.chips + seat.pendingBet;
    const bet = strategy.decideBet({
      chips: available,
      minBet: BLACKJACK_MIN_BET,
      maxBet: BLACKJACK_MAX_BET,
      runningCount: this.shoe.publicRunningCount,
      trueCount: this.shoe.exactTrueCount,
      shoeRemaining: this.shoe.remaining,
    });
    // Kembalikan pendingBet dulu lalu ambil bet keputusan AI
    seat.chips += seat.pendingBet;
    const actualBet = Math.min(seat.chips, Math.max(BLACKJACK_MIN_BET, bet));
    seat.chips -= actualBet;
    seat.pendingBet = actualBet;
    seat.lastBet = actualBet;
    seat.betConfirmed = true;
  }

  private checkAllBetsConfirmed(): boolean {
    if (this.subPhase !== 'betting') return false;
    const activeSeats = this.seats.filter((s) => s.participating && s.playerId !== null);
    if (activeSeats.length === 0) {
      this.clearAllTimers();
      this.turnDeadlineAt = null;
      this.subPhase = 'waiting';
      this.lastEventText = 'Tidak ada taruhan aktif — kembali menunggu ronde baru.';
      this.emitState();
      this.triggerBankruptForZeroChipHumans();
      return true;
    }
    if (
      activeSeats.every(
        (s) =>
          s.betConfirmed &&
          (s.pendingBet >= BLACKJACK_MIN_BET || (s.pendingBet > 0 && s.chips === 0))
      )
    ) {
      this.dealInitialCards();
      return true;
    }
    return false;
  }

  /**
   * Bagikan 2 kartu awal untuk setiap kursi aktif + 2 kartu untuk Dealer (1 terbuka, 1 hole card tertutup).
   */
  private dealInitialCards(): void {
    this.clearAllTimers();
    this.turnDeadlineAt = null;

    const activeSeats = this.seats.filter((s) => s.participating && s.betConfirmed);
    for (const seat of activeSeats) {
      seat.hands = [
        {
          cards: [],
          bet: seat.pendingBet,
          isDoubled: false,
          isSplitHand: false,
          isStood: false,
          outcome: 'pending',
          payout: 0,
        },
      ];
      seat.activeHandIndex = 0;
    }

    // Urutan deal kasino standar: kartu 1 ke pemain -> kartu 1 Dealer (upcard) -> kartu 2 ke pemain -> kartu 2 Dealer (hole card tertutup)
    for (const seat of activeSeats) {
      seat.hands[0].cards.push(this.shoe.draw(true));
    }
    this.dealerCards = [this.shoe.draw(true)];

    for (const seat of activeSeats) {
      seat.hands[0].cards.push(this.shoe.draw(true));
    }
    // Hole card Dealer TIDAK dihitung ke Hi-Lo running count sebelum dibuka!
    this.dealerCards.push(this.shoe.draw(false));
    this.dealerHoleRevealed = false;

    const dealerEval = evaluateBlackjackHand(this.dealerCards, false);

    // Cek Natural Blackjack pada pemain
    for (const seat of activeSeats) {
      const hand = seat.hands[0];
      const evalRes = evaluateBlackjackHand(hand.cards, false);
      if (evalRes.isBlackjack) {
        hand.isStood = true;
      }
    }

    // Jika Dealer memiliki Natural Blackjack, langsung buka hole card dan selesaikan ronde
    if (dealerEval.isBlackjack) {
      this.revealDealerHoleCard();
      this.lastEventText = 'Dealer mendapat Natural Blackjack!';
      this.settleRound();
      return;
    }

    // Cari kursi & tangan pertama yang memerlukan aksi pemain
    this.subPhase = 'player_turn';
    this.activeTurnSeat = null;
    this.activeHandIndex = 0;
    this.lastEventText = `Kartu dibagikan! Kartu terbuka Dealer: ${formatCardShort(this.dealerCards[0])}.`;

    const hasNext = this.findAndSetNextActiveHand(0, 0);
    if (!hasNext) {
      // Semua pemain langsung Natural Blackjack -> lanjut fase Dealer
      this.beginDealerTurn();
      return;
    }

    if (!this.isPaused) {
      this.armTurnTimer(BLACKJACK_TURN_TIME_MS);
    }
    this.emitState();
    if (!this.isPaused) {
      this.scheduleActiveBotAction();
    }
  }

  private findAndSetNextActiveHand(startSeat: number, startHand: number): boolean {
    for (let s = startSeat; s < this.seats.length; s++) {
      const seat = this.seats[s];
      if (!seat.participating || seat.playerId === null) continue;
      const hStart = s === startSeat ? startHand : 0;
      for (let h = hStart; h < seat.hands.length; h++) {
        const hand = seat.hands[h];
        const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
        if (!hand.isStood && !ev.isBust && ev.total < 21) {
          this.activeTurnSeat = seat.seatIndex;
          this.activeHandIndex = h;
          seat.activeHandIndex = h;
          return true;
        }
      }
    }
    this.activeTurnSeat = null;
    this.activeHandIndex = 0;
    return false;
  }

  private advanceToNextTurn(): void {
    this.clearAllTimers();
    this.turnDeadlineAt = null;

    if (this.activeTurnSeat === null) {
      this.beginDealerTurn();
      return;
    }

    const currSeat = this.activeTurnSeat;
    const currHand = this.activeHandIndex;

    // Coba tangan berikutnya di kursi yang sama dulu (untuk Split)
    if (this.findAndSetNextActiveHand(currSeat, currHand + 1)) {
      if (!this.isPaused) {
        this.armTurnTimer(BLACKJACK_TURN_TIME_MS);
      }
      this.emitState();
      if (!this.isPaused) {
        this.scheduleActiveBotAction();
      }
      return;
    }

    // Lanjut ke kursi berikutnya
    if (this.findAndSetNextActiveHand(currSeat + 1, 0)) {
      if (!this.isPaused) {
        this.armTurnTimer(BLACKJACK_TURN_TIME_MS);
      }
      this.emitState();
      if (!this.isPaused) {
        this.scheduleActiveBotAction();
      }
      return;
    }

    // Semua pemain selesai -> giliran Dealer
    this.beginDealerTurn();
  }

  private scheduleActiveBotAction(): void {
    if (this.subPhase !== 'player_turn' || this.isPaused || this.activeTurnSeat === null) return;
    const seat = this.seats[this.activeTurnSeat];
    if (!seat || !this.isBotControlled(seat)) return;

    if (this.instantMode) {
      this.executeBotTurnDecision(seat);
      return;
    }

    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }

    const delay = 650 + Math.floor(Math.random() * 450);
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.subPhase !== 'player_turn' || this.isPaused || this.activeTurnSeat !== seat.seatIndex) {
        return;
      }
      if (!this.isBotControlled(seat)) return;
      this.executeBotTurnDecision(seat);
    }, delay);
  }

  private executeBotTurnDecision(seat: InternalBlackjackSeat): void {
    const hand = seat.hands[this.activeHandIndex];
    if (!hand) {
      this.advanceToNextTurn();
      return;
    }
    const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
    const avail = this.computeAvailableActionsForSeat(seat.seatIndex);
    const strategy = getBlackjackBotStrategy(seat.botDifficulty ?? 'medium');

    let decision = strategy.decideAction({
      handCards: hand.cards,
      total: ev.total,
      isSoft: ev.isSoft,
      isSplitHand: hand.isSplitHand,
      dealerUpcard: this.dealerCards[0],
      canDouble: avail.canDouble,
      canSplit: avail.canSplit,
      chips: seat.chips,
      runningCount: this.shoe.publicRunningCount,
      trueCount: this.shoe.exactTrueCount,
    });

    if (decision === 'double' && !avail.canDouble) decision = 'hit';
    if (decision === 'split' && !avail.canSplit) decision = 'hit';

    this.executePlayerActionInternal(seat.seatIndex, decision);
  }

  private revealDealerHoleCard(): void {
    if (this.dealerHoleRevealed) return;
    this.dealerHoleRevealed = true;
    if (this.dealerCards.length >= 2) {
      this.shoe.recordRevealedCard(this.dealerCards[1]);
    }
  }

  private hasLiveNonBlackjackPlayerHand(): boolean {
    for (const seat of this.seats) {
      if (!seat.participating) continue;
      for (const hand of seat.hands) {
        const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
        if (!ev.isBust && !ev.isBlackjack) {
          return true;
        }
      }
    }
    return false;
  }

  private beginDealerTurn(): void {
    this.clearAllTimers();
    this.subPhase = 'dealer_turn';
    this.activeTurnSeat = null;
    this.activeHandIndex = 0;
    this.turnDeadlineAt = null;

    this.revealDealerHoleCard();
    const holeCard = this.dealerCards[1];
    this.lastEventText = holeCard
      ? `Dealer membuka kartu tertutup: ${formatCardShort(holeCard)}.`
      : 'Giliran Dealer.';

    // Jika tidak ada tangan pemain yang masih hidup (semua bust atau semua natural blackjack), langsung selesaikan
    if (!this.hasLiveNonBlackjackPlayerHand()) {
      if (this.instantMode) {
        this.settleRound();
      } else {
        this.emitState();
        this.dealerTimer = setTimeout(() => {
          this.dealerTimer = null;
          if (this.isPaused || this.subPhase !== 'dealer_turn') return;
          this.settleRound();
        }, 650);
      }
      return;
    }

    if (this.instantMode) {
      // Dealer wajib hit hingga 17, STAND on Soft 17 (S17)
      while (evaluateBlackjackHand(this.dealerCards, false).total < 17) {
        this.dealerCards.push(this.shoe.draw(true));
      }
      this.settleRound();
      return;
    }

    this.emitState();
    if (!this.isPaused) {
      this.scheduleDealerStep();
    }
  }

  private scheduleDealerStep(): void {
    if (this.subPhase !== 'dealer_turn' || this.isPaused) return;
    if (this.dealerTimer) {
      clearTimeout(this.dealerTimer);
      this.dealerTimer = null;
    }

    this.dealerTimer = setTimeout(() => {
      this.dealerTimer = null;
      if (this.subPhase !== 'dealer_turn' || this.isPaused) return;

      const dealerEval = evaluateBlackjackHand(this.dealerCards, false);
      // Dealer wajib Hit di bawah 17, Stand di 17+ (termasuk Soft 17)
      if (dealerEval.total < 17) {
        const drawn = this.shoe.draw(true);
        this.dealerCards.push(drawn);
        const afterEval = evaluateBlackjackHand(this.dealerCards, false);
        this.lastEventText = afterEval.isBust
          ? `Dealer menarik ${formatCardShort(drawn)} — BUST (${afterEval.total})!`
          : `Dealer menarik ${formatCardShort(drawn)} (Total ${afterEval.total}).`;
        this.emitState();
        this.scheduleDealerStep();
      } else {
        this.settleRound();
      }
    }, 620);
  }

  private settleRound(): void {
    this.clearAllTimers();
    this.turnDeadlineAt = null;

    const dealerEval = evaluateBlackjackHand(this.dealerCards, false);
    const winners: string[] = [];
    let bestAnnouncement: {
      winnerName: string;
      isBot: boolean;
      hasNatural21: boolean;
      netProfit: number;
    } | null = null;

    for (const seat of this.seats) {
      if (!seat.participating || seat.hands.length === 0) continue;

      let seatWonAny = false;
      let seatHasBlackjack21 = false;
      let seatNetDelta = 0;

      for (const hand of seat.hands) {
        const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
        let outcome: BlackjackHandOutcome;
        let payout = 0;

        if (ev.isBust) {
          outcome = 'bust';
          payout = 0;
        } else if (ev.isBlackjack && !dealerEval.isBlackjack) {
          outcome = 'blackjack';
          // Pembayaran Natural Blackjack 3:2
          payout = hand.bet + Math.floor(hand.bet * 1.5);
          seatWonAny = true;
          seatHasBlackjack21 = true;
        } else if (ev.isBlackjack && dealerEval.isBlackjack) {
          outcome = 'push';
          payout = hand.bet;
        } else if (dealerEval.isBlackjack) {
          outcome = 'lose';
          payout = 0;
        } else if (dealerEval.isBust) {
          outcome = 'win';
          payout = hand.bet * 2;
          seatWonAny = true;
        } else if (ev.total > dealerEval.total) {
          outcome = 'win';
          payout = hand.bet * 2;
          seatWonAny = true;
        } else if (ev.total === dealerEval.total) {
          outcome = 'push';
          payout = hand.bet;
        } else {
          outcome = 'lose';
          payout = 0;
        }

        hand.outcome = outcome;
        hand.payout = payout;
        seat.chips += payout;
        seatNetDelta += payout - hand.bet;
      }

      seat.roundsPlayed += 1;
      seat.netSessionProfit += seatNetDelta;
      if (seatWonAny) {
        seat.roundsWon += 1;
        const winnerName = seat.nickname || `Kursi ${seat.seatIndex + 1}`;
        winners.push(winnerName);
        if (
          !bestAnnouncement ||
          (seatHasBlackjack21 && !bestAnnouncement.hasNatural21) ||
          seatNetDelta > bestAnnouncement.netProfit
        ) {
          bestAnnouncement = {
            winnerName,
            isBot: Boolean(seat.isBot),
            hasNatural21: seatHasBlackjack21,
            netProfit: Math.max(0, seatNetDelta),
          };
        }
      }

      // Sinkronkan saldo chip manusia ke Wallet Kasino terpusat
      this.syncHumanWallet(seat);
    }

    this.subPhase = 'round_end';
    const dealerSummary = dealerEval.isBlackjack
      ? 'Dealer Blackjack (21)'
      : dealerEval.isBust
      ? `Dealer Bust (${dealerEval.total})`
      : `Dealer ${dealerEval.total}`;

    this.lastEventText =
      winners.length > 0
        ? `${dealerSummary} · Pemenang: ${winners.join(', ')}`
        : `${dealerSummary} · Ronde #${this.roundNumber} selesai.`;

    this.callbacks.onSystemMessage(this.lastEventText);

    if (bestAnnouncement) {
      const label = bestAnnouncement.hasNatural21 ? 'Blackjack 21' : 'Blackjack';
      const profitTag = bestAnnouncement.netProfit > 0 ? ` (+$${bestAnnouncement.netProfit})` : '';
      this.callbacks.onResortAnnouncement?.({
        gameId: this.gameId,
        winnerName: bestAnnouncement.winnerName,
        isBot: bestAnnouncement.isBot,
        detail: `${label}${profitTag}`,
        accentColor: '#3B82F6',
      });
    }

    this.emitState();

    // Hook reusable onPlayerBankrupt (dipakai Blackjack & Poker):
    // Jika saldo pemain manusia jatuh ke $0 setelah ronde berakhir, panggil event pengusiran 2 Bodyguard
    for (const seat of this.seats) {
      if (!seat.participating || seat.isBot || !seat.playerId) continue;
      if (seat.chips <= 0) {
        seat.participating = false;
        if (!this.bankruptTriggeredIds.has(seat.playerId)) {
          this.bankruptTriggeredIds.add(seat.playerId);
          this.callbacks.onPlayerBankrupt?.({
            playerId: seat.playerId,
            tableId: this.tableId,
            gameId: this.gameId,
            seatIndex: seat.seatIndex,
            nickname: seat.nickname || `Kursi ${seat.seatIndex + 1}`,
            balance: 0,
          });
        }
      }
    }
  }

  private computeAvailableActionsForSeat(seatIndex: SeatIndex | null): BlackjackAvailableActions {
    const none: BlackjackAvailableActions = {
      canHit: false,
      canStand: false,
      canDouble: false,
      canSplit: false,
    };

    if (
      seatIndex === null ||
      this.subPhase !== 'player_turn' ||
      this.isPaused ||
      this.activeTurnSeat !== seatIndex
    ) {
      return none;
    }

    const seat = this.seats[seatIndex];
    if (!seat || !seat.participating) return none;

    const hand = seat.hands[this.activeHandIndex];
    if (!hand || hand.isStood) return none;

    const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
    if (ev.isBust || ev.total >= 21) return none;

    const canDouble = hand.cards.length === 2 && seat.chips >= hand.bet;
    const canSplit =
      hand.cards.length === 2 &&
      hand.cards[0].rank === hand.cards[1].rank &&
      seat.hands.length < BLACKJACK_MAX_HANDS_PER_SEAT &&
      seat.chips >= hand.bet;

    return {
      canHit: true,
      canStand: true,
      canDouble,
      canSplit,
    };
  }

  handleAction(seatIndex: SeatIndex, action: BlackjackAction): GameActionResult {
    const seat = this.seats[seatIndex];
    if (!seat || seat.playerId === null) {
      return { ok: false, error: 'Kursi tidak valid atau kosong.' };
    }

    if (this.isPaused) {
      return { ok: false, error: 'Timer sedang dijeda saat panduan terbuka.' };
    }

    if (!action || typeof action !== 'object' || !('type' in action)) {
      return { ok: false, error: 'Format aksi tidak valid.' };
    }

    // Rebuy hanya tersedia pada mode standalone tanpa Wallet Kasino terpusat
    if (action.type === 'rebuy') {
      if (this.hasCentralWallet && !seat.isBot) {
        return {
          ok: false,
          error: 'Silakan isi chip simulasi gratis di Counter Top Up (Grand Atrium).',
        };
      }
      if (seat.chips + seat.pendingBet >= BLACKJACK_MIN_BET) {
        return { ok: false, error: 'Chip Anda masih mencukupi untuk bertaruh.' };
      }
      seat.chips += this.initialChips;
      seat.rebuyCount += 1;
      this.lastEventText = `${seat.nickname || `Kursi ${seatIndex + 1}`} mengisi ulang +${this.initialChips} chip.`;
      this.emitState();
      return { ok: true };
    }

    // Aksi fase taruhan
    if (
      action.type === 'place_bet' ||
      action.type === 'clear_bet' ||
      action.type === 'rebet' ||
      action.type === 'confirm_bet'
    ) {
      if (this.subPhase !== 'betting') {
        return { ok: false, error: 'Taruhan hanya dapat dipasang pada fase taruhan.' };
      }
      if (!seat.participating) {
        return { ok: false, error: 'Anda akan ikut pada ronde berikutnya.' };
      }
      if (seat.betConfirmed) {
        return { ok: false, error: 'Taruhan Anda sudah dikunci untuk ronde ini.' };
      }

      if (action.type === 'place_bet') {
        const amount = Math.floor(Number(action.amount));
        if (!Number.isFinite(amount) || amount <= 0) {
          return { ok: false, error: 'Nominal chip tidak valid.' };
        }
        if (seat.chips < amount) {
          return { ok: false, error: 'Saldo chip tidak mencukupi.' };
        }
        if (seat.pendingBet + amount > BLACKJACK_MAX_BET) {
          return {
            ok: false,
            error: `Maksimal taruhan per ronde adalah $${BLACKJACK_MAX_BET}.`,
          };
        }
        seat.chips -= amount;
        seat.pendingBet += amount;
        this.syncHumanWallet(seat);
        this.lastEventText = `${seat.nickname || `Kursi ${seatIndex + 1}`} menambah taruhan +$${amount} (Total $${seat.pendingBet}).`;
        this.emitState();
        return { ok: true };
      }

      if (action.type === 'clear_bet') {
        if (seat.pendingBet > 0) {
          seat.chips += seat.pendingBet;
          seat.pendingBet = 0;
          this.syncHumanWallet(seat);
          this.emitState();
        }
        return { ok: true };
      }

      if (action.type === 'rebet') {
        seat.chips += seat.pendingBet;
        seat.pendingBet = 0;
        const target = Math.min(
          BLACKJACK_MAX_BET,
          Math.max(BLACKJACK_MIN_BET, seat.lastBet || BLACKJACK_MIN_BET * 2),
          seat.chips
        );
        if (target <= 0) {
          this.syncHumanWallet(seat);
          return { ok: false, error: 'Chip tidak cukup untuk taruhan ulang.' };
        }
        seat.chips -= target;
        seat.pendingBet = target;
        this.syncHumanWallet(seat);
        this.emitState();
        return { ok: true };
      }

      // confirm_bet (izinkan All-In bila sisa saldo di bawah minimum bet)
      const isAllIn = seat.pendingBet > 0 && seat.chips === 0;
      if (seat.pendingBet < BLACKJACK_MIN_BET && !isAllIn) {
        return {
          ok: false,
          error: `Pasang taruhan minimal $${BLACKJACK_MIN_BET} terlebih dahulu.`,
        };
      }
      seat.lastBet = seat.pendingBet;
      seat.betConfirmed = true;
      this.lastEventText = `${seat.nickname || `Kursi ${seatIndex + 1}`} mengunci taruhan $${seat.pendingBet}.`;
      if (!this.checkAllBetsConfirmed()) {
        this.emitState();
      }
      return { ok: true };
    }

    // Aksi giliran bermain (hit, stand, double, split)
    if (this.subPhase !== 'player_turn') {
      return { ok: false, error: 'Belum masuk fase giliran pemain.' };
    }
    if (this.activeTurnSeat !== seatIndex) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }

    return this.executePlayerActionInternal(seatIndex, action.type);
  }

  private executePlayerActionInternal(
    seatIndex: SeatIndex,
    actionType: 'hit' | 'stand' | 'double' | 'split'
  ): GameActionResult {
    const seat = this.seats[seatIndex];
    const hand = seat.hands[this.activeHandIndex];
    if (!hand) {
      return { ok: false, error: 'Tangan aktif tidak ditemukan.' };
    }

    const avail = this.computeAvailableActionsForSeat(seatIndex);
    const playerName = seat.nickname || `Kursi ${seatIndex + 1}`;

    if (actionType === 'hit') {
      if (!avail.canHit) return { ok: false, error: 'Tidak dapat Hit pada kondisi ini.' };
      const drawn = this.shoe.draw(true);
      hand.cards.push(drawn);
      const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);

      if (ev.isBust) {
        hand.isStood = true;
        hand.outcome = 'bust';
        this.lastEventText = `${playerName} Hit ${formatCardShort(drawn)} — BUST (${ev.total})!`;
        this.advanceToNextTurn();
        return { ok: true };
      }

      if (ev.total === 21) {
        hand.isStood = true;
        this.lastEventText = `${playerName} Hit ${formatCardShort(drawn)} — 21!`;
        this.advanceToNextTurn();
        return { ok: true };
      }

      this.lastEventText = `${playerName} Hit ${formatCardShort(drawn)} (Total ${ev.total}).`;
      if (!this.isPaused) {
        this.armTurnTimer(BLACKJACK_TURN_TIME_MS);
      }
      this.emitState();
      if (!this.isPaused && this.isBotControlled(seat)) {
        this.scheduleActiveBotAction();
      }
      return { ok: true };
    }

    if (actionType === 'stand') {
      if (!avail.canStand) return { ok: false, error: 'Tidak dapat Stand pada kondisi ini.' };
      const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
      hand.isStood = true;
      this.lastEventText = `${playerName} Stand di ${ev.total}.`;
      this.advanceToNextTurn();
      return { ok: true };
    }

    if (actionType === 'double') {
      if (!avail.canDouble) {
        return {
          ok: false,
          error: 'Double Down hanya bisa pada 2 kartu awal dengan saldo chip mencukupi.',
        };
      }
      seat.chips -= hand.bet;
      this.syncHumanWallet(seat);
      hand.bet *= 2;
      hand.isDoubled = true;
      const drawn = this.shoe.draw(true);
      hand.cards.push(drawn);
      hand.isStood = true;

      const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
      if (ev.isBust) {
        hand.outcome = 'bust';
        this.lastEventText = `${playerName} Double Down ($${hand.bet}) & menarik ${formatCardShort(drawn)} — BUST (${ev.total})!`;
      } else {
        this.lastEventText = `${playerName} Double Down ($${hand.bet}) & menarik ${formatCardShort(drawn)} (Total ${ev.total}).`;
      }

      this.advanceToNextTurn();
      return { ok: true };
    }

    if (actionType === 'split') {
      if (!avail.canSplit) {
        return {
          ok: false,
          error: 'Split hanya bisa dilakukan pada 2 kartu kembar dengan saldo chip mencukupi.',
        };
      }

      const [cardA, cardB] = hand.cards;
      const isSplittingAces = cardA.rank === 'A';
      const splitBet = hand.bet;
      seat.chips -= splitBet;
      this.syncHumanWallet(seat);

      const drawnA = this.shoe.draw(true);
      const drawnB = this.shoe.draw(true);

      const hand1: InternalHand = {
        cards: [cardA, drawnA],
        bet: splitBet,
        isDoubled: false,
        isSplitHand: true,
        isStood: isSplittingAces || evaluateBlackjackHand([cardA, drawnA], true).total === 21,
        outcome: 'pending',
        payout: 0,
      };
      const hand2: InternalHand = {
        cards: [cardB, drawnB],
        bet: splitBet,
        isDoubled: false,
        isSplitHand: true,
        isStood: isSplittingAces || evaluateBlackjackHand([cardB, drawnB], true).total === 21,
        outcome: 'pending',
        payout: 0,
      };

      seat.hands.splice(this.activeHandIndex, 1, hand1, hand2);
      this.lastEventText = `${playerName} Split ${cardA.rank}-${cardB.rank}! (${formatCardShort(drawnA)} & ${formatCardShort(drawnB)})`;

      // Cek apakah hand1 masih bisa dimainkan; bila sudah auto-stand (Split Aces / 21), lanjut otomatis
      if (hand1.isStood) {
        this.advanceToNextTurn();
        return { ok: true };
      }

      if (!this.isPaused) {
        this.armTurnTimer(BLACKJACK_TURN_TIME_MS);
      }
      this.emitState();
      if (!this.isPaused && this.isBotControlled(seat)) {
        this.scheduleActiveBotAction();
      }
      return { ok: true };
    }

    return { ok: false, error: 'Aksi tidak dikenali.' };
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): BlackjackClientState {
    // Privasi ketat: hole card Dealer TIDAK PERNAH dikirim ke client sebelum dealerHoleRevealed = true!
    const visibleDealerCards: VisiblePlayingCard[] = this.dealerCards.map((card, idx) => {
      if (idx === 1 && !this.dealerHoleRevealed) {
        return { id: 'dealer-hole-card', hidden: true as const };
      }
      return { ...card };
    });

    const revealedDealerCards: PlayingCard[] = this.dealerHoleRevealed
      ? this.dealerCards
      : this.dealerCards.slice(0, 1);

    const dealerVisibleEval =
      revealedDealerCards.length > 0
        ? evaluateBlackjackHand(revealedDealerCards, false)
        : { total: 0, isSoft: false, isBust: false, isBlackjack: false };

    const seatsView: BlackjackSeatView[] = this.seats.map((seat) => {
      const handsView: BlackjackHandView[] = seat.hands.map((hand, handIndex) => {
        const ev = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
        return {
          handIndex,
          cards: hand.cards.map((c) => ({ ...c })),
          bet: hand.bet,
          total: ev.total,
          isSoft: ev.isSoft,
          isBust: ev.isBust,
          isBlackjack: ev.isBlackjack,
          isDoubled: hand.isDoubled,
          isSplitHand: hand.isSplitHand,
          isStood: hand.isStood,
          outcome: hand.outcome,
          payout: hand.payout,
          netProfit: hand.outcome === 'pending' ? 0 : hand.payout - hand.bet,
        };
      });

      return {
        seatIndex: seat.seatIndex,
        playerId: seat.playerId,
        nickname: seat.nickname,
        isBot: seat.isBot,
        botDifficulty: seat.botDifficulty,
        botTakeover: seat.botTakeover,
        connected: seat.connected,
        chips: seat.chips,
        pendingBet: seat.pendingBet,
        lastBet: seat.lastBet,
        betConfirmed: seat.betConfirmed,
        participating: seat.participating,
        hands: handsView,
        activeHandIndex: seat.activeHandIndex,
        roundsWon: seat.roundsWon,
        roundsPlayed: seat.roundsPlayed,
        netSessionProfit: seat.netSessionProfit,
        rebuyCount: seat.rebuyCount,
      };
    });

    const turnRemainingMs = this.isPaused
      ? this.pausedRemainingMs
      : this.turnDeadlineAt !== null
      ? Math.max(0, this.turnDeadlineAt - Date.now())
      : null;

    return {
      gameId: BLACKJACK_GAME_ID,
      tableId: this.tableId,
      phase: this.getPhase(),
      subPhase: this.subPhase,
      roundNumber: this.roundNumber,
      shoeRemaining: this.shoe.remaining,
      shoeTotal: this.shoe.totalCards,
      cutCardRemaining: this.shoe.cutCardRemaining,
      reshuffleNotice: this.reshuffleNotice,
      runningCount: this.shoe.publicRunningCount,
      trueCount: this.shoe.roundedTrueCount,
      dealer: {
        cards: visibleDealerCards,
        holeRevealed: this.dealerHoleRevealed,
        visibleTotal: dealerVisibleEval.total,
        visibleIsSoft: dealerVisibleEval.isSoft,
        isBust: this.dealerHoleRevealed ? dealerVisibleEval.isBust : false,
        isBlackjack: this.dealerHoleRevealed ? dealerVisibleEval.isBlackjack : false,
      },
      seats: seatsView,
      activeTurnSeat: this.activeTurnSeat,
      activeHandIndex: this.activeHandIndex,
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
