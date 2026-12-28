import { randomUUID } from 'crypto';
import {
  BaseGameEngine,
  ChatMessage,
  ClientToServerEvents,
  GameActionResult,
  SeatIndex,
  SeatInfo,
  ServerToClientEvents,
  SessionOverview,
  TableJoinedPayload,
  TableStatus,
  TableSummary,
} from '@3dgames/shared';
import { Server } from 'socket.io';
import { config } from '../config';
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
  isBot: boolean;
  botTakeover: boolean;
  connected: boolean;
}

interface ManagedTable {
  tableId: string;
  name: string;
  gameId: string;
  maxSeats: number;
  seats: InternalSeat[];
  spectators: Set<string>;
  chatHistory: ChatMessage[];
  engine: BaseGameEngine;
  cleanupTimer: NodeJS.Timeout | null;
}

const BOT_SEAT_NAMES = ['Bot Timur', 'Bot Selatan', 'Bot Barat', 'Bot Utara'];
const MAX_CHAT_HISTORY = 60;
export const HALL_ROOM = 'hall';

export function tableRoom(tableId: string): string {
  return `table:${tableId}`;
}

export class TableManager {
  private tables = new Map<string, ManagedTable>();
  private io: TypedIO;
  private registry: GameRegistry;
  private sessions: SessionManager;
  private sessionId = 'default-hall';

  constructor(
    io: TypedIO,
    registry: GameRegistry,
    sessions: SessionManager,
    initialTables: TableConfigItem[]
  ) {
    this.io = io;
    this.registry = registry;
    this.sessions = sessions;

    for (const item of initialTables) {
      this.createTable(item);
    }
  }

  private createTable(item: TableConfigItem): void {
    const def = this.registry.getGame(item.gameId);
    if (!def) {
      throw new Error(`Game '${item.gameId}' belum terdaftar untuk meja ${item.tableId}`);
    }

    const maxSeats = def.meta.seatsPerTable;
    const seats: InternalSeat[] = Array.from({ length: maxSeats }, (_, idx) => ({
      seatIndex: idx as SeatIndex,
      playerId: null,
      nickname: null,
      isBot: false,
      botTakeover: false,
      connected: false,
    }));

    const engine = this.registry.createEngine(item.gameId, item.tableId, {
      onStateChange: () => {
        this.broadcastTableUpdate(item.tableId);
        this.broadcastGameState(item.tableId);
        this.broadcastHallOverview();
      },
      onSystemMessage: (text) => {
        this.appendSystemChat(item.tableId, text);
      },
    });

    this.tables.set(item.tableId, {
      tableId: item.tableId,
      name: item.name,
      gameId: item.gameId,
      maxSeats,
      seats,
      spectators: new Set<string>(),
      chatHistory: [],
      engine,
      cleanupTimer: null,
    });
  }

  private toSeatInfos(table: ManagedTable): SeatInfo[] {
    const scores = table.engine.getScores();
    return table.seats.map((seat) => ({
      seatIndex: seat.seatIndex,
      playerId: seat.playerId,
      nickname: seat.nickname,
      isBot: seat.isBot,
      botTakeover: seat.botTakeover,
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
      status: this.getTableStatus(table),
      seats,
      seatedCount,
      humanCount,
      botCount,
      maxSeats: table.maxSeats,
      spectatorCount: table.spectators.size,
    };
  }

  getAllTableSummaries(): TableSummary[] {
    const summaries: TableSummary[] = [];
    for (const tableId of this.tables.keys()) {
      const summary = this.getTableSummary(tableId);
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
    for (const seat of table.seats) {
      seat.playerId = null;
      seat.nickname = null;
      seat.isBot = false;
      seat.botTakeover = false;
      seat.connected = false;
    }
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
    const summary = this.getTableSummary(tableId);
    if (!summary) return;
    this.io.to(tableRoom(tableId)).emit('table:update', summary);
    this.io.to(HALL_ROOM).emit('table:update', summary);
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
  ): { ok: boolean; joined?: TableJoinedPayload; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    // Cek jika pemain sudah duduk di meja ini
    const alreadyHere = this.findPlayerSeat(table, player.playerId);
    if (alreadyHere) {
      alreadyHere.nickname = player.nickname;
      alreadyHere.connected = true;
      alreadyHere.botTakeover = false;
      this.clearCleanupTimer(table);
      this.sessions.setActiveTable(player.playerId, tableId);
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
    targetSeat.isBot = false;
    targetSeat.botTakeover = false;
    targetSeat.connected = true;

    table.spectators.delete(player.playerId);
    this.clearCleanupTimer(table);
    this.sessions.setActiveTable(player.playerId, tableId);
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
  ): { ok: boolean; joined?: TableJoinedPayload; error?: string } {
    const candidates = Array.from(this.tables.values()).filter((t) =>
      gameId ? t.gameId === gameId : true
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
    this.joinSocketRoom(player.socketId, tableId);

    const joined = this.buildJoinedPayload(table, null, true);
    this.emitGameStateToSocket(player.socketId, table, null);
    this.broadcastTableUpdate(tableId);
    this.broadcastHallOverview();
    return { ok: true, joined };
  }

  leaveTable(playerId: string, socketId?: string): void {
    for (const table of this.tables.values()) {
      const seat = this.findPlayerSeat(table, playerId);
      const wasSpectator = table.spectators.delete(playerId);

      if (!seat && !wasSpectator) continue;

      if (socketId) {
        this.leaveSocketRoom(socketId, table.tableId);
      }

      if (seat) {
        const nick = seat.nickname || 'Pemain';
        const phase = table.engine.getPhase();
        const otherHumansOnline = table.seats.some(
          (s) => s.seatIndex !== seat.seatIndex && s.playerId !== null && !s.isBot && s.connected
        );

        if (phase === 'playing' && otherHumansOnline) {
          // Konversi sementara ke bot takeover agar permainan pemain lain tidak terhenti
          seat.isBot = true;
          seat.botTakeover = false;
          seat.connected = false;
          seat.playerId = `bot:${table.tableId}:${seat.seatIndex}`;
          seat.nickname = BOT_SEAT_NAMES[seat.seatIndex] || `Bot ${seat.seatIndex + 1}`;
          table.engine.syncSeats(this.toSeatInfos(table));
          table.engine.onSeatControlChanged(seat.seatIndex, true);
          this.appendSystemChat(
            table.tableId,
            `${nick} meninggalkan meja. ${seat.nickname} mengambil alih kursi.`
          );
        } else {
          seat.playerId = null;
          seat.nickname = null;
          seat.isBot = false;
          seat.botTakeover = false;
          seat.connected = false;
          table.engine.syncSeats(this.toSeatInfos(table));
          this.appendSystemChat(table.tableId, `${nick} meninggalkan meja.`);
          if (!otherHumansOnline) {
            this.resetTableIfEmpty(table);
          }
        }
      }

      this.sessions.setActiveTable(playerId, null);
      this.broadcastTableUpdate(table.tableId);
      this.broadcastGameState(table.tableId);
      this.broadcastHallOverview();
    }
  }

  fillWithBots(tableId: string): { ok: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    let added = 0;
    for (const seat of table.seats) {
      if (seat.playerId === null) {
        seat.playerId = `bot:${tableId}:${seat.seatIndex}`;
        seat.nickname = BOT_SEAT_NAMES[seat.seatIndex] || `Bot ${seat.seatIndex + 1}`;
        seat.isBot = true;
        seat.botTakeover = false;
        seat.connected = true;
        added += 1;
      }
    }

    if (added === 0 && table.engine.getPhase() !== 'waiting') {
      return { ok: true };
    }

    table.engine.syncSeats(this.toSeatInfos(table));
    if (added > 0) {
      this.appendSystemChat(tableId, `${added} Bot AI ditambahkan untuk mengisi kursi kosong.`);
    }

    if (table.engine.getPhase() === 'waiting' && table.engine.canStart()) {
      table.engine.startGame();
    } else {
      this.broadcastTableUpdate(tableId);
      this.broadcastGameState(tableId);
      this.broadcastHallOverview();
    }
    return { ok: true };
  }

  startNextRound(tableId: string, playerId: string): { ok: boolean; error?: string } {
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const seat = this.findPlayerSeat(table, playerId);
    if (!seat) {
      return { ok: false, error: 'Hanya pemain yang duduk di meja yang dapat memulai ronde baru.' };
    }

    if (table.engine.getPhase() !== 'round_end') {
      return { ok: false, error: 'Ronde saat ini belum selesai.' };
    }

    // Pastikan kursi pemain yang terputus diisi Bot agar ronde baru berjalan lancar
    for (const s of table.seats) {
      if (s.playerId !== null && !s.isBot && !s.connected) {
        s.playerId = `bot:${tableId}:${s.seatIndex}`;
        s.nickname = BOT_SEAT_NAMES[s.seatIndex] || `Bot ${s.seatIndex + 1}`;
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
    const table = this.tables.get(tableId);
    if (!table) return { ok: false, error: 'Meja tidak ditemukan.' };

    const seat = this.findPlayerSeat(table, playerId);
    if (!seat) return { ok: false, error: 'Hanya pemain aktif yang dapat mengirim aksi.' };

    return table.engine.handleAction(seat.seatIndex, action);
  }

  handlePlayerDisconnect(playerId: string): void {
    for (const table of this.tables.values()) {
      const wasSpectator = table.spectators.delete(playerId);
      const seat = this.findPlayerSeat(table, playerId);

      if (!seat && !wasSpectator) continue;

      if (seat) {
        const phase = table.engine.getPhase();
        if (phase === 'playing') {
          seat.connected = false;
          seat.botTakeover = true;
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
          seat.isBot = false;
          seat.botTakeover = false;
          seat.connected = false;
          table.engine.syncSeats(this.toSeatInfos(table));
          this.appendSystemChat(table.tableId, `${nick} terputus dari meja.`);
          if (this.countConnectedHumans(table) === 0) {
            this.resetTableIfEmpty(table);
          }
        }
      }

      this.broadcastTableUpdate(table.tableId);
      this.broadcastGameState(table.tableId);
      this.broadcastHallOverview();
    }
  }

  handlePlayerReconnect(playerId: string, socketId: string, nickname: string): TableJoinedPayload | null {
    for (const table of this.tables.values()) {
      const seat = this.findPlayerSeat(table, playerId);
      if (!seat) continue;

      this.clearCleanupTimer(table);
      seat.connected = true;
      seat.botTakeover = false;
      seat.nickname = nickname;
      this.sessions.setActiveTable(playerId, table.tableId);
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

  destroyAll(): void {
    for (const table of this.tables.values()) {
      this.clearCleanupTimer(table);
      table.engine.destroy();
    }
  }
}
