import {
  BaseGameEngine,
  ClaimOption,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  MAHJONG_GAME_ID,
  MahjongAction,
  MahjongClientState,
  MahjongSeatView,
  Meld,
  RoundResult,
  SEAT_WINDS,
  SeatIndex,
  SeatInfo,
  Tile,
  TileCode,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import { config, getNaturalBotDelayMs } from '../../config';
import {
  calculateRoundScore,
  canFormWinningHand,
  getAvailableClaims,
  getConcealedKongCodes,
} from './handEvaluator';
import { getMahjongBotStrategy, MahjongBotDecisionContext } from './ai';
import { createFullDeck, shuffleTiles, sortTiles } from './tileUtils';

const ALL_SEATS: SeatIndex[] = [0, 1, 2, 3];

interface PendingClaimResponse {
  claimType: 'hu' | 'kong' | 'pong' | 'chow' | 'pass';
  chowTileIds?: [string, string];
}

export class MahjongEngine implements BaseGameEngine<MahjongAction, MahjongClientState> {
  readonly gameId = MAHJONG_GAME_ID;

  private callbacks: EngineCallbacks;
  private seats: SeatInfo[] = [];
  private scores: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private subPhase: 'idle' | 'discard' | 'claim' = 'idle';
  private roundNumber = 0;
  private dealerSeat: SeatIndex = 0;
  private currentTurn: SeatIndex = 0;

  private wall: Tile[] = [];
  private hands: Record<SeatIndex, Tile[]> = { 0: [], 1: [], 2: [], 3: [] };
  private melds: Record<SeatIndex, Meld[]> = { 0: [], 1: [], 2: [], 3: [] };
  private discards: Record<SeatIndex, Tile[]> = { 0: [], 1: [], 2: [], 3: [] };
  private lastDrawnTileId: Record<SeatIndex, string | null> = { 0: null, 1: null, 2: null, 3: null };
  private lastDiscard: { tile: Tile; fromSeat: SeatIndex } | null = null;

  private pendingClaims = new Map<SeatIndex, ClaimOption[]>();
  private claimResponses = new Map<SeatIndex, PendingClaimResponse>();
  private roundResult: RoundResult | null = null;

  private turnDeadline: number | null = null;
  private turnTimer: NodeJS.Timeout | null = null;
  private claimTimer: NodeJS.Timeout | null = null;
  private botTimers = new Map<SeatIndex, NodeJS.Timeout>();

  private isPaused = false;
  private pauseReason: string | null = null;
  private pausedRemainingMs: number | null = null;

  constructor(_tableId: string, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  getPhase(): 'waiting' | 'playing' | 'round_end' {
    return this.phase;
  }

  getScores(): Record<SeatIndex, number> {
    return { ...this.scores };
  }

  syncSeats(seats: SeatInfo[]): void {
    this.seats = seats;
  }

  canStart(): boolean {
    return this.seats.length === 4 && this.seats.every((s) => s.playerId !== null);
  }

  private isSeatBotControlled(seatIndex: SeatIndex): boolean {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.playerId) return false;
    return seat.isBot || seat.botTakeover || !seat.connected;
  }

  private getSeatBotDifficulty(seatIndex: SeatIndex): CpuDifficulty {
    return this.seats[seatIndex]?.botDifficulty ?? 'medium';
  }

  private buildBotContext(
    seatIndex: SeatIndex,
    phase: 'discard' | 'claim'
  ): MahjongBotDecisionContext {
    return {
      phase,
      seatIndex,
      hand: [...this.hands[seatIndex]],
      melds: [...this.melds[seatIndex]],
      allDiscards: {
        0: [...this.discards[0]],
        1: [...this.discards[1]],
        2: [...this.discards[2]],
        3: [...this.discards[3]],
      },
      allMelds: {
        0: [...this.melds[0]],
        1: [...this.melds[1]],
        2: [...this.melds[2]],
        3: [...this.melds[3]],
      },
      wallRemaining: this.wall.length,
      lastDiscard: this.lastDiscard ? { ...this.lastDiscard } : null,
      canSelfHu:
        phase === 'discard' &&
        canFormWinningHand(this.hands[seatIndex], this.melds[seatIndex].length),
      concealedKongCodes:
        phase === 'discard'
          ? getConcealedKongCodes(this.hands[seatIndex], this.wall.length)
          : [],
      availableClaims:
        phase === 'claim' ? this.pendingClaims.get(seatIndex) ?? null : null,
    };
  }

  setTimerPaused(paused: boolean, reason?: string): void {
    if (this.isPaused === paused) {
      if (paused && reason) {
        this.pauseReason = reason;
      }
      return;
    }

    if (paused) {
      this.isPaused = true;
      this.pauseReason = reason ?? 'Panduan Bermain terbuka';
      if (this.phase === 'playing') {
        const fallbackMs =
          this.subPhase === 'claim' ? config.claimTimeoutMs : config.turnTimeoutMs;
        this.pausedRemainingMs = this.turnDeadline
          ? Math.max(1500, this.turnDeadline - Date.now())
          : fallbackMs;
        this.turnDeadline = null;
        this.clearAllTimers();
      }
      this.callbacks.onStateChange();
      return;
    }

    // Resume timer & pending bot actions
    this.isPaused = false;
    this.pauseReason = null;
    const resumeMs = this.pausedRemainingMs;
    this.pausedRemainingMs = null;

    if (this.phase === 'playing') {
      if (this.subPhase === 'discard') {
        this.armDiscardTimer(this.currentTurn, resumeMs ?? config.turnTimeoutMs);
      } else if (this.subPhase === 'claim') {
        this.armClaimTimer(resumeMs ?? config.claimTimeoutMs);
      }
    }
    this.callbacks.onStateChange();
  }

  private getSeatLabel(seatIndex: SeatIndex): string {
    const seat = this.seats[seatIndex];
    const windLabel = WIND_LABELS_ID[SEAT_WINDS[seatIndex]];
    return seat?.nickname ? `${seat.nickname} (${windLabel})` : windLabel;
  }

  private clearAllTimers(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.claimTimer) {
      clearTimeout(this.claimTimer);
      this.claimTimer = null;
    }
    for (const timer of this.botTimers.values()) {
      clearTimeout(timer);
    }
    this.botTimers.clear();
  }

  private clearBotTimer(seatIndex: SeatIndex): void {
    const timer = this.botTimers.get(seatIndex);
    if (timer) {
      clearTimeout(timer);
      this.botTimers.delete(seatIndex);
    }
  }

  startGame(): void {
    this.scores = { 0: 0, 1: 0, 2: 0, 3: 0 };
    this.roundNumber = 0;
    this.dealerSeat = 0;
    this.beginRound();
  }

  startNextRound(): void {
    if (this.phase !== 'round_end') return;
    if (this.roundResult?.winnerSeat !== null && this.roundResult?.winnerSeat !== this.dealerSeat) {
      this.dealerSeat = ((this.dealerSeat + 1) % 4) as SeatIndex;
    } else if (this.roundResult?.reason === 'wall_draw') {
      this.dealerSeat = ((this.dealerSeat + 1) % 4) as SeatIndex;
    }
    this.beginRound();
  }

  private beginRound(): void {
    this.clearAllTimers();
    this.roundNumber += 1;
    this.phase = 'playing';
    this.subPhase = 'discard';
    this.currentTurn = this.dealerSeat;
    this.roundResult = null;
    this.lastDiscard = null;
    this.pendingClaims.clear();
    this.claimResponses.clear();

    this.wall = shuffleTiles(createFullDeck());
    this.hands = { 0: [], 1: [], 2: [], 3: [] };
    this.melds = { 0: [], 1: [], 2: [], 3: [] };
    this.discards = { 0: [], 1: [], 2: [], 3: [] };
    this.lastDrawnTileId = { 0: null, 1: null, 2: null, 3: null };

    // Bagikan 13 ubin ke tiap pemain
    for (const s of ALL_SEATS) {
      this.hands[s] = sortTiles(this.wall.splice(0, 13));
    }

    // Dealer mengambil ubin ke-14
    const dealerDraw = this.wall.pop()!;
    this.hands[this.dealerSeat].push(dealerDraw);
    this.lastDrawnTileId[this.dealerSeat] = dealerDraw.id;

    this.callbacks.onSystemMessage(
      `Ronde ${this.roundNumber} dimulai! Bandar: ${this.getSeatLabel(this.dealerSeat)}.`
    );

    this.startDiscardPhase(this.dealerSeat);
    this.callbacks.onStateChange();
  }

  private startDiscardPhase(seatIndex: SeatIndex): void {
    this.clearAllTimers();
    this.subPhase = 'discard';
    this.currentTurn = seatIndex;
    this.pendingClaims.clear();
    this.claimResponses.clear();

    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = config.turnTimeoutMs;
      return;
    }

    this.armDiscardTimer(seatIndex, config.turnTimeoutMs);
  }

  private armDiscardTimer(seatIndex: SeatIndex, durationMs: number): void {
    this.clearAllTimers();
    this.turnDeadline = Date.now() + durationMs;

    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (
        !this.isPaused &&
        this.phase === 'playing' &&
        this.subPhase === 'discard' &&
        this.currentTurn === seatIndex
      ) {
        // Auto-discard ubin terakhir yang diambil atau ubin paling kanan
        const hand = this.hands[seatIndex];
        if (hand.length === 0) return;
        const preferred =
          (this.lastDrawnTileId[seatIndex] &&
            hand.find((t) => t.id === this.lastDrawnTileId[seatIndex])) ||
          hand[hand.length - 1];
        this.callbacks.onSystemMessage(
          `Waktu habis — sistem otomatis membuang ubin untuk ${this.getSeatLabel(seatIndex)}.`
        );
        this.executeDiscard(seatIndex, preferred.id);
      }
    }, durationMs);

    if (this.isSeatBotControlled(seatIndex)) {
      this.scheduleBotDiscard(seatIndex);
    }
  }

  private scheduleBotDiscard(seatIndex: SeatIndex): void {
    this.clearBotTimer(seatIndex);
    if (this.isPaused) return;

    const delay = getNaturalBotDelayMs();
    const timer = setTimeout(() => {
      this.botTimers.delete(seatIndex);
      if (
        this.isPaused ||
        this.phase !== 'playing' ||
        this.subPhase !== 'discard' ||
        this.currentTurn !== seatIndex
      ) {
        return;
      }
      if (!this.isSeatBotControlled(seatIndex)) return;

      const difficulty = this.getSeatBotDifficulty(seatIndex);
      const strategy = getMahjongBotStrategy(difficulty);
      const action = strategy.decideAction(this.buildBotContext(seatIndex, 'discard'));

      if (action.type === 'self_hu') {
        const res = this.executeSelfHu(seatIndex);
        if (res.ok) return;
      } else if (action.type === 'concealed_kong') {
        const res = this.executeConcealedKong(seatIndex, action.tileCode);
        if (res.ok) return;
      } else if (action.type === 'discard') {
        const res = this.executeDiscard(seatIndex, action.tileId);
        if (res.ok) return;
      }

      // Fallback aman jika aksi bot tidak valid
      const fallbackTile = this.hands[seatIndex][this.hands[seatIndex].length - 1];
      if (fallbackTile) {
        this.executeDiscard(seatIndex, fallbackTile.id);
      }
    }, delay);
    this.botTimers.set(seatIndex, timer);
  }

  private scheduleBotClaim(seatIndex: SeatIndex): void {
    this.clearBotTimer(seatIndex);
    if (this.isPaused) return;
    const options = this.pendingClaims.get(seatIndex);
    if (!options || this.claimResponses.has(seatIndex)) return;

    const delay = getNaturalBotDelayMs();
    const timer = setTimeout(() => {
      this.botTimers.delete(seatIndex);
      if (this.isPaused || this.phase !== 'playing' || this.subPhase !== 'claim') return;
      if (!this.isSeatBotControlled(seatIndex)) return;
      if (this.claimResponses.has(seatIndex)) return;

      const currentOptions = this.pendingClaims.get(seatIndex);
      if (!currentOptions) return;

      const difficulty = this.getSeatBotDifficulty(seatIndex);
      const strategy = getMahjongBotStrategy(difficulty);
      const action = strategy.decideAction(this.buildBotContext(seatIndex, 'claim'));

      if (action.type === 'claim') {
        this.recordClaimResponse(seatIndex, {
          claimType: action.claimType,
          chowTileIds: action.chowTileIds,
        });
      } else {
        this.recordClaimResponse(seatIndex, { claimType: 'pass' });
      }
    }, delay);
    this.botTimers.set(seatIndex, timer);
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (!isBotControlled) {
      this.clearBotTimer(seatIndex);
      return;
    }
    if (this.phase !== 'playing') return;

    if (this.subPhase === 'discard' && this.currentTurn === seatIndex) {
      this.scheduleBotDiscard(seatIndex);
    } else if (
      this.subPhase === 'claim' &&
      this.pendingClaims.has(seatIndex) &&
      !this.claimResponses.has(seatIndex)
    ) {
      this.scheduleBotClaim(seatIndex);
    }
  }

  handleAction(seatIndex: SeatIndex, action: MahjongAction): GameActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan belum dimulai atau ronde sudah berakhir.' };
    }

    if (!action || typeof action !== 'object' || !('type' in action)) {
      return { ok: false, error: 'Format aksi tidak valid.' };
    }

    switch (action.type) {
      case 'discard':
        return this.executeDiscard(seatIndex, action.tileId);
      case 'self_hu':
        return this.executeSelfHu(seatIndex);
      case 'concealed_kong':
        return this.executeConcealedKong(seatIndex, action.tileCode);
      case 'claim':
        return this.recordClaimResponse(seatIndex, {
          claimType: action.claimType,
          chowTileIds: action.chowTileIds,
        });
      default:
        return { ok: false, error: 'Tipe aksi Mahjong tidak dikenali.' };
    }
  }

  private executeSelfHu(seatIndex: SeatIndex): GameActionResult {
    if (this.subPhase !== 'discard' || this.currentTurn !== seatIndex) {
      return { ok: false, error: 'Bukan giliran Anda untuk menyatakan Hu.' };
    }
    if (!canFormWinningHand(this.hands[seatIndex], this.melds[seatIndex].length)) {
      return { ok: false, error: 'Susunan ubin belum memenuhi syarat 4 set + 1 pasang.' };
    }

    const winningTile =
      this.hands[seatIndex].find((t) => t.id === this.lastDrawnTileId[seatIndex]) ||
      this.hands[seatIndex][this.hands[seatIndex].length - 1] ||
      null;

    this.finishRound('hu_self', seatIndex, null, winningTile);
    return { ok: true };
  }

  private executeConcealedKong(seatIndex: SeatIndex, tileCode: TileCode): GameActionResult {
    if (this.subPhase !== 'discard' || this.currentTurn !== seatIndex) {
      return { ok: false, error: 'Bukan giliran Anda.' };
    }
    const available = getConcealedKongCodes(this.hands[seatIndex], this.wall.length);
    if (!available.includes(tileCode)) {
      return { ok: false, error: 'Kong tertutup tidak valid untuk ubin tersebut.' };
    }

    const kongTiles: Tile[] = [];
    const remaining: Tile[] = [];
    for (const tile of this.hands[seatIndex]) {
      if (tile.code === tileCode && kongTiles.length < 4) {
        kongTiles.push(tile);
      } else {
        remaining.push(tile);
      }
    }

    this.melds[seatIndex].push({ type: 'concealed_kong', tiles: kongTiles });
    this.hands[seatIndex] = sortTiles(remaining);

    const replacement = this.wall.pop()!;
    this.hands[seatIndex].push(replacement);
    this.lastDrawnTileId[seatIndex] = replacement.id;

    this.callbacks.onSystemMessage(`${this.getSeatLabel(seatIndex)} membentuk KONG Tertutup!`);
    this.startDiscardPhase(seatIndex);
    this.callbacks.onStateChange();
    return { ok: true };
  }

  private executeDiscard(seatIndex: SeatIndex, tileId: string): GameActionResult {
    if (this.subPhase !== 'discard' || this.currentTurn !== seatIndex) {
      return { ok: false, error: 'Bukan giliran Anda untuk membuang ubin.' };
    }

    const hand = this.hands[seatIndex];
    const idx = hand.findIndex((t) => t.id === tileId);
    if (idx === -1) {
      return { ok: false, error: 'Ubin tidak ditemukan di tangan Anda.' };
    }

    const [discarded] = hand.splice(idx, 1);
    this.hands[seatIndex] = sortTiles(hand);
    this.lastDrawnTileId[seatIndex] = null;
    this.discards[seatIndex].push(discarded);
    this.lastDiscard = { tile: discarded, fromSeat: seatIndex };

    // Evaluasi klaim dari 3 pemain lain
    const nextSeat = ((seatIndex + 1) % 4) as SeatIndex;
    this.pendingClaims.clear();
    this.claimResponses.clear();

    for (const s of ALL_SEATS) {
      if (s === seatIndex) continue;
      const options = getAvailableClaims(
        this.hands[s],
        this.melds[s],
        discarded,
        s === nextSeat,
        this.wall.length
      );
      if (options.length > 0) {
        this.pendingClaims.set(s, options);
      }
    }

    if (this.pendingClaims.size > 0) {
      this.enterClaimPhase();
    } else {
      this.advanceToDraw(nextSeat);
    }

    this.callbacks.onStateChange();
    return { ok: true };
  }

  private enterClaimPhase(): void {
    this.clearAllTimers();
    this.subPhase = 'claim';

    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = config.claimTimeoutMs;
      return;
    }

    this.armClaimTimer(config.claimTimeoutMs);
  }

  private armClaimTimer(durationMs: number): void {
    this.clearAllTimers();
    this.turnDeadline = Date.now() + durationMs;

    this.claimTimer = setTimeout(() => {
      this.claimTimer = null;
      if (!this.isPaused && this.phase === 'playing' && this.subPhase === 'claim') {
        for (const s of this.pendingClaims.keys()) {
          if (!this.claimResponses.has(s)) {
            this.claimResponses.set(s, { claimType: 'pass' });
          }
        }
        this.resolveClaims();
      }
    }, durationMs);

    for (const s of this.pendingClaims.keys()) {
      if (this.isSeatBotControlled(s) && !this.claimResponses.has(s)) {
        this.scheduleBotClaim(s);
      }
    }
  }

  private recordClaimResponse(
    seatIndex: SeatIndex,
    response: PendingClaimResponse
  ): GameActionResult {
    if (this.subPhase !== 'claim') {
      return { ok: false, error: 'Tidak sedang dalam fase klaim.' };
    }
    const options = this.pendingClaims.get(seatIndex);
    if (!options) {
      return { ok: false, error: 'Anda tidak memiliki opsi klaim untuk ubin ini.' };
    }
    if (this.claimResponses.has(seatIndex)) {
      return { ok: false, error: 'Anda sudah merespons klaim.' };
    }

    if (response.claimType !== 'pass') {
      const matched = options.find((o) => o.type === response.claimType);
      if (!matched) {
        return { ok: false, error: `Klaim '${response.claimType}' tidak tersedia.` };
      }
      if (response.claimType === 'chow') {
        const combos = matched.chowCombos || [];
        if (combos.length === 0) {
          return { ok: false, error: 'Kombinasi Chow tidak valid.' };
        }
        const chosen = response.chowTileIds;
        if (chosen) {
          const valid = combos.some(
            ([a, b]) =>
              (a === chosen[0] && b === chosen[1]) || (a === chosen[1] && b === chosen[0])
          );
          if (!valid) {
            return { ok: false, error: 'Pasangan ubin Chow tidak valid.' };
          }
        } else {
          response = { claimType: 'chow', chowTileIds: combos[0] };
        }
      }
    }

    this.claimResponses.set(seatIndex, response);
    this.clearBotTimer(seatIndex);

    // Jika semua seat yang eligible sudah menjawab, segera selesaikan klaim
    const allAnswered = Array.from(this.pendingClaims.keys()).every((s) =>
      this.claimResponses.has(s)
    );
    if (allAnswered) {
      this.resolveClaims();
    } else {
      this.callbacks.onStateChange();
    }
    return { ok: true };
  }

  private resolveClaims(): void {
    this.clearAllTimers();
    if (!this.lastDiscard) return;

    const fromSeat = this.lastDiscard.fromSeat;
    const discardTile = this.lastDiscard.tile;

    const priority: Record<'hu' | 'kong' | 'pong' | 'chow' | 'pass', number> = {
      hu: 3,
      kong: 2,
      pong: 2,
      chow: 1,
      pass: 0,
    };

    const distanceFromDiscarder = (s: SeatIndex): number => (s - fromSeat + 4) % 4;

    let winnerSeat: SeatIndex | null = null;
    let winnerResp: PendingClaimResponse | null = null;
    let bestPrio = 0;

    for (const [seat, resp] of this.claimResponses.entries()) {
      const p = priority[resp.claimType];
      if (p === 0) continue;
      if (
        p > bestPrio ||
        (p === bestPrio &&
          winnerSeat !== null &&
          distanceFromDiscarder(seat) < distanceFromDiscarder(winnerSeat))
      ) {
        bestPrio = p;
        winnerSeat = seat;
        winnerResp = resp;
      }
    }

    if (winnerSeat === null || !winnerResp) {
      // Semua pass -> lanjutkan giliran berikutnya
      const nextSeat = ((fromSeat + 1) % 4) as SeatIndex;
      this.advanceToDraw(nextSeat);
      this.callbacks.onStateChange();
      return;
    }

    if (winnerResp.claimType === 'hu') {
      this.hands[winnerSeat].push(discardTile);
      this.discards[fromSeat].pop();
      this.lastDiscard = null;
      this.finishRound('hu_discard', winnerSeat, fromSeat, discardTile);
      return;
    }

    // Ambil ubin buangan dari meja
    this.discards[fromSeat].pop();
    this.lastDiscard = null;

    if (winnerResp.claimType === 'pong' || winnerResp.claimType === 'kong') {
      const needed = winnerResp.claimType === 'kong' ? 3 : 2;
      const taken: Tile[] = [];
      const remaining: Tile[] = [];
      for (const t of this.hands[winnerSeat]) {
        if (t.code === discardTile.code && taken.length < needed) {
          taken.push(t);
        } else {
          remaining.push(t);
        }
      }
      this.hands[winnerSeat] = sortTiles(remaining);
      this.melds[winnerSeat].push({
        type: winnerResp.claimType,
        tiles: [...taken, discardTile],
        fromSeat,
      });

      this.callbacks.onSystemMessage(
        `${this.getSeatLabel(winnerSeat)} melakukan ${winnerResp.claimType.toUpperCase()}!`
      );

      if (winnerResp.claimType === 'kong') {
        if (this.wall.length === 0) {
          this.finishRound('wall_draw', null, null, null);
          return;
        }
        const replacement = this.wall.pop()!;
        this.hands[winnerSeat].push(replacement);
        this.lastDrawnTileId[winnerSeat] = replacement.id;
      }

      this.startDiscardPhase(winnerSeat);
      this.callbacks.onStateChange();
      return;
    }

    if (winnerResp.claimType === 'chow' && winnerResp.chowTileIds) {
      const [id1, id2] = winnerResp.chowTileIds;
      const taken = this.hands[winnerSeat].filter((t) => t.id === id1 || t.id === id2);
      const remaining = this.hands[winnerSeat].filter((t) => t.id !== id1 && t.id !== id2);
      this.hands[winnerSeat] = sortTiles(remaining);
      this.melds[winnerSeat].push({
        type: 'chow',
        tiles: sortTiles([...taken, discardTile]),
        fromSeat,
      });

      this.callbacks.onSystemMessage(`${this.getSeatLabel(winnerSeat)} melakukan CHOW!`);
      this.startDiscardPhase(winnerSeat);
      this.callbacks.onStateChange();
    }
  }

  private advanceToDraw(nextSeat: SeatIndex): void {
    if (this.wall.length === 0) {
      this.finishRound('wall_draw', null, null, null);
      return;
    }

    const drawn = this.wall.pop()!;
    this.hands[nextSeat].push(drawn);
    this.lastDrawnTileId[nextSeat] = drawn.id;
    this.startDiscardPhase(nextSeat);
  }

  private finishRound(
    reason: 'hu_self' | 'hu_discard' | 'wall_draw',
    winnerSeat: SeatIndex | null,
    loserSeat: SeatIndex | null,
    winningTile: Tile | null
  ): void {
    this.clearAllTimers();
    this.phase = 'round_end';
    this.subPhase = 'idle';
    this.turnDeadline = null;
    this.pendingClaims.clear();
    this.claimResponses.clear();

    let bonuses: { label: string; points: number }[] = [];
    let scoreDeltas: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

    if (reason !== 'wall_draw' && winnerSeat !== null) {
      const calc = calculateRoundScore({
        reason,
        winnerSeat,
        loserSeat,
        hand: this.hands[winnerSeat],
        melds: this.melds[winnerSeat],
      });
      bonuses = calc.bonuses;
      scoreDeltas = calc.scoreDeltas;
      for (const s of ALL_SEATS) {
        this.scores[s] += scoreDeltas[s];
      }

      const modeText = reason === 'hu_self' ? 'Tsumo (Ambil Sendiri)' : `Ron dari ${this.getSeatLabel(loserSeat!)}`;
      const winnerLabel = this.getSeatLabel(winnerSeat);
      const winnerSeatInfo = this.seats[winnerSeat];
      const winPts = scoreDeltas[winnerSeat] ?? 0;
      this.callbacks.onSystemMessage(
        `🎉 ${winnerLabel} MENANG (HU) — ${modeText}!`
      );
      this.callbacks.onResortAnnouncement?.({
        gameId: this.gameId,
        winnerName: winnerLabel,
        isBot: Boolean(winnerSeatInfo?.isBot),
        detail: `Mahjong HU ${reason === 'hu_self' ? 'Tsumo' : 'Ron'}${winPts > 0 ? ` (+${winPts} poin)` : ''}`,
        accentColor: '#10B981',
      });
    } else {
      this.callbacks.onSystemMessage('Ronde berakhir Seri — Ubin wall habis.');
    }

    this.roundResult = {
      reason,
      winnerSeat,
      loserSeat,
      winningTile,
      bonuses,
      scoreDeltas,
      totals: { ...this.scores },
    };

    this.callbacks.onStateChange();
  }

  getClientStateForViewer(viewerSeat: SeatIndex | null): MahjongClientState {
    const revealAll = this.phase === 'round_end';

    const seatViews: MahjongSeatView[] = ALL_SEATS.map((s) => {
      const isOwner = viewerSeat === s;
      const shouldRevealHand = revealAll || isOwner;
      return {
        seatIndex: s,
        wind: SEAT_WINDS[s],
        // Anti-cheat: jangan pernah kirim isi ubin pemain lain selama round berlangsung
        hand: shouldRevealHand ? [...this.hands[s]] : [],
        handCount: this.hands[s].length,
        melds: this.melds[s].map((m, meldIdx) => ({
          ...m,
          tiles:
            m.type === 'concealed_kong' && !shouldRevealHand
              ? m.tiles.map((_, tileIdx) => ({
                  id: `hidden-kong-${s}-${meldIdx}-${tileIdx}`,
                  code: 'dragon-white' as const,
                  suit: 'dragon' as const,
                  value: 'white' as const,
                }))
              : [...m.tiles],
        })),
        discards: [...this.discards[s]],
        score: this.scores[s],
        lastDrawnTileId: isOwner ? this.lastDrawnTileId[s] : null,
      };
    });

    const isMyDiscardTurn =
      viewerSeat !== null &&
      this.phase === 'playing' &&
      this.subPhase === 'discard' &&
      this.currentTurn === viewerSeat;

    const canSelfHu =
      isMyDiscardTurn &&
      canFormWinningHand(this.hands[viewerSeat], this.melds[viewerSeat].length);

    const concealedKongCodes = isMyDiscardTurn
      ? getConcealedKongCodes(this.hands[viewerSeat], this.wall.length)
      : [];

    const hasRespondedClaim =
      viewerSeat !== null && this.claimResponses.has(viewerSeat);

    const availableClaims =
      viewerSeat !== null &&
      this.phase === 'playing' &&
      this.subPhase === 'claim' &&
      !hasRespondedClaim &&
      this.pendingClaims.has(viewerSeat)
        ? this.pendingClaims.get(viewerSeat)!
        : null;

    return {
      phase: this.phase,
      subPhase: this.subPhase,
      roundNumber: this.roundNumber,
      dealerSeat: this.dealerSeat,
      currentTurn: this.currentTurn,
      wallRemaining: this.wall.length,
      lastDiscard: this.lastDiscard ? { ...this.lastDiscard } : null,
      turnDeadline: this.turnDeadline,
      turnDurationMs:
        this.subPhase === 'claim' ? config.claimTimeoutMs : config.turnTimeoutMs,
      isPaused: this.isPaused,
      pauseReason: this.pauseReason,
      pausedRemainingMs: this.pausedRemainingMs,
      seats: seatViews,
      canSelfHu,
      concealedKongCodes,
      availableClaims,
      hasRespondedClaim,
      roundResult: this.roundResult,
    };
  }

  reset(): void {
    this.clearAllTimers();
    this.phase = 'waiting';
    this.subPhase = 'idle';
    this.roundNumber = 0;
    this.dealerSeat = 0;
    this.currentTurn = 0;
    this.wall = [];
    this.hands = { 0: [], 1: [], 2: [], 3: [] };
    this.melds = { 0: [], 1: [], 2: [], 3: [] };
    this.discards = { 0: [], 1: [], 2: [], 3: [] };
    this.lastDrawnTileId = { 0: null, 1: null, 2: null, 3: null };
    this.lastDiscard = null;
    this.pendingClaims.clear();
    this.claimResponses.clear();
    this.roundResult = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pauseReason = null;
    this.pausedRemainingMs = null;
    this.scores = { 0: 0, 1: 0, 2: 0, 3: 0 };
  }

  destroy(): void {
    this.clearAllTimers();
  }
}
