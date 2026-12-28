import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { registerChessClient } from './games/chess';
import { registerMahjongClient } from './games/mahjong';
import './index.css';

// Registrasi plugin game client (tambah game baru cukup panggil register di sini)
registerMahjongClient();
registerChessClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
