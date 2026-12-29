import http from 'http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  ClientToServerEvents,
  MAHJONG_GAME_ID,
  ServerToClientEvents,
} from '@3dgames/shared';
import { config, isOriginAllowed } from './config';
import { CasinoWalletManager } from './core/CasinoWalletManager';
import { GameRegistry } from './core/GameRegistry';
import { SessionManager } from './core/SessionManager';
import { attachSocketRouter } from './core/SocketRouter';
import { TableConfigItem, TableManager } from './core/TableManager';
import { blackjackGameDefinition } from './games/blackjack';
import { capsaBantingGameDefinition } from './games/capsa-banting';
import { chessGameDefinition } from './games/chess';
import { mahjongGameDefinition } from './games/mahjong';

const app = express();

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    callback(null, isOriginAllowed(origin));
  },
  methods: ['GET', 'POST'],
  credentials: true,
};

// Konfigurasi CORS dinamis dari env CLIENT_ORIGIN
app.use(cors(corsOptions));
app.use(express.json());

// Registrasi plugin game ke GameRegistry
const registry = new GameRegistry();
registry.registerGame(mahjongGameDefinition);
registry.registerGame(chessGameDefinition);
registry.registerGame(blackjackGameDefinition);
registry.registerGame(capsaBantingGameDefinition);
registry.registerComingSoon({
  id: 'poker-3d',
  name: '3D Poker',
  subtitle: "Texas Hold'em Kasual",
  description: 'Meja poker oval 3D dengan chip animasi dan putaran taruhan cepat untuk 6 pemain.',
  status: 'coming_soon',
  seatsPerTable: 6,
  minPlayers: 2,
  maxPlayers: 6,
  badge: 'COMING SOON',
  accentColor: '#3b82f6',
});

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  transports: ['websocket', 'polling'],
  cors: corsOptions,
});

const sessions = new SessionManager();
const wallets = new CasinoWalletManager();

// Inisialisasi meja per ruangan Grand Resort Hub:
// - Classic Board Lounge: 2 Meja Catur + 2 Meja Mahjong
// - Card Club Room: 2 Meja Capsa Banting
// - VIP Casino Room: 2 Meja Blackjack (area siap untuk 2 Meja Poker)
const mahjongTables: TableConfigItem[] = Array.from({ length: config.tableCount }, (_, i) => ({
  tableId: `table-${i + 1}`,
  name: `Meja Mahjong ${i + 1}`,
  gameId: MAHJONG_GAME_ID,
}));

const chessTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `chess-table-${i + 1}`,
  name: `Meja Catur ${i + 1}`,
  gameId: CHESS_GAME_ID,
}));

const blackjackTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `blackjack-table-${i + 1}`,
  name: `Meja Blackjack ${i + 1}`,
  gameId: BLACKJACK_GAME_ID,
}));

const capsaBantingTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `capsa-table-${i + 1}`,
  name: `Meja Capsa ${i + 1}`,
  gameId: CAPSA_BANTING_GAME_ID,
}));

const initialTables: TableConfigItem[] = [
  ...mahjongTables,
  ...chessTables,
  ...blackjackTables,
  ...capsaBantingTables,
];

const tables = new TableManager(io, registry, sessions, wallets, initialTables);
attachSocketRouter(io, sessions, tables, wallets);

// Health check untuk Render / Docker
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    uptime: Math.floor(process.uptime()),
    tables: tables.getHealthTables(),
    players: sessions.getOnlineCount(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    name: '3DGamesRepos Server',
    status: 'running',
    games: registry.listCatalog().map((g) => ({ id: g.id, name: g.name, status: g.status })),
    tableCount: config.tableCount,
  });
});

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log(
    `[3DGamesRepos] Server berjalan di http://0.0.0.0:${config.port} | Meja: ${config.tableCount} | CORS: ${config.clientOrigins.join(', ')}`
  );
});

const shutdown = () => {
  console.log('[3DGamesRepos] Mematikan server...');
  tables.destroyAll();
  io.close();
  httpServer.close(() => process.exit(0));
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
