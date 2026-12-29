import {
  BaseGameEngine,
  CpuDifficulty,
  EngineCallbacks,
  GameActionResult,
  SeatIndex,
  SeatInfo,
  simulateSnakesRoll,
  SNAKES_COLOR_HEX,
  SNAKES_COLOR_LABELS_ID,
  SNAKES_INITIAL_REROLL_CARDS,
  SNAKES_LADDERS_GAME_ID,
  SNAKES_MAX_BONUS_ROLLS,
  SNAKES_MAX_SQUARE,
  SNAKES_SEAT_COLORS,
  SNAKES_START_SQUARE,
  SNAKES_TURN_TIME_MS,
  SnakesAction,
  SnakesClientState,
  SnakesMoveRecord,
  SnakesPendingRoll,
  SnakesRoundSummary,
  SnakesSeatView,
  SnakesTurnSubPhase,
} from '@3dgames/shared';
import { getSnakesBotStrategy } from './ai';

interface InternalSnakesSeat {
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
  position: number;
  rerollCards: number;
  laddersClimbed: number;
  snakesHit: number;
  rerollsUsed: number;
  lastActionText: string | null;
}

export interface SnakesLaddersEngineOptions {
  /** Mode instan tanpa setTimeout untuk unit test & simulasi cepat */
  instantMode?: boolean;
  /** RNG opsional untuk pengujian deterministik */
  rng?: () => number;
  /** Antrean angka dadu deterministik opsional (1..6) untuk pengujian aturan */
  scriptedDice?: number[];
}

const BOT_ROLL_DELAY_MS = 720;
const BOT_ROLL_AFTER_PORTAL_DELAY_MS = 1480;
const BOT_REROLL_DECISION_DELAY_MS = 760;

export class SnakesLaddersEngine
  implements BaseGameEngine<SnakesAction, SnakesClientState>
{
  readonly gameId = SNAKES_LADDERS_GAME_ID;

  private readonly tableId: string;
  private readonly callbacks: EngineCallbacks;
  private readonly instantMode: boolean;
  private readonly rng: () => number;
  private scriptedDice: number[];

  private phase: 'waiting' | 'playing' | 'round_end' = 'waiting';
  private roundNumber = 0;
  private turnCount = 0;
  private seats: InternalSnakesSeat[];
  private activeSeats: SeatIndex[] = [];

  private currentTurn: SeatIndex = 0;
  private subPhase: SnakesTurnSubPhase = 'await_roll';
  private diceValue: number | null = null;
  private diceRollSeq = 0;
  private lastRollSeat: SeatIndex | null = null;
  private bonusRollsUsed = 0;
  private rerollUsedOnCurrentRoll = false;
  private pendingRoll: SnakesPendingRoll | null = null;

  private moveSeq = 0;
  private lastMove: SnakesMoveRecord | null = null;
  private lastEventText: string | null = null;
  private roundSummary: SnakesRoundSummary | null = null;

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
    options?: SnakesLaddersEngineOptions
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
      position: SNAKES_START_SQUARE,
      rerollCards: SNAKES_INITIAL_REROLL_CARDS,
      laddersClimbed: 0,
      snakesHit: 0,
      rerollsUsed: 0,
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

  /** Helper uji: atur posisi pion petak 0..100 secara langsung */
  setSeatPositionForTest(seatIndex: SeatIndex, square: number): void {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    seat.position = Math.max(
      SNAKES_START_SQUARE,
      Math.min(SNAKES_MAX_SQUARE, Math.floor(square))
    );
  }

  /** Helper uji: atur jumlah Kartu Reroll secara langsung */
  setSeatRerollCardsForTest(seatIndex: SeatIndex, count: number): void {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    seat.rerollCards = Math.max(0, Math.floor(count));
  }

  private startRound(): void {
    this.clearTimers();
    this.roundNumber += 1;
    this.turnCount = 0;
    this.phase = 'playing';
    this.roundSummary = null;
    this.diceValue = null;
    this.lastRollSeat = null;
    this.bonusRollsUsed = 0;
    this.rerollUsedOnCurrentRoll = false;
    this.pendingRoll = null;
    this.lastMove = null;
    if (this.isPaused) {
      this.turnDeadline = null;
      this.pausedRemainingMs = SNAKES_TURN_TIME_MS;
    } else {
      this.pausedRemainingMs = null;
    }

    this.activeSeats = [];
    for (const seat of this.seats) {
      seat.isActive = seat.playerId !== null;
      seat.position = SNAKES_START_SQUARE;
      seat.rerollCards = SNAKES_INITIAL_REROLL_CARDS;
      seat.laddersClimbed = 0;
      seat.snakesHit = 0;
      seat.rerollsUsed = 0;
      seat.lastActionText = null;
      if (seat.isActive) {
        this.activeSeats.push(seat.seatIndex);
      }
    }

    this.currentTurn = this.activeSeats[0] ?? 0;
    this.subPhase = 'await_roll';

    const starter = this.seats[this.currentTurn];
    const starterName = this.getSeatDisplayName(this.currentTurn);
    const colorName = SNAKES_COLOR_LABELS_ID[SNAKES_SEAT_COLORS[this.currentTurn]];
    this.lastEventText = `Ronde ${this.roundNumber} Ular Tangga dimulai! Giliran ${starterName} (${colorName}) melempar dadu.`;
    if (starter) {
      starter.lastActionText = 'Giliran Lempar Dadu';
    }
    this.callbacks.onSystemMessage(this.lastEventText);

    this.scheduleCurrentTurn(false);
    this.callbacks.onStateChange();

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  onSeatControlChanged(seatIndex: SeatIndex, isBotControlled: boolean): void {
    if (this.phase !== 'playing' || this.isPaused) return;
    if (this.currentTurn === seatIndex && isBotControlled) {
      this.scheduleBotTurn(false);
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
        : SNAKES_TURN_TIME_MS;
      this.isPaused = true;
      this.pausedRemainingMs = remaining;
      this.pauseReason = reason;
      this.clearTimers();
      this.turnDeadline = null;
      this.callbacks.onStateChange();
    } else {
      const remaining = this.pausedRemainingMs ?? SNAKES_TURN_TIME_MS;
      this.isPaused = false;
      this.pausedRemainingMs = null;
      this.pauseReason = undefined;
      this.scheduleCurrentTurn(false, remaining);
      this.callbacks.onStateChange();
    }
  }

  handleAction(seatIndex: SeatIndex, action: SnakesAction): GameActionResult {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Permainan Ular Tangga belum dimulai.' };
    }
    if (this.isPaused) {
      return { ok: false, error: 'Permainan sedang dijeda.' };
    }
    if (seatIndex !== this.currentTurn) {
      return { ok: false, error: 'Bukan giliran Anda saat ini.' };
    }

    const seat = this.seats[seatIndex];
    if (!seat || !seat.isActive) {
      return { ok: false, error: 'Kursi tidak aktif pada ronde ini.' };
    }

    if (action.type === 'roll') {
      if (this.subPhase !== 'await_roll') {
        return { ok: false, error: 'Tentukan apakah ingin Jalan atau Pakai Reroll terlebih dahulu.' };
      }
      this.executeRoll(seatIndex, false);
      return { ok: true };
    }

    if (action.type === 'confirm_move') {
      if (this.subPhase !== 'await_reroll_decision' || !this.pendingRoll) {
        return { ok: false, error: 'Tidak ada lemparan dadu yang menunggu konfirmasi.' };
      }
      this.commitRoll(seatIndex, this.pendingRoll.diceValue, false);
      return { ok: true };
    }

    if (action.type === 'reroll') {
      if (this.subPhase !== 'await_reroll_decision' || !this.pendingRoll) {
        return { ok: false, error: 'Kartu Reroll hanya bisa dipakai tepat setelah melempar dadu.' };
      }
      if (seat.rerollCards <= 0) {
        return { ok: false, error: 'Kartu Reroll Anda sudah habis.' };
      }
      if (this.rerollUsedOnCurrentRoll) {
        return { ok: false, error: 'Kartu Reroll hanya dapat dipakai sekali per lemparan.' };
      }
      this.executeReroll(seatIndex);
      return { ok: true };
    }

    return { ok: false, error: 'Aksi Ular Tangga tidak dikenali.' };
  }

  private drawDiceValue(): number {
    if (this.scriptedDice.length > 0) {
      const next = this.scriptedDice.shift()!;
      return Math.max(1, Math.min(6, Math.floor(next)));
    }
    return Math.floor(this.rng() * 6) + 1;
  }

  private hasNearbyLadderFrom(fromSquare: number): boolean {
    for (let d = 1; d <= 6; d += 1) {
      const sim = simulateSnakesRoll(fromSquare, d);
      if (sim.portal?.type === 'ladder') return true;
    }
    return false;
  }

  private executeRoll(seatIndex: SeatIndex, autoCommitImmediate: boolean): void {
    this.clearTimers();
    const seat = this.seats[seatIndex];
    const roll = this.drawDiceValue();
    this.diceValue = roll;
    this.diceRollSeq += 1;
    this.lastRollSeat = seatIndex;

    const sim = simulateSnakesRoll(seat.position, roll);

    // Cek apakah pemain punya Kartu Reroll & masih boleh memutuskan Reroll
    const canOfferReroll =
      !autoCommitImmediate &&
      seat.rerollCards > 0 &&
      !this.rerollUsedOnCurrentRoll &&
      sim.finalSquare < SNAKES_MAX_SQUARE;

    if (canOfferReroll) {
      const wouldGrantBonus = roll === 6 && this.bonusRollsUsed < SNAKES_MAX_BONUS_ROLLS;
      const missedNearbyLadder =
        sim.portal?.type !== 'ladder' && this.hasNearbyLadderFrom(seat.position);

      this.pendingRoll = {
        seatIndex,
        diceValue: roll,
        fromSquare: seat.position,
        landingSquare: sim.landingSquare,
        finalSquare: sim.finalSquare,
        bounced: sim.bounced,
        portal: sim.portal,
        wouldGrantBonus,
        missedNearbyLadder,
      };
      this.subPhase = 'await_reroll_decision';

      const name = this.getSeatDisplayName(seatIndex);
      if (sim.portal?.type === 'snake') {
        this.lastEventText = `${name} melempar ${roll} → Petak ${sim.landingSquare} (Kepala Ular ke ${sim.finalSquare}!). Pakai Reroll atau lanjut?`;
      } else if (sim.portal?.type === 'ladder') {
        this.lastEventText = `${name} melempar ${roll} → Petak ${sim.landingSquare} (Tangga ke ${sim.finalSquare}!).`;
      } else if (sim.bounced) {
        this.lastEventText = `${name} melempar ${roll} (memantul ke ${sim.landingSquare}). Pakai Reroll atau lanjut?`;
      } else {
        this.lastEventText = `${name} melempar ${roll} → Petak ${sim.finalSquare}. Jalan atau pakai Kartu Reroll?`;
      }
      seat.lastActionText = `Dadu ${roll} (Pilih Jalan / Reroll)`;

      this.scheduleCurrentTurn(false);
      this.callbacks.onStateChange();

      if (this.instantMode) {
        this.drainInstantBots();
      }
      return;
    }

    this.commitRoll(seatIndex, roll, false);
  }

  private executeReroll(seatIndex: SeatIndex): void {
    this.clearTimers();
    const seat = this.seats[seatIndex];
    const previousDice = this.pendingRoll?.diceValue;
    seat.rerollCards = Math.max(0, seat.rerollCards - 1);
    seat.rerollsUsed += 1;
    this.rerollUsedOnCurrentRoll = true;
    this.pendingRoll = null;

    const newRoll = this.drawDiceValue();
    this.diceValue = newRoll;
    this.diceRollSeq += 1;
    this.lastRollSeat = seatIndex;

    this.commitRoll(seatIndex, newRoll, true, previousDice);
  }

  private commitRoll(
    seatIndex: SeatIndex,
    roll: number,
    wasRerolled: boolean,
    rerolledFromDice?: number
  ): void {
    this.clearTimers();
    const seat = this.seats[seatIndex];
    const name = this.getSeatDisplayName(seatIndex);
    const sim = simulateSnakesRoll(seat.position, roll);

    this.pendingRoll = null;
    this.turnCount += 1;
    seat.position = sim.finalSquare;

    if (sim.portal?.type === 'ladder') {
      seat.laddersClimbed += 1;
    } else if (sim.portal?.type === 'snake') {
      seat.snakesHit += 1;
    }

    const wonRound = sim.finalSquare === SNAKES_MAX_SQUARE;
    const grantedBonusTurn =
      !wonRound && roll === 6 && this.bonusRollsUsed < SNAKES_MAX_BONUS_ROLLS;

    this.moveSeq += 1;
    this.lastMove = {
      seq: this.moveSeq,
      seatIndex,
      diceValue: roll,
      wasRerolled,
      rerolledFromDice,
      fromSquare: sim.fromSquare,
      landingSquare: sim.landingSquare,
      finalSquare: sim.finalSquare,
      bounced: sim.bounced,
      pathSteps: sim.pathSteps,
      portal: sim.portal,
      grantedBonusTurn,
      wonRound,
      timestamp: Date.now(),
    };

    const rerollTag = wasRerolled
      ? ` (Reroll dari ${rerolledFromDice ?? '?'})`
      : '';

    if (wonRound) {
      seat.lastActionText = `Menang di Petak 100!`;
      this.lastEventText = `🏆 ${name} melempar ${roll}${rerollTag} dan mencapai Petak 100!`;
      this.finishRound(seatIndex);
      return;
    }

    if (sim.portal?.type === 'ladder') {
      seat.lastActionText = `🪜 Naik ${sim.landingSquare}→${sim.finalSquare}`;
      this.lastEventText = `🪜 ${name} melempar ${roll}${rerollTag} dan memanjat tangga ${sim.landingSquare} → ${sim.finalSquare}!${
        grantedBonusTurn ? ' Bonus lempar lagi!' : ''
      }`;
    } else if (sim.portal?.type === 'snake') {
      seat.lastActionText = `🐍 Turun ${sim.landingSquare}→${sim.finalSquare}`;
      this.lastEventText = `🐍 Aduh! ${name} melempar ${roll}${rerollTag} dan meluncur turun ular ${sim.landingSquare} → ${sim.finalSquare}!${
        grantedBonusTurn ? ' Masih dapat bonus lempar lagi!' : ''
      }`;
    } else if (sim.bounced) {
      seat.lastActionText = `↩ Memantul ke #${sim.finalSquare}`;
      this.lastEventText = `↩ ${name} melempar ${roll}${rerollTag}, melebihi 100 dan memantul mundur ke Petak ${sim.finalSquare}.${
        grantedBonusTurn ? ' Bonus lempar lagi!' : ''
      }`;
    } else {
      seat.lastActionText = `Petak #${sim.finalSquare}${grantedBonusTurn ? ' (+Bonus)' : ''}`;
      this.lastEventText = `${name} melempar ${roll}${rerollTag} → Petak ${sim.finalSquare}.${
        grantedBonusTurn ? ' Angka 6! Bonus lempar lagi!' : ''
      }`;
    }

    const hadPortal = sim.portal !== null;

    if (grantedBonusTurn) {
      this.bonusRollsUsed += 1;
      this.rerollUsedOnCurrentRoll = false;
      this.subPhase = 'await_roll';
      this.scheduleCurrentTurn(hadPortal);
      this.callbacks.onStateChange();
    } else {
      this.advanceTurn(hadPortal);
    }

    if (this.instantMode) {
      this.drainInstantBots();
    }
  }

  private advanceTurn(hadPortalAnimation: boolean): void {
    const idx = this.activeSeats.indexOf(this.currentTurn);
    const nextSeat =
      this.activeSeats[(idx + 1) % Math.max(1, this.activeSeats.length)] ?? 0;

    this.currentTurn = nextSeat;
    this.subPhase = 'await_roll';
    this.bonusRollsUsed = 0;
    this.rerollUsedOnCurrentRoll = false;
    this.pendingRoll = null;

    this.scheduleCurrentTurn(hadPortalAnimation);
    this.callbacks.onStateChange();
  }

  private finishRound(winnerSeat: SeatIndex): void {
    this.clearTimers();
    this.phase = 'round_end';
    this.turnDeadline = null;
    this.pendingRoll = null;

    const winner = this.seats[winnerSeat];
    winner.wins += 1;
    winner.score += 1;

    const winnerName = this.getSeatDisplayName(winnerSeat);
    const winnerColor = SNAKES_SEAT_COLORS[winnerSeat];
    const colorLabel = SNAKES_COLOR_LABELS_ID[winnerColor];

    const rankings = this.activeSeats
      .map((sIdx) => {
        const s = this.seats[sIdx];
        return {
          seatIndex: sIdx,
          nickname: this.getSeatDisplayName(sIdx),
          color: SNAKES_SEAT_COLORS[sIdx],
          position: s.position,
          laddersClimbed: s.laddersClimbed,
          snakesHit: s.snakesHit,
          rerollsUsed: s.rerollsUsed,
          isWinner: sIdx === winnerSeat,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        if (b.position !== a.position) return b.position - a.position;
        return b.laddersClimbed - a.laddersClimbed;
      });

    this.roundSummary = {
      roundNumber: this.roundNumber,
      winnerSeat,
      winnerName,
      winnerColor,
      totalTurns: this.turnCount,
      rankings,
    };

    const headline = `🏆 ${winnerName} (${colorLabel}) memenangkan 3D Ular Tangga Ronde ${this.roundNumber}!`;
    this.lastEventText = headline;
    this.callbacks.onSystemMessage(headline);

    // Broadcast ke Live Atrium Ticker!
    this.callbacks.onResortAnnouncement?.({
      gameId: SNAKES_LADDERS_GAME_ID,
      winnerName,
      isBot: winner.isBot,
      detail: `3D Ular Tangga (${colorLabel}, Petak 100!)`,
      accentColor: SNAKES_COLOR_HEX[winnerColor].main,
    });

    this.callbacks.onStateChange();
  }

  private isSeatBotControlled(seatIndex: SeatIndex): boolean {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isActive) return false;
    return seat.isBot || seat.botTakeover;
  }

  private scheduleCurrentTurn(
    hadPortalAnimation: boolean,
    customDurationMs?: number
  ): void {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;

    const durationMs = customDurationMs ?? SNAKES_TURN_TIME_MS;
    this.turnDeadline = Date.now() + durationMs;

    if (!this.instantMode) {
      this.turnTimer = setTimeout(() => {
        this.turnTimer = null;
        this.handleTurnTimeout();
      }, durationMs);
    }

    if (this.isSeatBotControlled(this.currentTurn)) {
      this.scheduleBotTurn(hadPortalAnimation);
    }
  }

  private scheduleBotTurn(hadPortalAnimation: boolean): void {
    if (this.instantMode || this.destroyed || this.phase !== 'playing' || this.isPaused) {
      return;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    const delay =
      this.subPhase === 'await_reroll_decision'
        ? BOT_REROLL_DECISION_DELAY_MS
        : hadPortalAnimation
        ? BOT_ROLL_AFTER_PORTAL_DELAY_MS
        : BOT_ROLL_DELAY_MS;

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      this.executeBotStep();
    }, delay);
  }

  private executeBotStep(): void {
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
    const seatIndex = this.currentTurn;
    if (!this.isSeatBotControlled(seatIndex)) return;

    if (this.subPhase === 'await_roll') {
      this.executeRoll(seatIndex, false);
      return;
    }

    if (this.subPhase === 'await_reroll_decision' && this.pendingRoll) {
      const seat = this.seats[seatIndex];
      const strategy = getSnakesBotStrategy(seat.botDifficulty ?? 'medium');
      const opponentPositions = this.activeSeats
        .filter((sIdx) => sIdx !== seatIndex)
        .map((sIdx) => this.seats[sIdx].position);

      const useReroll = strategy.shouldUseReroll({
        seatIndex,
        fromSquare: this.pendingRoll.fromSquare,
        diceValue: this.pendingRoll.diceValue,
        rerollCardsLeft: seat.rerollCards,
        bonusRollsUsed: this.bonusRollsUsed,
        opponentPositions,
        rng: this.rng,
      });

      if (useReroll && seat.rerollCards > 0 && !this.rerollUsedOnCurrentRoll) {
        this.executeReroll(seatIndex);
      } else {
        this.commitRoll(seatIndex, this.pendingRoll.diceValue, false);
      }
    }
  }

  private drainInstantBots(): void {
    let guard = 0;
    while (
      this.phase === 'playing' &&
      !this.isPaused &&
      this.isSeatBotControlled(this.currentTurn) &&
      guard < 4000
    ) {
      guard += 1;
      this.executeBotStep();
    }
  }

  private handleTurnTimeout(): void {
    if (this.destroyed || this.phase !== 'playing' || this.isPaused) return;
    const seatIndex = this.currentTurn;
    const name = this.getSeatDisplayName(seatIndex);

    if (this.subPhase === 'await_roll') {
      this.callbacks.onSystemMessage(`⏱ Waktu ${name} habis — dadu dilempar otomatis.`);
      this.executeRoll(seatIndex, true);
    } else if (this.subPhase === 'await_reroll_decision' && this.pendingRoll) {
      this.callbacks.onSystemMessage(`⏱ Waktu keputusan Reroll ${name} habis — pion otomatis melangkah.`);
      this.commitRoll(seatIndex, this.pendingRoll.diceValue, false);
    }
  }

  private getSeatDisplayName(seatIndex: SeatIndex): string {
    const seat = this.seats[seatIndex];
    return seat?.nickname || `Pemain ${SNAKES_COLOR_LABELS_ID[SNAKES_SEAT_COLORS[seatIndex]]}`;
  }

  getClientStateForViewer(_viewerSeat: SeatIndex | null): SnakesClientState {
    const seatViews: Record<SeatIndex, SnakesSeatView> = {
      0: this.toSeatView(0),
      1: this.toSeatView(1),
      2: this.toSeatView(2),
      3: this.toSeatView(3),
    };

    return {
      gameId: SNAKES_LADDERS_GAME_ID,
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
      bonusRollsUsed: this.bonusRollsUsed,
      pendingRoll: this.pendingRoll ? { ...this.pendingRoll } : null,
      lastMove: this.lastMove ? { ...this.lastMove, pathSteps: [...this.lastMove.pathSteps] } : null,
      lastEventText: this.lastEventText,
      turnDeadline: this.turnDeadline,
      turnDurationMs: SNAKES_TURN_TIME_MS,
      isPaused: this.isPaused,
      pausedRemainingMs: this.pausedRemainingMs,
      pauseReason: this.pauseReason,
      seats: seatViews,
      roundSummary: this.roundSummary
        ? {
            ...this.roundSummary,
            rankings: this.roundSummary.rankings.map((r) => ({ ...r })),
          }
        : null,
    };
  }

  private toSeatView(seatIndex: SeatIndex): SnakesSeatView {
    const s = this.seats[seatIndex];
    return {
      seatIndex,
      color: SNAKES_SEAT_COLORS[seatIndex],
      playerId: s.playerId,
      nickname: s.nickname,
      isBot: s.isBot,
      botDifficulty: s.botDifficulty,
      botTakeover: s.botTakeover,
      connected: s.connected,
      isActive: s.isActive,
      score: s.score,
      wins: s.wins,
      position: s.position,
      rerollCards: s.rerollCards,
      laddersClimbed: s.laddersClimbed,
      snakesHit: s.snakesHit,
      rerollsUsed: s.rerollsUsed,
      lastActionText: s.lastActionText,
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
    this.activeSeats = [];
    this.currentTurn = 0;
    this.subPhase = 'await_roll';
    this.diceValue = null;
    this.diceRollSeq = 0;
    this.lastRollSeat = null;
    this.bonusRollsUsed = 0;
    this.rerollUsedOnCurrentRoll = false;
    this.pendingRoll = null;
    this.moveSeq = 0;
    this.lastMove = null;
    this.lastEventText = null;
    this.roundSummary = null;
    this.turnDeadline = null;
    this.isPaused = false;
    this.pausedRemainingMs = null;
    this.pauseReason = undefined;

    for (const s of this.seats) {
      s.isActive = false;
      s.score = 0;
      s.wins = 0;
      s.position = SNAKES_START_SQUARE;
      s.rerollCards = SNAKES_INITIAL_REROLL_CARDS;
      s.laddersClimbed = 0;
      s.snakesHit = 0;
      s.rerollsUsed = 0;
      s.lastActionText = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimers();
  }
}
