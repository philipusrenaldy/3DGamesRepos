import { randomUUID } from 'crypto';
import {
  CASINO_DOOR_GUARD_MESSAGE,
  isValidQuickEmoteId,
  isValidRoomId,
  QUICK_EMOTE_MAP,
} from '@3dgames/shared';
import { CasinoWalletManager } from './CasinoWalletManager';
import { SessionManager } from './SessionManager';
import { HALL_ROOM, TableManager, tableRoom, TypedIO } from './TableManager';

export function attachSocketRouter(
  io: TypedIO,
  sessions: SessionManager,
  tables: TableManager,
  wallets: CasinoWalletManager
): void {
  const lastEmoteAt = new Map<string, number>();

  io.on('connection', (socket) => {
    // Masukkan semua socket ke room hall agar menerima overview & pergerakan lobi real-time
    socket.join(HALL_ROOM);

    const broadcastLobbyPlayer = (playerId: string) => {
      const p = sessions.getByPlayerId(playerId);
      if (!p) return;
      io.to(HALL_ROOM).emit('lobby:player_update', sessions.toLobbyPlayerState(p));
    };

    socket.on('player:register', (payload, ack) => {
      try {
        const rawId = typeof payload?.playerId === 'string' ? payload.playerId.trim().slice(0, 64) : '';
        const playerId = rawId || socket.id;
        const nickname = typeof payload?.nickname === 'string' ? payload.nickname : '';

        // Jika playerId yang sama sudah aktif di tab/socket lama, lepaskan ghost socket lama dari room meja
        const prevSession = sessions.getByPlayerId(playerId);
        if (prevSession && prevSession.socketId !== socket.id) {
          tables.removeSocketFromAllTables(prevSession.socketId);
        }

        const casinoChips = wallets.ensureWallet(playerId);
        const player = sessions.register(
          socket.id,
          playerId,
          nickname,
          payload?.avatarConfig,
          casinoChips
        );
        socket.join(HALL_ROOM);

        // Cek apakah pemain memiliki kursi aktif yang diambil alih Bot sementara
        const activeTable = tables.handlePlayerReconnect(
          player.playerId,
          socket.id,
          player.nickname,
          player.avatarConfig
        );

        const overview = tables.getSessionOverview();
        const lobbyPlayers = sessions.getLobbyPlayers();
        const announcements = tables.getRecentAnnouncements();
        tables.broadcastHallOverview();
        broadcastLobbyPlayer(player.playerId);

        ack?.({
          ok: true,
          player: {
            playerId: player.playerId,
            nickname: player.nickname,
            avatarConfig: player.avatarConfig,
            casinoChips: wallets.getBalance(player.playerId),
          },
          overview,
          activeTable,
          lobbyPlayers,
          announcements,
          roomId: player.roomId,
        });
      } catch (err) {
        ack?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal mendaftarkan pemain.',
        });
      }
    });

    socket.on('player:update_avatar', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Pemain belum terdaftar.' });
        return;
      }
      const updated = sessions.updateAvatar(
        player.playerId,
        payload?.avatarConfig,
        payload?.nickname
      );
      if (!updated) {
        ack?.({ ok: false, error: 'Gagal memperbarui avatar.' });
        return;
      }
      tables.syncPlayerAvatarInTables(updated.playerId, updated.nickname, updated.avatarConfig);
      broadcastLobbyPlayer(updated.playerId);
      ack?.({
        ok: true,
        player: {
          playerId: updated.playerId,
          nickname: updated.nickname,
          avatarConfig: updated.avatarConfig,
          casinoChips: wallets.getBalance(updated.playerId),
        },
      });
    });

    socket.on('player:emote', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Pemain belum terdaftar.' });
        return;
      }
      if (!payload || !isValidQuickEmoteId(payload.emoteId)) {
        ack?.({ ok: false, error: 'Emote tidak valid.' });
        return;
      }
      const now = Date.now();
      const prev = lastEmoteAt.get(player.playerId) ?? 0;
      if (now - prev < 500) {
        ack?.({ ok: false, error: 'Terlalu cepat.' });
        return;
      }
      lastEmoteAt.set(player.playerId, now);

      const def = QUICK_EMOTE_MAP[payload.emoteId];
      const activeTableId = player.activeTableId ?? payload.tableId ?? null;
      const seatIndex = activeTableId
        ? tables.getPlayerSeatIndex(activeTableId, player.playerId)
        : null;

      const emoteEvent = {
        id: randomUUID(),
        playerId: player.playerId,
        nickname: player.nickname,
        emoteId: def.id,
        bubbleText: def.bubbleText,
        kind: def.kind,
        reaction: def.reaction,
        tableId: activeTableId,
        roomId: player.roomId,
        seatIndex,
        timestamp: now,
      };

      if (activeTableId) {
        socket.to(tableRoom(activeTableId)).emit('player:emote', emoteEvent);
      } else {
        socket.to(HALL_ROOM).emit('player:emote', emoteEvent);
      }
      ack?.({ ok: true });
    });

    socket.on('lobby:move', (payload) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player || player.activeTableId !== null || !payload || typeof payload !== 'object') return;
      const hasChips = wallets.getBalance(player.playerId) > 0;
      const rawX = typeof payload.x === 'number' && Number.isFinite(payload.x) ? payload.x : player.x;
      const rawZ = typeof payload.z === 'number' && Number.isFinite(payload.z) ? payload.z : player.z;
      const rawRot =
        typeof payload.rotationY === 'number' && Number.isFinite(payload.rotationY)
          ? payload.rotationY
          : player.rotationY;

      // Cegah masuk VIP Casino Wing tanpa chip baik via roomId maupun koordinat (x >= 8.2, z <= 0.2)
      let safeX = rawX;
      let safeRoomId = payload.roomId;
      if (!hasChips && (safeRoomId === 'vip_casino_room' || (rawX >= 8.2 && rawZ <= 0.2))) {
        safeX = Math.min(rawX, 7.85);
        safeRoomId = player.roomId === 'vip_casino_room' ? 'grand_atrium' : player.roomId;
      }

      const updated = sessions.updateLobbyPosition(
        player.playerId,
        safeX,
        rawZ,
        rawRot,
        Boolean(payload.isMoving),
        safeRoomId
      );
      if (!updated) return;
      socket.to(HALL_ROOM).emit('lobby:player_update', sessions.toLobbyPlayerState(updated));
    });

    socket.on('lobby:change_room', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || !isValidRoomId(payload.roomId)) {
        ack?.({ ok: false, error: 'Ruangan tujuan tidak valid.' });
        return;
      }
      // Penjagaan 2 Bodyguard di pintu VIP Casino Room jika saldo $0
      if (payload.roomId === 'vip_casino_room' && wallets.getBalance(player.playerId) <= 0) {
        ack?.({
          ok: false,
          blockedBySecurity: true,
          error: CASINO_DOOR_GUARD_MESSAGE,
        });
        return;
      }
      sessions.setRoom(player.playerId, payload.roomId);
      broadcastLobbyPlayer(player.playerId);
      ack?.({ ok: true, roomId: payload.roomId });
    });

    socket.on('wallet:get', (ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, casinoChips: 0 });
        return;
      }
      const balance = wallets.getBalance(player.playerId);
      sessions.setCasinoChips(player.playerId, balance);
      ack?.({ ok: true, casinoChips: balance });
    });

    socket.on('wallet:topup', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      const res = wallets.topUpMock(
        player.playerId,
        payload?.amount,
        Boolean(payload?.acknowledgedWarning)
      );
      if (!res.ok) {
        ack?.({ ok: false, casinoChips: res.balance, error: res.error });
        return;
      }
      sessions.setCasinoChips(player.playerId, res.balance);
      tables.clearBankruptLockForPlayer(player.playerId);
      tables.syncPlayerWalletInTables(player.playerId, res.balance);
      socket.emit('wallet:update', { casinoChips: res.balance, reason: 'mock_topup' });
      ack?.({ ok: true, casinoChips: res.balance, added: res.added });
    });

    socket.on('lobby:leave', (ack) => {
      const player = sessions.disconnect(socket.id);
      if (player) {
        lastEmoteAt.delete(player.playerId);
        if (player.activeTableId) {
          io.to(tableRoom(player.activeTableId)).emit('voice:speaking', {
            tableId: player.activeTableId,
            playerId: player.playerId,
            isSpeaking: false,
          });
        }
        tables.leaveTable(player.playerId, socket.id);
        io.to(HALL_ROOM).emit('lobby:player_leave', { playerId: player.playerId });
        tables.broadcastHallOverview();
      }
      ack?.({ ok: true });
    });

    socket.on('hall:join', (ack) => {
      socket.join(HALL_ROOM);
      const overview = tables.getSessionOverview();
      socket.emit('hall:overview', overview);
      socket.emit('lobby:players', sessions.getLobbyPlayers());
      socket.emit('resort:announcements', tables.getRecentAnnouncements());
      ack?.(overview);
    });

    socket.on('table:sit', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload meja tidak valid.' });
        return;
      }
      const res = tables.sitPlayer(payload.tableId, player, payload.seatIndex);
      if (res.ok) broadcastLobbyPlayer(player.playerId);
      ack?.(res);
    });

    socket.on('table:quick_join', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      const res = tables.quickJoin(player, typeof payload?.gameId === 'string' ? payload.gameId : undefined);
      if (res.ok) broadcastLobbyPlayer(player.playerId);
      ack?.(res);
    });

    socket.on('table:start_solo', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      const res = tables.startSoloGame(
        player,
        payload?.gameId,
        payload?.difficulty,
        payload?.preferredSeat,
        payload?.cpuCount
      );
      if (res.ok) broadcastLobbyPlayer(player.playerId);
      ack?.(res);
    });

    socket.on('table:spectate', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload meja tidak valid.' });
        return;
      }
      const res = tables.spectateTable(payload.tableId, player);
      if (res.ok) broadcastLobbyPlayer(player.playerId);
      ack?.(res);
    });

    socket.on('table:leave', (_payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (player) {
        if (player.activeTableId) {
          io.to(tableRoom(player.activeTableId)).emit('voice:speaking', {
            tableId: player.activeTableId,
            playerId: player.playerId,
            isSpeaking: false,
          });
        }
        tables.leaveTable(player.playerId, socket.id);
        broadcastLobbyPlayer(player.playerId);
      }
      ack?.({ ok: true });
    });

    socket.on('table:fill_bots', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload meja tidak valid.' });
        return;
      }
      const res = tables.fillWithBots(payload.tableId, payload.difficulty, player.playerId);
      ack?.(res);
    });

    socket.on('table:pause_timer', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload meja tidak valid.' });
        return;
      }
      const res = tables.setTableTimerPaused(
        payload.tableId,
        player.playerId,
        Boolean(payload.paused),
        typeof payload.reason === 'string' ? payload.reason : undefined
      );
      ack?.(res);
    });

    socket.on('table:start_next_round', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload meja tidak valid.' });
        return;
      }
      const res = tables.startNextRound(payload.tableId, player.playerId);
      ack?.(res);
    });

    socket.on('table:chat', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string' || typeof payload.text !== 'string') {
        ack?.({ ok: false, error: 'Payload chat tidak valid.' });
        return;
      }
      const res = tables.handleChat(payload.tableId, player, payload.text);
      ack?.(res);
    });

    socket.on('game:action', (payload, ack) => {
      const player = sessions.getBySocketId(socket.id);
      if (!player) {
        ack?.({ ok: false, error: 'Silakan masuk dengan nickname terlebih dahulu.' });
        return;
      }
      if (!payload || typeof payload.tableId !== 'string') {
        ack?.({ ok: false, error: 'Payload aksi tidak valid.' });
        return;
      }
      const res = tables.handleGameAction(payload.tableId, player.playerId, payload.action);
      ack?.(res);
    });

    // === WebRTC Voice Chat Signaling (Khusus 2-4 pemain yang duduk di meja yang sama) ===
    const forwardVoiceSignal = <T extends 'voice:offer' | 'voice:answer' | 'voice:ice-candidate'>(
      eventName: T,
      payload: { tableId?: string; targetPlayerId?: string; sdp?: unknown; candidate?: unknown }
    ) => {
      const sender = sessions.getBySocketId(socket.id);
      if (!sender || !payload?.tableId || !payload?.targetPlayerId) return;
      if (sender.playerId === payload.targetPlayerId) return;
      if (!tables.isPlayerSeatedAtTable(payload.tableId, sender.playerId)) return;
      if (!tables.isPlayerSeatedAtTable(payload.tableId, payload.targetPlayerId)) return;

      const targetSession = sessions.getByPlayerId(payload.targetPlayerId);
      if (!targetSession) return;
      const targetSocket = io.sockets.sockets.get(targetSession.socketId);
      if (!targetSocket) return;

      if (eventName === 'voice:offer') {
        targetSocket.emit('voice:offer', {
          tableId: payload.tableId,
          targetPlayerId: payload.targetPlayerId,
          fromPlayerId: sender.playerId,
          sdp: payload.sdp,
        });
      } else if (eventName === 'voice:answer') {
        targetSocket.emit('voice:answer', {
          tableId: payload.tableId,
          targetPlayerId: payload.targetPlayerId,
          fromPlayerId: sender.playerId,
          sdp: payload.sdp,
        });
      } else if (eventName === 'voice:ice-candidate') {
        targetSocket.emit('voice:ice-candidate', {
          tableId: payload.tableId,
          targetPlayerId: payload.targetPlayerId,
          fromPlayerId: sender.playerId,
          candidate: payload.candidate,
        });
      }
    };

    socket.on('voice:offer', (payload) => forwardVoiceSignal('voice:offer', payload));
    socket.on('voice:answer', (payload) => forwardVoiceSignal('voice:answer', payload));
    socket.on('voice:ice-candidate', (payload) =>
      forwardVoiceSignal('voice:ice-candidate', payload)
    );

    socket.on('voice:speaking', (payload) => {
      const sender = sessions.getBySocketId(socket.id);
      if (!sender || !payload?.tableId) return;
      if (!tables.isPlayerSeatedAtTable(payload.tableId, sender.playerId)) return;
      io.to(tableRoom(payload.tableId)).emit('voice:speaking', {
        tableId: payload.tableId,
        playerId: sender.playerId,
        isSpeaking: Boolean(payload.isSpeaking),
      });
    });

    socket.on('disconnect', () => {
      const player = sessions.disconnect(socket.id);
      if (player) {
        lastEmoteAt.delete(player.playerId);
        if (player.activeTableId) {
          io.to(tableRoom(player.activeTableId)).emit('voice:speaking', {
            tableId: player.activeTableId,
            playerId: player.playerId,
            isSpeaking: false,
          });
        }
        tables.handlePlayerDisconnect(player.playerId);
        io.to(HALL_ROOM).emit('lobby:player_leave', { playerId: player.playerId });
      }
      tables.broadcastHallOverview();
    });
  });
}
