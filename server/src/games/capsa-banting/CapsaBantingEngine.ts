import {
  BaseGameEngine,
  CAPSA_BANTING_GAME_ID,
  CAPSA_TURN_TIME_MS,
  CapsaAction,
  CapsaClientState,
  CapsaEvaluatedCombo,
  CapsaRoundPenaltyRow,
  CapsaRoundSummary,
  CapsaSeatView,
  CapsaTablePlay,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  generateLegalCapsaPlays,
  isThreeOfDiamonds,
  PlayingCard,
  SeatIndex,
  SeatInfo,
  sortCapsaCards,
  validateCapsaPlay,
} from '@3dgames/shared';
import { getCapsaBotStrategy } from './ai';
import { dealCapsaHands } from './deck';

interface InternalCapsaSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  score: number;
  roundsWon: number;
  hand: PlayingCard[];
  hasPassed: boolean;
  lastActionText: string | null;
}

export interface CapsaEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi cepat */
  instantMode?: boolean;
  /** Tangan deterministik opsional untuk pengujian terarah */
  scriptedHands?: [PlayingCard[], PlayingCard[], PlayingCard[], PlayingCard[]];
  /** RNG opsional untuk deal deterministik */
  rng?: () => number;
}

const MAX_TABLE_HISTORY = 6;
const BOT_ACTION_DELAY_MS = 780;

export class CapsaBantingEngine
  implements BaseGameEngine<CapsaAction, CapsaClientState>
{
  readonly gameId = CAPSA_BANTING_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private nextScriptedHands?: [
    PlayingCard[],
    PlayingCard[],
    PlayingCard[],
    PlayingCard[],
  ];

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private seats: InternalCapsaSeat[];

  private currentTurn: SeatIndex = 0;
  private lastPlayedSeat: SeatIndex | null = null;
  private consecutivePasses = 0;
  private isFirstMoveOfRound = false;
  private isFreeTurn = true;

  private playSeq = 0;
  private currentPlay: CapsaTablePlay | null = null;
  private tableHistory: CapsaTablePlay[] = [];
  private playedCards: PlayingCard[] = [];
  private lastEventText: string | null = null;
  private roundSummary: CapsaRoundSummary | null = null;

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
    options?: CapsaEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.rng = options?.rng ?? Math.random;
    this.nextScriptedHands = options?.scriptedHands;

    this.seats = ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => ({
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botDifficulty: undefined,
      botTakeover: false,
      connected: false,
      score: 0,
      roundsWon: 0,
      hand: [],
      hasPassed: false,
      lastActionText: null,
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
    return this.seats.every((s) => s.playerId !== null);
  }

  startGame(): void {
    if (!this.canStart()) return;
    this.roundNumber = 0;
    for (const s of this.seats) {
      s.score = 0;
      s.roundsWon = 0;
    }
    this.startRound();
  }

  startNextRound(): void {
    if (!this.canStart()) return;
    this.startRound();
  }

  private startRound(): void {
    this.clearTimers();
    this.roundNumber += 1;
    this.phase = 'playing';
    this.roundSummary = null;
    this.currentPlay = null;
    this.tableHistory = [];
    this.playedCards = [];
    this.lastPlayedSeat = null;
    this.consecutivePasses = 0;
    this.isFirstMoveOfRound = true;
    this.isFreeTurn = true;
    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = CAPSA_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }

    const dealtHands = this.nextScriptedHands
      ? this.nextScriptedHands.map((h) => sortCapsaCards(h, 'rank'))
      : dealCapsaHands(this.roundNumber, this.rng);
    this.nextScriptedHands = undefined;

    let starterSeat: SeatIndex = 0;
    for (let i = 0; i < 4; i++) {
      const seat = this.seats[i];
      seat.hand = dealtHands[i];
      seat.hasPassed = false;
      seat.lastActionText = null;
      if (seat.hand.some(isThreeOfDiamonds)) {
        starterSeat = i as SeatIndex;
      }
    }

    this.currentTurn = starterSeat;
    const starterName = this.seats[starterSeat].nickname || `Kursi ${starterSeat + 1}`;
    this.lastEventText = `Ronde ${this.roundNumber} dimulai! ${starterName} memegang 3♦ dan jalan duluan.`;
    this.callbacks.onSystemMessage(this.lastEventText);

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing' || this.isPaused) return;
    if (this.currentTurn !== seatIndex) return;

    if (isBotControlled) {
      this.scheduleBotMove();
    } else {
      if (this.botTimer) {
        clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      const remainingMs = this.turnDeadline
        ? Math.max(1000, this.turnDeadline - Date.now())
        : CAPSA_TURN_TIME_MS;
      this.scheduleCurrentTurn(remainingMs);
      this.callbacks.onStateChange();
    }
  }

  setTimerPaused(paused: boolean, reason?: string): void {
    if (this.phase !== 'playing') {
      this.isPaused = paused;
      this.pauseReason = paused ? reason : undefined;
      return;
    }

    if (paused === this.isPaused) return;

    if (paused) {
      const remaining = this.turnDeadline
        ? Math.max(1000, this.turnDeadline - Date.now())
        : CAPSA_TURN_TIME_MS;
      this.clearTimers();
      this.isPaused = true;
      this.pausedRemainingMs = remaining;
      this.pauseReason = reason;
      this.turnDeadline = null;
    } else {
      const resumeMs = this.pausedRemainingMs ?? CAPSA_TURN_TIME_MS;
      this.isPaused = false;
      this.pausedRemainingMs = null;
      this.pauseReason = undefined;
      this.scheduleCurrentTurn(resumeMs);
    }

    this.callbacks.onStateChange();
  }

  handleAction(seatIndex: SeatIndex, action: CapsaAction): GameActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan belum dimulai atau ronde sudah berakhir.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda saat panduan terbuka.' };
    }
    if (seatIndex !== this.currentTurn) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }

    const seat = this.seats[seatIndex];
    if (!seat) {
      return { ok: false, error: 'Kursi tidak valid.' };
    }

    if (action.type === 'pass') {
      return this.executePass(seatIndex);
    }

    if (action.type === 'play') {
      if (!Array.isArray(action.cardIds) || action.cardIds.length === 0) {
        return { ok: false, error: 'Pilih minimal 1 kartu untuk dibanting.' };
      }

      const handById = new Map(seat.hand.map((c) => [c.id, c]));
      const chosenCards: PlayingCard[] = [];
      const seen = new Set<string>();
      for (const id of action.cardIds) {
        if (seen.has(id)) {
          return { ok: false, error: 'Terdapat duplikasi kartu dalam pilihan.' };
        }
        seen.add(id);
        const card = handById.get(id);
        if (!card) {
          return { ok: false, error: 'Kartu yang dipilih tidak ada di tangan Anda.' };
        }
        chosenCards.push(card);
      }

      return this.executePlay(seatIndex, chosenCards);
    }

    return { ok: false, error: 'Aksi tidak dikenal.' };
  }

  private executePlay(seatIndex: SeatIndex, chosenCards: PlayingCard[]): GameActionResult {
    const validation = validateCapsaPlay(
      chosenCards,
      this.isFreeTurn ? null : this.currentPlay?.combo ?? null,
      this.isFirstMoveOfRound
    );

    if (!validation.ok || !validation.combo) {
      return { ok: false, error: validation.error || 'Kombinasi tidak sah.' };
    }

    const seat = this.seats[seatIndex];
    const combo = validation.combo;
    const playedIds = new Set(chosenCards.map((c) => c.id));
    seat.hand = seat.hand.filter((c) => !playedIds.has(c.id));

    // Catat kartu keluar ke daftar publik (untuk card counting & UI)
    this.playedCards.push(...combo.cards);

    // Setiap bantingan baru mereset status Pass & counter consecutivePasses
    for (const s of this.seats) {
      s.hasPassed = false;
    }
    this.consecutivePasses = 0;

    this.playSeq += 1;
    const playRecord: CapsaTablePlay = {
      playId: this.playSeq,
      seatIndex,
      cards: combo.cards,
      combo,
      wasBombCut: validation.isBombCut,
      timestamp: Date.now(),
    };

    this.currentPlay = playRecord;
    this.tableHistory = [...this.tableHistory.slice(-(MAX_TABLE_HISTORY - 1)), playRecord];
    this.lastPlayedSeat = seatIndex;
    this.isFirstMoveOfRound = false;
    this.isFreeTurn = false;

    const nick = seat.nickname || `Kursi ${seatIndex + 1}`;
    seat.lastActionText = validation.isBombCut ? `BOM! ${combo.label}` : combo.label;
    this.lastEventText = validation.isBombCut
      ? `💥 ${nick} MEMOTONG Single 2 dengan BOM ${combo.label}!`
      : `${nick} membanting ${combo.label}.`;

    if (validation.isBombCut) {
      this.callbacks.onSystemMessage(this.lastEventText);
    }

    // Cek apakah pemain menghabiskan seluruh kartu -> MENANG!
    if (seat.hand.length === 0) {
      this.finishRound(seatIndex, combo);
      return { ok: true };
    }

    // Lanjut searah jarum jam: Kursi 0 -> 1 -> 2 -> 3 -> 0
    this.currentTurn = ((seatIndex + 1) % 4) as SeatIndex;
    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }

    return { ok: true };
  }

  private executePass(seatIndex: SeatIndex): GameActionResult {
    if (this.isFreeTurn || this.isFirstMoveOfRound) {
      return {
        ok: false,
        error: this.isFirstMoveOfRound
          ? 'Pembuka ronde wajib membanting kombinasi yang menyertakan 3♦.'
          : 'Anda memegang control dan wajib membanting kartu untuk membuka putaran baru.',
      };
    }

    const seat = this.seats[seatIndex];
    seat.hasPassed = true;
    seat.lastActionText = 'PASS';
    this.consecutivePasses += 1;

    const nick = seat.nickname || `Kursi ${seatIndex + 1}`;

    // Jika 3 pemain lain berturut-turut Pass -> control kembali ke lastPlayedSeat!
    if (this.consecutivePasses >= 3 && this.lastPlayedSeat !== null) {
      const controller = this.lastPlayedSeat;
      const controllerName =
        this.seats[controller].nickname || `Kursi ${controller + 1}`;

      this.currentTurn = controller;
      this.isFreeTurn = true;
      this.currentPlay = null;
      this.consecutivePasses = 0;
      for (const s of this.seats) {
        s.hasPassed = false;
      }

      this.lastEventText = `${nick} Pass. Semua lawan lewat — ${controllerName} memegang control!`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else {
      this.lastEventText = `${nick} memilih Pass.`;
      this.currentTurn = ((seatIndex + 1) % 4) as SeatIndex;
    }

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }

    return { ok: true };
  }

  private finishRound(winnerSeat: SeatIndex, winningCombo: CapsaEvaluatedCombo): void {
    this.clearTimers();
    this.phase = 'round_end';
    this.turnDeadline = null;

    let totalWinPoints = 0;
    const rows: CapsaRoundPenaltyRow[] = [];

    // Hitung penalti setiap lawan: penalti 2x jika sisa >= 10 kartu ATAU masih memegang angka 2
    const penalties: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const s of this.seats) {
      if (s.seatIndex === winnerSeat) continue;
      const remainingCount = s.hand.length;
      const heldTwo = s.hand.some((c) => c.rank === '2');
      const multiplier: 1 | 2 = remainingCount >= 10 || heldTwo ? 2 : 1;
      const penalty = remainingCount * multiplier;
      penalties[s.seatIndex] = penalty;
      totalWinPoints += penalty;
    }

    for (const s of this.seats) {
      const isWinner = s.seatIndex === winnerSeat;
      const remainingCount = s.hand.length;
      const heldTwo = s.hand.some((c) => c.rank === '2');
      const multiplier: 1 | 2 =
        !isWinner && (remainingCount >= 10 || heldTwo) ? 2 : 1;
      const penaltyReasons: string[] = [];
      if (!isWinner) {
        if (remainingCount >= 10) penaltyReasons.push('Sisa ≥ 10 kartu (2×)');
        if (heldTwo) penaltyReasons.push('Masih pegang 2 (2×)');
      }

      const roundDelta = isWinner ? totalWinPoints : -penalties[s.seatIndex];
      s.score += roundDelta;
      if (isWinner) s.roundsWon += 1;

      rows.push({
        seatIndex: s.seatIndex,
        nickname: s.nickname || `Kursi ${s.seatIndex + 1}`,
        isWinner,
        remainingCards: sortCapsaCards(s.hand, 'rank'),
        remainingCount,
        heldTwo,
        multiplier,
        penaltyReasons,
        roundDelta,
        totalScore: s.score,
      });
    }

    const winnerName =
      this.seats[winnerSeat].nickname || `Kursi ${winnerSeat + 1}`;
    this.roundSummary = {
      roundNumber: this.roundNumber,
      winnerSeat,
      winnerNickname: winnerName,
      winningCombo,
      rows,
    };

    this.lastEventText = `🏆 ${winnerName} MENANG Ronde ${this.roundNumber} (+${totalWinPoints} poin) dengan ${winningCombo.label}!`;
    this.callbacks.onResortAnnouncement?.({
      gameId: this.gameId,
      winnerName,
      isBot: Boolean(this.seats[winnerSeat].isBot),
      detail: `${winningCombo.label} (+${totalWinPoints} poin)`,
      accentColor: '#F43F5E',
    });
    this.callbacks.onSystemMessage(this.lastEventText);
    this.callbacks.onStateChange();
  }

  private isBotControlledSeat(seatIndex: SeatIndex): boolean {
    const s = this.seats[seatIndex];
    return Boolean(s && (s.isBot || s.botTakeover));
  }

  private scheduleCurrentTurn(durationMs: number = CAPSA_TURN_TIME_MS): void {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;

    if (this.instantMode) {
      this.turnDeadline = null;
      return;
    }

    if (this.isBotControlledSeat(this.currentTurn)) {
      this.turnDeadline = Date.now() + durationMs;
      this.scheduleBotMove();
      return;
    }

    this.turnDeadline = Date.now() + durationMs;
    const expectedSeat = this.currentTurn;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (
        this.destroyed ||
        this.phase !== 'playing' ||
        this.isPaused ||
        this.currentTurn !== expectedSeat
      ) {
        return;
      }
      this.handleTurnTimeout(expectedSeat);
    }, durationMs);
  }

  private scheduleBotMove(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || this.phase !== 'playing' || this.isPaused || this.instantMode) {
      return;
    }

    const actingSeat = this.currentTurn;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (
        this.destroyed ||
        this.phase !== 'playing' ||
        this.isPaused ||
        this.currentTurn !== actingSeat
      ) {
        return;
      }
      this.runSingleBotTurn(actingSeat);
    }, BOT_ACTION_DELAY_MS);
  }

  private drainInstantBots(): void {
    let safety = 0;
    while (
      this.phase === 'playing' &&
      !this.isPaused &&
      this.isBotControlledSeat(this.currentTurn) &&
      safety < 400
    ) {
      safety += 1;
      this.runSingleBotTurn(this.currentTurn);
    }
  }

  private runSingleBotTurn(seatIndex: SeatIndex): void {
    if (!this.isBotControlledSeat(seatIndex)) return;
    const seat = this.seats[seatIndex];
    if (!seat || seat.hand.length === 0) return;

    const strategy = getCapsaBotStrategy(seat.botDifficulty ?? 'medium');
    const decision = strategy.decideAction({
      seatIndex,
      hand: [...seat.hand],
      currentCombo: this.isFreeTurn ? null : this.currentPlay?.combo ?? null,
      lastPlayedSeat: this.lastPlayedSeat,
      isFirstMoveOfRound: this.isFirstMoveOfRound,
      isFreeTurn: this.isFreeTurn,
      playedCards: [...this.playedCards],
      seatCardCounts: [
        this.seats[0].hand.length,
        this.seats[1].hand.length,
        this.seats[2].hand.length,
        this.seats[3].hand.length,
      ],
    });

    if (decision.type === 'play') {
      const res = this.executePlay(seatIndex, decision.cards);
      if (res.ok) return;
    } else if (!this.isFreeTurn && !this.isFirstMoveOfRound) {
      const res = this.executePass(seatIndex);
      if (res.ok) return;
    }

    // Fallback defensif bila strategi mengembalikan keputusan tidak sah
    this.handleTurnTimeout(seatIndex);
  }

  private handleTurnTimeout(seatIndex: SeatIndex): void {
    const seat = this.seats[seatIndex];
    if (!seat || seat.hand.length === 0) return;

    if (!this.isFreeTurn && !this.isFirstMoveOfRound) {
      this.executePass(seatIndex);
      return;
    }

    const legal = generateLegalCapsaPlays(
      seat.hand,
      null,
      this.isFirstMoveOfRound
    );
    if (legal.length > 0) {
      // Ambil single paling kecil yang sah (atau mengandung 3♦)
      const fallback = legal.find((c) => c.cardCount === 1) ?? legal[0];
      this.executePlay(seatIndex, fallback.cards);
    }
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): CapsaClientState {
    const revealAll = this.phase === 'round_end';

    const seatViews: CapsaSeatView[] = this.seats.map((s) => {
      const canSeeHand = revealAll || (viewerSeat !== null && viewerSeat === s.seatIndex);
      return {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        nickname: s.nickname,
        isBot: s.isBot,
        botDifficulty: s.botDifficulty,
        botTakeover: s.botTakeover,
        connected: s.connected,
        score: s.score,
        roundsWon: s.roundsWon,
        handCount: s.hand.length,
        hand: canSeeHand ? sortCapsaCards(s.hand, 'rank') : [],
        hasPassed: s.hasPassed,
        hasControl:
          this.phase === 'playing' &&
          ((this.isFreeTurn && this.currentTurn === s.seatIndex) ||
            (!this.isFreeTurn && this.lastPlayedSeat === s.seatIndex)),
        lastActionText: s.lastActionText,
      };
    });

    return {
      gameId: CAPSA_BANTING_GAME_ID,
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      seats: seatViews,
      currentTurn: this.currentTurn,
      lastPlayedSeat: this.lastPlayedSeat,
      isFirstMoveOfRound: this.isFirstMoveOfRound,
      isFreeTurn: this.isFreeTurn,
      currentPlay: this.currentPlay,
      tableHistory: this.tableHistory,
      playedCount: this.playedCards.length,
      turnDeadline: this.turnDeadline,
      turnDurationMs: CAPSA_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
      lastEventText: this.lastEventText,
      roundSummary: this.roundSummary,
      viewerSeat,
    };
  }

  reset(): void {
    this.clearTimers();
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.currentTurn = 0;
    this.lastPlayedSeat = null;
    this.consecutivePasses = 0;
    this.isFirstMoveOfRound = false;
    this.isFreeTurn = true;
    this.currentPlay = null;
    this.tableHistory = [];
    this.playedCards = [];
    this.lastEventText = null;
    this.roundSummary = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;
    for (const s of this.seats) {
      s.score = 0;
      s.roundsWon = 0;
      s.hand = [];
      s.hasPassed = false;
      s.lastActionText = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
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
