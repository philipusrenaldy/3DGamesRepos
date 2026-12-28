import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { registerMahjongClient } from './games/mahjong';
import './index.css';

// Registrasi plugin game client (tambah game baru cukup panggil register di sini)
registerMahjongClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
