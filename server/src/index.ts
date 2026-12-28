import http from 'http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { ClientToServerEvents, MAHJONG_GAME_ID, ServerToClientEvents } from '@3dgames/shared';
import { config, isOriginAllowed } from './config';
import { GameRegistry } from './core/GameRegistry';
import { SessionManager } from './core/SessionManager';
import { attachSocketRouter } from './core/SocketRouter';
import { TableConfigItem, TableManager } from './core/TableManager';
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
registry.registerComingSoon({
  id: 'chess-3d',
  name: '3D Catur',
  subtitle: 'Duel Strategi Klasik',
  description: 'Pertandingan catur 3D head-to-head dengan papan kayu marmer dan mode penonton.',
  status: 'coming_soon',
  seatsPerTable: 2,
  minPlayers: 2,
  maxPlayers: 2,
  badge: 'COMING SOON',
  accentColor: '#f59e0b',
});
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

// Inisialisasi meja dari env TABLE_COUNT (default: 2 meja Mahjong = 8 pemain aktif)
const initialTables: TableConfigItem[] = Array.from({ length: config.tableCount }, (_, i) => ({
  tableId: `table-${i + 1}`,
  name: `Meja ${i + 1}`,
  gameId: MAHJONG_GAME_ID,
}));

const tables = new TableManager(io, registry, sessions, initialTables);
attachSocketRouter(io, sessions, tables);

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
