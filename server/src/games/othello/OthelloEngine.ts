import {
  BaseGameEngine,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  OTHELLO_CELL_COUNT,
  OTHELLO_COLOR_LABELS_ID,
  OTHELLO_COLOR_SEAT,
  OTHELLO_GAME_ID,
  OTHELLO_SEAT_COLOR,
  OTHELLO_TURN_TIME_MS,
  OthelloAction,
  OthelloCell,
  OthelloClientState,
  OthelloDisc,
  OthelloFinishReason,
  OthelloLegalMove,
  OthelloMoveRecord,
  OthelloPassEvent,
  OthelloRoundSummary,
  OthelloSeatView,
  othelloIndexToCoords,
  othelloIndexToLabel,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { getOthelloBotStrategy } from './ai';
import {
  cellsToFastBoard,
  countDiscs,
  createInitialFastBoard,
  discToFastSide,
  fastBoardToCells,
  FastBoard,
  getFlipsWithSteps,
  getLegalMovesDetailed,
} from './OthelloBoard';

interface InternalOthelloSeat {
  seatIndex: 0 | 1;
  disc: OthelloDisc;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  wins: number;
  lastActionText: string | null;
}

export interface OthelloEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi cepat */
  instantMode?: boolean;
  /** RNG opsional untuk pengujian deterministik */
  rng?: () => number;
  /** Time budget AI (ms) opsional untuk mode simulasi cepat */
  aiTimeBudgetMs?: number;
}

const BOT_MOVE_DELAY_MS = 820;
const BOT_MOVE_AFTER_BIG_FLIP_DELAY_MS = 1180;

export class OthelloEngine implements BaseGameEngine<OthelloAction, OthelloClientState> {
  readonly gameId = OTHELLO_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private readonly aiTimeBudgetMs?: number;

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private moveSeq = 0;
  private passSeq = 0;

  private board: FastBoard = createInitialFastBoard();
  private currentTurnSeat: 0 | 1 = 0; // Seat 0 = Hitam selalu jalan pertama
  private legalMoves: OthelloLegalMove[] = [];

  private seats: Record<0 | 1, InternalOthelloSeat>;
  private lastMove: OthelloMoveRecord | null = null;
  private lastPassEvent: OthelloPassEvent | null = null;
  private lastEventText: string | null = null;
  private moveHistory: OthelloMoveRecord[] = [];
  private roundSummary: OthelloRoundSummary | null = null;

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
    options?: OthelloEngineOptions
  ) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.instantMode = Boolean(options?.instantMode);
    this.rng = options?.rng ?? Math.random;
    this.aiTimeBudgetMs = options?.aiTimeBudgetMs;

    this.seats = {
      0: {
        seatIndex: 0,
        disc: 'B',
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
        disc: 'W',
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

  /** Helper uji: atur papan & giliran secara langsung untuk skenario tes deterministik */
  setBoardForTest(cells: readonly OthelloCell[], currentTurnDisc: OthelloDisc): void {
    this.clearTimers();
    this.board = cellsToFastBoard(cells);
    this.currentTurnSeat = OTHELLO_COLOR_SEAT[currentTurnDisc];
    this.phase = 'playing';
    this.roundSummary = null;
    this.lastPassEvent = null;
    this.legalMoves = getLegalMovesDetailed(this.board, discToFastSide(currentTurnDisc));
    this.callbacks.onStateChange();
  }

  /** Helper uji: akses papan internal sebagai array read-only */
  getFastBoardCopy(): Int8Array {
    return new Int8Array(this.board);
  }

  private startRound(): void {
    this.clearTimers();
    this.roundNumber += 1;
    this.turnCount = 0;
    this.phase = 'playing';
    this.board = createInitialFastBoard();
    this.currentTurnSeat = 0; // Hitam jalan pertama
    this.lastMove = null;
    this.lastPassEvent = null;
    this.moveHistory = [];
    this.roundSummary = null;
    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = OTHELLO_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }
    this.seats[0].lastActionText = 'Giliran Jalan';
    this.seats[1].lastActionText = 'Menunggu';

    this.legalMoves = getLegalMovesDetailed(this.board, discToFastSide('B'));

    const blackName = this.getSeatDisplayName(0);
    this.lastEventText = `Ronde ${this.roundNumber} 3D Othello dimulai! ${blackName} (Hitam) melangkah pertama.`;
    this.callbacks.onSystemMessage(this.lastEventText);

    this.scheduleCurrentTurn(false);
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing' || this.isPaused) return;
    if (seatIndex !== this.currentTurnSeat) return;

    if (isBotControlled) {
      this.scheduleBotTurn(false);
    } else {
      if (this.botTimer) {
        clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      const remainingMs =
        this.turnDeadline !== null
          ? Math.max(1000, this.turnDeadline - Date.now())
          : OTHELLO_TURN_TIME_MS;
      this.scheduleCurrentTurn(false, remainingMs);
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
          : OTHELLO_TURN_TIME_MS;
      this.clearTimers();
      this.turnDeadline = null;
      this.callbacks.onStateChange();
    } else {
      this.isPaused = false;
      this.pauseReason = undefined;
      const resumeMs = this.pausedRemainingMs ?? OTHELLO_TURN_TIME_MS;
      this.pausedRemainingMs = null;
      this.scheduleCurrentTurn(false, resumeMs);
      this.callbacks.onStateChange();
    }
  }

  handleAction(seatIndex: SeatIndex, action: OthelloAction): GameActionResult {
    if (this.destroyed) {
      return { ok: false, error: 'Meja sudah ditutup.' };
    }
    if (seatIndex !== 0 && seatIndex !== 1) {
      return { ok: false, error: 'Hanya pemain Hitam atau Putih yang dapat beraksi.' };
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
      const resignColor = OTHELLO_COLOR_LABELS_ID[OTHELLO_SEAT_COLOR[seatIndex]];
      this.finishRound('resign', winnerSeat, `${resignName} (${resignColor}) menyerah.`);
      return { ok: true };
    }

    if (action.type === 'place_disc') {
      if (seatIndex !== this.currentTurnSeat) {
        return { ok: false, error: 'Bukan giliran Anda saat ini.' };
      }
      const idx = action.index;
      if (!Number.isInteger(idx) || idx < 0 || idx >= OTHELLO_CELL_COUNT) {
        return { ok: false, error: 'Koordinat kotak papan tidak valid.' };
      }
      return this.executeMove(seatIndex, idx, false);
    }

    return { ok: false, error: 'Jenis aksi Othello tidak dikenal.' };
  }

  private executeMove(
    seatIndex: 0 | 1,
    index: number,
    autoPlayed: boolean
  ): GameActionResult {
    const disc = OTHELLO_SEAT_COLOR[seatIndex];
    const side = discToFastSide(disc);

    const { flippedIndices, flippedSteps } = getFlipsWithSteps(this.board, index, side);
    if (flippedIndices.length === 0) {
      return { ok: false, error: 'Langkah ilegal: tidak menjepit keping lawan.' };
    }

    this.clearTimers();

    // Terapkan langkah & balik seluruh keping lawan di 8 arah
    this.board[index] = side;
    for (let i = 0; i < flippedIndices.length; i++) {
      this.board[flippedIndices[i]] = side;
    }

    this.turnCount += 1;
    this.moveSeq += 1;
    const { row, col } = othelloIndexToCoords(index);
    const label = othelloIndexToLabel(index);

    const record: OthelloMoveRecord = {
      seq: this.moveSeq,
      seatIndex,
      disc,
      index,
      row,
      col,
      label,
      flippedIndices,
      flippedSteps,
      autoPlayed,
    };

    this.lastMove = record;
    this.lastPassEvent = null;
    this.moveHistory.push(record);
    if (this.moveHistory.length > 80) {
      this.moveHistory.shift();
    }

    const actorName = this.getSeatDisplayName(seatIndex);
    const actorColor = OTHELLO_COLOR_LABELS_ID[disc];
    this.seats[seatIndex].lastActionText = `${label} (+${flippedIndices.length})`;

    const counts = countDiscs(this.board);

    // 1. Cek papan penuh (64 keping)
    if (counts.empty === 0) {
      this.lastEventText = `${actorName} (${actorColor}) meletakkan di ${label} (+${flippedIndices.length} keping). Papan penuh!`;
      this.finishRound('board_full');
      return { ok: true };
    }

    // 2. Cek giliran lawan & auto-pass
    const oppSeat: 0 | 1 = seatIndex === 0 ? 1 : 0;
    const oppDisc = OTHELLO_SEAT_COLOR[oppSeat];
    const oppSide = discToFastSide(oppDisc);
    const oppMoves = getLegalMovesDetailed(this.board, oppSide);

    if (oppMoves.length > 0) {
      this.currentTurnSeat = oppSeat;
      this.legalMoves = oppMoves;
      this.seats[oppSeat].lastActionText = 'Giliran Jalan';
      this.lastEventText = autoPlayed
        ? `⏱️ Waktu habis! ${actorName} (${actorColor}) otomatis melangkah ke ${label} (+${flippedIndices.length}).`
        : `${actorName} (${actorColor}) meletakkan keping di ${label} dan membalik ${flippedIndices.length} keping.`;
      this.scheduleCurrentTurn(flippedIndices.length >= 4);
      this.callbacks.onStateChange();

      if (this.instantMode) {
        this.drainInstantBots();
      }
      return { ok: true };
    }

    // Lawan tidak punya langkah legal -> cek apakah pemain saat ini masih punya langkah legal
    const samePlayerMoves = getLegalMovesDetailed(this.board, side);
    if (samePlayerMoves.length === 0) {
      // Kedua pemain tidak bisa melangkah -> permainan berakhir!
      this.legalMoves = [];
      this.lastEventText = `${actorName} (${actorColor}) melangkah ke ${label}. Kedua pemain tidak memiliki langkah legal lagi!`;
      this.finishRound('double_pass');
      return { ok: true };
    }

    // AUTO-PASS lawan: giliran kembali ke pemain saat ini dengan notifikasi jelas!
    this.passSeq += 1;
    const passedName = this.getSeatDisplayName(oppSeat);
    const passedColor = OTHELLO_COLOR_LABELS_ID[oppDisc];
    const passReason = `${passedName} (${passedColor}) tidak memiliki langkah legal — Auto-Pass! Giliran kembali ke ${actorName} (${actorColor}).`;

    this.currentTurnSeat = seatIndex;
    this.legalMoves = samePlayerMoves;
    this.seats[oppSeat].lastActionText = 'Auto-Pass';
    this.seats[seatIndex].lastActionText = `${label} (+${flippedIndices.length}) · Lanjut!`;
    this.lastPassEvent = {
      seq: this.passSeq,
      passedSeat: oppSeat,
      passedDisc: oppDisc,
      passedNickname: passedName,
      nextSeat: seatIndex,
      nextDisc: disc,
      reason: passReason,
    };
    this.lastEventText = `⏭️ ${passReason}`;
    this.callbacks.onSystemMessage(`⏭️ ${passReason}`);

    this.scheduleCurrentTurn(flippedIndices.length >= 4);
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
    return { ok: true };
  }

  private finishRound(
    reason: OthelloFinishReason,
    forcedWinnerSeat?: 0 | 1,
    customDetail?: string
  ): void {
    this.clearTimers();
    this.phase = 'round_end';
    this.legalMoves = [];
    this.turnDeadline = null;

    const counts = countDiscs(this.board);
    const blackCount = counts.black;
    const whiteCount = counts.white;

    let winnerSeat: 0 | 1 | null = null;
    if (forcedWinnerSeat !== undefined) {
      winnerSeat = forcedWinnerSeat;
    } else if (blackCount > whiteCount) {
      winnerSeat = 0;
    } else if (whiteCount > blackCount) {
      winnerSeat = 1;
    }

    const isDraw = winnerSeat === null;
    const winnerDisc: OthelloDisc | null =
      winnerSeat !== null ? OTHELLO_SEAT_COLOR[winnerSeat] : null;
    const winnerName = winnerSeat !== null ? this.getSeatDisplayName(winnerSeat) : null;

    if (winnerSeat !== null) {
      this.seats[winnerSeat].wins += 1;
      this.seats[winnerSeat].lastActionText = 'Menang!';
      const loserSeat: 0 | 1 = winnerSeat === 0 ? 1 : 0;
      this.seats[loserSeat].lastActionText = reason === 'resign' ? 'Menyerah' : 'Kalah';
    } else {
      this.seats[0].lastActionText = 'Seri';
      this.seats[1].lastActionText = 'Seri';
    }

    const reasonText =
      reason === 'board_full'
        ? 'Papan 8×8 penuh'
        : reason === 'double_pass'
        ? 'Kedua pemain tidak memiliki langkah legal'
        : customDetail ?? 'Lawan menyerah';

    const message = isDraw
      ? `🤝 Pertandingan Seri! Hitam ${blackCount} – ${whiteCount} Putih (${reasonText}).`
      : `🏆 ${winnerName} (${OTHELLO_COLOR_LABELS_ID[winnerDisc!]}) menang Othello! Skor akhir Hitam ${blackCount} – ${whiteCount} Putih (${reasonText}).`;

    this.roundSummary = {
      winnerSeat,
      winnerDisc,
      winnerName,
      isDraw,
      blackCount,
      whiteCount,
      reason,
      message,
    };

    this.lastEventText = message;
    this.callbacks.onSystemMessage(message);

    // Broadcast pemenang ke Live Atrium Ticker
    if (!isDraw && winnerSeat !== null && winnerName && winnerDisc) {
      const winnerSeatObj = this.seats[winnerSeat];
      const winnerDiscs = winnerDisc === 'B' ? blackCount : whiteCount;
      const loserDiscs = winnerDisc === 'B' ? whiteCount : blackCount;
      this.callbacks.onResortAnnouncement?.({
        gameId: OTHELLO_GAME_ID,
        winnerName,
        isBot: winnerSeatObj.isBot,
        detail: `3D Othello (${winnerDiscs}–${loserDiscs})`,
        accentColor: '#10B981',
      });
    }

    this.callbacks.onStateChange();
  }

  private scheduleCurrentTurn(hadBigFlip: boolean, customMs?: number): void {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
    if (this.instantMode) return;

    const duration = customMs ?? OTHELLO_TURN_TIME_MS;
    this.turnDeadline = Date.now() + duration;

    const activeSeat = this.seats[this.currentTurnSeat];
    if (activeSeat.isBot || activeSeat.botTakeover) {
      this.scheduleBotTurn(hadBigFlip);
      return;
    }

    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      if (this.legalMoves.length === 0) return;

      // Timer 20 detik habis -> pilih langkah legal otomatis agar pertandingan tetap berjalan lancar
      const pick = this.legalMoves[Math.floor(this.rng() * this.legalMoves.length)];
      this.executeMove(this.currentTurnSeat, pick.index, true);
    }, duration);
  }

  private scheduleBotTurn(hadBigFlip: boolean): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.destroyed || this.phase !== 'playing' || this.isPaused || this.instantMode) return;

    const seat = this.seats[this.currentTurnSeat];
    if (!seat.isBot && !seat.botTakeover) return;

    const delay = hadBigFlip ? BOT_MOVE_AFTER_BIG_FLIP_DELAY_MS : BOT_MOVE_DELAY_MS;
    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.runBotTurn();
    }, delay);
  }

  private runBotTurn(): void {
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
    const seat = this.seats[this.currentTurnSeat];
    if (!seat.isBot && !seat.botTakeover) return;

    const difficulty: CpuDifficulty = seat.botDifficulty ?? 'medium';
    const strategy = getOthelloBotStrategy(difficulty);
    const side = discToFastSide(seat.disc);

    const chosen = strategy.chooseMove({
      board: this.board,
      side,
      rng: this.rng,
      timeBudgetMs: this.aiTimeBudgetMs,
    });

    if (chosen !== null) {
      this.executeMove(this.currentTurnSeat, chosen, false);
    } else if (this.legalMoves.length > 0) {
      this.executeMove(this.currentTurnSeat, this.legalMoves[0].index, false);
    }
  }

  private drainInstantBots(): void {
    let guard = 0;
    while (this.phase === 'playing' && !this.isPaused && !this.destroyed && guard < 120) {
      const seat = this.seats[this.currentTurnSeat];
      if (!seat.isBot && !seat.botTakeover) break;
      guard++;
      this.runBotTurn();
    }
  }

  private getSeatDisplayName(seatIndex: 0 | 1): string {
    const seat = this.seats[seatIndex];
    if (seat.nickname) return seat.nickname;
    return seatIndex === 0 ? 'Hitam' : 'Putih';
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): OthelloClientState {
    const counts = countDiscs(this.board);
    const seatsView: Record<0 | 1, OthelloSeatView> = {
      0: {
        seatIndex: 0,
        disc: 'B',
        playerId: this.seats[0].playerId,
        nickname: this.seats[0].nickname,
        isBot: this.seats[0].isBot,
        botDifficulty: this.seats[0].botDifficulty,
        botTakeover: this.seats[0].botTakeover,
        connected: this.seats[0].connected,
        discCount: counts.black,
        wins: this.seats[0].wins,
        lastActionText: this.seats[0].lastActionText,
      },
      1: {
        seatIndex: 1,
        disc: 'W',
        playerId: this.seats[1].playerId,
        nickname: this.seats[1].nickname,
        isBot: this.seats[1].isBot,
        botDifficulty: this.seats[1].botDifficulty,
        botTakeover: this.seats[1].botTakeover,
        connected: this.seats[1].connected,
        discCount: counts.white,
        wins: this.seats[1].wins,
        lastActionText: this.seats[1].lastActionText,
      },
    };

    return {
      gameId: 'othello',
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      turnCount: this.turnCount,
      board: fastBoardToCells(this.board),
      currentTurnSeat: this.currentTurnSeat,
      currentTurnDisc: OTHELLO_SEAT_COLOR[this.currentTurnSeat],
      blackCount: counts.black,
      whiteCount: counts.white,
      emptyCount: counts.empty,
      legalMoves: this.phase === 'playing' ? this.legalMoves : [],
      seats: seatsView,
      viewerSeat,
      lastMove: this.lastMove,
      lastPassEvent: this.lastPassEvent,
      lastEventText: this.lastEventText,
      moveHistory: this.moveHistory,
      roundSummary: this.roundSummary,
      turnDeadline: this.turnDeadline,
      turnDurationMs: OTHELLO_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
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
  }

  reset(): void {
    this.clearTimers();
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.turnCount = 0;
    this.board = createInitialFastBoard();
    this.currentTurnSeat = 0;
    this.legalMoves = [];
    this.lastMove = null;
    this.lastPassEvent = null;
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
    this.callbacks.onStateChange();
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
  }
}
