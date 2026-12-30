import {
  BaseGameEngine,
  CpuDifficulty,
  createDominoDeck,
  DOMINO_GAME_ID,
  DOMINO_HAND_SIZE,
  DOMINO_TURN_TIME_MS,
  DominoAction,
  DominoClientState,
  DominoEnd,
  DominoFinishReason,
  DominoLegalMove,
  DominoMoveRecord,
  DominoPassEvent,
  DominoPip,
  DominoPlacedTile,
  DominoRoundSummary,
  DominoSeatView,
  DominoStandingEntry,
  DominoTile,
  EngineCallbacks,
  findDominoOpeningSeat,
  GameActionResult,
  getHandPipTotal,
  getLegalDominoMoves,
  isDominoDouble,
  orientDominoForEnd,
  SeatIndex,
  SeatInfo,
  sortDominoHand,
} from '@3dgames/shared';
import { getDominoBotStrategy } from './ai';

interface InternalDominoSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isActive: boolean;
  hand: DominoTile[];
  score: number;
  wins: number;
  lastActionText: string | null;
  passedNumbers: Set<DominoPip>;
}

export interface DominoEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi deterministik */
  instantMode?: boolean;
  /** RNG opsional untuk pengocokan dek & AI deterministik */
  rng?: () => number;
  /** Dek terurut opsional (28 batu) untuk skenario pengujian deterministik */
  scriptedDeck?: DominoTile[];
}

const BOT_PLAY_DELAY_MS = 780;
const BOT_DRAW_DELAY_MS = 640;
const HUMAN_AUTO_DRAW_DELAY_MS = 3600;
const AUTO_PASS_DELAY_MS = 960;

export class DominoEngine implements BaseGameEngine<DominoAction, DominoClientState> {
  readonly gameId = DOMINO_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private scriptedDeck: DominoTile[] | null;

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private seats: InternalDominoSeat[];
  private activeSeats: SeatIndex[] = [];

  private chain: DominoPlacedTile[] = [];
  private anchorIndex = 0;
  private boneyard: DominoTile[] = [];
  private currentTurn: SeatIndex = 0;
  private openerSeat: SeatIndex = 0;
  private lastRoundWinner: SeatIndex | null = null;
  private recommendedOpeningTileId: string | null = null;
  private consecutivePasses = 0;

  private moveSeq = 0;
  private passSeq = 0;
  private lastMove: DominoMoveRecord | null = null;
  private lastPassEvent: DominoPassEvent | null = null;
  private lastEventText: string | null = null;
  private roundSummary: DominoRoundSummary | null = null;

  private turnTimer: NodeJS.Timeout | null = null;
  private botTimer: NodeJS.Timeout | null = null;
  private autoAdvanceTimer: NodeJS.Timeout | null = null;
  private turnDeadline: number | null = null;
  private isPaused = false;
  private pausedRemainingMs: number | null = null;
  private pauseReason?: string;
  private destroyed = false;

  constructor(
    tableId: string,
    callbacks: EngineCallbacks,
    options?: DominoEngineOptions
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
      passedNumbers: new Set<DominoPip>(),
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

  /** Helper uji: atur dek terurut 28 batu sebelum startGame / startNextRound */
  setScriptedDeck(deck: DominoTile[]): void {
    this.scriptedDeck = [...deck];
  }

  /** Helper uji: jalankan 1 langkah bot saat instantMode */
  stepBotIfNeeded(): boolean {
    if (this.phase !== 'playing' || this.isPaused) return false;
    const seat = this.seats[this.currentTurn];
    if (!seat || (!seat.isBot && !seat.botTakeover)) return false;
    this.executeBotTurn(this.currentTurn);
    return true;
  }

  private getLeftEnd(): DominoPip | null {
    return this.chain.length > 0 ? this.chain[0].leftValue : null;
  }

  private getRightEnd(): DominoPip | null {
    return this.chain.length > 0 ? this.chain[this.chain.length - 1].rightValue : null;
  }

  private shuffleDeck(): DominoTile[] {
    if (this.scriptedDeck && this.scriptedDeck.length === 28) {
      const deck = this.scriptedDeck.map((t) => ({ ...t }));
      this.scriptedDeck = null;
      return deck;
    }
    const deck = createDominoDeck();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    return deck;
  }

  private startRound(): void {
    this.clearTimers();
    this.roundNumber += 1;
    this.turnCount = 0;
    this.phase = 'playing';
    this.chain = [];
    this.anchorIndex = 0;
    this.boneyard = [];
    this.consecutivePasses = 0;
    this.lastMove = null;
    this.lastPassEvent = null;
    this.roundSummary = null;
    this.recommendedOpeningTileId = null;

    this.activeSeats = [];
    for (const seat of this.seats) {
      seat.isActive = seat.playerId !== null;
      seat.hand = [];
      seat.lastActionText = null;
      seat.passedNumbers.clear();
      if (seat.isActive) {
        this.activeSeats.push(seat.seatIndex);
      }
    }

    const deck = this.shuffleDeck();
    let cursor = 0;
    const handsMap = new Map<SeatIndex, DominoTile[]>();

    for (const seatIdx of this.activeSeats) {
      const dealt = sortDominoHand(deck.slice(cursor, cursor + DOMINO_HAND_SIZE));
      cursor += DOMINO_HAND_SIZE;
      this.seats[seatIdx].hand = dealt;
      handsMap.set(seatIdx, dealt);
    }
    this.boneyard = deck.slice(cursor);

    // Tentukan pembuka ronde:
    // - Ronde 1 (atau pemenang ronde sebelumnya tidak duduk): pemegang balak tertinggi (6-6, 5-5, dst.)
    // - Ronde 2+: pemenang ronde sebelumnya membuka bebas
    if (
      this.roundNumber === 1 ||
      this.lastRoundWinner === null ||
      !this.activeSeats.includes(this.lastRoundWinner)
    ) {
      const opening = findDominoOpeningSeat(handsMap, this.activeSeats);
      this.openerSeat = opening.seatIndex;
      this.recommendedOpeningTileId = opening.tile?.id ?? null;
      const openerName = this.getSeatName(this.openerSeat);
      const tileLabel = opening.tile ? `[${opening.tile.a}|${opening.tile.b}]` : '';
      this.lastEventText = `Ronde ${this.roundNumber} dimulai! ${openerName} jalan pertama ${
        tileLabel ? `(balak tertinggi ${tileLabel})` : ''
      }.`;
    } else {
      this.openerSeat = this.lastRoundWinner;
      this.recommendedOpeningTileId = null;
      const openerName = this.getSeatName(this.openerSeat);
      this.lastEventText = `Ronde ${this.roundNumber} dimulai! ${openerName} (pemenang ronde sebelumnya) jalan pertama.`;
    }

    this.currentTurn = this.openerSeat;

    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = DOMINO_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }

    this.callbacks.onSystemMessage(
      `${this.lastEventText}${
        this.boneyard.length > 0 ? ` Tumpukan ambil (Boneyard): ${this.boneyard.length} batu.` : ''
      }`
    );

    this.callbacks.onStateChange();
    this.beginTurn();
  }

  private getSeatName(seatIndex: SeatIndex): string {
    return this.seats[seatIndex]?.nickname || `Kursi ${seatIndex + 1}`;
  }

  private isBotControlled(seatIndex: SeatIndex): boolean {
    const seat = this.seats[seatIndex];
    if (!seat) return false;
    return seat.isBot || seat.botTakeover;
  }

  private getNextSeat(fromSeat: SeatIndex): SeatIndex {
    if (this.activeSeats.length === 0) return fromSeat;
    const idx = this.activeSeats.indexOf(fromSeat);
    if (idx === -1) return this.activeSeats[0];
    return this.activeSeats[(idx + 1) % this.activeSeats.length];
  }

  private beginTurn(): void {
    if (this.destroyed || this.phase !== 'playing') return;
    this.clearTimers();

    if (this.isPaused) {
      this.turnDeadline = null;
      if (this.pausedRemainingMs === null) {
        this.pausedRemainingMs = DOMINO_TURN_TIME_MS;
      }
      this.callbacks.onStateChange();
      return;
    }

    const seat = this.seats[this.currentTurn];
    const leftEnd = this.getLeftEnd();
    const rightEnd = this.getRightEnd();
    const legalMoves = getLegalDominoMoves(seat.hand, leftEnd, rightEnd);

    if (legalMoves.length === 0) {
      // Catat angka ujung yang gagal dijawab oleh pemain ini
      if (leftEnd !== null) seat.passedNumbers.add(leftEnd);
      if (rightEnd !== null) seat.passedNumbers.add(rightEnd);

      if (this.boneyard.length > 0) {
        // 2-3 pemain: harus ambil dari boneyard sampai dapat batu cocok atau boneyard habis
        if (this.instantMode) {
          if (this.isBotControlled(this.currentTurn)) {
            this.performDraw(this.currentTurn, true);
          }
          return;
        }

        if (this.isBotControlled(this.currentTurn)) {
          this.turnDeadline = Date.now() + BOT_DRAW_DELAY_MS + 1000;
          this.botTimer = setTimeout(() => {
            this.botTimer = null;
            if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
            this.performDraw(this.currentTurn, true);
          }, BOT_DRAW_DELAY_MS);
        } else {
          // Pemain manusia: boleh klik langsung "Ambil Boneyard", atau otomatis ambil setelah 3.6 detik
          this.turnDeadline = Date.now() + HUMAN_AUTO_DRAW_DELAY_MS;
          this.autoAdvanceTimer = setTimeout(() => {
            this.autoAdvanceTimer = null;
            if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
            this.performDraw(this.currentTurn, true);
          }, HUMAN_AUTO_DRAW_DELAY_MS);
        }
        this.callbacks.onStateChange();
        return;
      }

      // Boneyard kosong & tidak punya batu cocok -> Otomatis Lewat (Pass)
      if (this.instantMode) {
        this.performAutoPass(this.currentTurn);
        return;
      }

      this.turnDeadline = Date.now() + AUTO_PASS_DELAY_MS;
      this.autoAdvanceTimer = setTimeout(() => {
        this.autoAdvanceTimer = null;
        if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
        this.performAutoPass(this.currentTurn);
      }, AUTO_PASS_DELAY_MS);
      this.callbacks.onStateChange();
      return;
    }

    // Ada langkah valid! Mulai timer giliran normal
    const duration = this.pausedRemainingMs ?? DOMINO_TURN_TIME_MS;
    this.pausedRemainingMs = null;

    if (this.instantMode) {
      this.turnDeadline = null;
      return;
    }

    this.turnDeadline = Date.now() + duration;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
      this.handleTurnTimeout(this.currentTurn);
    }, duration);

    if (this.isBotControlled(this.currentTurn)) {
      this.botTimer = setTimeout(() => {
        this.botTimer = null;
        if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
        this.executeBotTurn(this.currentTurn);
      }, BOT_PLAY_DELAY_MS);
    }

    this.callbacks.onStateChange();
  }

  private handleTurnTimeout(seatIndex: SeatIndex): void {
    if (this.phase !== 'playing' || this.currentTurn !== seatIndex) return;
    const seat = this.seats[seatIndex];
    const legalMoves = getLegalDominoMoves(seat.hand, this.getLeftEnd(), this.getRightEnd());

    if (legalMoves.length > 0) {
      const strategy = getDominoBotStrategy(seat.botDifficulty ?? 'medium');
      const picked = strategy.chooseMove(this.buildAiContext(seatIndex, legalMoves)) ?? legalMoves[0];
      this.applyPlay(seatIndex, picked.tileId, picked.end, true);
    } else if (this.boneyard.length > 0) {
      this.performDraw(seatIndex, true);
    } else {
      this.performAutoPass(seatIndex);
    }
  }

  private executeBotTurn(seatIndex: SeatIndex): void {
    if (this.phase !== 'playing' || this.currentTurn !== seatIndex) return;
    const seat = this.seats[seatIndex];
    const legalMoves = getLegalDominoMoves(seat.hand, this.getLeftEnd(), this.getRightEnd());

    if (legalMoves.length === 0) {
      if (this.boneyard.length > 0) {
        this.performDraw(seatIndex, true);
      } else {
        this.performAutoPass(seatIndex);
      }
      return;
    }

    const difficulty: CpuDifficulty = seat.botDifficulty ?? 'medium';
    const strategy = getDominoBotStrategy(difficulty);
    const chosen = strategy.chooseMove(this.buildAiContext(seatIndex, legalMoves)) ?? legalMoves[0];
    this.applyPlay(seatIndex, chosen.tileId, chosen.end, false);
  }

  private buildAiContext(seatIndex: SeatIndex, legalMoves: DominoLegalMove[]) {
    const opponentTileCounts: Record<SeatIndex, number> = {
      0: this.seats[0].hand.length,
      1: this.seats[1].hand.length,
      2: this.seats[2].hand.length,
      3: this.seats[3].hand.length,
    };
    const opponentPassedNumbers: Record<SeatIndex, readonly DominoPip[]> = {
      0: Array.from(this.seats[0].passedNumbers),
      1: Array.from(this.seats[1].passedNumbers),
      2: Array.from(this.seats[2].passedNumbers),
      3: Array.from(this.seats[3].passedNumbers),
    };

    return {
      seatIndex,
      hand: this.seats[seatIndex].hand,
      legalMoves,
      chain: this.chain,
      leftEnd: this.getLeftEnd(),
      rightEnd: this.getRightEnd(),
      boneyardCount: this.boneyard.length,
      activeSeats: this.activeSeats,
      opponentTileCounts,
      opponentPassedNumbers,
      recommendedOpeningTileId: this.chain.length === 0 ? this.recommendedOpeningTileId : null,
      rng: this.rng,
    };
  }

  handleAction(seatIndex: SeatIndex, rawAction: DominoAction): GameActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan belum dimulai atau sudah selesai.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda.' };
    }
    if (seatIndex !== this.currentTurn) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }
    if (!rawAction || typeof rawAction !== 'object' || !('type' in rawAction)) {
      return { ok: false, error: 'Aksi tidak valid.' };
    }

    const seat = this.seats[seatIndex];
    const leftEnd = this.getLeftEnd();
    const rightEnd = this.getRightEnd();

    if (rawAction.type === 'play') {
      const tileId = rawAction.tileId;
      const end: DominoEnd = rawAction.end === 'right' ? 'right' : 'left';
      const tile = seat.hand.find((t) => t.id === tileId);
      if (!tile) {
        return { ok: false, error: 'Batu domino tidak ada di tangan Anda.' };
      }

      const oriented = orientDominoForEnd(tile, end, leftEnd, rightEnd);
      if (!oriented) {
        return {
          ok: false,
          error: `Batu [${tile.a}|${tile.b}] tidak cocok dengan ujung ${
            end === 'left' ? leftEnd : rightEnd
          }.`,
        };
      }

      this.applyPlay(seatIndex, tileId, end, false);
      return { ok: true };
    }

    if (rawAction.type === 'draw') {
      const legalMoves = getLegalDominoMoves(seat.hand, leftEnd, rightEnd);
      if (legalMoves.length > 0) {
        return { ok: false, error: 'Anda masih memiliki batu yang bisa dimainkan.' };
      }
      if (this.boneyard.length === 0) {
        return { ok: false, error: 'Tumpukan Boneyard sudah habis.' };
      }
      this.performDraw(seatIndex, false);
      return { ok: true };
    }

    if (rawAction.type === 'pass') {
      const legalMoves = getLegalDominoMoves(seat.hand, leftEnd, rightEnd);
      if (legalMoves.length > 0) {
        return { ok: false, error: 'Tidak bisa Lewat karena Anda masih memiliki langkah valid.' };
      }
      if (this.boneyard.length > 0) {
        return {
          ok: false,
          error: 'Masih ada batu di Boneyard — ambil batu terlebih dahulu.',
        };
      }
      this.performAutoPass(seatIndex);
      return { ok: true };
    }

    return { ok: false, error: 'Jenis aksi tidak dikenal.' };
  }

  private applyPlay(
    seatIndex: SeatIndex,
    tileId: string,
    end: DominoEnd,
    autoPlayed: boolean
  ): void {
    this.clearTimers();
    const seat = this.seats[seatIndex];
    const tileIdx = seat.hand.findIndex((t) => t.id === tileId);
    if (tileIdx === -1) return;

    const leftEnd = this.getLeftEnd();
    const rightEnd = this.getRightEnd();
    const tile = seat.hand[tileIdx];
    const oriented = orientDominoForEnd(tile, end, leftEnd, rightEnd);
    if (!oriented) return;

    seat.hand.splice(tileIdx, 1);
    this.moveSeq += 1;
    this.turnCount += 1;
    this.consecutivePasses = 0;

    const isFirstTile = this.chain.length === 0;
    const placed: DominoPlacedTile = {
      tile,
      leftValue: oriented.leftValue,
      rightValue: oriented.rightValue,
      placedBy: seatIndex,
      end: isFirstTile ? 'center' : end,
      seq: this.moveSeq,
      isDouble: isDominoDouble(tile),
    };

    if (isFirstTile) {
      this.chain.push(placed);
      this.anchorIndex = 0;
      this.recommendedOpeningTileId = null;
    } else if (end === 'left') {
      this.chain.unshift(placed);
      this.anchorIndex += 1;
    } else {
      this.chain.push(placed);
    }

    const name = this.getSeatName(seatIndex);
    const endLabel = isFirstTile
      ? 'tengah meja'
      : end === 'left'
      ? 'ujung kiri'
      : 'ujung kanan';
    const desc = `${name} meletakkan [${tile.a}|${tile.b}] di ${endLabel}${
      autoPlayed ? ' (otomatis)' : ''
    }.`;

    seat.lastActionText = `Pasang [${tile.a}|${tile.b}]`;
    this.lastMove = {
      seq: this.moveSeq,
      seatIndex,
      type: 'play',
      tile,
      end: isFirstTile ? 'center' : end,
      autoPlayed,
      description: desc,
    };
    this.lastEventText = desc;

    // Cek kemenangan normal (batu di tangan habis!)
    if (seat.hand.length === 0) {
      this.finishRound('domino', seatIndex);
      return;
    }

    // Lanjut giliran ke pemain aktif berikutnya
    this.currentTurn = this.getNextSeat(seatIndex);
    this.callbacks.onStateChange();
    this.beginTurn();
  }

  private performDraw(seatIndex: SeatIndex, autoPlayed: boolean): void {
    this.clearTimers();
    if (this.boneyard.length === 0) {
      this.performAutoPass(seatIndex);
      return;
    }

    const seat = this.seats[seatIndex];
    const drawn = this.boneyard.pop()!;
    seat.hand = sortDominoHand([...seat.hand, drawn]);

    this.moveSeq += 1;
    const name = this.getSeatName(seatIndex);
    const desc = `${name} mengambil 1 batu dari Boneyard (sisa ${this.boneyard.length}).`;

    seat.lastActionText = `Ambil Boneyard (${this.boneyard.length})`;
    this.lastMove = {
      seq: this.moveSeq,
      seatIndex,
      type: 'draw',
      drawCount: 1,
      autoPlayed,
      description: desc,
    };
    this.lastEventText = desc;

    this.callbacks.onStateChange();
    this.beginTurn();
  }

  private performAutoPass(seatIndex: SeatIndex): void {
    this.clearTimers();
    const seat = this.seats[seatIndex];
    const leftEnd = this.getLeftEnd();
    const rightEnd = this.getRightEnd();
    if (leftEnd !== null) seat.passedNumbers.add(leftEnd);
    if (rightEnd !== null) seat.passedNumbers.add(rightEnd);

    this.moveSeq += 1;
    this.passSeq += 1;
    this.consecutivePasses += 1;

    const name = this.getSeatName(seatIndex);
    const endsText =
      leftEnd !== null && rightEnd !== null ? `ujung ${leftEnd} / ${rightEnd}` : 'meja';
    const reason = `${name} tidak memiliki batu cocok (${endsText}) — Lewat (Pass)!`;

    seat.lastActionText = 'Lewat (Pass)';
    this.lastPassEvent = {
      seq: this.passSeq,
      seatIndex,
      nickname: name,
      reason,
    };
    this.lastMove = {
      seq: this.moveSeq,
      seatIndex,
      type: 'pass',
      autoPlayed: true,
      description: reason,
    };
    this.lastEventText = reason;

    // Cek Deadlock / Gaple: seluruh pemain aktif berturut-turut tidak bisa jalan & boneyard kosong
    if (this.boneyard.length === 0 && this.consecutivePasses >= this.activeSeats.length) {
      this.finishRound('deadlock');
      return;
    }

    this.currentTurn = this.getNextSeat(seatIndex);
    this.callbacks.onStateChange();
    this.beginTurn();
  }

  private finishRound(reason: DominoFinishReason, dominoWinnerSeat?: SeatIndex): void {
    this.clearTimers();
    this.phase = 'round_end';
    this.turnDeadline = null;
    this.pausedRemainingMs = null;

    let winnerSeat: SeatIndex;
    let isTie = false;
    let tiedSeats: SeatIndex[] | undefined;

    if (reason === 'domino' && dominoWinnerSeat !== undefined) {
      winnerSeat = dominoWinnerSeat;
    } else {
      // Deadlock / Gaple: pemenang adalah pemain dengan jumlah total pip paling kecil
      // Tie-breaker: jumlah batu di tangan paling sedikit
      const candidates = this.activeSeats.map((s) => ({
        seatIndex: s,
        pipTotal: getHandPipTotal(this.seats[s].hand),
        tileCount: this.seats[s].hand.length,
      }));

      candidates.sort((a, b) => {
        if (a.pipTotal !== b.pipTotal) return a.pipTotal - b.pipTotal;
        if (a.tileCount !== b.tileCount) return a.tileCount - b.tileCount;
        return a.seatIndex - b.seatIndex;
      });

      const best = candidates[0];
      const exactTies = candidates.filter(
        (c) => c.pipTotal === best.pipTotal && c.tileCount === best.tileCount
      );
      winnerSeat = best.seatIndex;
      if (exactTies.length > 1) {
        isTie = true;
        tiedSeats = exactTies.map((c) => c.seatIndex);
      }
    }

    // Hitung poin yang diraih pemenang = total pip seluruh lawan yang tersisa
    let pointsEarned = 0;
    for (const seatIdx of this.activeSeats) {
      if (seatIdx === winnerSeat) continue;
      pointsEarned += getHandPipTotal(this.seats[seatIdx].hand);
    }

    const winnerObj = this.seats[winnerSeat];
    winnerObj.score += pointsEarned;
    winnerObj.wins += 1;
    this.lastRoundWinner = winnerSeat;

    const winnerName = this.getSeatName(winnerSeat);
    const standings: DominoStandingEntry[] = this.activeSeats
      .map((s) => {
        const seat = this.seats[s];
        return {
          seatIndex: s,
          nickname: this.getSeatName(s),
          hand: [...seat.hand],
          pipTotal: getHandPipTotal(seat.hand),
          tileCount: seat.hand.length,
          totalScore: seat.score,
          wins: seat.wins,
          isWinner: isTie ? Boolean(tiedSeats?.includes(s)) : s === winnerSeat,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        if (a.pipTotal !== b.pipTotal) return a.pipTotal - b.pipTotal;
        return a.tileCount - b.tileCount;
      });

    const winnerPips = getHandPipTotal(winnerObj.hand);
    const message =
      reason === 'domino'
        ? `🎉 ${winnerName} HABIS BATU (DOMINO)! Meraih +${pointsEarned} poin dari sisa pip lawan.`
        : isTie && tiedSeats
        ? `🔒 GAPLE / DEADLOCK! Seri pip terkecil (${winnerPips} pip) antara ${tiedSeats
            .map((s) => this.getSeatName(s))
            .join(' & ')}.`
        : `🔒 GAPLE / DEADLOCK! ${winnerName} menang dengan total pip terkecil (${winnerPips} pip, ${winnerObj.hand.length} batu) · +${pointsEarned} poin.`;

    this.roundSummary = {
      reason,
      winnerSeat,
      winnerName,
      isTie,
      tiedSeats,
      pointsEarned,
      standings,
      message,
    };
    this.lastEventText = message;

    this.callbacks.onSystemMessage(message);
    this.callbacks.onResortAnnouncement?.({
      gameId: DOMINO_GAME_ID,
      winnerName,
      isBot: winnerObj.isBot,
      detail:
        reason === 'domino'
          ? `Domino Gaple (Habis Batu · +${pointsEarned} pts)`
          : `Domino Gaple (Deadlock ${winnerPips} pip)`,
      accentColor: '#F59E0B',
    });

    this.callbacks.onStateChange();
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing') return;
    if (seatIndex === this.currentTurn && isBotControlled && !this.isPaused && !this.instantMode) {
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
      if (this.turnDeadline !== null) {
        this.pausedRemainingMs = Math.max(1500, this.turnDeadline - Date.now());
      } else if (this.phase === 'playing') {
        this.pausedRemainingMs = DOMINO_TURN_TIME_MS;
      }
      this.turnDeadline = null;
      this.clearTimers();
      this.callbacks.onStateChange();
    } else if (this.phase === 'playing') {
      this.beginTurn();
    } else {
      this.pausedRemainingMs = null;
      this.callbacks.onStateChange();
    }
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): DominoClientState {
    const leftEnd = this.getLeftEnd();
    const rightEnd = this.getRightEnd();
    const revealAllHands = this.phase === 'round_end';

    const seatsRecord = {} as Record<SeatIndex, DominoSeatView>;
    for (const s of this.seats) {
      const canSeeHand = revealAllHands || viewerSeat === s.seatIndex;
      seatsRecord[s.seatIndex] = {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        nickname: s.nickname,
        isBot: s.isBot,
        botDifficulty: s.botDifficulty,
        botTakeover: s.botTakeover,
        connected: s.connected,
        isActive: s.isActive,
        tileCount: s.hand.length,
        hand: canSeeHand ? [...s.hand] : [],
        pipTotal: canSeeHand ? getHandPipTotal(s.hand) : null,
        score: s.score,
        wins: s.wins,
        lastActionText: s.lastActionText,
        passedNumbers: Array.from(s.passedNumbers),
      };
    }

    const isViewerTurn =
      viewerSeat !== null &&
      this.phase === 'playing' &&
      this.currentTurn === viewerSeat &&
      this.seats[viewerSeat].isActive;

    const legalMoves = isViewerTurn
      ? getLegalDominoMoves(this.seats[viewerSeat].hand, leftEnd, rightEnd)
      : [];

    const canDrawFromBoneyard = Boolean(
      isViewerTurn && legalMoves.length === 0 && this.boneyard.length > 0 && !this.isPaused
    );

    return {
      gameId: 'domino',
      tableId: this.tableId,
      phase: this.phase,
      roundNumber: this.roundNumber,
      turnCount: this.turnCount,
      activeSeats: [...this.activeSeats],
      chain: [...this.chain],
      anchorIndex: this.anchorIndex,
      leftEnd,
      rightEnd,
      boneyardCount: this.boneyard.length,
      currentTurn: this.currentTurn,
      openerSeat: this.openerSeat,
      recommendedOpeningTileId:
        this.chain.length === 0 && viewerSeat === this.openerSeat
          ? this.recommendedOpeningTileId
          : null,
      legalMoves,
      canDrawFromBoneyard,
      seats: seatsRecord,
      viewerSeat,
      lastMove: this.lastMove,
      lastPassEvent: this.lastPassEvent,
      lastEventText: this.lastEventText,
      roundSummary: this.roundSummary,
      turnDeadline: this.turnDeadline,
      turnDurationMs: DOMINO_TURN_TIME_MS,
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
    this.activeSeats = [];
    this.chain = [];
    this.anchorIndex = 0;
    this.boneyard = [];
    this.currentTurn = 0;
    this.openerSeat = 0;
    this.lastRoundWinner = null;
    this.recommendedOpeningTileId = null;
    this.consecutivePasses = 0;
    this.lastMove = null;
    this.lastPassEvent = null;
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
      s.passedNumbers.clear();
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
    if (this.autoAdvanceTimer) {
      clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
  }
}
