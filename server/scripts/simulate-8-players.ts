import { io, Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  MahjongClientState,
  SeatIndex,
  ServerToClientEvents,
} from '@3dgames/shared';
import { chooseBestClaim, chooseBestDiscard } from '../src/games/mahjong/MahjongBotAI';

type SimSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL = (process.env.SERVER_URL || 'http://localhost:3001').replace(/\/+$/, '');
const TIMEOUT_MS = 60_000;

interface SimBot {
  playerId: string;
  nickname: string;
  tableId: string;
  seatIndex: SeatIndex;
  socket: SimSocket;
  lastActionKey: string;
  chatReceived: string[];
}

interface TableStats {
  discards: number;
  claims: number;
  stateUpdates: number;
  finished: boolean;
  reason: string | null;
  winnerSeat: SeatIndex | null;
  roundScores: Record<SeatIndex, number> | null;
}

function fail(message: string, bots: SimBot[]): never {
  console.error(`\n[FAIL] ${message}`);
  for (const bot of bots) bot.socket.disconnect();
  process.exit(1);
}

async function checkHealth(): Promise<void> {
  const res = await fetch(`${SERVER_URL}/health`);
  if (!res.ok) {
    throw new Error(`Endpoint /health mengembalikan HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok: boolean; tables: Array<{ tableId: string }>; players: number };
  if (!data.ok) throw new Error('/health mengembalikan ok !== true');
  if (!Array.isArray(data.tables) || data.tables.length < 2) {
    throw new Error(`Diharapkan minimal 2 meja, tetapi ditemukan ${data.tables?.length ?? 0}`);
  }
  console.log(`[PASS] GET /health -> ok=true, tables=${data.tables.length}, players=${data.players}`);
}

function connectAndRegister(nickname: string, playerId: string): Promise<SimSocket> {
  return new Promise((resolve, reject) => {
    const socket: SimSocket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnection: false,
      timeout: 10_000,
    });

    socket.on('connect', () => {
      socket.emit('player:register', { playerId, nickname }, (res) => {
        if (!res?.ok) {
          reject(new Error(`Gagal registrasi ${nickname}: ${res?.error}`));
          return;
        }
        resolve(socket);
      });
    });

    socket.on('connect_error', (err) => {
      reject(new Error(`Gagal koneksi ${nickname}: ${err.message}`));
    });
  });
}

function sitBot(bot: SimBot): Promise<void> {
  return new Promise((resolve, reject) => {
    bot.socket.emit('table:sit', { tableId: bot.tableId, seatIndex: bot.seatIndex }, (res) => {
      if (!res?.ok) {
        reject(new Error(`Gagal mendudukkan ${bot.nickname} di ${bot.tableId} kursi ${bot.seatIndex}: ${res?.error}`));
        return;
      }
      resolve();
    });
  });
}

async function main(): Promise<void> {
  console.log(`=== 3DGamesRepos: Simulasi 8 Pemain di 2 Meja (${SERVER_URL}) ===`);
  const bots: SimBot[] = [];

  await checkHealth();

  const stats: Record<string, TableStats> = {
    'table-1': {
      discards: 0,
      claims: 0,
      stateUpdates: 0,
      finished: false,
      reason: null,
      winnerSeat: null,
      roundScores: null,
    },
    'table-2': {
      discards: 0,
      claims: 0,
      stateUpdates: 0,
      finished: false,
      reason: null,
      winnerSeat: null,
      roundScores: null,
    },
  };

  let privacyViolations = 0;
  let roomLeakViolations = 0;

  // Buat 8 socket bot (4 di table-1, 4 di table-2)
  for (let i = 0; i < 8; i++) {
    const tableId = i < 4 ? 'table-1' : 'table-2';
    const seatIndex = (i % 4) as SeatIndex;
    const nickname = `SimBot-${i + 1}`;
    const playerId = `sim-bot-${i + 1}-${Date.now()}`;
    const socket = await connectAndRegister(nickname, playerId);

    const bot: SimBot = {
      playerId,
      nickname,
      tableId,
      seatIndex,
      socket,
      lastActionKey: '',
      chatReceived: [],
    };
    bots.push(bot);

    socket.on('table:chat', (msg) => {
      if (msg.tableId !== bot.tableId) {
        roomLeakViolations += 1;
        fail(
          `Kebocoran chat lintas meja! ${bot.nickname} (${bot.tableId}) menerima chat dari ${msg.tableId}`,
          bots
        );
      }
      if (!msg.isSystem) {
        bot.chatReceived.push(msg.text);
      }
    });

    socket.on('game:state', (payload) => {
      if (payload.tableId !== bot.tableId) {
        roomLeakViolations += 1;
        fail(
          `Kebocoran game:state lintas meja! ${bot.nickname} (${bot.tableId}) menerima state dari ${payload.tableId}`,
          bots
        );
      }

      const state = payload.state as MahjongClientState;
      const tableStat = stats[bot.tableId];
      tableStat.stateUpdates += 1;

      if (state.phase === 'playing') {
        // Verifikasi Anti-Cheat: isi tangan pemain lain WAJIB kosong
        for (const s of state.seats) {
          if (s.seatIndex !== bot.seatIndex && s.hand.length > 0) {
            privacyViolations += 1;
            fail(
              `Pelanggaran Anti-Cheat di ${bot.tableId}: ${bot.nickname} menerima ${s.hand.length} ubin kursi ${s.seatIndex}!`,
              bots
            );
          }
        }

        const mySeat = state.seats[bot.seatIndex];

        // Respons klaim jika ada
        if (state.subPhase === 'claim' && state.availableClaims && state.availableClaims.length > 0) {
          const actionKey = `claim:${state.roundNumber}:${state.wallRemaining}:${state.lastDiscard?.tile.id}`;
          if (bot.lastActionKey !== actionKey) {
            bot.lastActionKey = actionKey;
            const choice = chooseBestClaim(mySeat.hand, mySeat.melds, state.availableClaims);
            if (choice.claimType !== 'pass') tableStat.claims += 1;
            bot.socket.emit('game:action', {
              tableId: bot.tableId,
              action: { type: 'claim', ...choice },
            });
          }
          return;
        }

        // Giliran discard / self_hu
        if (state.subPhase === 'discard' && state.currentTurn === bot.seatIndex) {
          const actionKey = `discard:${state.roundNumber}:${state.wallRemaining}:${mySeat.hand.length}:${mySeat.discards.length}`;
          if (bot.lastActionKey !== actionKey) {
            bot.lastActionKey = actionKey;

            if (state.canSelfHu) {
              bot.socket.emit('game:action', {
                tableId: bot.tableId,
                action: { type: 'self_hu' },
              });
              return;
            }

            if (mySeat.hand.length > 0) {
              const tileId = chooseBestDiscard(mySeat.hand);
              tableStat.discards += 1;
              bot.socket.emit('game:action', {
                tableId: bot.tableId,
                action: { type: 'discard', tileId },
              });
            }
          }
        }
      } else if (state.phase === 'round_end' && !tableStat.finished) {
        tableStat.finished = true;
        tableStat.reason = state.roundResult?.reason ?? 'unknown';
        tableStat.winnerSeat = state.roundResult?.winnerSeat ?? null;
        tableStat.roundScores = state.roundResult?.totals ?? null;
        console.log(
          `[DONE] ${bot.tableId} selesai! Alasan=${tableStat.reason}, PemenangKursi=${tableStat.winnerSeat}, Discards=${tableStat.discards}, Claims=${tableStat.claims}`
        );
      }
    });
  }

  // Dudukkan semua 8 bot serentak (kursi 0..3 di table-1 dan table-2)
  await Promise.all(bots.map((b) => sitBot(b)));
  console.log('[PASS] 8 bot berhasil duduk di table-1 (4/4) & table-2 (4/4).');

  // Uji isolasi chat room: kirim chat di table-1 dan pastikan table-2 tidak menerima
  const sentinelChat = `UjiIsolasi-${Date.now()}`;
  await new Promise<void>((resolve, reject) => {
    bots[0].socket.emit('table:chat', { tableId: 'table-1', text: sentinelChat }, (res) => {
      if (!res?.ok) reject(new Error(`Gagal kirim chat: ${res?.error}`));
      else resolve();
    });
  });

  // Tunggu kedua meja menyelesaikan 1 ronde penuh secara bersamaan
  await new Promise<void>((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      if (stats['table-1'].finished && stats['table-2'].finished) {
        clearInterval(timer);
        resolve();
        return;
      }
      if (Date.now() - start > TIMEOUT_MS) {
        clearInterval(timer);
        reject(
          new Error(
            `Timeout (${TIMEOUT_MS}ms). table-1 finished=${stats['table-1'].finished} (discards=${stats['table-1'].discards}), table-2 finished=${stats['table-2'].finished} (discards=${stats['table-2'].discards})`
          )
        );
      }
    }, 150);
  });

  // Verifikasi isolasi chat
  const t1Received = bots.slice(0, 4).every((b) => b.chatReceived.includes(sentinelChat));
  const t2Received = bots.slice(4, 8).some((b) => b.chatReceived.includes(sentinelChat));
  if (!t1Received || t2Received) {
    fail(
      `Uji isolasi chat gagal: table-1 semua terima=${t1Received}, table-2 ada yang terima=${t2Received}`,
      bots
    );
  }

  console.log('[PASS] Isolasi Room (table:chat & game:state): 0 kebocoran lintas meja.');
  console.log('[PASS] Privasi State (Anti-Cheat): 0 pelanggaran (hand pemain lain selalu tersembunyi).');
  console.log('\n=== Ringkasan Simulasi ===');
  for (const [tableId, st] of Object.entries(stats)) {
    console.log(
      `- ${tableId}: reason=${st.reason}, winnerSeat=${st.winnerSeat}, discards=${st.discards}, claims=${st.claims}, updates=${st.stateUpdates}, scores=${JSON.stringify(st.roundScores)}`
    );
  }
  console.log(`\nTotal pelanggaran room=${roomLeakViolations}, privasi=${privacyViolations}`);

  for (const bot of bots) {
    bot.socket.disconnect();
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[ERROR]', err);
  process.exit(1);
});
