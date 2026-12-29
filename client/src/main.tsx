import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { registerBlackjackClient } from './games/blackjack';
import { registerCapsaBantingClient } from './games/capsa-banting';
import { registerChessClient } from './games/chess';
import { registerLudoClient } from './games/ludo';
import { registerMahjongClient } from './games/mahjong';
import { registerPokerClient } from './games/poker';
import './index.css';

// Registrasi plugin game client (tambah game baru cukup panggil register di sini)
registerMahjongClient();
registerChessClient();
registerBlackjackClient();
registerCapsaBantingClient();
registerPokerClient();
registerLudoClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
