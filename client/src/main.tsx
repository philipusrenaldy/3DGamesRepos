import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { registerBlackjackClient } from './games/blackjack';
import { registerCapsaBantingClient } from './games/capsa-banting';
import { registerChessClient } from './games/chess';
import { registerColorCardsClient } from './games/color-cards';
import { registerDominoClient } from './games/domino';
import { registerLudoClient } from './games/ludo';
import { registerMahjongClient } from './games/mahjong';
import { registerPokerClient } from './games/poker';
import { registerSnakesLaddersClient } from './games/snakes-ladders';
import { registerOthelloClient } from './games/othello';
import { registerConnectFourClient } from './games/connect-four';
import './index.css';

// Registrasi plugin game client (tambah game baru cukup panggil register di sini)
registerMahjongClient();
registerChessClient();
registerDominoClient();
registerBlackjackClient();
registerCapsaBantingClient();
registerColorCardsClient();
registerPokerClient();
registerLudoClient();
registerSnakesLaddersClient();
registerOthelloClient();
registerConnectFourClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
