import {
  BaseGameEngine,
  canPlayColorCard,
  CardColor,
  COLOR_CARD_COLOR_LABELS_ID,
  COLOR_CARD_COLORS,
  COLOR_CARDS_GAME_ID,
  COLOR_CARDS_INITIAL_HAND_SIZE,
  COLOR_CARDS_TURN_TIME_MS,
  COLOR_CARDS_UNO_WINDOW_MS,
  ColorCard,
  ColorCardsAction,
  ColorCardsClientState,
  ColorCardsEffectType,
  ColorCardsMoveRecord,
  ColorCardsRoundSummary,
  ColorCardsSeatView,
  ColorCardsStandingEntry,
  ColorCardsUnoAlert,
  CpuDifficulty,
  createColorCardsDeck,
  EngineCallbacks,
  GameActionResult,
  getColorCardDisplayLabel,
  getColorCardsHandPoints,
  getPlayableColorCards,
  isWildCard,
  SeatIndex,
  SeatInfo,
  sortColorCardsHand,
  TurnDirection,
} from '@3dgames/shared';
import { getColorCardsBotStrategy } from './ai';

interface InternalColorCardsSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isActive: boolean;
  hand: ColorCard[];
  score: number;
  wins: number;
  lastActionText: string | null;
  estimatedVoidColors: Set<CardColor>;
}

interface InternalUnoAlert {
  seatIndex: SeatIndex;
  deadline: number;
  remainingMsOnPause: number | null;
  called: boolean;
  catchable: boolean;
  windowTimer: NodeJS.Timeout | null;
  botUnoTimer: NodeJS.Timeout | null;
  botCatchTimer: NodeJS.Timeout | null;
}

export interface ColorCardsEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi deterministik */
  instantMode?: boolean;
  /** RNG opsional untuk pengocokan dek & AI deterministik */
  rng?: () => number;
  /** Dek terurut opsional (108 kartu) untuk skenario pengujian deterministik */
  scriptedDeck?: ColorCard[];
}

const BOT_PLAY_DELAY_MS = 820;
const BOT_POST_DRAW_DELAY_MS = 560;
const MAX_DISCARD_PREVIEW = 8;

function isValidCardColor(raw: unknown): raw is CardColor {
  return raw === 'red' || raw === 'blue' || raw === 'green' || raw === 'yellow';
}

export class ColorCardsEngine
  implements BaseGameEngine<ColorCardsAction, ColorCardsClientState>
{
  readonly gameId = COLOR_CARDS_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private scriptedDeck: ColorCard[] | null;

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private seats: InternalColorCardsSeat[];
  private activeSeats: SeatIndex[] = [];

  private drawPile: ColorCard[] = [];
  private discardPile: ColorCard[] = [];
  /** Semua kartu yang telah muncul di Discard Pile ronde ini (untuk card-counting Unbeatable AI) */
  private seenDiscards: ColorCard[] = [];
  private direction: TurnDirection = 1;
  private currentTurn: SeatIndex = 0;
  private activeColor: CardColor = 'red';
  private pendingDrawStack = 0;
  private drawnPlayableCardId: string | null = null;
  private lastRoundWinner: SeatIndex | null = null;

  private unoAlerts = new Map<SeatIndex, InternalUnoAlert>();

  private moveSeq = 0;
  private reverseSeq = 0;
  private effectSeq = 0;
  private lastEffect: ColorCardsEffectType | null = null;
  private lastMove: ColorCardsMoveRecord | null = null;
  private lastEventText: string | null = null;
  private roundSummary: ColorCardsRoundSummary | null = null;

  private turnTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private turnDeadline: number | null = null;
  private isPaused = false;
  private pausedRemainingMs: number | null = null;
  private pauseReason?: string;
  private destroyed = false;

  constructor(
    tableId: string,
    callbacks: EngineCallbacks,
    options?: ColorCardsEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.rng = options?.rng ?? Math.random;
    this.scriptedDeck = options?.scriptedDeck ? [...options.scriptedDeck] : null;

    this.seats = ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => ({
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botDifficulty: undefined,
      botTakeover: false,
      connected: false,
      isActive: false,
      hand: [],
      score: 0,
      wins: 0,
      lastActionText: null,
      estimatedVoidColors: new Set<CardColor>(),
    }));
  }

  getPhase(): 'waiting' | 'playing' | 'round_end' {
    return this.phase;
  }

  getScores(): Record<SeatIndex, number> {
    return {
      0: this.seats[0].score,
      1: this.seats[1].score,
      2: this.seats[2].score,
      3: this.seats[3].score,
    };
  }

  syncSeats(seats: SeatInfo[]): void {
    for (const info of seats) {
      const target = this.seats[info.seatIndex];
      if (!target) continue;
      target.playerId = info.playerId;
      target.nickname = info.nickname;
      target.isBot = info.isBot;
      target.botDifficulty = info.botDifficulty;
      target.botTakeover = info.botTakeover;
      target.connected = info.connected;
    }
  }

  canStart(): boolean {
    const seatedCount = this.seats.filter((s) => s.playerId !== null).length;
    return seatedCount >= 2;
  }

  startGame(): void {
    if (!this.canStart()) return;
    this.roundNumber = 0;
    this.lastRoundWinner = null;
    for (const seat of this.seats) {
      seat.score = 0;
      seat.wins = 0;
    }
    this.startRound();
  }

  startNextRound(): void {
    if (!this.canStart()) return;
    this.startRound();
  }

  /** Helper uji: atur dek terurut 108 kartu sebelum startGame / startNextRound */
  setScriptedDeck(deck: ColorCard[]): void {
    this.scriptedDeck = [...deck];
  }

  /** Helper uji: paksa jendela 3 detik UNO! habis agar lawan dapat menekan "Tangkap!" */
  expireUnoWindowForTest(seatIndex: SeatIndex): boolean {
    const alert = this.unoAlerts.get(seatIndex);
    if (!alert || alert.called) return false;
    alert.deadline = Date.now() - 1;
    alert.catchable = true;
    return true;
  }

  /** Helper uji: jalankan 1 langkah bot saat instantMode */
  stepBotIfNeeded(): boolean {
    if (this.phase !== 'playing' || this.isPaused) return false;

    // Cek apakah ada bot yang bisa menangkap lawan lupa UNO! lebih dulu
    for (const [targetSeat, alert] of this.unoAlerts.entries()) {
      if (!alert.called && alert.catchable) {
        for (const seatIdx of this.activeSeats) {
          if (seatIdx === targetSeat) continue;
          const seat = this.seats[seatIdx];
          if (!seat.isBot && !seat.botTakeover) continue;
          const strategy = getColorCardsBotStrategy(seat.botDifficulty ?? 'medium');
          if (strategy.shouldCatchForgotUno(this.rng)) {
            const res = this.handleAction(seatIdx, { type: 'catch_uno', targetSeat });
            if (res.ok) return true;
          }
        }
      }
    }

    const seat = this.seats[this.currentTurn];
    if (!seat || (!seat.isBot && !seat.botTakeover)) return false;
    this.executeBotTurn(this.currentTurn);
    return true;
  }

  /** Helper uji: inspeksi jumlah total kartu (tangan + drawPile + discardPile) */
  getTotalCardsInPlay(): number {
    let total = this.drawPile.length + this.discardPile.length;
    for (const seat of this.seats) {
      total += seat.hand.length;
    }
    return total;
  }

  private getTopDiscard(): ColorCard | null {
    return this.discardPile.length > 0
      ? this.discardPile[this.discardPile.length - 1]
      : null;
  }

  private getNextSeat(
    fromSeat: SeatIndex,
    steps = 1,
    dir: TurnDirection = this.direction
  ): SeatIndex {
    const n = this.activeSeats.length;
    if (n === 0) return fromSeat;
    const curIdx = this.activeSeats.indexOf(fromSeat);
    const startIdx = curIdx >= 0 ? curIdx : 0;
    const nextIdx = (((startIdx + dir * steps) % n) + n) % n;
    return this.activeSeats[nextIdx];
  }

  private shuffleCards(cards: ColorCard[]): ColorCard[] {
    const copy = cards.map((c) => ({ ...c }));
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  private buildRoundDeck(): { deck: ColorCard[]; isScripted: boolean } {
    if (this.scriptedDeck && this.scriptedDeck.length > 0) {
      const deck = this.scriptedDeck.map((c) => ({ ...c }));
      this.scriptedDeck = null;
      return { deck, isScripted: true };
    }
    return { deck: this.shuffleCards(createColorCardsDeck()), isScripted: false };
  }

  private startRound(): void {
    this.clearTimers();
    this.clearAllUnoAlerts();

    this.roundNumber += 1;
    this.turnCount = 0;
    this.direction = 1;
    this.pendingDrawStack = 0;
    this.drawnPlayableCardId = null;
    this.lastMove = null;
    this.lastEffect = null;
    this.roundSummary = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;
    this.discardPile = [];
    this.seenDiscards = [];

    this.activeSeats = this.seats
      .filter((s) => s.playerId !== null)
      .map((s) => s.seatIndex);

    if (this.activeSeats.length < 2) {
      this.phase = 'waiting';
      this.callbacks.onStateChange();
      return;
    }

    for (const seat of this.seats) {
      seat.isActive = seat.playerId !== null;
      seat.hand = [];
      seat.lastActionText = null;
      seat.estimatedVoidColors.clear();
    }

    const { deck, isScripted } = this.buildRoundDeck();
    let cursor = 0;

    // Bagi 7 kartu awal per pemain aktif
    for (const seatIdx of this.activeSeats) {
      const dealt = deck.slice(cursor, cursor + COLOR_CARDS_INITIAL_HAND_SIZE);
      cursor += COLOR_CARDS_INITIAL_HAND_SIZE;
      this.seats[seatIdx].hand = sortColorCardsHand(dealt);
    }

    this.drawPile = deck.slice(cursor);

    // Pilih kartu awal Discard Pile (untuk dek acak, pilih kartu angka berwarna agar pembukaan bersih & adil)
    let starterIdx = 0;
    if (!isScripted) {
      const numIdx = this.drawPile.findIndex(
        (c) => c.color !== 'wild' && c.value !== 'skip' && c.value !== 'reverse' && c.value !== 'draw2'
      );
      if (numIdx >= 0) {
        starterIdx = numIdx;
      }
    } else if (this.drawPile[0]?.value === 'wild4') {
      const safeIdx = this.drawPile.findIndex((c) => c.value !== 'wild4');
      if (safeIdx >= 0) starterIdx = safeIdx;
    }

    const [starterCard] = this.drawPile.splice(starterIdx, 1);
    if (starterCard) {
      this.discardPile.push(starterCard);
      this.seenDiscards.push(starterCard);
      this.activeColor =
        starterCard.color === 'wild'
          ? COLOR_CARD_COLORS[Math.floor(this.rng() * COLOR_CARD_COLORS.length)] ?? 'red'
          : starterCard.color;
    } else {
      this.activeColor = 'red';
    }

    // Tentukan pemain pertama (pemenang ronde sebelumnya atau kursi aktif pertama)
    if (this.lastRoundWinner !== null && this.activeSeats.includes(this.lastRoundWinner)) {
      this.currentTurn = this.lastRoundWinner;
    } else {
      this.currentTurn = this.activeSeats[0];
    }

    this.phase = 'playing';
    const openerName =
      this.seats[this.currentTurn].nickname || `Kursi ${this.currentTurn + 1}`;
    const starterLabel = starterCard ? getColorCardDisplayLabel(starterCard) : '-';
    this.lastEventText = `Ronde ${this.roundNumber} dimulai! Kartu awal: ${starterLabel} · Giliran ${openerName}.`;
    this.callbacks.onSystemMessage(this.lastEventText);

    this.beginTurn();
  }

  private drawFromPile(count: number): { cards: ColorCard[]; reshuffled: boolean } {
    const drawn: ColorCard[] = [];
    let reshuffled = false;

    for (let i = 0; i < count; i++) {
      if (this.drawPile.length === 0) {
        if (this.discardPile.length > 1) {
          const top = this.discardPile[this.discardPile.length - 1];
          const toRecycle = this.discardPile.slice(0, -1);
          this.drawPile = this.shuffleCards(toRecycle);
          this.discardPile = [top];
          reshuffled = true;
        } else {
          // Tidak ada kartu tersisa sama sekali di Draw Pile maupun Discard Pile
          break;
        }
      }
      const next = this.drawPile.shift();
      if (next) drawn.push(next);
    }

    if (reshuffled) {
      this.effectSeq += 1;
      this.lastEffect = 'reshuffle';
      this.callbacks.onSystemMessage(
        'Draw Pile habis — Discard Pile dikocok ulang menjadi Draw Pile baru!'
      );
    }

    return { cards: drawn, reshuffled };
  }

  private clearUnoAlert(seatIndex: SeatIndex): void {
    const alert = this.unoAlerts.get(seatIndex);
    if (!alert) return;
    if (alert.windowTimer) clearTimeout(alert.windowTimer);
    if (alert.botUnoTimer) clearTimeout(alert.botUnoTimer);
    if (alert.botCatchTimer) clearTimeout(alert.botCatchTimer);
    this.unoAlerts.delete(seatIndex);
  }

  private clearAllUnoAlerts(): void {
    for (const seatIdx of Array.from(this.unoAlerts.keys())) {
      this.clearUnoAlert(seatIdx);
    }
  }

  private openUnoWindow(seatIndex: SeatIndex, preCalled: boolean): void {
    this.clearUnoAlert(seatIndex);
    const seat = this.seats[seatIndex];
    if (!seat || seat.hand.length !== 1) return;

    if (preCalled) {
      this.unoAlerts.set(seatIndex, {
        seatIndex,
        deadline: Date.now(),
        remainingMsOnPause: null,
        called: true,
        catchable: false,
        windowTimer: null,
        botUnoTimer: null,
        botCatchTimer: null,
      });
      this.effectSeq += 1;
      this.lastEffect = 'uno_called';
      const name = seat.nickname || `Kursi ${seatIndex + 1}`;
      seat.lastActionText = 'UNO! ✓';
      this.callbacks.onSystemMessage(`🔥 UNO! ${name} tinggal 1 kartu!`);
      return;
    }

    const deadline = Date.now() + COLOR_CARDS_UNO_WINDOW_MS;
    const alert: InternalUnoAlert = {
      seatIndex,
      deadline,
      remainingMsOnPause: null,
      called: false,
      catchable: false,
      windowTimer: null,
      botUnoTimer: null,
      botCatchTimer: null,
    };
    this.unoAlerts.set(seatIndex, alert);

    // Dalam instantMode (tes/simulasi), CPU langsung memutuskan apakah ingat atau lupa tekan UNO!
    if (this.instantMode) {
      if (seat.isBot || seat.botTakeover) {
        const strategy = getColorCardsBotStrategy(seat.botDifficulty ?? 'medium');
        if (strategy.shouldRememberUno(this.rng)) {
          alert.called = true;
          alert.catchable = false;
          seat.lastActionText = 'UNO! ✓';
        } else {
          // Lupa tekan UNO! -> bisa ditangkap lawan
          alert.deadline = Date.now() - 1;
          alert.catchable = true;
        }
      }
      return;
    }

    // Timer 3 detik: setelah lewat tanpa tekan UNO!, status berubah menjadi catchable ("Tangkap!")
    this.armUnoWindowTimer(alert, COLOR_CARDS_UNO_WINDOW_MS);

    // Jika kursi ini CPU, jadwalkan peluang tekan "UNO!" sesuai tingkat kesulitan
    if (seat.isBot || seat.botTakeover) {
      const diff = seat.botDifficulty ?? 'medium';
      const strategy = getColorCardsBotStrategy(diff);
      if (strategy.shouldRememberUno(this.rng)) {
        const delayMs =
          diff === 'unbeatable'
            ? 280 + Math.floor(this.rng() * 250)
            : diff === 'hard'
            ? 450 + Math.floor(this.rng() * 400)
            : diff === 'medium'
            ? 850 + Math.floor(this.rng() * 800)
            : 1450 + Math.floor(this.rng() * 1100);

        alert.botUnoTimer = setTimeout(() => {
          if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
          this.handleAction(seatIndex, { type: 'call_uno' });
        }, delayMs);
      }
    }
  }

  private armUnoWindowTimer(alert: InternalUnoAlert, durationMs: number): void {
    if (alert.windowTimer) {
      clearTimeout(alert.windowTimer);
      alert.windowTimer = null;
    }
    alert.deadline = Date.now() + durationMs;
    alert.windowTimer = setTimeout(() => {
      alert.windowTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      const seat = this.seats[alert.seatIndex];
      if (!seat || seat.hand.length !== 1 || alert.called) return;

      alert.catchable = true;
      const name = seat.nickname || `Kursi ${alert.seatIndex + 1}`;
      this.lastEventText = `⚠️ ${name} lupa tekan UNO! Lawan bisa menekan "Tangkap!" (+2 kartu)!`;
      this.callbacks.onStateChange();

      this.scheduleBotUnoCatch(alert);
    }, Math.max(50, durationMs));
  }

  private scheduleBotUnoCatch(alert: InternalUnoAlert): void {
    if (this.instantMode || this.destroyed || this.isPaused) return;
    if (alert.botCatchTimer) {
      clearTimeout(alert.botCatchTimer);
      alert.botCatchTimer = null;
    }

    // Cari bot lawan tercepat yang mau menekan "Tangkap!"
    let fastestSeat: SeatIndex | null = null;
    let fastestDelay = Infinity;

    for (const seatIdx of this.activeSeats) {
      if (seatIdx === alert.seatIndex) continue;
      const opp = this.seats[seatIdx];
      if (!opp.isBot && !opp.botTakeover) continue;
      const diff = opp.botDifficulty ?? 'medium';
      const strategy = getColorCardsBotStrategy(diff);
      if (!strategy.shouldCatchForgotUno(this.rng)) continue;

      const delay =
        diff === 'unbeatable'
          ? 240 + Math.floor(this.rng() * 180)
          : diff === 'hard'
          ? 420 + Math.floor(this.rng() * 280)
          : diff === 'medium'
          ? 1100 + Math.floor(this.rng() * 700)
          : 1900 + Math.floor(this.rng() * 900);

      if (delay < fastestDelay) {
        fastestDelay = delay;
        fastestSeat = seatIdx;
      }
    }

    if (fastestSeat === null) return;
    const catcherSeat = fastestSeat;
    alert.botCatchTimer = setTimeout(() => {
      alert.botCatchTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      this.handleAction(catcherSeat, {
        type: 'catch_uno',
        targetSeat: alert.seatIndex,
      });
    }, fastestDelay);
  }

  private beginTurn(): void {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing') return;

    if (this.isPaused) {
      this.turnDeadline = null;
      this.callbacks.onStateChange();
      return;
    }

    const seat = this.seats[this.currentTurn];
    if (!seat || !seat.isActive) {
      this.currentTurn = this.getNextSeat(this.currentTurn, 1);
    }

    const activeSeat = this.seats[this.currentTurn];
    const isBotControlled = activeSeat.isBot || activeSeat.botTakeover;
    const duration = this.pausedRemainingMs ?? COLOR_CARDS_TURN_TIME_MS;
    this.pausedRemainingMs = null;

    if (this.instantMode) {
      this.turnDeadline = null;
      this.callbacks.onStateChange();
      return;
    }

    this.turnDeadline = Date.now() + duration;
    this.callbacks.onStateChange();

    if (isBotControlled) {
      const delay =
        this.drawnPlayableCardId !== null
          ? BOT_POST_DRAW_DELAY_MS
          : BOT_PLAY_DELAY_MS + Math.floor(this.rng() * 240);
      this.botTimer = setTimeout(() => {
        this.botTimer = null;
        if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
        this.executeBotTurn(this.currentTurn);
      }, delay);
    } else {
      this.turnTimer = setTimeout(() => {
        this.turnTimer = null;
        if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
        this.handleHumanTimeout(this.currentTurn);
      }, duration);
    }
  }

  private handleHumanTimeout(seatIndex: SeatIndex): void {
    if (this.currentTurn !== seatIndex || this.phase !== 'playing') return;

    // Jika sedang memilih main/pass setelah ambil kartu -> auto Pass
    if (this.drawnPlayableCardId) {
      this.handleAction(seatIndex, { type: 'pass_drawn' });
      return;
    }

    // Jika ada stack +2 -> ambil stack
    if (this.pendingDrawStack > 0) {
      this.handleAction(seatIndex, { type: 'draw' });
      return;
    }

    // Auto mainkan kartu sah pertama atau ambil kartu
    const seat = this.seats[seatIndex];
    const playable = getPlayableColorCards(
      seat.hand,
      this.getTopDiscard(),
      this.activeColor,
      this.pendingDrawStack,
      null
    );
    if (playable.length > 0) {
      const card = playable[0];
      const chosenColor = isWildCard(card)
        ? COLOR_CARD_COLORS[Math.floor(this.rng() * COLOR_CARD_COLORS.length)]
        : undefined;
      this.handleAction(seatIndex, { type: 'play', cardId: card.id, chosenColor });
    } else {
      this.handleAction(seatIndex, { type: 'draw' });
    }
  }

  private executeBotTurn(seatIndex: SeatIndex): void {
    if (this.phase !== 'playing' || this.currentTurn !== seatIndex) return;
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isActive) return;

    const topDiscard = this.getTopDiscard();
    const playableCards = getPlayableColorCards(
      seat.hand,
      topDiscard,
      this.activeColor,
      this.pendingDrawStack,
      this.drawnPlayableCardId
    );

    const strategy = getColorCardsBotStrategy(seat.botDifficulty ?? 'medium');
    const action = strategy.chooseAction({
      seatIndex,
      difficulty: seat.botDifficulty ?? 'medium',
      hand: seat.hand,
      playableCards,
      topDiscard,
      activeColor: this.activeColor,
      direction: this.direction,
      activeSeats: this.activeSeats,
      nextSeat: this.getNextSeat(seatIndex, 1),
      prevSeat: this.getNextSeat(seatIndex, -1),
      pendingDrawStack: this.pendingDrawStack,
      drawnPlayableCardId: this.drawnPlayableCardId,
      opponents: this.activeSeats
        .filter((idx) => idx !== seatIndex)
        .map((idx) => ({
          seatIndex: idx,
          handCount: this.seats[idx].hand.length,
          estimatedVoidColors: Array.from(this.seats[idx].estimatedVoidColors),
          unoSafe: Boolean(this.unoAlerts.get(idx)?.called),
        })),
      seenDiscards: this.seenDiscards,
      drawPileCount: this.drawPile.length,
      rng: this.rng,
    });

    const res = this.handleAction(seatIndex, action);
    if (!res.ok) {
      // Fallback aman agar bot tidak pernah macet
      if (this.drawnPlayableCardId) {
        this.handleAction(seatIndex, { type: 'pass_drawn' });
      } else {
        this.handleAction(seatIndex, { type: 'draw' });
      }
    }
  }

  handleAction(seatIndex: SeatIndex, action: ColorCardsAction): GameActionResult {
    if (this.destroyed) {
      return { ok: false, error: 'Meja sudah ditutup.' };
    }
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan belum dimulai.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda.' };
    }

    const seat = this.seats[seatIndex];
    if (!seat || !seat.isActive) {
      return { ok: false, error: 'Kursi tidak aktif di ronde ini.' };
    }

    if (action.type === 'call_uno') {
      return this.handleCallUno(seatIndex);
    }

    if (action.type === 'catch_uno') {
      return this.handleCatchUno(seatIndex, action.targetSeat);
    }

    if (this.currentTurn !== seatIndex) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }

    if (action.type === 'play') {
      return this.handlePlayCard(seatIndex, action.cardId, action.chosenColor, action.callUno);
    }

    if (action.type === 'draw') {
      return this.handleDrawCard(seatIndex);
    }

    if (action.type === 'pass_drawn') {
      return this.handlePassDrawn(seatIndex);
    }

    return { ok: false, error: 'Aksi Kartu Warna tidak dikenali.' };
  }

  private handleCallUno(seatIndex: SeatIndex): GameActionResult {
    const seat = this.seats[seatIndex];
    if (seat.hand.length !== 1) {
      return { ok: false, error: 'Tombol UNO! hanya aktif saat kartu Anda tersisa 1 lembar.' };
    }
    const alert = this.unoAlerts.get(seatIndex);
    if (!alert) {
      return { ok: false, error: 'Status UNO! tidak aktif.' };
    }
    if (alert.called) {
      return { ok: false, error: 'Anda sudah menekan UNO!.' };
    }

    alert.called = true;
    alert.catchable = false;
    if (alert.windowTimer) {
      clearTimeout(alert.windowTimer);
      alert.windowTimer = null;
    }
    if (alert.botUnoTimer) {
      clearTimeout(alert.botUnoTimer);
      alert.botUnoTimer = null;
    }
    if (alert.botCatchTimer) {
      clearTimeout(alert.botCatchTimer);
      alert.botCatchTimer = null;
    }

    const name = seat.nickname || `Kursi ${seatIndex + 1}`;
    seat.lastActionText = 'UNO! ✓';
    this.effectSeq += 1;
    this.lastEffect = 'uno_called';
    this.lastEventText = `🔥 UNO! ${name} mengamankan kartu terakhirnya!`;
    this.callbacks.onSystemMessage(this.lastEventText);
    this.callbacks.onStateChange();
    return { ok: true };
  }

  private handleCatchUno(catcherSeat: SeatIndex, targetSeat: SeatIndex): GameActionResult {
    if (catcherSeat === targetSeat) {
      return { ok: false, error: 'Tidak bisa menangkap diri sendiri.' };
    }
    const target = this.seats[targetSeat];
    if (!target || !target.isActive || target.hand.length !== 1) {
      return { ok: false, error: 'Target tidak sedang memiliki 1 kartu.' };
    }
    const alert = this.unoAlerts.get(targetSeat);
    if (!alert || alert.called) {
      return { ok: false, error: 'Pemain tersebut sudah aman menekan UNO!.' };
    }

    const now = Date.now();
    if (!alert.catchable && now < alert.deadline) {
      return {
        ok: false,
        error: 'Masih dalam jendela 3 detik bagi pemain untuk menekan UNO!.',
      };
    }

    // Tangkap berhasil! Penalti +2 kartu untuk pemain yang lupa UNO!
    this.clearUnoAlert(targetSeat);
    const { cards } = this.drawFromPile(2);
    target.hand = sortColorCardsHand([...target.hand, ...cards]);
    target.estimatedVoidColors.clear();

    const catcherName = this.seats[catcherSeat].nickname || `Kursi ${catcherSeat + 1}`;
    const targetName = target.nickname || `Kursi ${targetSeat + 1}`;
    target.lastActionText = 'Tertangkap! +2';
    this.seats[catcherSeat].lastActionText = 'Tangkap!';
    this.effectSeq += 1;
    this.lastEffect = 'uno_caught';
    this.lastEventText = `🚨 TANGKAP! ${catcherName} menangkap ${targetName} lupa UNO! (+${cards.length} kartu)`;
    this.callbacks.onSystemMessage(this.lastEventText);
    this.callbacks.onStateChange();
    return { ok: true };
  }

  private handlePlayCard(
    seatIndex: SeatIndex,
    cardId: string,
    chosenColor?: CardColor,
    callUno?: boolean
  ): GameActionResult {
    const seat = this.seats[seatIndex];
    const cardIdx = seat.hand.findIndex((c) => c.id === cardId);
    if (cardIdx < 0) {
      return { ok: false, error: 'Kartu tidak ditemukan di tangan Anda.' };
    }

    if (this.drawnPlayableCardId && this.drawnPlayableCardId !== cardId) {
      return {
        ok: false,
        error: 'Anda baru saja mengambil kartu — mainkan kartu tersebut atau tekan Pass.',
      };
    }

    const card = seat.hand[cardIdx];
    const topDiscard = this.getTopDiscard();
    if (!canPlayColorCard(card, topDiscard, this.activeColor, this.pendingDrawStack)) {
      return {
        ok: false,
        error:
          this.pendingDrawStack > 0
            ? `Sedang ada tumpukan +${this.pendingDrawStack}! Hanya kartu +2 yang boleh ditumpuk, atau klik Ambil.`
            : 'Kartu tidak cocok warna maupun angka/simbol dengan kartu teratas.',
      };
    }

    if (isWildCard(card) && !isValidCardColor(chosenColor)) {
      return { ok: false, error: 'Pilih warna aktif baru (Merah, Biru, Hijau, atau Kuning).' };
    }

    // Lepas kartu dari tangan & taruh ke Discard Pile
    seat.hand.splice(cardIdx, 1);
    this.discardPile.push(card);
    this.seenDiscards.push(card);
    this.drawnPlayableCardId = null;
    this.turnCount += 1;

    // Jika pemain memainkan kartu berwarna, warna itu tidak lagi void untuknya
    if (card.color !== 'wild') {
      seat.estimatedVoidColors.delete(card.color);
    }

    // Perbarui warna aktif
    const nextActiveColor: CardColor =
      card.color === 'wild' ? (chosenColor as CardColor) : card.color;
    this.activeColor = nextActiveColor;

    const playerName = seat.nickname || `Kursi ${seatIndex + 1}`;
    const cardLabel = getColorCardDisplayLabel(card);
    const colorLabel = COLOR_CARD_COLOR_LABELS_ID[nextActiveColor];

    // Jika kartu tangan tinggal 0 -> langsung MENANG!
    if (seat.hand.length === 0) {
      this.clearUnoAlert(seatIndex);
      this.moveSeq += 1;
      this.effectSeq += 1;
      this.lastEffect = card.value === 'wild4' ? 'wild4' : 'normal';
      this.lastMove = {
        moveSeq: this.moveSeq,
        seatIndex,
        nickname: playerName,
        card,
        activeColor: this.activeColor,
        effect: this.lastEffect,
        direction: this.direction,
        message: `${playerName} menghabiskan kartu terakhir (${cardLabel})!`,
      };
      this.finishRound(seatIndex);
      return { ok: true };
    }

    // Jika kartu tangan kini tepat 1 -> buka jendela 3 detik tombol "UNO!"
    if (seat.hand.length === 1) {
      this.openUnoWindow(seatIndex, Boolean(callUno));
    } else {
      this.clearUnoAlert(seatIndex);
    }

    // Terapkan efek kartu khusus
    let effect: ColorCardsEffectType = 'normal';
    let nextTurn = this.getNextSeat(seatIndex, 1);
    let targetSeat: SeatIndex | undefined;
    let penaltyCards: number | undefined;
    let message = `${playerName} memainkan ${cardLabel}.`;

    if (card.value === 'skip') {
      effect = 'skip';
      targetSeat = this.getNextSeat(seatIndex, 1);
      const skippedName = this.seats[targetSeat].nickname || `Kursi ${targetSeat + 1}`;
      this.seats[targetSeat].lastActionText = 'Dilewati ⊘';
      seat.lastActionText = 'Skip ⊘';
      nextTurn = this.getNextSeat(seatIndex, 2);
      message = `⊘ SKIP! ${playerName} melewati giliran ${skippedName}.`;
    } else if (card.value === 'reverse') {
      effect = 'reverse';
      this.direction = (this.direction * -1) as TurnDirection;
      this.reverseSeq += 1;
      if (this.activeSeats.length === 2) {
        // Aturan resmi 2 pemain: Reverse berfungsi seperti Skip!
        targetSeat = this.getNextSeat(seatIndex, 1);
        const skippedName = this.seats[targetSeat].nickname || `Kursi ${targetSeat + 1}`;
        this.seats[targetSeat].lastActionText = 'Reverse Skip ⇄';
        seat.lastActionText = 'Reverse ⇄ (Jalan Lagi)';
        nextTurn = seatIndex;
        message = `⇄ REVERSE (2 Pemain)! Arah berbalik & ${skippedName} dilewati — giliran ${playerName} lagi!`;
      } else {
        seat.lastActionText = 'Reverse ⇄';
        nextTurn = this.getNextSeat(seatIndex, 1);
        const dirText = this.direction === 1 ? 'Searah Jarum Jam' : 'Berlawanan Jarum Jam';
        message = `⇄ REVERSE! ${playerName} membalik arah putaran (${dirText}).`;
      }
    } else if (card.value === 'draw2') {
      const wasStacking = this.pendingDrawStack > 0;
      this.pendingDrawStack += 2;
      const victimSeat = this.getNextSeat(seatIndex, 1);
      const victim = this.seats[victimSeat];
      const victimName = victim.nickname || `Kursi ${victimSeat + 1}`;
      const victimCanStack = victim.hand.some((c) => c.value === 'draw2');

      if (victimCanStack) {
        // Lawan punya +2 -> beri kesempatan STACK +2 di atas +2!
        effect = wasStacking ? 'draw2_stack' : 'draw2';
        targetSeat = victimSeat;
        penaltyCards = this.pendingDrawStack;
        seat.lastActionText = wasStacking
          ? `STACK +${this.pendingDrawStack}!`
          : '+2!';
        nextTurn = victimSeat;
        message = wasStacking
          ? `⚡ STACK +2! Total tumpukan kini +${this.pendingDrawStack} menuju ${victimName}!`
          : `⚡ +2! ${victimName} bisa menumpuk +2 atau ambil ${this.pendingDrawStack} kartu!`;
      } else {
        // Lawan tidak punya +2 -> langsung ambil seluruh tumpukan & lewati gilirannya
        effect = wasStacking ? 'draw2_stack' : 'draw2';
        const totalDraw = this.pendingDrawStack;
        this.pendingDrawStack = 0;
        const { cards } = this.drawFromPile(totalDraw);
        victim.hand = sortColorCardsHand([...victim.hand, ...cards]);
        victim.estimatedVoidColors.clear();
        this.clearUnoAlert(victimSeat);

        targetSeat = victimSeat;
        penaltyCards = cards.length;
        seat.lastActionText = wasStacking ? `STACK +${totalDraw}!` : '+2!';
        victim.lastActionText = `Ambil +${cards.length}`;
        nextTurn = this.getNextSeat(seatIndex, 2);
        message = `💥 +${cards.length}! ${victimName} mengambil ${cards.length} kartu & gilirannya dilewati!`;
      }
    } else if (card.value === 'wild') {
      effect = 'wild';
      seat.lastActionText = `Wild → ${colorLabel}`;
      nextTurn = this.getNextSeat(seatIndex, 1);
      message = `🌈 WILD! ${playerName} mengubah warna aktif menjadi ${colorLabel}!`;
    } else if (card.value === 'wild4') {
      effect = 'wild4';
      const victimSeat = this.getNextSeat(seatIndex, 1);
      const victim = this.seats[victimSeat];
      const victimName = victim.nickname || `Kursi ${victimSeat + 1}`;
      const { cards } = this.drawFromPile(4);
      victim.hand = sortColorCardsHand([...victim.hand, ...cards]);
      victim.estimatedVoidColors.clear();
      this.clearUnoAlert(victimSeat);

      targetSeat = victimSeat;
      penaltyCards = cards.length;
      seat.lastActionText = `Wild +4 → ${colorLabel}`;
      victim.lastActionText = `Ambil +${cards.length}!`;
      nextTurn = this.getNextSeat(seatIndex, 2);
      message = `💥 WILD +4 (${colorLabel})! ${victimName} mengambil ${cards.length} kartu & dilewati!`;
    } else {
      seat.lastActionText = cardLabel;
    }

    this.moveSeq += 1;
    this.effectSeq += 1;
    this.lastEffect = effect;
    this.lastMove = {
      moveSeq: this.moveSeq,
      seatIndex,
      nickname: playerName,
      card,
      activeColor: this.activeColor,
      effect,
      targetSeat,
      penaltyCards,
      direction: this.direction,
      message,
    };
    this.lastEventText = message;
    this.currentTurn = nextTurn;

    this.beginTurn();
    return { ok: true };
  }

  private handleDrawCard(seatIndex: SeatIndex): GameActionResult {
    const seat = this.seats[seatIndex];
    const playerName = seat.nickname || `Kursi ${seatIndex + 1}`;

    // Kasus 1: Menyerap tumpukan +2 (memilih tidak stack)
    if (this.pendingDrawStack > 0) {
      const amount = this.pendingDrawStack;
      this.pendingDrawStack = 0;
      const { cards } = this.drawFromPile(amount);
      seat.hand = sortColorCardsHand([...seat.hand, ...cards]);
      seat.estimatedVoidColors.clear();
      this.clearUnoAlert(seatIndex);
      this.turnCount += 1;

      seat.lastActionText = `Ambil +${cards.length}`;
      this.effectSeq += 1;
      this.lastEffect = 'draw2';
      this.lastEventText = `💥 ${playerName} mengambil tumpukan +${cards.length} kartu & melewatkan giliran.`;
      this.currentTurn = this.getNextSeat(seatIndex, 1);
      this.beginTurn();
      return { ok: true };
    }

    // Kasus 2: Ambil 1 kartu normal dari Draw Pile
    if (this.drawnPlayableCardId !== null) {
      return {
        ok: false,
        error: 'Anda sudah mengambil 1 kartu — mainkan kartu tersebut atau tekan Pass.',
      };
    }

    // Catat warna aktif saat ini sebagai void color untuk estimasi AI Unbeatable
    seat.estimatedVoidColors.add(this.activeColor);

    const { cards } = this.drawFromPile(1);
    if (cards.length === 0) {
      // Semua kartu di tangan pemain -> pass aman
      seat.lastActionText = 'Lewat (Dek Kosong)';
      this.lastEventText = `Draw Pile kosong — giliran ${playerName} dilewati.`;
      this.currentTurn = this.getNextSeat(seatIndex, 1);
      this.beginTurn();
      return { ok: true };
    }

    const drawnCard = cards[0];
    seat.hand = sortColorCardsHand([...seat.hand, drawnCard]);
    this.clearUnoAlert(seatIndex);
    this.turnCount += 1;

    const topDiscard = this.getTopDiscard();
    if (canPlayColorCard(drawnCard, topDiscard, this.activeColor, 0)) {
      // Kartu baru diambil SAH -> pemain boleh langsung memainkannya atau Pass!
      this.drawnPlayableCardId = drawnCard.id;
      seat.lastActionText = 'Ambil 1 (Bisa Main!)';
      this.lastEventText = `${playerName} mengambil 1 kartu — kartu cocok, boleh langsung dimainkan atau Pass.`;
      this.beginTurn();
      return { ok: true };
    }

    // Kartu baru diambil tidak cocok -> giliran langsung berpindah
    seat.lastActionText = 'Ambil 1 Kartu';
    this.lastEventText = `${playerName} mengambil 1 kartu dari Draw Pile.`;
    this.currentTurn = this.getNextSeat(seatIndex, 1);
    this.beginTurn();
    return { ok: true };
  }

  private handlePassDrawn(seatIndex: SeatIndex): GameActionResult {
    if (!this.drawnPlayableCardId) {
      return { ok: false, error: 'Anda belum mengambil kartu sah untuk di-Pass.' };
    }
    const seat = this.seats[seatIndex];
    const playerName = seat.nickname || `Kursi ${seatIndex + 1}`;
    this.drawnPlayableCardId = null;
    seat.lastActionText = 'Pass';
    this.lastEventText = `${playerName} memilih Pass setelah mengambil kartu.`;
    this.currentTurn = this.getNextSeat(seatIndex, 1);
    this.beginTurn();
    return { ok: true };
  }

  private finishRound(winnerSeat: SeatIndex): void {
    this.clearTimers();
    this.clearAllUnoAlerts();
    this.phase = 'round_end';
    this.turnDeadline = null;
    this.drawnPlayableCardId = null;
    this.pendingDrawStack = 0;
    this.lastRoundWinner = winnerSeat;

    const winnerObj = this.seats[winnerSeat];
    const winnerName = winnerObj.nickname || `Kursi ${winnerSeat + 1}`;

    let pointsEarned = 0;
    for (const idx of this.activeSeats) {
      if (idx === winnerSeat) continue;
      pointsEarned += getColorCardsHandPoints(this.seats[idx].hand);
    }

    winnerObj.wins += 1;
    winnerObj.score += pointsEarned;

    const standings: ColorCardsStandingEntry[] = this.activeSeats
      .map((idx) => {
        const s = this.seats[idx];
        return {
          seatIndex: idx,
          nickname: s.nickname || `Kursi ${idx + 1}`,
          isBot: s.isBot,
          remainingCards: s.hand.length,
          remainingPoints: getColorCardsHandPoints(s.hand),
          totalScore: s.score,
          wins: s.wins,
          isWinner: idx === winnerSeat,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        return a.remainingCards - b.remainingCards || a.remainingPoints - b.remainingPoints;
      });

    const message = `🏆 ${winnerName} MENANG 3D Kartu Warna! (0 kartu tersisa · +${pointsEarned} poin)`;
    this.roundSummary = {
      roundNumber: this.roundNumber,
      winnerSeat,
      winnerName,
      pointsEarned,
      standings,
      message,
    };
    this.lastEventText = message;

    this.callbacks.onSystemMessage(message);
    this.callbacks.onResortAnnouncement?.({
      gameId: COLOR_CARDS_GAME_ID,
      winnerName,
      isBot: winnerObj.isBot,
      detail: `3D Kartu Warna · Habis Kartu (+${pointsEarned} pts)`,
      accentColor: '#EF4444',
    });

    this.callbacks.onStateChange();
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing') return;
    if (
      seatIndex === this.currentTurn &&
      isBotControlled &&
      !this.isPaused &&
      !this.instantMode
    ) {
      this.beginTurn();
    }
  }

  setTimerPaused(paused: boolean, reason?: string): void {
    if (this.destroyed) return;
    if (paused === this.isPaused) {
      if (paused && reason) this.pauseReason = reason;
      return;
    }

    this.isPaused = paused;
    this.pauseReason = paused ? reason : undefined;

    if (paused) {
      const now = Date.now();
      if (this.turnDeadline !== null) {
        this.pausedRemainingMs = Math.max(1500, this.turnDeadline - now);
      } else if (this.phase === 'playing') {
        this.pausedRemainingMs = COLOR_CARDS_TURN_TIME_MS;
      }
      this.turnDeadline = null;
      this.clearTimers();

      // Jeda juga jendela 3 detik UNO! agar adil saat membuka modal Cara Bermain
      for (const alert of this.unoAlerts.values()) {
        if (!alert.called && !alert.catchable) {
          alert.remainingMsOnPause = Math.max(400, alert.deadline - now);
        }
        if (alert.windowTimer) {
          clearTimeout(alert.windowTimer);
          alert.windowTimer = null;
        }
        if (alert.botUnoTimer) {
          clearTimeout(alert.botUnoTimer);
          alert.botUnoTimer = null;
        }
        if (alert.botCatchTimer) {
          clearTimeout(alert.botCatchTimer);
          alert.botCatchTimer = null;
        }
      }
      this.callbacks.onStateChange();
    } else if (this.phase === 'playing') {
      // Lanjutkan timer UNO! yang dijeda
      for (const alert of this.unoAlerts.values()) {
        if (!alert.called && !alert.catchable && alert.remainingMsOnPause !== null) {
          const rem = alert.remainingMsOnPause;
          alert.remainingMsOnPause = null;
          if (!this.instantMode) {
            this.armUnoWindowTimer(alert, rem);
          }
        } else if (!alert.called && alert.catchable && !this.instantMode) {
          this.scheduleBotUnoCatch(alert);
        }
      }
      this.beginTurn();
    } else {
      this.pausedRemainingMs = null;
      this.callbacks.onStateChange();
    }
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): ColorCardsClientState {
    const topDiscard = this.getTopDiscard();
    const revealAllHands = this.phase === 'round_end';

    const seatsRecord = {} as Record<SeatIndex, ColorCardsSeatView>;
    for (const s of this.seats) {
      const canSeeHand = revealAllHands || viewerSeat === s.seatIndex;
      const alert = this.unoAlerts.get(s.seatIndex);
      seatsRecord[s.seatIndex] = {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        nickname: s.nickname,
        isBot: s.isBot,
        botDifficulty: s.botDifficulty,
        botTakeover: s.botTakeover,
        connected: s.connected,
        isActive: s.isActive,
        handCount: s.hand.length,
        hand: canSeeHand ? [...s.hand] : [],
        score: s.score,
        wins: s.wins,
        unoSafe: Boolean(alert?.called && s.hand.length === 1),
        unoCatchable: Boolean(alert && !alert.called && alert.catchable && s.hand.length === 1),
        lastActionText: s.lastActionText,
      };
    }

    const isViewerTurn =
      viewerSeat !== null &&
      this.phase === 'playing' &&
      this.currentTurn === viewerSeat &&
      this.seats[viewerSeat].isActive &&
      !this.isPaused;

    const viewerDrawnId =
      viewerSeat !== null && this.currentTurn === viewerSeat
        ? this.drawnPlayableCardId
        : null;

    const playableCardIds = isViewerTurn
      ? getPlayableColorCards(
          this.seats[viewerSeat].hand,
          topDiscard,
          this.activeColor,
          this.pendingDrawStack,
          viewerDrawnId
        ).map((c) => c.id)
      : [];

    const canDraw = Boolean(
      isViewerTurn && (this.pendingDrawStack > 0 || viewerDrawnId === null)
    );

    const canPassDrawn = Boolean(isViewerTurn && viewerDrawnId !== null);

    const unoAlertsList: ColorCardsUnoAlert[] = [];
    for (const alert of this.unoAlerts.values()) {
      const seat = this.seats[alert.seatIndex];
      if (!seat || seat.hand.length !== 1) continue;
      unoAlertsList.push({
        seatIndex: alert.seatIndex,
        nickname: seat.nickname || `Kursi ${alert.seatIndex + 1}`,
        deadline: alert.deadline,
        called: alert.called,
        catchable: alert.catchable,
      });
    }

    return {
      gameId: 'color-cards',
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      turnCount: this.turnCount,
      activeSeats: [...this.activeSeats],
      direction: this.direction,
      currentTurn: this.currentTurn,
      activeColor: this.activeColor,
      topDiscard,
      discardPreview: this.discardPile.slice(-MAX_DISCARD_PREVIEW),
      discardCount: this.discardPile.length,
      drawPileCount: this.drawPile.length,
      pendingDrawStack: this.pendingDrawStack,
      drawnPlayableCardId: viewerDrawnId,
      playableCardIds,
      canDraw,
      canPassDrawn,
      unoAlerts: unoAlertsList,
      reverseSeq: this.reverseSeq,
      effectSeq: this.effectSeq,
      lastEffect: this.lastEffect,
      lastMove: this.lastMove,
      lastEventText: this.lastEventText,
      seats: seatsRecord,
      viewerSeat,
      roundSummary: this.roundSummary,
      turnDeadline: this.turnDeadline,
      turnDurationMs: COLOR_CARDS_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
    };
  }

  reset(): void {
    this.clearTimers();
    this.clearAllUnoAlerts();
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.turnCount = 0;
    this.activeSeats = [];
    this.drawPile = [];
    this.discardPile = [];
    this.seenDiscards = [];
    this.direction = 1;
    this.currentTurn = 0;
    this.activeColor = 'red';
    this.pendingDrawStack = 0;
    this.drawnPlayableCardId = null;
    this.lastRoundWinner = null;
    this.lastMove = null;
    this.lastEffect = null;
    this.lastEventText = null;
    this.roundSummary = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;
    for (const s of this.seats) {
      s.isActive = false;
      s.hand = [];
      s.score = 0;
      s.wins = 0;
      s.lastActionText = null;
      s.estimatedVoidColors.clear();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    this.clearAllUnoAlerts();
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
  }
}
