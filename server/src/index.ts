import http from 'http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  ClientToServerEvents,
  COLOR_CARDS_GAME_ID,
  CONNECT_FOUR_GAME_ID,
  DOMINO_GAME_ID,
  LUDO_GAME_ID,
  MAHJONG_GAME_ID,
  OTHELLO_GAME_ID,
  POKER_GAME_ID,
  ServerToClientEvents,
  SNAKES_LADDERS_GAME_ID,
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
import { colorCardsGameDefinition } from './games/color-cards';
import { connectFourGameDefinition } from './games/connect-four';
import { dominoGameDefinition } from './games/domino';
import { ludoGameDefinition } from './games/ludo';
import { mahjongGameDefinition } from './games/mahjong';
import { othelloGameDefinition } from './games/othello';
import { pokerGameDefinition } from './games/poker';
import { snakesLaddersGameDefinition } from './games/snakes-ladders';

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
registry.registerGame(colorCardsGameDefinition);
registry.registerGame(pokerGameDefinition);
registry.registerGame(ludoGameDefinition);
registry.registerGame(snakesLaddersGameDefinition);
registry.registerGame(othelloGameDefinition);
registry.registerGame(dominoGameDefinition);
registry.registerGame(connectFourGameDefinition);

const httpServer = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  transports: ['websocket', 'polling'],
  cors: corsOptions,
});

const sessions = new SessionManager();
const wallets = new CasinoWalletManager();

// Inisialisasi meja per ruangan Grand Resort Hub:
// - Classic Board Lounge: 2 Meja Catur + 2 Meja Mahjong + TABLE_COUNT Meja 3D Domino Gaple
// - Card Club Room: 2 Meja Capsa Banting + 2 Meja 3D Kartu Warna
// - Board Games Room: 2 Meja 3D Ludo + 2 Meja 3D Ular Tangga + 2 Meja 3D Othello
// - VIP Casino Room: 2 Meja Blackjack + 2 Meja Texas Hold'em Poker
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

const dominoTables: TableConfigItem[] = Array.from({ length: config.tableCount }, (_, i) => ({
  tableId: `domino-table-${i + 1}`,
  name: `Meja Domino ${i + 1}`,
  gameId: DOMINO_GAME_ID,
}));

const blackjackTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `blackjack-table-${i + 1}`,
  name: `Meja Blackjack ${i + 1}`,
  gameId: BLACKJACK_GAME_ID,
}));

const pokerTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `poker-table-${i + 1}`,
  name: `Meja Poker ${i + 1}`,
  gameId: POKER_GAME_ID,
}));

const capsaBantingTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `capsa-table-${i + 1}`,
  name: `Meja Capsa ${i + 1}`,
  gameId: CAPSA_BANTING_GAME_ID,
}));

const colorCardsTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `color-cards-table-${i + 1}`,
  name: `Meja Kartu Warna ${i + 1}`,
  gameId: COLOR_CARDS_GAME_ID,
}));

const ludoTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `ludo-table-${i + 1}`,
  name: `Meja Ludo ${i + 1}`,
  gameId: LUDO_GAME_ID,
}));

const snakesLaddersTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `snakes-table-${i + 1}`,
  name: `Meja Ular Tangga ${i + 1}`,
  gameId: SNAKES_LADDERS_GAME_ID,
}));

const othelloTables: TableConfigItem[] = Array.from({ length: 2 }, (_, i) => ({
  tableId: `othello-table-${i + 1}`,
  name: `Meja Othello ${i + 1}`,
  gameId: OTHELLO_GAME_ID,
}));

const connectFourTables: TableConfigItem[] = Array.from({ length: config.tableCount }, (_, i) => ({
  tableId: `connect-four-table-${i + 1}`,
  name: `Meja Connect Four ${i + 1}`,
  gameId: CONNECT_FOUR_GAME_ID,
}));

const initialTables: TableConfigItem[] = [
  ...mahjongTables,
  ...chessTables,
  ...dominoTables,
  ...blackjackTables,
  ...pokerTables,
  ...capsaBantingTables,
  ...colorCardsTables,
  ...ludoTables,
  ...snakesLaddersTables,
  ...othelloTables,
  ...connectFourTables,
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
