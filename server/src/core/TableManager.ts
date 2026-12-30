import { randomUUID } from 'crypto';
import {
  AvatarConfig,
  BaseGameEngine,
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CASINO_BANKRUPT_BANNER_MESSAGE,
  CASINO_DOOR_GUARD_MESSAGE,
  ChatMessage,
  CHESS_GAME_ID,
  ClientToServerEvents,
  COLOR_CARDS_GAME_ID,
  CONNECT_FOUR_GAME_ID,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  DEFAULT_ROOM_ID,
  DOMINO_GAME_ID,
  GameActionResult,
  generateRandomAvatarConfig,
  getRoomForGame,
  isCasinoGame,
  LUDO_GAME_ID,
  MAHJONG_GAME_ID,
  OTHELLO_GAME_ID,
  PlayerBankruptEvent,
  POKER_GAME_ID,
  ResortAnnouncement,
  ResortAnnouncementInput,
  SeatIndex,
  SeatInfo,
  ServerToClientEvents,
  SessionOverview,
  SNAKES_LADDERS_GAME_ID,
  TableJoinedPayload,
  TableMode,
  TableStatus,
  TableSummary,
} from '@3dgames/shared';
import { Server } from 'socket.io';
import { config } from '../config';
import { CasinoWalletManager } from './CasinoWalletManager';
import { GameRegistry } from './GameRegistry';
import { ConnectedPlayer, SessionManager } from './SessionManager';

export type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;

export interface TableConfigItem {
  tableId: string;
  name: string;
  gameId: string;
}

interface InternalSeat {
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botTakeover: boolean;
  botDifficulty?: CpuDifficulty;
  connected: boolean;
}

interface ManagedTable {
  tableId: string;
  name: string;
  gameId: string;
  mode: TableMode;
  isSoloTable: boolean;
  cpuDifficulty?: CpuDifficulty;
  maxSeats: number;
  seats: InternalSeat[];
  spectators: Set<string>;
  pausedBy: Set<string>;
  chatHistory: ChatMessage[];
  engine: BaseGameEngine;
  cleanupTimer: NodeJS.Timeout | null;
}

const MAHJONG_BOT_SEAT_NAMES = ['CPU Timur', 'CPU Selatan', 'CPU Barat', 'CPU Utara'];
const CHESS_BOT_SEAT_NAMES = ['CPU Putih', 'CPU Hitam'];
const BLACKJACK_BOT_SEAT_NAMES = ['CPU Ace', 'CPU Jack', 'CPU Queen', 'CPU King'];
const CAPSA_BOT_SEAT_NAMES = ['CPU Sekop', 'CPU Hati', 'CPU Keriting', 'CPU Wajik'];
const COLOR_CARDS_BOT_SEAT_NAMES = ['CPU Merah', 'CPU Biru', 'CPU Hijau', 'CPU Kuning'];
const POKER_BOT_SEAT_NAMES = ['CPU Maverick', 'CPU Royal', 'CPU Spade', 'CPU Ace'];
const LUDO_BOT_SEAT_NAMES = ['CPU Merah', 'CPU Hijau', 'CPU Kuning', 'CPU Biru'];
const SNAKES_BOT_SEAT_NAMES = ['CPU Merah', 'CPU Hijau', 'CPU Kuning', 'CPU Biru'];
const OTHELLO_BOT_SEAT_NAMES = ['CPU Hitam', 'CPU Putih'];
const DOMINO_BOT_SEAT_NAMES = ['CPU Balak', 'CPU Gaple', 'CPU Ceme', 'CPU Qiu'];
const CONNECT_FOUR_BOT_SEAT_NAMES = ['CPU Merah', 'CPU Kuning'];

function getBotSeatName(gameId: string, seatIndex: SeatIndex): string {
  if (gameId === CHESS_GAME_ID) {
    return CHESS_BOT_SEAT_NAMES[seatIndex] || `CPU ${seatIndex + 1}`;
  }
  if (gameId === BLACKJACK_GAME_ID) {
    return BLACKJACK_BOT_SEAT_NAMES[seatIndex] || `CPU Seat ${seatIndex + 1}`;
  }
  if (gameId === CAPSA_BANTING_GAME_ID) {
    return CAPSA_BOT_SEAT_NAMES[seatIndex] || `CPU Capsa ${seatIndex + 1}`;
  }
  if (gameId === COLOR_CARDS_GAME_ID) {
    return COLOR_CARDS_BOT_SEAT_NAMES[seatIndex] || `CPU Warna ${seatIndex + 1}`;
  }
  if (gameId === POKER_GAME_ID) {
    return POKER_BOT_SEAT_NAMES[seatIndex] || `CPU Poker ${seatIndex + 1}`;
  }
  if (gameId === LUDO_GAME_ID) {
    return LUDO_BOT_SEAT_NAMES[seatIndex] || `CPU Ludo ${seatIndex + 1}`;
  }
  if (gameId === SNAKES_LADDERS_GAME_ID) {
    return SNAKES_BOT_SEAT_NAMES[seatIndex] || `CPU Ular ${seatIndex + 1}`;
  }
  if (gameId === OTHELLO_GAME_ID) {
    return OTHELLO_BOT_SEAT_NAMES[seatIndex] || `CPU Othello ${seatIndex + 1}`;
  }
  if (gameId === DOMINO_GAME_ID) {
    return DOMINO_BOT_SEAT_NAMES[seatIndex] || `CPU Domino ${seatIndex + 1}`;
  }
  if (gameId === CONNECT_FOUR_GAME_ID) {
    return CONNECT_FOUR_BOT_SEAT_NAMES[seatIndex] || `CPU Connect Four ${seatIndex + 1}`;
  }
  return MAHJONG_BOT_SEAT_NAMES[seatIndex] || `CPU ${seatIndex + 1}`;
}
const MAX_CHAT_HISTORY = 60;
const MAX_RECENT_ANNOUNCEMENTS = 5;
export const HALL_ROOM = 'hall';

export function tableRoom(tableId: string): string {
  return `table:${tableId}`;
}

export class TableManager {
  private tables = new Map<string, ManagedTable>();
  private io: TypedIO;
  private registry: GameRegistry;
  private sessions: SessionManager;
  private wallets: CasinoWalletManager;
  private bankruptLocks = new Map<string, NodeJS.Timeout>();
  private recentAnnouncements: ResortAnnouncement[] = [];
  private sessionId = 'default-hall';

  constructor(
    io: TypedIO,
    registry: GameRegistry,
    sessions: SessionManager,
    wallets: CasinoWalletManager,
    initialTables: TableConfigItem[]
  ) {
    this.io = io;
    this.registry = registry;
    this.sessions = sessions;
    this.wallets = wallets;

    for (const item of initialTables) {
      this.createTable(item);
    }
  }

  getRecentAnnouncements(): ResortAnnouncement[] {
    return [...this.recentAnnouncements];
  }

  isPlayerSeatedAtTable(tableId: string, playerId: string): boolean {
    const table = this.tables.get(tableId);
    if (!table) return false;
    const seat = this.findPlayerSeat(table, playerId);
    return Boolean(seat && seat.connected);
  }

  emitResortAnnouncement(tableId: string, input: ResortAnnouncementInput): void {
    const table = this.tables.get(tableId);
    const tableName = table?.name ?? tableId;
    const roomId = getRoomForGame(input.gameId);
    const announcement: ResortAnnouncement = {
      id: randomUUID(),
      gameId: input.gameId,
      tableId,
      tableName,
      roomId,
      winnerName: input.winnerName,
      isBot: input.isBot,
      detail: input.detail,
      headline: `🏆 ${input.winnerName} baru saja menang ${input.detail} di ${tableName}!`,
      accentColor: input.accentColor ?? '#D4AF37',
      timestamp: Date.now(),
    };

    this.recentAnnouncements.unshift(announcement);
    if (this.recentAnnouncements.length > MAX_RECENT_ANNOUNCEMENTS) {
      this.recentAnnouncements.length = MAX_RECENT_ANNOUNCEMENTS;
    }

    // Broadcast ke seluruh client di semua ruangan agar Grand Atrium LED Ticker & toast selalu live
    this.io.emit('resort:announcement', announcement);
  }

  private emitWalletUpdate(playerId: string, casinoChips: number, reason?: string): void {
    this.sessions.setCasinoChips(playerId, casinoChips);
    const player = this.sessions.getByPlayerId(playerId);
    if (!player) return;
    const socket = this.io.sockets.sockets.get(player.socketId);
    if (socket) {
      socket.emit('wallet:update', { casinoChips, reason });
    }
  }

  private clearBankruptLock(playerId: string): void {
    const existing = this.bankruptLocks.get(playerId);
    if (existing) {
      clearTimeout(existing);
      this.bankruptLocks.delete(playerId);
    }
  }

  clearBankruptLockForPlayer(playerId: string): void {
    this.clearBankruptLock(playerId);
  }

  syncPlayerWalletInTables(playerId: string, balance: number): void {
    for (const table of this.tables.values()) {
      const seat = this.findPlayerSeat(table, playerId);
      if (!seat) continue;
      table.engine.syncWalletBalance?.(playerId, balance);
    }
  }

  removeSocketFromAllTables(socketId: string): void {
    const sock = this.io.sockets.sockets.get(socketId);
    if (!sock) return;
    for (const table of this.tables.values()) {
      sock.leave(tableRoom(table.tableId));
    }
  }

  /**
   * Reusable bankrupt handler untuk seluruh game kasino (Blackjack & Poker):
   * - Mengunci input meja sementara bagi pemain bangkrut
   * - Mengirim event cutscene 2 Bodyguard ke client
   * - Menjadwalkan pelepasan kursi otomatis & mengembalikan pemain ke Grand Atrium
   */
  private handlePlayerBankrupt(event: PlayerBankruptEvent): void {
    const { playerId, tableId, gameId, seatIndex, nickname, balance } = event;
    this.emitWalletUpdate(playerId, balance, 'bankrupt');

    const player = this.sessions.getByPlayerId(playerId);
    if (!player) {
      // Pemain sudah terputus — lepas kursinya segera agar tidak reconnect ke meja VIP dengan saldo $0
      this.leaveTable(playerId);
      return;
    }

    if (this.bankruptLocks.has(playerId)) {
      return;
    }

    this.appendSystemChat(
      tableId,
      `${nickname} kehabisan chip ($0)! 2 Bodyguard mengawal ${nickname} keluar dari VIP Casino.`
    );

    const socket = this.io.sockets.sockets.get(player.socketId);
    if (socket) {
      socket.emit('casino:bankrupt_kick', {
        playerId,
        tableId,
        gameId,
        seatIndex,
        nickname,
        balance: 0,
        message: CASINO_BANKRUPT_BANNER_MESSAGE,
      });
    }

    this.clearBankruptLock(playerId);
    const timer = setTimeout(() => {
      this.bankruptLocks.delete(playerId);
      const livePlayer = this.sessions.getByPlayerId(playerId);
      this.leaveTable(playerId, livePlayer?.socketId);
      const moved = this.sessions.setRoom(playerId, DEFAULT_ROOM_ID, {
        x: 4.2,
        z: -9.0,
        rotationY: -Math.PI / 2,
      });
      if (moved) {
        this.io.to(HALL_ROOM).emit('lobby:player_update', this.sessions.toLobbyPlayerState(moved));
      }
    }, 5200);
    this.bankruptLocks.set(playerId, timer);
  }

  private createTable(
    item: TableConfigItem,
    options?: { mode?: TableMode; isSoloTable?: boolean; cpuDifficulty?: CpuDifficulty }
  ): ManagedTable {
    const def = this.registry.getGame(item.gameId);
    if (!def) {
      throw new Error(`Game '${item.gameId}' belum terdaftar untuk meja ${item.tableId}`);
    }

    const maxSeats = def.meta.seatsPerTable;
    const seats: InternalSeat[] = Array.from({ length: maxSeats }, (_, idx) => ({
      seatIndex: idx as SeatIndex,
      playerId: null,
      nickname: null,
      avatarConfig: undefined,
      isBot: false,
      botTakeover: false,
      botDifficulty: undefined,
      connected: false,
    }));

    const engine = this.registry.createEngine(item.gameId, item.tableId, {
      onStateChange: () => {
        this.broadcastTableUpdate(item.tableId);
        this.broadcastGameState(item.tableId);
        if (!options?.isSoloTable) {
          this.broadcastHallOverview();
        }
      },
      onSystemMessage: (text) => {
        this.appendSystemChat(item.tableId, text);
      },
      getPlayerChips: (playerId) => this.wallets.getBalance(playerId),
      setPlayerChips: (playerId, chips) => {
        const next = this.wallets.setBalance(playerId, chips);
        this.emitWalletUpdate(playerId, next);
      },
      onPlayerBankrupt: (event) => {
        this.handlePlayerBankrupt(event);
      },
      onResortAnnouncement: (event) => {
        this.emitResortAnnouncement(item.tableId, event);
      },
    });

    const managed: ManagedTable = {
      tableId: item.tableId,
      name: item.name,
      gameId: item.gameId,
      mode: options?.mode ?? 'multiplayer',
      isSoloTable: Boolean(options?.isSoloTable),
      cpuDifficulty: options?.cpuDifficulty,
      maxSeats,
      seats,
      spectators: new Set<string>(),
      pausedBy: new Set<string>(),
      chatHistory: [],
      engine,
      cleanupTimer: null,
    };
    this.tables.set(item.tableId, managed);
    return managed;
  }

  private toSeatInfos(table: ManagedTable): SeatInfo[] {
    const scores = table.engine.getScores();
    return table.seats.map((seat) => ({
      seatIndex: seat.seatIndex,
      playerId: seat.playerId,
      nickname: seat.nickname,
      avatarConfig: seat.avatarConfig,
      isBot: seat.isBot,
      botTakeover: seat.botTakeover,
      botDifficulty: seat.botDifficulty,
      connected: seat.connected,
      score: scores[seat.seatIndex] ?? 0,
    }));
  }

  private getTableStatus(table: ManagedTable): TableStatus {
    const phase = table.engine.getPhase();
    if (phase === 'playing') return 'playing';
    if (phase === 'round_end') return 'round_end';
    const seatedCount = table.seats.filter((s) => s.playerId !== null).length;
    return seatedCount === 0 ? 'empty' : 'waiting';
  }

  getTableSummary(tableId: string): TableSummary | undefined {
    const table = this.tables.get(tableId);
    if (!table) return undefined;

    const seats = this.toSeatInfos(table);
    const seatedCount = seats.filter((s) => s.playerId !== null).length;
    const botCount = seats.filter((s) => s.playerId !== null && s.isBot).length;
    const humanCount = seatedCount - botCount;

    return {
      tableId: table.tableId,
      name: table.name,
      gameId: table.gameId,
      mode: table.mode,
      cpuDifficulty: table.cpuDifficulty,
      isSoloTable: table.isSoloTable,
      status: this.getTableStatus(table),
      seats,
      seatedCount,
      humanCount,
      botCount,
      maxSeats: table.maxSeats,
      spectatorCount: table.spectators.size,
    };
  }

  getAllTableSummaries(includeSolo = false): TableSummary[] {
    const summaries: TableSummary[] = [];
    for (const table of this.tables.values()) {
      if (!includeSolo && table.isSoloTable) continue;
      const summary = this.getTableSummary(table.tableId);
      if (summary) summaries.push(summary);
    }
    return summaries;
  }

  getSessionOverview(): SessionOverview {
    const tables = this.getAllTableSummaries();
    const totalSeated = tables.reduce((acc, t) => acc + t.seatedCount, 0);
    const maxSeats = tables.reduce((acc, t) => acc + t.maxSeats, 0);
    const totalSpectators = tables.reduce((acc, t) => acc + t.spectatorCount, 0);

    return {
      sessionId: this.sessionId,
      tables,
      totalPlayers: this.sessions.getOnlineCount(),
      totalSeated,
      maxSeats,
      totalSpectators,
      catalog: this.registry.listCatalog(),
    };
  }

  getHealthTables(): Array<{
    tableId: string;
    name: string;
    gameId: string;
    status: TableStatus;
    seated: number;
    humans: number;
    bots: number;
    maxSeats: number;
    spectators: number;
  }> {
    return this.getAllTableSummaries().map((t) => ({
      tableId: t.tableId,
      name: t.name,
      gameId: t.gameId,
      status: t.status,
      seated: t.seatedCount,
      humans: t.humanCount,
      bots: t.botCount,
      maxSeats: t.maxSeats,
      spectators: t.spectatorCount,
    }));
  }

  private clearCleanupTimer(table: ManagedTable): void {
    if (table.cleanupTimer) {
      clearTimeout(table.cleanupTimer);
      table.cleanupTimer = null;
    }
  }

  private countConnectedHumans(table: ManagedTable): number {
    return table.seats.filter((s) => s.playerId !== null && !s.isBot && s.connected).length;
  }

  private resetTableIfEmpty(table: ManagedTable): void {
    const connectedHumans = this.countConnectedHumans(table);
    if (connectedHumans > 0) return;

    this.clearCleanupTimer(table);
    table.pausedBy.clear();

    if (table.isSoloTable) {
      table.engine.destroy();
      this.tables.delete(table.tableId);
      return;
    }

    for (const seat of table.seats) {
      seat.playerId = null;
      seat.nickname = null;
      seat.avatarConfig = undefined;
      seat.isBot = false;
      seat.botTakeover = false;
      seat.botDifficulty = undefined;
      seat.connected = false;
    }
    table.cpuDifficulty = undefined;
    table.engine.syncSeats(this.toSeatInfos(table));
    table.engine.reset();
    this.appendSystemChat(table.tableId, 'Meja direset karena tidak ada pemain aktif.');
  }

  private scheduleTableCleanup(table: ManagedTable): void {
    this.clearCleanupTimer(table);
    table.cleanupTimer = setTimeout(() => {
      table.cleanupTimer = null;
      if (this.countConnectedHumans(table) === 0) {
        this.resetTableIfEmpty(table);
        this.broadcastTableUpdate(table.tableId);
        this.broadcastGameState(table.tableId);
        this.broadcastHallOverview();
      }
    }, config.disconnectGraceMs);
  }

  private findPlayerSeat(table: ManagedTable, playerId: string): InternalSeat | undefined {
    return table.seats.find((s) => !s.isBot && s.playerId === playerId);
  }

  private joinSocketRoom(socketId: string, tableId: string): void {
    const socket = this.io.sockets.sockets.get(socketId);
    if (!socket) return;
    socket.join(tableRoom(tableId));
  }

  private leaveSocketRoom(socketId: string, tableId: string): void {
    const socket = this.io.sockets.sockets.get(socketId);
    if (!socket) return;
    socket.leave(tableRoom(tableId));
  }

  private buildJoinedPayload(
    table: ManagedTable,
    seatIndex: SeatIndex | null,
    isSpectator: boolean
  ): TableJoinedPayload {
    return {
      tableId: table.tableId,
      gameId: table.gameId,
      seatIndex,
      isSpectator,
      table: this.getTableSummary(table.tableId)!,
      chatHistory: [...table.chatHistory],
      gameState: table.engine.getClientStateForViewer(seatIndex),
    };
  }

  private emitGameStateToSocket(socketId: string, table: ManagedTable, viewerSeat: SeatIndex | null): void {
    const socket = this.io.sockets.sockets.get(socketId);
    if (!socket) return;
    socket.emit('game:state', {
      tableId: table.tableId,
      gameId: table.gameId,
      viewerSeat,
      state: table.engine.getClientStateForViewer(viewerSeat),
    });
  }

  broadcastHallOverview(): void {
    this.io.to(HALL_ROOM).emit('hall:overview', this.getSessionOverview());
  }

  broadcastTableUpdate(tableId: string): void {
    const table = this.tables.get(tableId);
    const summary = this.getTableSummary(tableId);
    if (!table || !summary) return;
    this.io.to(tableRoom(tableId)).emit('table:update', summary);
    if (!table.isSoloTable) {
      this.io.to(HALL_ROOM).emit('table:update', summary);
    }
  }

  broadcastGameState(tableId: string): void {
    const table = this.tables.get(tableId);
    if (!table) return;

    const room = this.io.sockets.adapter.rooms.get(tableRoom(tableId));
    if (!room) return;

    for (const socketId of room) {
      const player = this.sessions.getBySocketId(socketId);
      let viewerSeat: SeatIndex | null = null;
      if (player) {
        const seat = this.findPlayerSeat(table, player.playerId);
        if (seat) {
          viewerSeat = seat.seatIndex;
        }
      }
      this.emitGameStateToSocket(socketId, table, viewerSeat);
    }
  }

  appendSystemChat(tableId: string, text: string): void {
    const table = this.tables.get(tableId);
    if (!table) return;

    const message: ChatMessage = {
      id: randomUUID(),
      tableId,
      senderId: 'system',
      senderName: 'Sistem',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
    table.chatHistory.push(message);
    if (table.chatHistory.length > MAX_CHAT_HISTORY) {
      table.chatHistory.splice(0, table.chatHistory.length - MAX_CHAT_HISTORY);
    }
    this.io.to(tableRoom(tableId)).emit('table:chat', message);
  }

  handleChat(
    tableId: string,
    player: ConnectedPlayer,
    rawText: string
  ): { ok: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const isSeated = Boolean(this.findPlayerSeat(table, player.playerId));
    const isSpectator = table.spectators.has(player.playerId);
    if (!isSeated && !isSpectator) {
      return { ok: false, error: 'Anda belum bergabung di meja ini.' };
    }

    if (typeof rawText !== 'string') return { ok: false, error: 'Pesan tidak valid.' };
    const text = rawText.trim().slice(0, 240);
    if (!text) return { ok: false, error: 'Pesan tidak boleh kosong.' };

    const message: ChatMessage = {
      id: randomUUID(),
      tableId,
      senderId: player.playerId,
      senderName: player.nickname,
      text,
      timestamp: Date.now(),
    };
    table.chatHistory.push(message);
    if (table.chatHistory.length > MAX_CHAT_HISTORY) {
      table.chatHistory.splice(0, table.chatHistory.length - MAX_CHAT_HISTORY);
    }
    this.io.to(tableRoom(tableId)).emit('table:chat', message);
    return { ok: true };
  }

  sitPlayer(
    tableId: string,
    player: ConnectedPlayer,
    requestedSeat?: SeatIndex
  ): { ok: boolean; joined?: TableJoinedPayload; blockedBySecurity?: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    // Penjagaan VIP Casino: larang duduk di meja kasino bila saldo chip $0
    if (isCasinoGame(table.gameId) && this.wallets.getBalance(player.playerId) <= 0) {
      return {
        ok: false,
        blockedBySecurity: true,
        error: CASINO_DOOR_GUARD_MESSAGE,
      };
    }

    // Cek jika pemain sudah duduk di meja ini
    const alreadyHere = this.findPlayerSeat(table, player.playerId);
    if (alreadyHere) {
      alreadyHere.nickname = player.nickname;
      alreadyHere.avatarConfig = player.avatarConfig;
      alreadyHere.connected = true;
      alreadyHere.botTakeover = false;
      this.clearCleanupTimer(table);
      this.sessions.setActiveTable(player.playerId, tableId);
      this.sessions.setRoom(player.playerId, getRoomForGame(table.gameId));
      this.joinSocketRoom(player.socketId, tableId);
      table.engine.syncSeats(this.toSeatInfos(table));
      table.engine.onSeatControlChanged(alreadyHere.seatIndex, false);
      const joined = this.buildJoinedPayload(table, alreadyHere.seatIndex, false);
      this.emitGameStateToSocket(player.socketId, table, alreadyHere.seatIndex);
      this.broadcastTableUpdate(tableId);
      this.broadcastHallOverview();
      return { ok: true, joined };
    }

    // Tentukan kursi target (validasi sebelum melepas kursi lama)
    let targetSeat: InternalSeat | undefined;
    if (requestedSeat !== undefined) {
      const candidate = table.seats[requestedSeat];
      if (!candidate) return { ok: false, error: 'Nomor kursi tidak valid.' };
      if (candidate.playerId !== null) {
        return { ok: false, error: 'Kursi tersebut sudah terisi.' };
      }
      targetSeat = candidate;
    } else {
      targetSeat = table.seats.find((s) => s.playerId === null);
      if (!targetSeat) {
        return { ok: false, error: 'Semua kursi di meja ini sudah penuh.' };
      }
    }

    // Tinggalkan meja/kursi sebelumnya bila ada
    if (player.activeTableId) {
      this.leaveTable(player.playerId, player.socketId);
    }

    // Dudukkan pemain
    targetSeat.playerId = player.playerId;
    targetSeat.nickname = player.nickname;
    targetSeat.avatarConfig = player.avatarConfig;
    targetSeat.isBot = false;
    targetSeat.botTakeover = false;
    targetSeat.connected = true;

    table.spectators.delete(player.playerId);
    this.clearCleanupTimer(table);
    this.sessions.setActiveTable(player.playerId, tableId);
    this.sessions.setRoom(player.playerId, getRoomForGame(table.gameId));
    this.joinSocketRoom(player.socketId, tableId);

    table.engine.syncSeats(this.toSeatInfos(table));
    this.appendSystemChat(tableId, `${player.nickname} duduk di kursi ${targetSeat.seatIndex + 1}.`);

    // Auto-start jika meja penuh dan fase masih waiting
    if (table.engine.getPhase() === 'waiting' && table.engine.canStart()) {
      table.engine.startGame();
    } else {
      this.broadcastTableUpdate(tableId);
      this.broadcastGameState(tableId);
      this.broadcastHallOverview();
    }

    return {
      ok: true,
      joined: this.buildJoinedPayload(table, targetSeat.seatIndex, false),
    };
  }

  quickJoin(
    player: ConnectedPlayer,
    gameId?: string
  ): { ok: boolean; joined?: TableJoinedPayload; blockedBySecurity?: boolean; error?: string } {
    if (gameId && isCasinoGame(gameId) && this.wallets.getBalance(player.playerId) <= 0) {
      return {
        ok: false,
        blockedBySecurity: true,
        error: CASINO_DOOR_GUARD_MESSAGE,
      };
    }

    const candidates = Array.from(this.tables.values()).filter(
      (t) => !t.isSoloTable && (gameId ? t.gameId === gameId : true)
    );

    // Prioritas 1: meja waiting yang sudah ada pemain dan masih punya kursi kosong
    const waitingWithPlayers = candidates.find(
      (t) =>
        t.engine.getPhase() === 'waiting' &&
        t.seats.some((s) => s.playerId !== null) &&
        t.seats.some((s) => s.playerId === null)
    );
    if (waitingWithPlayers) {
      return this.sitPlayer(waitingWithPlayers.tableId, player);
    }

    // Prioritas 2: meja mana pun yang masih ada kursi kosong
    const anyOpen = candidates.find((t) => t.seats.some((s) => s.playerId === null));
    if (anyOpen) {
      return this.sitPlayer(anyOpen.tableId, player);
    }

    return {
      ok: false,
      error: 'Semua meja sedang penuh. Anda dapat masuk sebagai penonton (Spectator).',
    };
  }

  startSoloGame(
    player: ConnectedPlayer,
    gameId: string = MAHJONG_GAME_ID,
    difficulty: CpuDifficulty = 'medium',
    preferredSeat?: SeatIndex,
    cpuCount?: number
  ): { ok: boolean; joined?: TableJoinedPayload; blockedBySecurity?: boolean; error?: string } {
    const def = this.registry.getGame(gameId);
    if (!def) {
      return { ok: false, error: `Game '${gameId}' belum tersedia.` };
    }

    // Penjagaan VIP Casino: larang mulai solo Blackjack/Poker bila saldo chip $0
    if (isCasinoGame(gameId) && this.wallets.getBalance(player.playerId) <= 0) {
      return {
        ok: false,
        blockedBySecurity: true,
        error: CASINO_DOOR_GUARD_MESSAGE,
      };
    }

    // Tinggalkan meja sebelumnya bila ada
    if (player.activeTableId) {
      this.leaveTable(player.playerId, player.socketId);
    }

    const diffMeta = CPU_DIFFICULTY_META[difficulty] ?? CPU_DIFFICULTY_META.medium;
    const tableId = `solo-${randomUUID().slice(0, 8)}`;
    const gameLabel =
      gameId === CHESS_GAME_ID
        ? 'Catur Solo'
        : gameId === BLACKJACK_GAME_ID
        ? 'Blackjack Solo'
        : gameId === POKER_GAME_ID
        ? 'Poker Solo'
        : gameId === CAPSA_BANTING_GAME_ID
        ? 'Capsa Banting Solo'
        : gameId === COLOR_CARDS_GAME_ID
        ? 'Kartu Warna Solo'
        : gameId === LUDO_GAME_ID
        ? 'Ludo Solo'
        : gameId === SNAKES_LADDERS_GAME_ID
        ? 'Ular Tangga Solo'
        : gameId === OTHELLO_GAME_ID
        ? 'Othello Solo'
        : gameId === DOMINO_GAME_ID
        ? 'Domino Gaple Solo'
        : gameId === CONNECT_FOUR_GAME_ID
        ? 'Connect Four Solo'
        : 'Solo';
    const table = this.createTable(
      {
        tableId,
        name: `${gameLabel} VS CPU (${diffMeta.shortLabel})`,
        gameId,
      },
      {
        mode: 'vs_cpu',
        isSoloTable: true,
        cpuDifficulty: difficulty,
      }
    );

    const defaultSeat: SeatIndex = gameId === BLACKJACK_GAME_ID ? 1 : 0;
    const humanSeatIndex: SeatIndex =
      preferredSeat !== undefined && preferredSeat >= 0 && preferredSeat < table.seats.length
        ? preferredSeat
        : defaultSeat;

    // Kursi pemain manusia
    const humanSeat = table.seats[humanSeatIndex];
    humanSeat.playerId = player.playerId;
    humanSeat.nickname = player.nickname;
    humanSeat.avatarConfig = player.avatarConfig;
    humanSeat.isBot = false;
    humanSeat.botTakeover = false;
    humanSeat.connected = true;

    // Kursi lain otomatis diisi CPU sesuai tingkat kesulitan pilihan
    // Blackjack, Ludo, Ular Tangga, Domino Gaple & Kartu Warna mendukung 1–3 CPU sesuai pilihan pemain
    const maxOtherSeats = table.seats.length - 1;
    const targetBotCount =
      (gameId === BLACKJACK_GAME_ID ||
        gameId === LUDO_GAME_ID ||
        gameId === SNAKES_LADDERS_GAME_ID ||
        gameId === DOMINO_GAME_ID ||
        gameId === COLOR_CARDS_GAME_ID) &&
      cpuCount !== undefined
        ? Math.max(1, Math.min(maxOtherSeats, Math.floor(cpuCount)))
        : maxOtherSeats;

    // Untuk Ludo, Ular Tangga, Domino & Kartu Warna 1v1, tempatkan CPU di sisi berseberangan (+2) agar simetris
    const candidateSeatOrder: number[] =
      (gameId === LUDO_GAME_ID ||
        gameId === SNAKES_LADDERS_GAME_ID ||
        gameId === DOMINO_GAME_ID ||
        gameId === COLOR_CARDS_GAME_ID) &&
      targetBotCount === 1
        ? [(humanSeatIndex + 2) % table.seats.length]
        : Array.from({ length: table.seats.length }, (_, idx) => idx).filter(
            (idx) => idx !== humanSeatIndex
          );

    let botCount = 0;
    for (const i of candidateSeatOrder) {
      if (i === humanSeatIndex) continue;
      if (botCount >= targetBotCount) break;
      const seat = table.seats[i];
      seat.playerId = `cpu:${tableId}:${seat.seatIndex}`;
      seat.nickname = getBotSeatName(gameId, seat.seatIndex);
      seat.avatarConfig = generateRandomAvatarConfig(`${tableId}:${seat.seatIndex}:${Date.now()}:${i}`);
      seat.isBot = true;
      seat.botTakeover = false;
      seat.botDifficulty = difficulty;
      seat.connected = true;
      botCount += 1;
    }

    this.sessions.setActiveTable(player.playerId, tableId);
    this.sessions.setRoom(player.playerId, getRoomForGame(table.gameId));
    this.joinSocketRoom(player.socketId, tableId);
    table.engine.syncSeats(this.toSeatInfos(table));

    if (gameId === CHESS_GAME_ID) {
      const sideLabel = humanSeatIndex === 0 ? 'Putih' : 'Hitam';
      this.appendSystemChat(
        tableId,
        `Mode Solo VS CPU dimulai! Anda bermain sebagai ${sideLabel} melawan CPU tingkat ${diffMeta.label}.`
      );
    } else if (gameId === OTHELLO_GAME_ID) {
      const sideLabel = humanSeatIndex === 0 ? 'Hitam (jalan pertama)' : 'Putih';
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Othello dimulai! Anda bermain sebagai ${sideLabel} melawan CPU tingkat ${diffMeta.label}.`
      );
    } else if (gameId === CONNECT_FOUR_GAME_ID) {
      const sideLabel = humanSeatIndex === 0 ? 'Merah Metalik (jalan pertama)' : 'Kuning Emas';
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Connect Four dimulai! Anda bermain sebagai ${sideLabel} melawan CPU tingkat ${diffMeta.label}.`
      );
    } else if (gameId === DOMINO_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Domino Gaple dimulai! Anda melawan ${botCount} CPU (${diffMeta.label}) · Gratis & Non-Judi.`
      );
    } else if (gameId === COLOR_CARDS_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Kartu Warna dimulai! Anda melawan ${botCount} CPU (${diffMeta.label}) · Gratis & Non-Judi.`
      );
    } else if (gameId === BLACKJACK_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo Blackjack dimulai! Anda bersama ${botCount} teman meja CPU (${diffMeta.label}) melawan Dealer.`
      );
    } else if (gameId === POKER_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo Texas Hold'em Poker dimulai! Anda melawan ${botCount} CPU (${diffMeta.label}) · Blinds $1/$2.`
      );
    } else if (gameId === LUDO_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Ludo dimulai! Anda melawan ${botCount} CPU (${diffMeta.label}) · Gratis & Non-Judi.`
      );
    } else if (gameId === SNAKES_LADDERS_GAME_ID) {
      this.appendSystemChat(
        tableId,
        `Mode Solo 3D Ular Tangga dimulai! Anda melawan ${botCount} CPU (${diffMeta.label}) · Gratis & Non-Judi.`
      );
    } else {
      this.appendSystemChat(
        tableId,
        `Mode Solo VS CPU dimulai! Lawan: ${botCount}x CPU tingkat ${diffMeta.label}.`
      );
    }

    table.engine.startGame();

    const joined = this.buildJoinedPayload(table, humanSeatIndex, false);
    this.emitGameStateToSocket(player.socketId, table, humanSeatIndex);
    return { ok: true, joined };
  }

  setTableTimerPaused(
    tableId: string,
    playerId: string,
    paused: boolean,
    reason?: string
  ): { ok: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const seat = this.findPlayerSeat(table, playerId);
    if (!seat) return { ok: false, error: 'Hanya pemain di meja yang dapat menjeda timer.' };

    if (paused) {
      table.pausedBy.add(playerId);
    } else {
      table.pausedBy.delete(playerId);
    }

    table.engine.setTimerPaused?.(table.pausedBy.size > 0, reason);
    return { ok: true };
  }

  spectateTable(
    tableId: string,
    player: ConnectedPlayer
  ): { ok: boolean; joined?: TableJoinedPayload; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    if (player.activeTableId && player.activeTableId !== tableId) {
      this.leaveTable(player.playerId, player.socketId);
    } else if (player.activeTableId === tableId) {
      const seat = this.findPlayerSeat(table, player.playerId);
      if (seat) {
        this.leaveTable(player.playerId, player.socketId);
      }
    }

    table.spectators.add(player.playerId);
    this.sessions.setActiveTable(player.playerId, tableId);
    this.sessions.setRoom(player.playerId, getRoomForGame(table.gameId));
    this.joinSocketRoom(player.socketId, tableId);

    const joined = this.buildJoinedPayload(table, null, true);
    this.emitGameStateToSocket(player.socketId, table, null);
    this.broadcastTableUpdate(tableId);
    this.broadcastHallOverview();
    return { ok: true, joined };
  }

  leaveTable(playerId: string, socketId?: string): void {
    this.clearBankruptLock(playerId);
    for (const table of Array.from(this.tables.values())) {
      const seat = this.findPlayerSeat(table, playerId);
      const wasSpectator = table.spectators.delete(playerId);

      if (!seat && !wasSpectator) continue;

      if (table.pausedBy.delete(playerId)) {
        table.engine.setTimerPaused?.(table.pausedBy.size > 0);
      }

      if (socketId) {
        this.leaveSocketRoom(socketId, table.tableId);
      }

      if (seat) {
        // Kembalikan taruhan pending (sebelum deal) sebelum kursi dilepas / dikonversi ke bot / meja solo dihapus
        table.engine.refundPendingBet?.(playerId);

        const nick = seat.nickname || 'Pemain';
        const phase = table.engine.getPhase();
        const otherHumansOnline = table.seats.some(
          (s) => s.seatIndex !== seat.seatIndex && s.playerId !== null && !s.isBot && s.connected
        );

        if (phase === 'playing' && otherHumansOnline && !table.isSoloTable) {
          // Konversi sementara ke bot takeover agar permainan pemain lain tidak terhenti
          seat.isBot = true;
          seat.botTakeover = false;
          seat.botDifficulty = table.cpuDifficulty ?? 'medium';
          seat.connected = true;
          seat.playerId = `bot:${table.tableId}:${seat.seatIndex}`;
          seat.nickname = getBotSeatName(table.gameId, seat.seatIndex);
          seat.avatarConfig = generateRandomAvatarConfig(`${table.tableId}:${seat.seatIndex}:${Date.now()}`);
          table.engine.syncSeats(this.toSeatInfos(table));
          table.engine.onSeatControlChanged(seat.seatIndex, true);
          this.appendSystemChat(
            table.tableId,
            `${nick} meninggalkan meja. ${seat.nickname} mengambil alih kursi.`
          );
        } else {
          seat.playerId = null;
          seat.nickname = null;
          seat.avatarConfig = undefined;
          seat.isBot = false;
          seat.botTakeover = false;
          seat.botDifficulty = undefined;
          seat.connected = false;
          if (!otherHumansOnline) {
            this.resetTableIfEmpty(table);
          } else {
            table.engine.syncSeats(this.toSeatInfos(table));
            this.appendSystemChat(table.tableId, `${nick} meninggalkan meja.`);
          }
        }
      }

      this.sessions.setActiveTable(playerId, null);
      if (this.tables.has(table.tableId)) {
        this.broadcastTableUpdate(table.tableId);
        this.broadcastGameState(table.tableId);
      }
      if (!table.isSoloTable) {
        this.broadcastHallOverview();
      }
    }
  }

  fillWithBots(
    tableId: string,
    difficulty: CpuDifficulty = 'medium',
    requesterPlayerId?: string
  ): { ok: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    if (requesterPlayerId) {
      const requesterSeat = this.findPlayerSeat(table, requesterPlayerId);
      if (!requesterSeat) {
        return {
          ok: false,
          error: 'Hanya pemain yang sedang duduk di meja ini yang dapat menambahkan Bot AI.',
        };
      }
    } else if (this.countConnectedHumans(table) === 0 && !table.seats.some((s) => s.playerId !== null && !s.isBot)) {
      return { ok: false, error: 'Meja kosong — silakan duduk terlebih dahulu.' };
    }

    const diffMeta = CPU_DIFFICULTY_META[difficulty] ?? CPU_DIFFICULTY_META.medium;
    let added = 0;
    for (const seat of table.seats) {
      if (seat.playerId === null) {
        seat.playerId = `bot:${tableId}:${seat.seatIndex}`;
        seat.nickname = getBotSeatName(table.gameId, seat.seatIndex);
        seat.avatarConfig = generateRandomAvatarConfig(`${tableId}:${seat.seatIndex}:${Date.now()}:${added}`);
        seat.isBot = true;
        seat.botTakeover = false;
        seat.botDifficulty = difficulty;
        seat.connected = true;
        added += 1;
      }
    }

    if (added === 0 && table.engine.getPhase() !== 'waiting') {
      return { ok: true };
    }

    table.cpuDifficulty = difficulty;
    table.engine.syncSeats(this.toSeatInfos(table));
    if (added > 0) {
      this.appendSystemChat(
        tableId,
        `${added} CPU AI (${diffMeta.shortLabel}) ditambahkan untuk mengisi kursi kosong.`
      );
    }

    if (table.engine.getPhase() === 'waiting' && table.engine.canStart()) {
      table.engine.startGame();
    } else {
      this.broadcastTableUpdate(tableId);
      this.broadcastGameState(tableId);
      if (!table.isSoloTable) {
        this.broadcastHallOverview();
      }
    }
    return { ok: true };
  }

  startNextRound(tableId: string, playerId: string): { ok: boolean; error?: string } {
    if (this.bankruptLocks.has(playerId)) {
      return { ok: false, error: 'Saldo Anda $0 — Bodyguard sedang mengawal Anda keluar.' };
    }
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const seat = this.findPlayerSeat(table, playerId);
    if (!seat) {
      return { ok: false, error: 'Hanya pemain yang duduk di meja yang dapat memulai ronde baru.' };
    }

    if (table.engine.getPhase() !== 'round_end') {
      return { ok: false, error: 'Ronde saat ini belum selesai.' };
    }

    if (isCasinoGame(table.gameId) && this.wallets.getBalance(playerId) <= 0) {
      return { ok: false, error: CASINO_DOOR_GUARD_MESSAGE };
    }

    // Pastikan kursi pemain yang terputus atau kehabisan saldo ($0) di kasino diisi Bot agar ronde baru lancar
    for (const s of table.seats) {
      const isBankruptCasinoHuman =
        s.playerId !== null &&
        !s.isBot &&
        isCasinoGame(table.gameId) &&
        (this.bankruptLocks.has(s.playerId) || this.wallets.getBalance(s.playerId) <= 0);
      if ((s.playerId !== null && !s.isBot && !s.connected) || isBankruptCasinoHuman) {
        s.playerId = `bot:${tableId}:${s.seatIndex}`;
        s.nickname = getBotSeatName(table.gameId, s.seatIndex);
        s.avatarConfig = generateRandomAvatarConfig(`${tableId}:${s.seatIndex}:${Date.now()}`);
        s.isBot = true;
        s.botTakeover = false;
        s.connected = true;
      }
    }

    table.engine.syncSeats(this.toSeatInfos(table));
    table.engine.startNextRound();
    return { ok: true };
  }

  handleGameAction(tableId: string, playerId: string, action: unknown): GameActionResult {
    if (this.bankruptLocks.has(playerId)) {
      return { ok: false, error: 'Saldo Anda $0 — Bodyguard sedang mengawal Anda keluar.' };
    }
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const seat = this.findPlayerSeat(table, playerId);
    if (!seat) return { ok: false, error: 'Hanya pemain aktif yang dapat mengirim aksi.' };

    return table.engine.handleAction(seat.seatIndex, action);
  }

  handlePlayerDisconnect(playerId: string): void {
    this.clearBankruptLock(playerId);
    for (const table of Array.from(this.tables.values())) {
      const wasSpectator = table.spectators.delete(playerId);
      const seat = this.findPlayerSeat(table, playerId);

      if (!seat && !wasSpectator) continue;

      if (table.pausedBy.delete(playerId)) {
        table.engine.setTimerPaused?.(table.pausedBy.size > 0);
      }

      if (seat) {
        const phase = table.engine.getPhase();
        if (table.isSoloTable) {
          table.engine.refundPendingBet?.(playerId);
          this.resetTableIfEmpty(table);
        } else if (phase === 'playing') {
          seat.connected = false;
          seat.botTakeover = true;
          seat.botDifficulty = table.cpuDifficulty ?? 'medium';
          table.engine.syncSeats(this.toSeatInfos(table));
          table.engine.onSeatControlChanged(seat.seatIndex, true);
          this.appendSystemChat(
            table.tableId,
            `${seat.nickname} terputus — Bot AI mengambil alih sementara.`
          );
          if (this.countConnectedHumans(table) === 0) {
            this.scheduleTableCleanup(table);
          }
        } else {
          const nick = seat.nickname || 'Pemain';
          seat.playerId = null;
          seat.nickname = null;
          seat.avatarConfig = undefined;
          seat.isBot = false;
          seat.botTakeover = false;
          seat.botDifficulty = undefined;
          seat.connected = false;
          table.engine.syncSeats(this.toSeatInfos(table));
          this.appendSystemChat(table.tableId, `${nick} terputus dari meja.`);
          if (this.countConnectedHumans(table) === 0) {
            this.resetTableIfEmpty(table);
          }
        }
      }

      if (this.tables.has(table.tableId)) {
        this.broadcastTableUpdate(table.tableId);
        this.broadcastGameState(table.tableId);
      }
      if (!table.isSoloTable) {
        this.broadcastHallOverview();
      }
    }
  }

  handlePlayerReconnect(
    playerId: string,
    socketId: string,
    nickname: string,
    avatarConfig?: AvatarConfig
  ): TableJoinedPayload | null {
    for (const table of this.tables.values()) {
      const seat = this.findPlayerSeat(table, playerId);
      if (!seat) continue;

      if (isCasinoGame(table.gameId) && this.wallets.getBalance(playerId) <= 0) {
        // Jangan dudukkan kembali ke meja VIP Casino jika saldo sudah $0
        this.leaveTable(playerId, socketId);
        return null;
      }

      this.clearCleanupTimer(table);
      seat.connected = true;
      seat.botTakeover = false;
      seat.nickname = nickname;
      if (avatarConfig) {
        seat.avatarConfig = avatarConfig;
      }
      this.sessions.setActiveTable(playerId, table.tableId);
      this.sessions.setRoom(playerId, getRoomForGame(table.gameId));
      this.joinSocketRoom(socketId, table.tableId);
      table.engine.syncSeats(this.toSeatInfos(table));
      table.engine.onSeatControlChanged(seat.seatIndex, false);
      this.appendSystemChat(table.tableId, `${nickname} terhubung kembali!`);

      const joined = this.buildJoinedPayload(table, seat.seatIndex, false);
      this.emitGameStateToSocket(socketId, table, seat.seatIndex);
      this.broadcastTableUpdate(table.tableId);
      this.broadcastHallOverview();
      return joined;
    }
    return null;
  }

  getPlayerSeatIndex(tableId: string, playerId: string): SeatIndex | null {
    const table = this.tables.get(tableId);
    if (!table) return null;
    const seat = this.findPlayerSeat(table, playerId);
    return seat ? seat.seatIndex : null;
  }

  syncPlayerAvatarInTables(playerId: string, nickname: string, avatarConfig: AvatarConfig): void {
    for (const table of this.tables.values()) {
      const seat = this.findPlayerSeat(table, playerId);
      if (!seat) continue;
      seat.nickname = nickname;
      seat.avatarConfig = avatarConfig;
      table.engine.syncSeats(this.toSeatInfos(table));
      this.broadcastTableUpdate(table.tableId);
      if (!table.isSoloTable) {
        this.broadcastHallOverview();
      }
    }
  }

  destroyAll(): void {
    for (const timer of this.bankruptLocks.values()) {
      clearTimeout(timer);
    }
    this.bankruptLocks.clear();
    for (const table of this.tables.values()) {
      this.clearCleanupTimer(table);
      table.engine.destroy();
    }
  }
}
