import {
  BaseGameEngine,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  isLudoSafeTrackIndex,
  LUDO_BASE_PROGRESS,
  LUDO_COLOR_HEX,
  LUDO_COLOR_LABELS_ID,
  LUDO_FINISH_PROGRESS,
  LUDO_GAME_ID,
  LUDO_HOME_START_PROGRESS,
  LUDO_MAX_CONSECUTIVE_SIXES,
  LUDO_PAWNS_PER_PLAYER,
  LUDO_SEAT_COLORS,
  LUDO_TRACK_EXIT_PROGRESS,
  LUDO_TURN_TIME_MS,
  LudoAction,
  LudoCaptureRecord,
  LudoClientState,
  LudoLegalMove,
  LudoMoveRecord,
  LudoPawnState,
  LudoRoundSummary,
  LudoSeatView,
  LudoTurnSubPhase,
  ludoProgressToTrackIndex,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { getLudoBotStrategy, LudoAiPawnSnapshot } from './ai';

interface InternalLudoSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isActive: boolean;
  score: number;
  wins: number;
  kicksCount: number;
  /** Progress 4 pion: -1 = markas, 0..50 = lintasan, 51..55 = jalur rumah, 56 = finish */
  pawns: [number, number, number, number];
  lastActionText: string | null;
}

export interface LudoEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi cepat */
  instantMode?: boolean;
  /** RNG opsional untuk pengujian deterministik */
  rng?: () => number;
  /** Antrean angka dadu deterministik opsional (1..6) untuk pengujian aturan */
  scriptedDice?: number[];
}

const BOT_ROLL_DELAY_MS = 620;
const BOT_MOVE_DELAY_MS = 760;
const NO_MOVE_ADVANCE_DELAY_MS = 920;

export class LudoEngine implements BaseGameEngine<LudoAction, LudoClientState> {
  readonly gameId = LUDO_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private scriptedDice: number[];

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private seats: InternalLudoSeat[];
  private activeSeats: SeatIndex[] = [];

  private currentTurn: SeatIndex = 0;
  private subPhase: LudoTurnSubPhase = 'await_roll';
  private diceValue: number | null = null;
  private diceRollSeq = 0;
  private lastRollSeat: SeatIndex | null = null;
  private consecutiveSixes = 0;
  private legalMoves: LudoLegalMove[] = [];

  private moveSeq = 0;
  private lastMove: LudoMoveRecord | null = null;
  private lastEventText: string | null = null;
  private roundSummary: LudoRoundSummary | null = null;

  private turnTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private autoAdvanceTimer: NodeJS.Timeout | null = null;
  private pendingAdvance = false;
  private turnDeadline: number | null = null;
  private isPaused = false;
  private pausedRemainingMs: number | null = null;
  private pauseReason?: string;
  private destroyed = false;

  constructor(
    tableId: string,
    callbacks: EngineCallbacks,
    options?: LudoEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.rng = options?.rng ?? Math.random;
    this.scriptedDice = options?.scriptedDice ? [...options.scriptedDice] : [];

    this.seats = ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => ({
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botDifficulty: undefined,
      botTakeover: false,
      connected: false,
      isActive: false,
      score: 0,
      wins: 0,
      kicksCount: 0,
      pawns: [-1, -1, -1, -1],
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
    const seatedCount = this.seats.filter((s) => s.playerId !== null).length;
    return seatedCount >= 2;
  }

  startGame(): void {
    if (!this.canStart()) return;
    this.roundNumber = 0;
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

  /** Helper uji: antrekan angka dadu 1..6 secara deterministik */
  enqueueScriptedDice(values: number[]): void {
    this.scriptedDice.push(...values);
  }

  /** Helper uji: atur posisi pion spesifik secara langsung saat testing */
  setPawnProgressForTest(
    seatIndex: SeatIndex,
    pawnIndex: 0 | 1 | 2 | 3,
    progress: number
  ): void {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    seat.pawns[pawnIndex] = Math.max(
      LUDO_BASE_PROGRESS,
      Math.min(LUDO_FINISH_PROGRESS, progress)
    );
  }

  private startRound(): void {
    this.clearTimers();
    this.pendingAdvance = false;
    this.roundNumber += 1;
    this.turnCount = 0;
    this.phase = 'playing';
    this.roundSummary = null;
    this.diceValue = null;
    this.lastRollSeat = null;
    this.consecutiveSixes = 0;
    this.legalMoves = [];
    this.lastMove = null;
    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = LUDO_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }

    this.activeSeats = [];
    for (const seat of this.seats) {
      seat.isActive = seat.playerId !== null;
      seat.kicksCount = 0;
      seat.pawns = [-1, -1, -1, -1];
      seat.lastActionText = null;
      if (seat.isActive) {
        this.activeSeats.push(seat.seatIndex);
      }
    }

    this.currentTurn = this.activeSeats[0] ?? 0;
    this.subPhase = 'await_roll';

    const starter = this.seats[this.currentTurn];
    const starterName = this.getSeatDisplayName(this.currentTurn);
    const colorName = LUDO_COLOR_LABELS_ID[LUDO_SEAT_COLORS[this.currentTurn]];
    this.lastEventText = `Ronde ${this.roundNumber} Ludo 3D dimulai! Giliran ${starterName} (${colorName}) melempar dadu.`;
    if (starter) {
      starter.lastActionText = 'Giliran Lempar Dadu';
    }
    this.callbacks.onSystemMessage(this.lastEventText);

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing' || this.isPaused || this.pendingAdvance) return;
    if (this.currentTurn !== seatIndex) return;

    if (isBotControlled) {
      this.scheduleBotTurn();
    } else {
      if (this.botTimer) {
        clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      const remainingMs = this.turnDeadline
        ? Math.max(1000, this.turnDeadline - Date.now())
        : LUDO_TURN_TIME_MS;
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
        : LUDO_TURN_TIME_MS;
      this.clearTimers();
      this.isPaused = true;
      this.pausedRemainingMs = remaining;
      this.pauseReason = reason;
      this.turnDeadline = null;
    } else {
      const resumeMs = this.pausedRemainingMs ?? LUDO_TURN_TIME_MS;
      this.isPaused = false;
      this.pausedRemainingMs = null;
      this.pauseReason = undefined;
      if (this.pendingAdvance) {
        this.finishPendingTurnAdvance();
      } else {
        this.scheduleCurrentTurn(resumeMs);
      }
    }

    this.callbacks.onStateChange();
  }

  handleAction(seatIndex: SeatIndex, action: LudoAction): GameActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan belum dimulai atau ronde sudah berakhir.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda sementara.' };
    }
    if (this.pendingAdvance) {
      return { ok: false, error: 'Sedang berpindah giliran...' };
    }
    if (seatIndex !== this.currentTurn) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }
    if (!action || typeof action !== 'object') {
      return { ok: false, error: 'Format aksi Ludo tidak valid.' };
    }

    if (action.type === 'roll') {
      return this.executeRoll(seatIndex, false);
    }

    if (action.type === 'move') {
      return this.executeMove(seatIndex, action.pawnIndex, false);
    }

    return { ok: false, error: 'Jenis aksi Ludo tidak dikenal.' };
  }

  private rollDie(): number {
    if (this.scriptedDice.length > 0) {
      const forced = this.scriptedDice.shift()!;
      return Math.max(1, Math.min(6, Math.floor(forced)));
    }
    return Math.floor(this.rng() * 6) + 1;
  }

  private executeRoll(seatIndex: SeatIndex, isAuto: boolean): GameActionResult {
    if (this.subPhase !== 'await_roll') {
      return { ok: false, error: 'Dadu sudah dilempar — pilih pion untuk melangkah.' };
    }

    this.clearTimers();
    const rolled = this.rollDie();
    this.diceValue = rolled;
    this.diceRollSeq += 1;
    this.lastRollSeat = seatIndex;
    this.turnCount += 1;

    const seat = this.seats[seatIndex];
    const name = this.getSeatDisplayName(seatIndex);

    if (rolled === 6) {
      this.consecutiveSixes += 1;
      if (this.consecutiveSixes >= LUDO_MAX_CONSECUTIVE_SIXES) {
        // Aturan 3x angka 6 berturut-turut -> giliran hangus!
        this.consecutiveSixes = 0;
        this.legalMoves = [];
        seat.lastActionText = '3× Angka 6! Hangus';
        this.lastEventText = `${name} mendapat angka 6 tiga kali berturut-turut — giliran hangus!`;
        this.callbacks.onSystemMessage(this.lastEventText);
        this.scheduleTurnAdvanceAfterNoMove();
        return { ok: true };
      }
    } else {
      this.consecutiveSixes = 0;
    }

    const moves = this.computeLegalMoves(seatIndex, rolled);
    this.legalMoves = moves;

    if (moves.length === 0) {
      this.consecutiveSixes = 0;
      seat.lastActionText = `Dadu ${rolled} · Tidak ada langkah`;
      this.lastEventText = `${name} melempar dadu ${rolled}${isAuto ? ' (otomatis)' : ''}, belum ada pion yang bisa melangkah.`;
      this.callbacks.onSystemMessage(this.lastEventText);
      this.scheduleTurnAdvanceAfterNoMove();
      return { ok: true };
    }

    this.subPhase = 'await_move';
    seat.lastActionText = `Dadu ${rolled} · Pilih Pion`;
    this.lastEventText = `${name} melempar dadu ${rolled}${rolled === 6 ? ' (Bonus lempar lagi!)' : ''}.`;

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }

    return { ok: true };
  }

  private executeMove(
    seatIndex: SeatIndex,
    pawnIndex: number,
    isAuto: boolean
  ): GameActionResult {
    if (this.subPhase !== 'await_move' || this.diceValue === null) {
      return { ok: false, error: 'Lempar dadu terlebih dahulu sebelum melangkah.' };
    }

    const legal = this.legalMoves.find((m) => m.pawnIndex === pawnIndex);
    if (!legal) {
      return { ok: false, error: 'Pion tersebut tidak dapat melangkah dengan angka dadu saat ini.' };
    }

    this.clearTimers();
    const dice = this.diceValue;
    const seat = this.seats[seatIndex];
    const name = this.getSeatDisplayName(seatIndex);

    // Bangun jalur progress petak demi petak untuk animasi lompatan (hop) 3D
    const pathProgress: number[] = [];
    if (legal.isExitBase) {
      pathProgress.push(0);
    } else {
      for (let p = legal.fromProgress + 1; p <= legal.toProgress; p++) {
        pathProgress.push(p);
      }
    }

    // Pindahkan pion
    seat.pawns[legal.pawnIndex] = legal.toProgress;

    // Eksekusi tendangan pion lawan di petak non-safe
    const captures: LudoCaptureRecord[] = [];
    if (legal.toTrackIndex !== null && !isLudoSafeTrackIndex(legal.toTrackIndex)) {
      for (const other of this.seats) {
        if (!other.isActive || other.seatIndex === seatIndex) continue;
        for (let pi = 0; pi < LUDO_PAWNS_PER_PLAYER; pi++) {
          const oppTrack = ludoProgressToTrackIndex(other.seatIndex, other.pawns[pi]);
          if (oppTrack !== null && oppTrack === legal.toTrackIndex) {
            other.pawns[pi] = LUDO_BASE_PROGRESS;
            captures.push({
              victimSeat: other.seatIndex,
              victimPawnIndex: pi as 0 | 1 | 2 | 3,
              fromTrackIndex: legal.toTrackIndex,
            });
          }
        }
      }
    }

    if (captures.length > 0) {
      seat.kicksCount += captures.length;
    }

    const finishedNow = seat.pawns.filter((p) => p === LUDO_FINISH_PROGRESS).length;
    const hasWon = finishedNow >= LUDO_PAWNS_PER_PLAYER;
    const grantedBonusTurn = !hasWon && (dice === 6 || captures.length > 0 || legal.isFinish);

    this.moveSeq += 1;
    this.lastMove = {
      seq: this.moveSeq,
      seatIndex,
      pawnIndex: legal.pawnIndex,
      diceValue: dice,
      fromProgress: legal.fromProgress,
      toProgress: legal.toProgress,
      pathProgress,
      captures,
      enteredFinish: legal.isFinish,
      grantedBonusTurn,
      timestamp: Date.now(),
    };

    if (hasWon) {
      this.finishRound(seatIndex);
      return { ok: true };
    }

    // Susun teks aksi & pesan sistem informatif
    if (captures.length > 0) {
      const victimNames = Array.from(
        new Set(captures.map((c) => this.getSeatDisplayName(c.victimSeat)))
      ).join(', ');
      seat.lastActionText = `Tendang ${victimNames}! Bonus Giliran`;
      this.lastEventText = `${name} menendang pion ${victimNames} kembali ke markas dan mendapat bonus lempar dadu!`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else if (legal.isFinish) {
      seat.lastActionText = `Pion #${legal.pawnIndex + 1} Finish! (${finishedNow}/4)`;
      this.lastEventText = `${name} memasukkan pion ke kotak Finish (${finishedNow}/4) dan mendapat bonus lempar dadu!`;
      this.callbacks.onSystemMessage(this.lastEventText);
    } else if (legal.isExitBase) {
      seat.lastActionText = 'Keluar Markas · Bonus 6';
      this.lastEventText = `${name} mengeluarkan pion dari markas dengan angka 6 — bonus lempar dadu!`;
    } else if (grantedBonusTurn) {
      seat.lastActionText = `Maju ${dice} · Bonus 6`;
      this.lastEventText = `${name} memajukan pion ${dice} langkah${isAuto ? ' (otomatis)' : ''} — bonus lempar dadu!`;
    } else {
      seat.lastActionText = legal.landsOnSafe
        ? `Maju ${dice} (Safe Zone)`
        : `Maju ${dice} langkah`;
      this.lastEventText = `${name} memajukan pion ${dice} langkah${isAuto ? ' (otomatis)' : ''}.`;
    }

    this.legalMoves = [];
    if (grantedBonusTurn) {
      this.subPhase = 'await_roll';
      this.scheduleCurrentTurn();
    } else {
      this.consecutiveSixes = 0;
      this.currentTurn = this.getNextActiveSeat(seatIndex);
      this.subPhase = 'await_roll';
      this.scheduleCurrentTurn();
    }

    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }

    return { ok: true };
  }

  private finishRound(winnerSeat: SeatIndex): void {
    this.clearTimers();
    this.pendingAdvance = false;
    this.phase = 'round_end';
    this.legalMoves = [];
    this.turnDeadline = null;

    const winner = this.seats[winnerSeat];
    winner.wins += 1;
    winner.score += 1;
    winner.lastActionText = 'JUARA LUDO 3D!';

    const winnerName = this.getSeatDisplayName(winnerSeat);
    const winnerColor = LUDO_SEAT_COLORS[winnerSeat];

    const rankings = this.activeSeats
      .map((sIdx) => {
        const s = this.seats[sIdx];
        const finishedCount = s.pawns.filter((p) => p === LUDO_FINISH_PROGRESS).length;
        const totalProgress = s.pawns.reduce(
          (acc, p) => acc + (p < 0 ? 0 : p + 1),
          0
        );
        return {
          seatIndex: sIdx,
          nickname: this.getSeatDisplayName(sIdx),
          color: LUDO_SEAT_COLORS[sIdx],
          finishedCount,
          kicksCount: s.kicksCount,
          totalProgress,
          isWinner: sIdx === winnerSeat,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        if (b.finishedCount !== a.finishedCount) return b.finishedCount - a.finishedCount;
        if (b.totalProgress !== a.totalProgress) return b.totalProgress - a.totalProgress;
        return b.kicksCount - a.kicksCount;
      });

    this.roundSummary = {
      roundNumber: this.roundNumber,
      winnerSeat,
      winnerName,
      winnerColor,
      totalTurns: this.turnCount,
      rankings,
    };

    const colorLabel = LUDO_COLOR_LABELS_ID[winnerColor];
    this.lastEventText = `🏆 ${winnerName} (${colorLabel}) memenangkan 3D Ludo dengan 4/4 pion Finish!`;
    this.callbacks.onSystemMessage(this.lastEventText);

    // Broadcast kemenangan ke papan LED Live Atrium Ticker
    this.callbacks.onResortAnnouncement?.({
      gameId: LUDO_GAME_ID,
      winnerName,
      isBot: winner.isBot,
      detail: `3D Ludo (${colorLabel} · 4/4 Finish)`,
      accentColor: LUDO_COLOR_HEX[winnerColor].main,
    });

    this.callbacks.onStateChange();
  }

  computeLegalMoves(seatIndex: SeatIndex, diceValue: number): LudoLegalMove[] {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isActive) return [];

    const moves: LudoLegalMove[] = [];
    for (let pi = 0; pi < LUDO_PAWNS_PER_PLAYER; pi++) {
      const pawnIndex = pi as 0 | 1 | 2 | 3;
      const fromProgress = seat.pawns[pawnIndex];
      if (fromProgress >= LUDO_FINISH_PROGRESS) continue;

      let toProgress: number;
      let isExitBase = false;

      if (fromProgress === LUDO_BASE_PROGRESS) {
        // Wajib angka 6 untuk keluar dari markas ke petak start (progress 0)
        if (diceValue !== 6) continue;
        toProgress = 0;
        isExitBase = true;
      } else {
        toProgress = fromProgress + diceValue;
        // Wajib angka pas untuk mencapai kotak tengah (Finish = 56)
        if (toProgress > LUDO_FINISH_PROGRESS) continue;
      }

      const fromTrackIndex = ludoProgressToTrackIndex(seatIndex, fromProgress);
      const toTrackIndex = ludoProgressToTrackIndex(seatIndex, toProgress);
      const isEnteringHome =
        fromProgress <= LUDO_TRACK_EXIT_PROGRESS && toProgress >= LUDO_HOME_START_PROGRESS;
      const isFinish = toProgress === LUDO_FINISH_PROGRESS;
      const landsOnSafe =
        isFinish ||
        toProgress >= LUDO_HOME_START_PROGRESS ||
        isLudoSafeTrackIndex(toTrackIndex);

      const captures: Array<{ seatIndex: SeatIndex; pawnIndex: 0 | 1 | 2 | 3 }> = [];
      if (toTrackIndex !== null && !isLudoSafeTrackIndex(toTrackIndex)) {
        for (const other of this.seats) {
          if (!other.isActive || other.seatIndex === seatIndex) continue;
          for (let opi = 0; opi < LUDO_PAWNS_PER_PLAYER; opi++) {
            const oppTrack = ludoProgressToTrackIndex(other.seatIndex, other.pawns[opi]);
            if (oppTrack !== null && oppTrack === toTrackIndex) {
              captures.push({
                seatIndex: other.seatIndex,
                pawnIndex: opi as 0 | 1 | 2 | 3,
              });
            }
          }
        }
      }

      moves.push({
        pawnIndex,
        fromProgress,
        toProgress,
        fromTrackIndex,
        toTrackIndex,
        isExitBase,
        isEnteringHome,
        isFinish,
        landsOnSafe,
        captures,
      });
    }

    return moves;
  }

  private getNextActiveSeat(fromSeat: SeatIndex): SeatIndex {
    if (this.activeSeats.length === 0) return 0;
    const idx = this.activeSeats.indexOf(fromSeat);
    if (idx === -1) return this.activeSeats[0];
    return this.activeSeats[(idx + 1) % this.activeSeats.length];
  }

  private isSeatBotControlled(seatIndex: SeatIndex): boolean {
    const seat = this.seats[seatIndex];
    if (!seat) return false;
    return seat.isBot || seat.botTakeover;
  }

  private scheduleTurnAdvanceAfterNoMove(): void {
    this.turnDeadline = null;
    if (this.instantMode) {
      this.currentTurn = this.getNextActiveSeat(this.currentTurn);
      this.subPhase = 'await_roll';
      this.callbacks.onStateChange();
      this.drainInstantBots();
      return;
    }

    this.pendingAdvance = true;
    this.callbacks.onStateChange();

    this.autoAdvanceTimer = setTimeout(() => {
      this.autoAdvanceTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      this.finishPendingTurnAdvance();
    }, NO_MOVE_ADVANCE_DELAY_MS);
  }

  private finishPendingTurnAdvance(): void {
    this.pendingAdvance = false;
    this.currentTurn = this.getNextActiveSeat(this.currentTurn);
    this.subPhase = 'await_roll';
    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();
  }

  private scheduleCurrentTurn(customDurationMs?: number): void {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;

    const duration = customDurationMs ?? LUDO_TURN_TIME_MS;
    this.turnDeadline = Date.now() + duration;

    if (this.instantMode) return;

    if (this.isSeatBotControlled(this.currentTurn)) {
      this.scheduleBotTurn();
      return;
    }

    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      this.handleTurnTimeout();
    }, duration);
  }

  private scheduleBotTurn(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || this.phase !== 'playing' || this.isPaused || this.instantMode) {
      return;
    }

    const delay = this.subPhase === 'await_roll' ? BOT_ROLL_DELAY_MS : BOT_MOVE_DELAY_MS;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      this.executeSingleBotStep();
    }, delay);
  }

  private handleTurnTimeout(): void {
    const seatIndex = this.currentTurn;
    if (this.subPhase === 'await_roll') {
      this.executeRoll(seatIndex, true);
      return;
    }
    if (this.subPhase === 'await_move' && this.legalMoves.length > 0) {
      const chosen = this.chooseBotMove(seatIndex, 'medium');
      this.executeMove(seatIndex, chosen.pawnIndex, true);
    }
  }

  private executeSingleBotStep(): void {
    const seatIndex = this.currentTurn;
    if (!this.isSeatBotControlled(seatIndex)) return;

    if (this.subPhase === 'await_roll') {
      this.executeRoll(seatIndex, false);
      return;
    }

    if (this.subPhase === 'await_move' && this.legalMoves.length > 0) {
      const seat = this.seats[seatIndex];
      const chosen = this.chooseBotMove(seatIndex, seat.botDifficulty ?? 'medium');
      this.executeMove(seatIndex, chosen.pawnIndex, false);
    }
  }

  /** Jalankan semua giliran bot beruntun tanpa timer di instantMode (untuk test/simulasi) */
  private drainInstantBots(): void {
    let safety = 0;
    while (
      this.phase === 'playing' &&
      !this.isPaused &&
      this.isSeatBotControlled(this.currentTurn) &&
      safety < 8000
    ) {
      safety += 1;
      const seatIndex = this.currentTurn;
      if (this.subPhase === 'await_roll') {
        const res = this.executeRoll(seatIndex, false);
        if (!res.ok) break;
      } else if (this.subPhase === 'await_move' && this.legalMoves.length > 0) {
        const seat = this.seats[seatIndex];
        const chosen = this.chooseBotMove(seatIndex, seat.botDifficulty ?? 'medium');
        const res = this.executeMove(seatIndex, chosen.pawnIndex, false);
        if (!res.ok) break;
      } else {
        break;
      }
    }
  }

  private chooseBotMove(seatIndex: SeatIndex, difficulty: CpuDifficulty): LudoLegalMove {
    const strategy = getLudoBotStrategy(difficulty);
    const allPawns: LudoAiPawnSnapshot[] = [];
    for (const s of this.seats) {
      if (!s.isActive) continue;
      for (let pi = 0; pi < LUDO_PAWNS_PER_PLAYER; pi++) {
        allPawns.push({
          seatIndex: s.seatIndex,
          pawnIndex: pi as 0 | 1 | 2 | 3,
          progress: s.pawns[pi],
          trackIndex: ludoProgressToTrackIndex(s.seatIndex, s.pawns[pi]),
        });
      }
    }

    return strategy.chooseMove({
      seatIndex,
      diceValue: this.diceValue ?? 1,
      consecutiveSixes: this.consecutiveSixes,
      activeSeats: [...this.activeSeats],
      legalMoves: [...this.legalMoves],
      allPawns,
      rng: this.rng,
    });
  }

  private getSeatDisplayName(seatIndex: SeatIndex): string {
    const seat = this.seats[seatIndex];
    return seat?.nickname || `Pemain ${LUDO_COLOR_LABELS_ID[LUDO_SEAT_COLORS[seatIndex]]}`;
  }

  getClientStateForViewer(_viewerSeat: SeatIndex | null): LudoClientState {
    const seatsView = {} as Record<SeatIndex, LudoSeatView>;

    for (const seat of this.seats) {
      const color = LUDO_SEAT_COLORS[seat.seatIndex];
      const pawns: LudoPawnState[] = seat.pawns.map((progress, idx) => {
        const trackIndex = ludoProgressToTrackIndex(seat.seatIndex, progress);
        const isFinished = progress >= LUDO_FINISH_PROGRESS;
        const isSafe =
          progress < 0 ||
          progress >= LUDO_HOME_START_PROGRESS ||
          isLudoSafeTrackIndex(trackIndex);
        return {
          id: `${seat.seatIndex}-${idx}`,
          seatIndex: seat.seatIndex,
          pawnIndex: idx as 0 | 1 | 2 | 3,
          color,
          progress,
          trackIndex,
          isSafe,
          isFinished,
        };
      });

      seatsView[seat.seatIndex] = {
        seatIndex: seat.seatIndex,
        color,
        playerId: seat.playerId,
        nickname: seat.nickname,
        isBot: seat.isBot,
        botDifficulty: seat.botDifficulty,
        botTakeover: seat.botTakeover,
        connected: seat.connected,
        isActive: seat.isActive,
        score: seat.score,
        wins: seat.wins,
        kicksCount: seat.kicksCount,
        finishedCount: pawns.filter((p) => p.isFinished).length,
        pawns,
        lastActionText: seat.lastActionText,
      };
    }

    return {
      gameId: LUDO_GAME_ID,
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      turnCount: this.turnCount,
      activeSeats: [...this.activeSeats],
      currentTurn: this.currentTurn,
      subPhase: this.subPhase,
      diceValue: this.diceValue,
      diceRollSeq: this.diceRollSeq,
      lastRollSeat: this.lastRollSeat,
      consecutiveSixes: this.consecutiveSixes,
      legalMoves: this.subPhase === 'await_move' ? [...this.legalMoves] : [],
      lastMove: this.lastMove ? { ...this.lastMove } : null,
      lastEventText: this.lastEventText,
      turnDeadline: this.turnDeadline,
      turnDurationMs: LUDO_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
      seats: seatsView,
      roundSummary: this.roundSummary ? { ...this.roundSummary } : null,
    };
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
    if (this.autoAdvanceTimer) {
      clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }

  reset(): void {
    this.clearTimers();
    this.pendingAdvance = false;
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.turnCount = 0;
    this.activeSeats = [];
    this.currentTurn = 0;
    this.subPhase = 'await_roll';
    this.diceValue = null;
    this.lastRollSeat = null;
    this.consecutiveSixes = 0;
    this.legalMoves = [];
    this.lastMove = null;
    this.lastEventText = null;
    this.roundSummary = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;
    for (const seat of this.seats) {
      seat.isActive = false;
      seat.score = 0;
      seat.wins = 0;
      seat.kicksCount = 0;
      seat.pawns = [-1, -1, -1, -1];
      seat.lastActionText = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
  }
}
