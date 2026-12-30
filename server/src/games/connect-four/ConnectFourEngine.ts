import {
  BaseGameEngine,
  CONNECT_FOUR_COLOR_LABELS_ID,
  CONNECT_FOUR_COLOR_SEAT,
  CONNECT_FOUR_COLS,
  CONNECT_FOUR_GAME_ID,
  CONNECT_FOUR_SEAT_COLOR,
  CONNECT_FOUR_TURN_TIME_MS,
  ConnectFourAction,
  ConnectFourCell,
  ConnectFourClientState,
  ConnectFourColor,
  ConnectFourCoord,
  ConnectFourFinishReason,
  ConnectFourMoveRecord,
  ConnectFourRoundSummary,
  ConnectFourSeatView,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { getConnectFourBotStrategy } from './ai';
import { colorToFastSide, ConnectFourBoard } from './ConnectFourBoard';

interface InternalConnectFourSeat {
  seatIndex: 0 | 1;
  color: ConnectFourColor;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  wins: number;
  lastActionText: string | null;
}

export interface ConnectFourEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi cepat */
  instantMode?: boolean;
  /** RNG opsional untuk pengujian deterministik */
  rng?: () => number;
  /** Batas waktu AI (ms) opsional */
  aiTimeBudgetMs?: number;
}

const BOT_MOVE_DELAY_MS = 680;

export class ConnectFourEngine
  implements BaseGameEngine<ConnectFourAction, ConnectFourClientState>
{
  readonly gameId = CONNECT_FOUR_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private readonly aiTimeBudgetMs?: number;

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private moveSeq = 0;

  private board = new ConnectFourBoard();
  private currentTurnSeat: 0 | 1 = 0;
  private winningCells: ConnectFourCoord[] = [];

  private seats: Record<0 | 1, InternalConnectFourSeat>;
  private lastMove: ConnectFourMoveRecord | null = null;
  private lastEventText: string | null = null;
  private moveHistory: ConnectFourMoveRecord[] = [];
  private roundSummary: ConnectFourRoundSummary | null = null;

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
    options?: ConnectFourEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.rng = options?.rng ?? Math.random;
    this.aiTimeBudgetMs = options?.aiTimeBudgetMs;

    this.seats = {
      0: {
        seatIndex: 0,
        color: 'R',
        playerId: null,
        nickname: null,
        isBot: false,
        botDifficulty: undefined,
        botTakeover: false,
        connected: false,
        wins: 0,
        lastActionText: null,
      },
      1: {
        seatIndex: 1,
        color: 'Y',
        playerId: null,
        nickname: null,
        isBot: false,
        botDifficulty: undefined,
        botTakeover: false,
        connected: false,
        wins: 0,
        lastActionText: null,
      },
    };
  }

  getPhase(): 'waiting' | 'playing' | 'round_end' {
    return this.phase;
  }

  getScores(): Record<SeatIndex, number> {
    return {
      0: this.seats[0].wins,
      1: this.seats[1].wins,
      2: 0,
      3: 0,
    };
  }

  syncSeats(seats: SeatInfo[]): void {
    for (const info of seats) {
      if (info.seatIndex !== 0 && info.seatIndex !== 1) continue;
      const target = this.seats[info.seatIndex];
      target.playerId = info.playerId;
      target.nickname = info.nickname;
      target.isBot = info.isBot;
      target.botDifficulty = info.botDifficulty;
      target.botTakeover = info.botTakeover;
      target.connected = info.connected;
    }
  }

  canStart(): boolean {
    return this.seats[0].playerId !== null && this.seats[1].playerId !== null;
  }

  startGame(): void {
    if (!this.canStart()) return;
    this.roundNumber = 0;
    this.seats[0].wins = 0;
    this.seats[1].wins = 0;
    this.startRound();
  }

  startNextRound(): void {
    if (!this.canStart()) return;
    this.startRound();
  }

  /** Helper uji: atur kondisi papan & giliran secara langsung */
  setBoardForTest(cells: readonly ConnectFourCell[], currentTurnColor: ConnectFourColor): void {
    this.clearTimers();
    this.board = ConnectFourBoard.fromClientCells(cells);
    this.currentTurnSeat = CONNECT_FOUR_COLOR_SEAT[currentTurnColor];
    this.phase = 'playing';
    this.winningCells = [];
    this.roundSummary = null;
    this.callbacks.onStateChange();
  }

  /** Helper uji: salin papan internal */
  getBoardClone(): ConnectFourBoard {
    return this.board.clone();
  }

  private startRound(): void {
    this.clearTimers();
    this.roundNumber += 1;
    this.turnCount = 0;
    this.phase = 'playing';
    this.board.reset();
    // Ronde 1: Merah (Seat 0) jalan pertama; rematch bergantian agar adil
    this.currentTurnSeat = ((this.roundNumber - 1) % 2) as 0 | 1;
    this.winningCells = [];
    this.lastMove = null;
    this.moveHistory = [];
    this.roundSummary = null;

    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = CONNECT_FOUR_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }

    const otherSeat: 0 | 1 = this.currentTurnSeat === 0 ? 1 : 0;
    this.seats[this.currentTurnSeat].lastActionText = 'Giliran Jalan';
    this.seats[otherSeat].lastActionText = 'Menunggu';

    const starterName = this.getSeatDisplayName(this.currentTurnSeat);
    const starterColor = CONNECT_FOUR_COLOR_LABELS_ID[CONNECT_FOUR_SEAT_COLOR[this.currentTurnSeat]];
    this.lastEventText = `Ronde ${this.roundNumber} 3D Connect Four dimulai! ${starterName} (${starterColor}) melangkah pertama.`;
    this.callbacks.onSystemMessage(this.lastEventText);

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing' || this.isPaused) return;
    if (seatIndex !== this.currentTurnSeat) return;

    if (isBotControlled) {
      this.scheduleBotTurn();
    } else {
      if (this.botTimer) {
        clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      const remainingMs =
        this.turnDeadline !== null
          ? Math.max(1000, this.turnDeadline - Date.now())
          : CONNECT_FOUR_TURN_TIME_MS;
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

    if (paused === this.isPaused) {
      this.pauseReason = paused ? reason ?? this.pauseReason : undefined;
      return;
    }

    if (paused) {
      this.isPaused = true;
      this.pauseReason = reason ?? 'Permainan dijeda';
      this.pausedRemainingMs =
        this.turnDeadline !== null
          ? Math.max(1000, this.turnDeadline - Date.now())
          : CONNECT_FOUR_TURN_TIME_MS;
      this.clearTimers();
      this.turnDeadline = null;
      this.callbacks.onStateChange();
    } else {
      this.isPaused = false;
      this.pauseReason = undefined;
      const resumeMs = this.pausedRemainingMs ?? CONNECT_FOUR_TURN_TIME_MS;
      this.pausedRemainingMs = null;
      this.scheduleCurrentTurn(resumeMs);
      this.callbacks.onStateChange();
    }
  }

  handleAction(seatIndex: SeatIndex, action: ConnectFourAction): GameActionResult {
    if (this.destroyed) {
      return { ok: false, error: 'Meja sudah ditutup.' };
    }
    if (seatIndex !== 0 && seatIndex !== 1) {
      return { ok: false, error: 'Hanya pemain Merah atau Kuning yang dapat beraksi.' };
    }
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Pertandingan belum dimulai atau sudah selesai.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda.' };
    }
    if (!action || typeof action !== 'object') {
      return { ok: false, error: 'Aksi tidak valid.' };
    }

    if (action.type === 'resign') {
      const winnerSeat: 0 | 1 = seatIndex === 0 ? 1 : 0;
      const resignName = this.getSeatDisplayName(seatIndex);
      const resignColor = CONNECT_FOUR_COLOR_LABELS_ID[CONNECT_FOUR_SEAT_COLOR[seatIndex]];
      this.finishRound('resign', winnerSeat, `${resignName} (${resignColor}) menyerah.`);
      return { ok: true };
    }

    if (action.type === 'drop_coin') {
      if (seatIndex !== this.currentTurnSeat) {
        return { ok: false, error: 'Bukan giliran Anda saat ini.' };
      }
      const col = action.col;
      if (!Number.isInteger(col) || col < 0 || col >= CONNECT_FOUR_COLS) {
        return { ok: false, error: 'Nomor kolom tidak valid (harus 0–6).' };
      }
      if (!this.board.canDrop(col)) {
        return { ok: false, error: `Kolom ${col + 1} sudah penuh! Pilih kolom lain.` };
      }
      return this.executeDrop(seatIndex, col, false);
    }

    return { ok: false, error: 'Jenis aksi Connect Four tidak dikenal.' };
  }

  private executeDrop(
    seatIndex: 0 | 1,
    col: number,
    autoPlayed: boolean
  ): GameActionResult {
    const color = CONNECT_FOUR_SEAT_COLOR[seatIndex];
    const side = colorToFastSide(color);

    const row = this.board.drop(col, side);
    if (row < 0) {
      return { ok: false, error: 'Kolom sudah penuh.' };
    }

    this.clearTimers();

    this.turnCount += 1;
    this.moveSeq += 1;
    const index = row * CONNECT_FOUR_COLS + col;

    const record: ConnectFourMoveRecord = {
      seq: this.moveSeq,
      seatIndex,
      color,
      col,
      row,
      index,
      autoPlayed,
    };

    this.lastMove = record;
    this.moveHistory.push(record);
    if (this.moveHistory.length > 60) {
      this.moveHistory.shift();
    }

    const actorName = this.getSeatDisplayName(seatIndex);
    const actorColor = CONNECT_FOUR_COLOR_LABELS_ID[color];
    this.seats[seatIndex].lastActionText = `Kolom ${col + 1}`;

    // 1. Cek kemenangan 4-berderet (horizontal, vertikal, diagonal)
    const winCells = this.board.getWinningCellsAt(row, col, side);
    if (winCells.length >= 4) {
      this.winningCells = winCells;
      this.lastEventText = `🏆 ${actorName} (${actorColor}) membentuk Empat Berderet di kolom ${col + 1}!`;
      this.finishRound('connect_four', seatIndex);
      return { ok: true };
    }

    // 2. Cek papan penuh 42/42 -> Seri (Draw)
    if (this.board.isFull()) {
      this.winningCells = [];
      this.lastEventText = `Seluruh 42 slot penuh tanpa pemenang — Pertandingan Seri!`;
      this.finishRound('draw', null);
      return { ok: true };
    }

    // 3. Lanjut ke giliran lawan
    const nextSeat: 0 | 1 = seatIndex === 0 ? 1 : 0;
    this.currentTurnSeat = nextSeat;
    this.seats[nextSeat].lastActionText = 'Giliran Jalan';
    this.lastEventText = autoPlayed
      ? `⏱️ Waktu habis! ${actorName} (${actorColor}) otomatis menjatuhkan koin di kolom ${col + 1}.`
      : `${actorName} (${actorColor}) menjatuhkan koin di kolom ${col + 1}.`;

    this.scheduleCurrentTurn();
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
    return { ok: true };
  }

  private finishRound(
    reason: ConnectFourFinishReason,
    winnerSeat: 0 | 1 | null,
    customDetail?: string
  ): void {
    this.clearTimers();
    this.phase = 'round_end';
    this.turnDeadline = null;
    this.pausedRemainingMs = null;

    const isDraw = winnerSeat === null;
    const winnerColor: ConnectFourColor | null =
      winnerSeat !== null ? CONNECT_FOUR_SEAT_COLOR[winnerSeat] : null;
    const winnerName = winnerSeat !== null ? this.getSeatDisplayName(winnerSeat) : null;

    if (winnerSeat !== null) {
      this.seats[winnerSeat].wins += 1;
      const loserSeat: 0 | 1 = winnerSeat === 0 ? 1 : 0;
      this.seats[winnerSeat].lastActionText = 'Menang!';
      this.seats[loserSeat].lastActionText = reason === 'resign' ? 'Menyerah' : 'Kalah';
    } else {
      this.seats[0].lastActionText = 'Seri';
      this.seats[1].lastActionText = 'Seri';
    }

    const message = isDraw
      ? 'Pertandingan Seri! Seluruh 42 slot papan penuh.'
      : customDetail
      ? `${customDetail} ${winnerName} (${CONNECT_FOUR_COLOR_LABELS_ID[winnerColor!]}) menang!`
      : `${winnerName} (${CONNECT_FOUR_COLOR_LABELS_ID[winnerColor!]}) menang 4 Berderet dalam ${this.turnCount} langkah!`;

    this.roundSummary = {
      winnerSeat,
      winnerColor,
      winnerName,
      isDraw,
      reason,
      winningCells: [...this.winningCells],
      totalMoves: this.turnCount,
      message,
    };
    this.lastEventText = message;
    this.callbacks.onSystemMessage(`🏆 ${message}`);

    if (!isDraw && winnerSeat !== null && winnerName) {
      this.callbacks.onResortAnnouncement?.({
        gameId: CONNECT_FOUR_GAME_ID,
        winnerName,
        isBot: this.seats[winnerSeat].isBot,
        detail: `3D Connect Four (${this.turnCount} langkah)`,
        accentColor: winnerColor === 'R' ? '#EF4444' : '#FACC15',
      });
    }

    this.callbacks.onStateChange();
  }

  private isSeatBotControlled(seatIndex: 0 | 1): boolean {
    const seat = this.seats[seatIndex];
    return seat.isBot || seat.botTakeover;
  }

  private scheduleCurrentTurn(customDurationMs?: number): void {
    this.clearTimers();
    if (this.phase !== 'playing' || this.isPaused || this.destroyed) return;

    const duration = customDurationMs ?? CONNECT_FOUR_TURN_TIME_MS;

    if (this.isSeatBotControlled(this.currentTurnSeat)) {
      this.turnDeadline = Date.now() + duration;
      this.scheduleBotTurn();
      return;
    }

    if (this.instantMode) {
      this.turnDeadline = Date.now() + duration;
      return;
    }

    this.turnDeadline = Date.now() + duration;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      this.handleTurnTimeout();
    }, duration);
  }

  private scheduleBotTurn(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.instantMode || this.phase !== 'playing' || this.isPaused || this.destroyed) {
      return;
    }
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.performBotMove();
    }, BOT_MOVE_DELAY_MS);
  }

  private performBotMove(): void {
    if (this.phase !== 'playing' || this.isPaused || this.destroyed) return;
    const seatIndex = this.currentTurnSeat;
    if (!this.isSeatBotControlled(seatIndex)) return;

    const seat = this.seats[seatIndex];
    const difficulty: CpuDifficulty = seat.botDifficulty ?? 'medium';
    const strategy = getConnectFourBotStrategy(difficulty);
    const side = colorToFastSide(CONNECT_FOUR_SEAT_COLOR[seatIndex]);

    const decision = strategy.chooseColumn({
      board: this.board,
      side,
      difficulty,
      rng: this.rng,
      timeBudgetMs: this.aiTimeBudgetMs,
    });

    const col = this.board.canDrop(decision.col)
      ? decision.col
      : this.board.getValidColumns()[0];
    if (col === undefined) return;

    this.executeDrop(seatIndex, col, false);
  }

  private handleTurnTimeout(): void {
    if (this.phase !== 'playing' || this.isPaused || this.destroyed) return;
    const seatIndex = this.currentTurnSeat;
    const side = colorToFastSide(CONNECT_FOUR_SEAT_COLOR[seatIndex]);
    const strategy = getConnectFourBotStrategy('medium');
    const decision = strategy.chooseColumn({
      board: this.board,
      side,
      difficulty: 'medium',
      rng: this.rng,
      timeBudgetMs: 40,
    });
    const col = this.board.canDrop(decision.col)
      ? decision.col
      : this.board.getValidColumns()[0];
    if (col === undefined) return;

    this.executeDrop(seatIndex, col, true);
  }

  private drainInstantBots(): void {
    let safety = 0;
    while (
      this.instantMode &&
      !this.destroyed &&
      this.phase === 'playing' &&
      !this.isPaused &&
      this.isSeatBotControlled(this.currentTurnSeat) &&
      safety < 60
    ) {
      safety += 1;
      this.performBotMove();
    }
  }

  private getSeatDisplayName(seatIndex: 0 | 1): string {
    const seat = this.seats[seatIndex];
    if (seat.nickname) return seat.nickname;
    return seatIndex === 0 ? 'Pemain Merah' : 'Pemain Kuning';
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

  getClientStateForViewer(viewerSeat: SeatIndex | null): ConnectFourClientState {
    const redPlayed = this.board.countSide(1);
    const yellowPlayed = this.board.countSide(2);

    const buildSeatView = (idx: 0 | 1): ConnectFourSeatView => {
      const s = this.seats[idx];
      return {
        seatIndex: idx,
        color: s.color,
        playerId: s.playerId,
        nickname: s.nickname,
        isBot: s.isBot,
        botDifficulty: s.botDifficulty,
        botTakeover: s.botTakeover,
        connected: s.connected,
        coinsPlayed: idx === 0 ? redPlayed : yellowPlayed,
        wins: s.wins,
        lastActionText: s.lastActionText,
      };
    };

    return {
      gameId: CONNECT_FOUR_GAME_ID,
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      turnCount: this.turnCount,
      board: this.board.toClientCells(),
      columnHeights: this.board.getColumnHeightsArray(),
      validColumns: this.phase === 'playing' ? this.board.getValidColumns() : [],
      currentTurnSeat: this.currentTurnSeat,
      currentTurnColor: CONNECT_FOUR_SEAT_COLOR[this.currentTurnSeat],
      winningCells: [...this.winningCells],
      seats: {
        0: buildSeatView(0),
        1: buildSeatView(1),
      },
      viewerSeat,
      lastMove: this.lastMove,
      lastEventText: this.lastEventText,
      moveHistory: [...this.moveHistory],
      roundSummary: this.roundSummary,
      turnDeadline: this.turnDeadline,
      turnDurationMs: CONNECT_FOUR_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
    };
  }

  reset(): void {
    this.clearTimers();
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.turnCount = 0;
    this.board.reset();
    this.currentTurnSeat = 0;
    this.winningCells = [];
    this.lastMove = null;
    this.lastEventText = null;
    this.moveHistory = [];
    this.roundSummary = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;
    this.seats[0].wins = 0;
    this.seats[1].wins = 0;
    this.seats[0].lastActionText = null;
    this.seats[1].lastActionText = null;
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
  }
}
