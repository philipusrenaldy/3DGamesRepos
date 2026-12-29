import {
  algebraicToSquareIndex,
  BaseGameEngine,
  CHESS_COLOR_LABELS_ID,
  CHESS_GAME_ID,
  CHESS_INITIAL_TIME_MS,
  CHESS_PIECE_VALUES,
  ChessAction,
  ChessClientState,
  ChessColor,
  ChessLegalMove,
  ChessMoveRecord,
  ChessPieceType,
  ChessResult,
  ChessSeatView,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  SeatIndex,
  SeatInfo,
  squareIndexToAlgebraic,
} from '@3dgames/shared';
import { getNaturalBotDelayMs } from '../../config';
import { getChessBotStrategy } from './ai';
import {
  charToPromotionType,
  ChessBoard,
  COLOR_BLACK,
  COLOR_WHITE,
  EMPTY,
  getPieceColor,
  MOVE_FLAG_CASTLE_K,
  MOVE_FLAG_CASTLE_Q,
  MOVE_FLAG_EN_PASSANT,
  moveCapturedType,
  moveFlags,
  moveFrom,
  movePieceType,
  movePromotionType,
  moveTo,
  pieceTypeToChar,
  promotionTypeToChar,
  STARTING_FEN,
} from './ChessBoard';

const CHESS_SEATS: readonly (0 | 1)[] = [0, 1] as const;

const PIECE_SORT_ORDER: Record<ChessPieceType, number> = {
  q: 5,
  r: 4,
  b: 3,
  n: 2,
  p: 1,
  k: 0,
};

export class ChessEngine implements BaseGameEngine<ChessAction, ChessClientState> {
  public readonly gameId = CHESS_GAME_ID;
  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private chess = new ChessBoard(STARTING_FEN);
  private seats: Record<0 | 1, SeatInfo>;
  private scores: Record<0 | 1, number> = { 0: 0, 1: 0 };

  private timeMs: Record<0 | 1, number> = {
    0: CHESS_INITIAL_TIME_MS,
    1: CHESS_INITIAL_TIME_MS,
  };
  private clockUpdatedAt: number | null = null;
  private clockTimeoutTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;

  private isPaused = false;
  private pauseReason: string | undefined = undefined;

  private moveHistory: ChessMoveRecord[] = [];
  private capturedBySeat: Record<0 | 1, ChessPieceType[]> = { 0: [], 1: [] };
  private lastMove: { from: string; to: string; san: string } | null = null;
  private result: ChessResult | null = null;

  constructor(tableId: string, callbacks: EngineCallbacks) {
    this.tableId = tableId;
    this.callbacks = callbacks;
    this.seats = {
      0: this.createEmptySeat(0),
      1: this.createEmptySeat(1),
    };
  }

  private createEmptySeat(seatIndex: 0 | 1): SeatInfo {
    return {
      seatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botTakeover: false,
      connected: false,
      score: 0,
    };
  }

  public getPhase(): 'waiting' | 'playing' | 'round_end' {
    return this.phase;
  }

  public syncSeats(seats: SeatInfo[]): void {
    for (const s of seats) {
      if (s.seatIndex === 0 || s.seatIndex === 1) {
        this.seats[s.seatIndex] = {
          ...s,
          score: this.scores[s.seatIndex],
        };
      }
    }
  }

  public canStart(): boolean {
    return this.seats[0].playerId !== null && this.seats[1].playerId !== null;
  }

  public startGame(): void {
    this.roundNumber = Math.max(1, this.roundNumber + 1);
    this.beginNewMatch();
  }

  public startNextRound(): void {
    this.roundNumber += 1;
    this.beginNewMatch();
  }

  private beginNewMatch(): void {
    this.clearTimers();
    this.chess = new ChessBoard(STARTING_FEN);
    this.phase = 'playing';
    this.timeMs = {
      0: CHESS_INITIAL_TIME_MS,
      1: CHESS_INITIAL_TIME_MS,
    };
    this.moveHistory = [];
    this.capturedBySeat = { 0: [], 1: [] };
    this.lastMove = null;
    this.result = null;

    const whiteName = this.seats[0].nickname || 'Putih';
    const blackName = this.seats[1].nickname || 'Hitam';
    this.callbacks.onSystemMessage(
      `Pertandingan Catur #${this.roundNumber} dimulai! Putih: ${whiteName} vs Hitam: ${blackName} (10:00/pemain).`
    );

    if (!this.isPaused) {
      this.startActiveClock();
      this.scheduleBotTurnIfNeeded();
    } else {
      this.clockUpdatedAt = null;
    }

    this.callbacks.onStateChange();
  }

  private getCurrentTurnSeat(): 0 | 1 {
    return this.chess.sideToMove === COLOR_WHITE ? 0 : 1;
  }

  private isSeatBotControlled(seatIndex: 0 | 1): boolean {
    const s = this.seats[seatIndex];
    return s.isBot || s.botTakeover;
  }

  private clearClockTimer(): void {
    if (this.clockTimeoutTimer) {
      clearTimeout(this.clockTimeoutTimer);
      this.clockTimeoutTimer = null;
    }
  }

  private clearBotTimer(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearClockTimer();
    this.clearBotTimer();
  }

  /**
   * Commit elapsed time on the active player's clock up to `now`.
   * Returns true if the active player ran out of time.
   */
  private flushActiveClock(now = Date.now()): boolean {
    if (this.phase !== 'playing' || this.isPaused || this.clockUpdatedAt === null) {
      return false;
    }
    const activeSeat = this.getCurrentTurnSeat();
    const elapsed = Math.max(0, now - this.clockUpdatedAt);
    this.timeMs[activeSeat] = Math.max(0, this.timeMs[activeSeat] - elapsed);
    this.clockUpdatedAt = now;

    if (this.timeMs[activeSeat] <= 0) {
      this.handleFlagFall(activeSeat);
      return true;
    }
    return false;
  }

  private startActiveClock(): void {
    this.clearClockTimer();
    if (this.phase !== 'playing' || this.isPaused) {
      this.clockUpdatedAt = null;
      return;
    }

    const activeSeat = this.getCurrentTurnSeat();
    const remaining = Math.max(0, this.timeMs[activeSeat]);
    this.clockUpdatedAt = Date.now();

    if (remaining <= 0) {
      this.handleFlagFall(activeSeat);
      return;
    }

    this.clockTimeoutTimer = setTimeout(() => {
      this.clockTimeoutTimer = null;
      if (this.phase !== 'playing' || this.isPaused) return;
      this.flushActiveClock();
    }, remaining + 20);
  }

  private handleFlagFall(flaggedSeat: 0 | 1): void {
    this.clearTimers();
    this.clockUpdatedAt = null;
    this.timeMs[flaggedSeat] = 0;

    const winnerSeat: 0 | 1 = flaggedSeat === 0 ? 1 : 0;
    const winnerColorCode: 0 | 1 = winnerSeat === 0 ? COLOR_WHITE : COLOR_BLACK;
    const flaggedLabel = CHESS_COLOR_LABELS_ID[flaggedSeat === 0 ? 'w' : 'b'];
    const winnerName =
      this.seats[winnerSeat].nickname || CHESS_COLOR_LABELS_ID[winnerSeat === 0 ? 'w' : 'b'];

    // Aturan FIDE: Jika pihak lawan tidak punya material cukup untuk skakmat -> Seri
    if (this.chess.hasSideInsufficientMaterial(winnerColorCode)) {
      this.finishMatch({
        winnerColor: null,
        winnerSeat: null,
        reason: 'timeout_insufficient',
        summary: `Waktu ${flaggedLabel} habis, tetapi lawan tidak memiliki material cukup untuk skakmat — Hasil Seri (1/2 - 1/2).`,
      });
      return;
    }

    this.finishMatch({
      winnerColor: winnerSeat === 0 ? 'w' : 'b',
      winnerSeat,
      reason: 'timeout',
      summary: `Waktu ${flaggedLabel} habis! ${winnerName} (${CHESS_COLOR_LABELS_ID[winnerSeat === 0 ? 'w' : 'b']}) menang karena waktu.`,
    });
  }

  private finishMatch(result: ChessResult): void {
    this.clearTimers();
    this.clockUpdatedAt = null;
    this.phase = 'round_end';
    this.result = result;

    if (result.winnerSeat === 0 || result.winnerSeat === 1) {
      this.scores[result.winnerSeat] += 1;
    } else {
      this.scores[0] += 0.5;
      this.scores[1] += 0.5;
    }

    this.seats[0].score = this.scores[0];
    this.seats[1].score = this.scores[1];
    this.callbacks.onSystemMessage(result.summary);

    if (result.winnerSeat === 0 || result.winnerSeat === 1) {
      const winnerSeatInfo = this.seats[result.winnerSeat];
      const colorLabel = CHESS_COLOR_LABELS_ID[result.winnerSeat === 0 ? 'w' : 'b'];
      const winnerName = winnerSeatInfo.nickname || colorLabel;
      const reasonText =
        result.reason === 'checkmate'
          ? `Skakmat (${colorLabel})`
          : result.reason === 'timeout'
          ? `Menang Waktu (${colorLabel})`
          : `Catur (${colorLabel})`;
      this.callbacks.onResortAnnouncement?.({
        gameId: this.gameId,
        winnerName,
        isBot: Boolean(winnerSeatInfo.isBot),
        detail: reasonText,
        accentColor: '#F59E0B',
      });
    }

    this.callbacks.onStateChange();
  }

  public setTimerPaused(paused: boolean, reason?: string): void {
    if (paused === this.isPaused) return;

    if (paused) {
      if (this.phase === 'playing') {
        const flagged = this.flushActiveClock();
        if (flagged) return;
      }
      this.clearTimers();
      this.clockUpdatedAt = null;
      this.isPaused = true;
      this.pauseReason = reason;
      this.callbacks.onStateChange();
      return;
    }

    this.isPaused = false;
    this.pauseReason = undefined;
    if (this.phase === 'playing') {
      this.startActiveClock();
      this.scheduleBotTurnIfNeeded();
    }
    this.callbacks.onStateChange();
  }

  public onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (seatIndex !== 0 && seatIndex !== 1) return;
    if (this.phase !== 'playing' || this.isPaused) return;
    if (this.getCurrentTurnSeat() !== seatIndex) return;

    if (isBotControlled) {
      this.scheduleBotTurnIfNeeded();
    } else {
      this.clearBotTimer();
    }
  }

  private scheduleBotTurnIfNeeded(): void {
    this.clearBotTimer();
    if (this.phase !== 'playing' || this.isPaused) return;

    const turnSeat = this.getCurrentTurnSeat();
    if (!this.isSeatBotControlled(turnSeat)) return;

    const difficulty: CpuDifficulty = this.seats[turnSeat].botDifficulty ?? 'medium';
    const delayMs =
      difficulty === 'unbeatable'
        ? Math.min(220, getNaturalBotDelayMs())
        : getNaturalBotDelayMs();

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.executeBotTurn(turnSeat, difficulty);
    }, delayMs);
  }

  private executeBotTurn(seatIndex: 0 | 1, difficulty: CpuDifficulty): void {
    if (this.phase !== 'playing' || this.isPaused) return;
    if (this.getCurrentTurnSeat() !== seatIndex) return;
    if (!this.isSeatBotControlled(seatIndex)) return;

    const strategy = getChessBotStrategy(difficulty);
    const decision = strategy.decideAction({
      board: this.chess,
      timeBudgetMs: difficulty === 'unbeatable' ? 1500 : undefined,
    });

    if (decision.move === 0) return;

    const fromAlg = squareIndexToAlgebraic(moveFrom(decision.move));
    const toAlg = squareIndexToAlgebraic(moveTo(decision.move));
    const promoChar = promotionTypeToChar(movePromotionType(decision.move));

    this.applyValidatedMove(seatIndex, fromAlg, toAlg, promoChar);
  }

  public handleAction(seatIndex: SeatIndex, action: ChessAction): GameActionResult {
    if (seatIndex !== 0 && seatIndex !== 1) {
      return { ok: false, error: 'Kursi tidak valid untuk Catur.' };
    }
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Pertandingan belum dimulai atau sudah selesai.' };
    }
    if (!action || typeof action !== 'object') {
      return { ok: false, error: 'Aksi tidak valid.' };
    }

    if (action.type === 'resign') {
      const winnerSeat: 0 | 1 = seatIndex === 0 ? 1 : 0;
      const loserName =
        this.seats[seatIndex].nickname || CHESS_COLOR_LABELS_ID[seatIndex === 0 ? 'w' : 'b'];
      const winnerName =
        this.seats[winnerSeat].nickname || CHESS_COLOR_LABELS_ID[winnerSeat === 0 ? 'w' : 'b'];
      this.finishMatch({
        winnerColor: winnerSeat === 0 ? 'w' : 'b',
        winnerSeat,
        reason: 'resign',
        summary: `${loserName} menyerah. ${winnerName} (${CHESS_COLOR_LABELS_ID[winnerSeat === 0 ? 'w' : 'b']}) menang!`,
      });
      return { ok: true };
    }

    if (action.type === 'move') {
      if (this.isPaused) {
        return { ok: false, error: 'Timer sedang dijeda. Tutup panduan untuk melanjutkan.' };
      }
      if (this.getCurrentTurnSeat() !== seatIndex) {
        return { ok: false, error: 'Belum giliran Anda.' };
      }
      return this.applyValidatedMove(seatIndex, action.from, action.to, action.promotion);
    }

    return { ok: false, error: 'Jenis aksi catur tidak dikenal.' };
  }

  private applyValidatedMove(
    seatIndex: 0 | 1,
    fromAlg: string,
    toAlg: string,
    promotion?: 'q' | 'r' | 'b' | 'n'
  ): GameActionResult {
    const flagged = this.flushActiveClock();
    if (flagged) {
      return { ok: false, error: 'Waktu Anda sudah habis.' };
    }

    const fromSq = algebraicToSquareIndex(fromAlg);
    const toSq = algebraicToSquareIndex(toAlg);
    if (fromSq < 0 || toSq < 0) {
      return { ok: false, error: 'Koordinat kotak tidak valid.' };
    }

    const legalMoves = this.chess.generateLegalMoves();
    const candidates = legalMoves.filter((m) => moveFrom(m) === fromSq && moveTo(m) === toSq);

    if (candidates.length === 0) {
      return { ok: false, error: 'Langkah ilegal menurut aturan FIDE.' };
    }

    let chosenMove: number | undefined;
    const requiresPromotion = candidates.some((m) => movePromotionType(m) !== 0);
    if (requiresPromotion) {
      if (!promotion) {
        return {
          ok: false,
          error: 'Pilih bidak promosi terlebih dahulu (Menteri, Benteng, Gajah, atau Kuda).',
        };
      }
      const promoPt = charToPromotionType(promotion);
      chosenMove = candidates.find((m) => movePromotionType(m) === promoPt);
      if (!chosenMove) {
        return { ok: false, error: 'Pilihan promosi tidak valid.' };
      }
    } else {
      chosenMove = candidates[0];
    }

    const moverColor: ChessColor = seatIndex === 0 ? 'w' : 'b';
    const moveNumber = this.chess.fullMoveNumber;
    const { san, isCheck, isCheckmate } = this.chess.formatMoveToSan(chosenMove, legalMoves);

    const flags = moveFlags(chosenMove);
    const capturedPt = moveCapturedType(chosenMove);
    const pieceChar = pieceTypeToChar(movePieceType(chosenMove));
    const capturedChar = capturedPt !== 0 ? pieceTypeToChar(capturedPt) : undefined;
    const promoChar = promotionTypeToChar(movePromotionType(chosenMove));

    // Apply move to authoritative board
    this.chess.applyGameMove(chosenMove);

    if (capturedChar) {
      this.capturedBySeat[seatIndex].push(capturedChar);
      this.capturedBySeat[seatIndex].sort((a, b) => PIECE_SORT_ORDER[b] - PIECE_SORT_ORDER[a]);
    }

    const record: ChessMoveRecord = {
      moveNumber,
      color: moverColor,
      san,
      from: fromAlg,
      to: toAlg,
      piece: pieceChar,
      captured: capturedChar,
      promotion: promoChar,
      isCheck,
      isCheckmate,
      isCastling:
        (flags & MOVE_FLAG_CASTLE_K) !== 0
          ? 'k'
          : (flags & MOVE_FLAG_CASTLE_Q) !== 0
          ? 'q'
          : undefined,
      isEnPassant: (flags & MOVE_FLAG_EN_PASSANT) !== 0 ? true : undefined,
      timestamp: Date.now(),
    };
    this.moveHistory.push(record);
    this.lastMove = { from: fromAlg, to: toAlg, san };

    // System chat highlights for special moves
    const moverName = this.seats[seatIndex].nickname || CHESS_COLOR_LABELS_ID[moverColor];
    if (record.isCastling === 'k') {
      this.callbacks.onSystemMessage(`${moverName} melakukan Rokade Pendek (O-O).`);
    } else if (record.isCastling === 'q') {
      this.callbacks.onSystemMessage(`${moverName} melakukan Rokade Panjang (O-O-O).`);
    } else if (record.isEnPassant) {
      this.callbacks.onSystemMessage(`${moverName} menangkap En Passant (${san})!`);
    } else if (record.promotion) {
      this.callbacks.onSystemMessage(`${moverName} mempromosikan pion (${san})!`);
    }

    // Evaluate FIDE end-of-game conditions
    const nextLegal = this.chess.generateLegalMoves();
    if (nextLegal.length === 0) {
      if (isCheck) {
        this.finishMatch({
          winnerColor: moverColor,
          winnerSeat: seatIndex,
          reason: 'checkmate',
          summary: `SKAKMAT! ${moverName} (${CHESS_COLOR_LABELS_ID[moverColor]}) menang dengan ${san}!`,
        });
        return { ok: true };
      }

      this.finishMatch({
        winnerColor: null,
        winnerSeat: null,
        reason: 'stalemate',
        summary: 'PAT (Stalemate)! Tidak ada langkah legal tersisa — Hasil Seri (1/2 - 1/2).',
      });
      return { ok: true };
    }

    if (this.chess.isInsufficientMaterial()) {
      this.finishMatch({
        winnerColor: null,
        winnerSeat: null,
        reason: 'draw_insufficient',
        summary: 'Seri — Material tidak cukup untuk melakukan skakmat (Insufficient Material).',
      });
      return { ok: true };
    }

    if (this.chess.isFiftyMoveDraw()) {
      this.finishMatch({
        winnerColor: null,
        winnerSeat: null,
        reason: 'draw_fifty_move',
        summary: 'Seri — Aturan 50 langkah tanpa gerak pion atau penangkapan (50-Move Rule).',
      });
      return { ok: true };
    }

    if (this.chess.isThreefoldRepetition()) {
      this.finishMatch({
        winnerColor: null,
        winnerSeat: null,
        reason: 'draw_threefold',
        summary: 'Seri — Pengulangan posisi 3 kali (Threefold Repetition).',
      });
      return { ok: true };
    }

    // Continue match: start opponent's clock & trigger CPU if needed
    this.startActiveClock();
    this.scheduleBotTurnIfNeeded();
    this.callbacks.onStateChange();
    return { ok: true };
  }

  private computeMaterialAdvantage(): { whiteAdv: number; blackAdv: number } {
    let whiteSum = 0;
    let blackSum = 0;
    const b = this.chess.board;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p === EMPTY) continue;
      const pt = pieceTypeToChar(p & 7);
      const val = CHESS_PIECE_VALUES[pt];
      if (getPieceColor(p) === COLOR_WHITE) whiteSum += val;
      else blackSum += val;
    }
    return {
      whiteAdv: Math.max(0, whiteSum - blackSum),
      blackAdv: Math.max(0, blackSum - whiteSum),
    };
  }

  public getClientStateForViewer(viewerSeat: SeatIndex | null): ChessClientState {
    const currentTurnSeat = this.getCurrentTurnSeat();
    const inCheck = this.phase === 'playing' || this.phase === 'round_end'
      ? this.chess.isInCheck(this.chess.sideToMove)
      : false;
    const checkedKingSqIdx = inCheck ? this.chess.kingSq[this.chess.sideToMove] : -1;
    const checkedKingSquare =
      checkedKingSqIdx >= 0 ? squareIndexToAlgebraic(checkedKingSqIdx) : null;

    // Live clock snapshot without mutating authoritative timers
    const now = Date.now();
    const liveTime: Record<0 | 1, number> = {
      0: this.timeMs[0],
      1: this.timeMs[1],
    };
    if (this.phase === 'playing' && !this.isPaused && this.clockUpdatedAt !== null) {
      const elapsed = Math.max(0, now - this.clockUpdatedAt);
      liveTime[currentTurnSeat] = Math.max(0, liveTime[currentTurnSeat] - elapsed);
    }

    const { whiteAdv, blackAdv } = this.computeMaterialAdvantage();

    let legalMoves: ChessLegalMove[] = [];
    if (
      this.phase === 'playing' &&
      !this.isPaused &&
      viewerSeat !== null &&
      viewerSeat === currentTurnSeat
    ) {
      legalMoves = this.chess.generateLegalMoves().map((m) => this.chess.toLegalMoveDto(m));
    }

    const seatViews: Record<0 | 1, ChessSeatView> = {
      0: {
        seatIndex: 0,
        color: 'w',
        nickname: this.seats[0].nickname,
        isBot: this.seats[0].isBot,
        botDifficulty: this.seats[0].botDifficulty,
        botTakeover: this.seats[0].botTakeover,
        connected: this.seats[0].connected,
        score: this.scores[0],
        timeMs: liveTime[0],
        capturedPieces: [...this.capturedBySeat[0]],
        materialAdvantage: whiteAdv,
      },
      1: {
        seatIndex: 1,
        color: 'b',
        nickname: this.seats[1].nickname,
        isBot: this.seats[1].isBot,
        botDifficulty: this.seats[1].botDifficulty,
        botTakeover: this.seats[1].botTakeover,
        connected: this.seats[1].connected,
        score: this.scores[1],
        timeMs: liveTime[1],
        capturedPieces: [...this.capturedBySeat[1]],
        materialAdvantage: blackAdv,
      },
    };

    const viewerColor: ChessColor | null =
      viewerSeat === 0 ? 'w' : viewerSeat === 1 ? 'b' : null;

    return {
      gameId: CHESS_GAME_ID,
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      board: this.chess.getClientBoard(),
      fen: this.chess.toFen(),
      turn: this.chess.getTurnColor(),
      currentTurnSeat,
      inCheck,
      checkedKingSquare,
      lastMove: this.lastMove,
      moveHistory: [...this.moveHistory],
      legalMoves,
      seats: seatViews,
      clockUpdatedAt: this.phase === 'playing' && !this.isPaused ? now : null,
      initialTimeMs: CHESS_INITIAL_TIME_MS,
      isPaused: this.isPaused,
      pauseReason: this.pauseReason,
      halfMoveClock: this.chess.halfMoveClock,
      fullMoveNumber: this.chess.fullMoveNumber,
      result: this.result,
      viewerSeat,
      viewerColor,
    };
  }

  public getScores(): Record<SeatIndex, number> {
    return {
      0: this.scores[0],
      1: this.scores[1],
      2: 0,
      3: 0,
    };
  }

  public reset(): void {
    this.clearTimers();
    this.phase = 'waiting';
    this.roundNumber = 0;
    this.chess = new ChessBoard(STARTING_FEN);
    this.scores = { 0: 0, 1: 0 };
    this.timeMs = { 0: CHESS_INITIAL_TIME_MS, 1: CHESS_INITIAL_TIME_MS };
    this.clockUpdatedAt = null;
    this.isPaused = false;
    this.pauseReason = undefined;
    this.moveHistory = [];
    this.capturedBySeat = { 0: [], 1: [] };
    this.lastMove = null;
    this.result = null;
    for (const s of CHESS_SEATS) {
      this.seats[s].score = 0;
    }
  }

  public destroy(): void {
    this.clearTimers();
  }
}
