# 3DGamesRepos — 3D Multiplayer Game Hub

Platform **3D Multiplayer Game Hub** berbasis web dengan arsitektur monorepo + plugin modular. Dirancang agar mudah menambahkan game 3D baru di masa depan dan siap di-deploy gratis ke **Vercel (Frontend)** + **Render (Backend)** maupun VPS dengan **Docker**.

Game aktif pertama (MVP): **3D Multiplayer Mahjong** (Standard Kasual, 136 ubin, 2 meja aktif = maks 8 pemain bermain serentak + penonton + Bot AI).

---

## Struktur Monorepo

```text
3DGamesRepos/
├── packages/
│   └── shared/                 # Kontrak tipe bersama, BaseGameEngine, GameDefinition, skema Socket
├── server/
│   ├── scripts/
│   │   └── simulate-8-players.ts  # Uji coba 8 bot serentak di 2 meja
│   └── src/
│       ├── core/               # GameRegistry, SessionManager, TableManager, SocketRouter
│       └── games/
│           └── mahjong/        # Engine Mahjong server-authoritative + Evaluator + Bot AI
├── client/
│   ├── vercel.json             # Rewrite rule SPA agar refresh tidak 404
│   └── src/
│       ├── core/               # Game Hub, 3D Hall, CameraRig, Socket client, Cold-Start banner, Chat
│       └── games/
│           └── mahjong/        # Meja Mahjong 3D, tekstur ubin Canvas prosedural, HUD Mahjong
├── render.yaml                 # Blueprint deploy otomatis backend ke Render
├── Dockerfile                  # Image produksi backend (VPS/Docker)
└── docker-compose.yml          # Orkestrasi server + client untuk lokal/VPS
```

---

## 1. Fitur Utama MVP

- **Portal Game Hub & Arsitektur Plugin:** Pemain masuk dengan nickname, melihat katalog game (**3D Mahjong** aktif + placeholder **3D Catur** & **3D Poker** *Coming Soon*). Core platform terpisah total dari logika game.
- **3D Hall (Configurable via `TABLE_COUNT`):** Default 2 meja aktif (`Meja 1` & `Meja 2`), masing-masing 4 kursi (**8 pemain aktif bersamaan** + mode penonton).
- **Quick Join & Isi dengan Bot AI:** Klik kursi kosong langsung di 3D, gunakan **Quick Join**, atau klik **Isi dengan Bot AI** untuk langsung bermain sendirian.
- **Mahjong Standard Kasual (Server-Authoritative):**
  - 136 ubin (Man, Sou, Pin, Angin, Naga) dengan **tekstur HTML5 Canvas prosedural** (tanpa gambar eksternal).
  - **Anti-Cheat:** Server hanya mengirim isi ubin tangan ke pemilik kursi; pemain lain hanya melihat punggung ubin.
  - Draw, Discard, prioritas klaim (**Hu > Kong/Pong > Chow**), syarat menang **4 set + 1 pasang**, timer giliran 15 detik (auto-discard jika habis), skor ronde, dan auto-takeover Bot AI jika pemain terputus sementara.
- **Room Isolation:** Event `game:state` dan `table:chat` terisolasi per room (`table:table-1`, `table:table-2`) sehingga tidak bocor antar meja.
- **Cold-Start UX Render Free Tier:** Client menampilkan indikator ramah (*"Menghubungkan ke server..."*) beserta hitungan detik dan otomatis terhubung ulang saat backend bangun.

---

## 2. Cara Menjalankan di Lokal

### Prasyarat
- Node.js `>= 20`
- npm `>= 10`

### Langkah Cepat
```bash
# 1. Install seluruh workspace
npm install

# 2. (Opsional) Salin file .env contoh
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Build paket shared (wajib sebelum pertama kali menjalankan server)
npm run build:shared

# 4. Jalankan Backend (Terminal 1) -> http://localhost:3001
npm run dev:server

# 5. Jalankan Frontend (Terminal 2) -> http://localhost:5173
npm run dev:client
```

> **Catatan Windows PowerShell:** Jika `npm` diblokir oleh ExecutionPolicy, gunakan `npm.cmd` (mis. `npm.cmd install`, `npm.cmd run dev:server`).

### Menjalankan Simulasi 8 Pemain di 2 Meja
Pastikan server sudah berjalan di `http://localhost:3001` (disarankan set `BOT_THINK_MS=50` agar cepat), lalu jalankan:
```bash
npm run simulate
```
Skrip ini akan:
1. Mengecek `GET /health`
2. Menghubungkan 8 client Socket.IO (`SimBot-1`..`SimBot-8`) ke `table-1` & `table-2`
3. Menguji **isolasi chat & state antar meja**
4. Menguji **anti-cheat privasi tangan**
5. Bermain hingga kedua meja menyelesaikan ronde secara bersamaan

### Menjalankan dengan Docker Compose (Lokal / VPS)
```bash
docker compose up --build
```
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3001/health`

---

## 3. Panduan Deploy Gratis (Render + Vercel)

### A. Deploy Backend ke Render (Free Tier)

#### Opsi 1 — Otomatis via Blueprint (`render.yaml`)
1. Push repository `3DGamesRepos` ke GitHub.
2. Buka [Render Dashboard](https://dashboard.render.com/) -> **New** -> **Blueprint**.
3. Pilih repository `3DGamesRepos`. Render akan otomatis membaca `render.yaml`.
4. Isi environment variable **`CLIENT_ORIGIN`** sementara dengan `http://localhost:5173` (akan kita perbarui setelah URL Vercel jadi).
5. Klik **Apply** dan tunggu deploy selesai. Salin URL backend Anda, mis.: `https://3dgamesrepos-server.onrender.com`.

#### Opsi 2 — Manual Web Service
1. **New** -> **Web Service** -> pilih repo GitHub.
2. Atur konfigurasi:
   - **Root Directory:** *(kosongkan / root monorepo, karena server bergantung pada `packages/shared`)*
   - **Runtime:** `Node`
   - **Build Command:**
     ```bash
     npm install --include=dev && npm run build --workspace=@3dgames/shared && npm run build --workspace=@3dgames/server
     ```
   - **Start Command:**
     ```bash
     npm run start --workspace=@3dgames/server
     ```
   - **Health Check Path:** `/health`
   - **Instance Type:** `Free`
3. Tambahkan **Environment Variables**:
   - `NODE_ENV` = `production`
   - `TABLE_COUNT` = `2` *(ubah ke `10` jika ingin 10 meja)*
   - `TURN_TIMEOUT_MS` = `15000`
   - `CLAIM_TIMEOUT_MS` = `8000`
   - `CLIENT_ORIGIN` = `http://localhost:5173,https://nama-app.vercel.app`
4. Verifikasi backend dengan membuka `https://<nama-render>.onrender.com/health` — pastikan mengembalikan `{ "ok": true, ... }`.

---

### B. Deploy Frontend ke Vercel (Free Tier)

1. Buka [Vercel Dashboard](https://vercel.com/dashboard) -> **Add New Project** -> pilih repo `3DGamesRepos`.
2. Atur konfigurasi:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `client`
   - **Build Command:** `npm run build` *(default)*
   - **Output Directory:** `dist` *(default)*
3. Tambahkan **Environment Variable**:
   - `VITE_SOCKET_URL` = `https://<nama-render>.onrender.com` *(tanpa trailing slash)*
4. Klik **Deploy**. File `client/vercel.json` sudah otomatis menangani SPA rewrite agar refresh halaman tidak 404.
5. **PENTING (CORS):** Setelah mendapat URL Vercel (mis. `https://3dgamesrepos.vercel.app`), kembali ke **Render Dashboard -> Environment**, ubah `CLIENT_ORIGIN` menjadi:
   ```text
   https://3dgamesrepos.vercel.app,http://localhost:5173
   ```
   Render akan otomatis restart dengan izin CORS baru.

---

## 4. Menambahkan Game Baru ke `3DGamesRepos`

Berkat pemisahan core platform dan plugin game, menambah game baru (mis. `chess-3d`) cukup 4 langkah:

1. **Kontrak Shared (`packages/shared/src/games/<nama-game>/`)**
   Definisikan tipe aksi (`TAction`), tipe state client (`TClientView`), dan konstanta game. Export dari `packages/shared/src/index.ts`.
2. **Engine Server (`server/src/games/<nama-game>/`)**
   Implementasikan interface `BaseGameEngine<TAction, TClientView>` dan export `GameDefinition` (`meta` + `createEngine`).
3. **Daftarkan ke `GameRegistry` (`server/src/index.ts`)**
   ```ts
   registry.registerGame(chessGameDefinition);
   ```
   (Ganti `registerComingSoon` dengan `registerGame`, lalu buat/tambah entry meja pada `initialTables`.)
4. **Komponen 3D & HUD Client (`client/src/games/<nama-game>/`)**
   Buat komponen `Table3D` & `TableHUD`, lalu daftarkan lewat `registerClientGame({ gameId, Table3D, TableHUD })` dan panggil di `client/src/main.tsx`.

Core platform (`SessionManager`, `TableManager`, `SocketRouter`, `GameHub`, `HallScene3D`, `CameraRig`, `TableChat`) **tidak perlu diubah**.
