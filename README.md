<div align="center">

# 🎰 3DGamesRepos — Bright Luxury 3D Casino Lounge

**Platform Multiplayer Board & Card Games 3D berbasis Web** dengan **Bright Luxury Casino Lounge** interaktif (jalan bebas WASD), **Avatar Studio 3D Stylized Toon**, **4 Game 3D Penuh**, **4-Tier CPU AI**, **Kamera FPV/TPV**, dan **3D Drag & Drop**.

[![React](https://img.shields.io/badge/React-18%2B-61DAFB?style=for-the-badge&logo=react&logoColor=111827)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js_%2F_R3F-3D_WebGL-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Monorepo-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime_Multiplayer-010101?style=for-the-badge&logo=socketdotio&logoColor=white)](https://socket.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Plus_Jakarta_%2B_Outfit-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vercel + Render](https://img.shields.io/badge/Deploy-Vercel_%2B_Render-10B981?style=for-the-badge&logo=vercel&logoColor=white)](#panduan-deploy-gratis-render--vercel)

[✨ Fitur Utama](#-fitur-utama) · [🎲 Katalog 4 Game 3D](#-katalog-4-game-3d-aktif) · [🧍 Avatar Studio 3D](#-avatar-studio-3d-stylized-toon-modular) · [🎮 Kontrol & Shortcut](#-kontrol--shortcut-lengkap) · [🚀 Jalankan Lokal](#-cara-menjalankan-di-lokal) · [☁️ Deploy Gratis](#panduan-deploy-gratis-render--vercel)

</div>

---

## ✨ Fitur Utama

| Kategori | Highlight |
| :--- | :--- |
| **🏛️ Bright Luxury 3D Casino Lounge** | Ruangan resort terang bernuansa kayu ek, karpet 4 zona berwarna elegan, plafon skylight, lampu gantung emas, avatar pemain lain bergerak real-time, **WASD** jalan bebas, **Teleport Zona**, dan anti *z-fighting* / *wall-clipping*. |
| **🧍 Stylized Toon 3D Avatar Studio** | Kustomisasi avatar 3D berputar 360° (pose *Berdiri*, *Berjalan*, *Duduk*) dengan anatomi halus (leher, bahu bulat menyatu, sepatu 3D sol kontras, wajah HD berkilau), **9 gaya atasan**, **4 bawahan**, **7 gaya rambut**, **8 warna sepatu**, dan **2 slot aksesoris independen anti-clipping**. |
| **🎲 4 Game 3D Server-Authoritative** | **3D Mahjong**, **3D Catur (FIDE)**, **3D Blackjack (6-Deck)**, dan **3D Capsa Banting (Big Two)** — seluruh aset ubin, bidak, kartu, dan chip dibuat prosedural (ringan & tanpa ketergantungan aset eksternal). |
| **🤖 4-Tier CPU AI & Mode Solo VIP** | Main **Multiplayer** di meja Lounge atau langsung **Solo VS CPU** dengan 4 tingkat kecerdasan: `Easy`, `Medium`, `Hard`, hingga `Unbeatable`. |
| **🎥 Kamera FPV/TPV + 3D Drag & Drop** | Klik kiri 100% fokus memilih/menyeret objek 3D; **Klik Kanan + Geser** untuk memutar kamera; shortcut **`V`** untuk berpindah mulus antara **FPV** (avatar lokal tersembunyi) & **TPV**. |
| **🧭 Anti-Stuck & Global `ESC` Menu** | Tombol keluar tegas di setiap layar (**Avatar Studio**, **Casino Lounge**, dan **pojok kiri atas setiap meja game** dengan konfirmasi saat tanding) + **Menu Pause `ESC`** global dengan jeda timer otomatis. |
| **🔤 Tipografi Premium & Keterbacaan** | Menggunakan Google Fonts **`Outfit`** (heading & papan zona) dan **`Plus Jakarta Sans`** (UI, HUD, tombol, modal) dengan kontras tajam dan skala nyaman di layar 1080p–2K. |

---

## 🎲 Katalog 4 Game 3D Aktif

Seluruh game berjalan **server-authoritative** dengan isolasi room (`table:<id>`), privasi kartu/ubin anti-cheat, chat meja real-time, panduan **Cara Bermain** (otomatis menjeda timer saat dibaca), dan auto-takeover Bot saat koneksi terputus sementara.

| Game | Kursi | Interaksi 3D & Mekanik Utama | Kecerdasan CPU AI (`Unbeatable`) |
| :--- | :---: | :--- | :--- |
| **🀄 3D Mahjong** | 4 Pemain | 136 ubin prosedural, Drag & Drop ubin ke zona buang, prioritas klaim **Hu > Kong/Pong > Chow**, Tsumo/Ron, skor ronde. | Evaluasi *Shanten* + efisiensi ubin + pertahanan buangan aman (*Genbutsu* / *Suji*). |
| **♟️ 3D Catur (FIDE)** | 2 Pemain (1v1) | Aturan FIDE penuh (Rokade, En Passant, Promosi 1–4, Skakmat, Pat, 50-Move, Threefold), jam catur 10:00, notasi SAN, Drag & Drop bidak. | *Iterative Deepening* + *Alpha-Beta* + *Transposition Table* (Zobrist) + *Quiescence* + *Opening Book*. |
| **🂡 3D Blackjack** | 1–4 Pemain + Dealer | 6-Deck Shoe (312 kartu) + Cut Card, **Hit / Stand / Double Down / Split**, Blackjack bayar **3:2**, Drag & Drop Chip 3D ke lingkaran taruhan. | *Basic Strategy Chart* penuh + **Hi-Lo Card Counting** (True Count bet & deviation). |
| **🃏 3D Capsa Banting** | 4 Pemain | Big Two 52 kartu (urutan `3..2` & `♦<♣<♥<♠`), pembukaan `3♦`, kombinasi 1/2/3/5 kartu, **Aturan BOM** (Four of a Kind / Straight Flush potong `2`), sortir Angka/Bunga. | *Hand Decomposition* optimal + kontrol giliran (*Control*) + penghitungan kartu tersisa lawan. |

---

## 🧍 Avatar Studio 3D (Stylized Toon Modular)

Avatar Anda otomatis tersimpan di perangkat (`localStorage`) dan langsung terlihat oleh semua pemain di Lounge maupun saat duduk di meja game.

<details>
<summary><b>👕 Klik untuk melihat daftar lengkap Kustomisasi Avatar & Anti-Clipping</b></summary>

<br />

- **Anatomi & Wajah HD:**
  - Proporsi tubuh halus: leher, bahu bulat (*deltoid*) yang menyatu mulus ke dada atas, torso meruncing ke pinggang berikat pinggang emas, tangan dengan ibu jari mungil, pinggul bulat menyatu dengan sendi paha, dan sepatu 3D bersol kontras.
  - Tekstur wajah `1024×512`: mata berkilau (*double catchlight*), alis selaras warna rambut, hidung mungil 3D, pipi merona, dan **4 ekspresi** (*Ceria*, *Santai*, *Keren*, *Berkumis*).
- **Atasan (9 Gaya × 10 Warna):** `Kaos`, `Polo Shirt`, `Kemeja + Dasi`, `Rompi Kasino`, `Jas Tuxedo VIP`, `Jaket Bomber`, `Hoodie`, `Sweater`, dan `Batik Modern` (motif kawung & parang emas prosedural).
- **Bawahan (4 Gaya × 8 Warna):** `Celana Formal`, `Celana Jeans` (dengan lipatan hem), `Celana Pendek` (+ kaus kaki), dan `Rok` (otomatis menyesuaikan pose duduk).
- **Sepatu:** **8 preset warna** dengan midsole kontras otomatis.
- **Rambut (7 Gaya × 8 Warna):** `Pendek Rapi`, `Belah Tengah`, `Spiky`, `Bob`, `Panjang Bergelombang`, `Ponytail`, dan `Botak`.
- **2 Slot Aksesoris Independen (Bisa Dipakai Bersamaan — 0 Clipping):**
  1. **Slot Eyewear (5 Opsi):** `Tanpa Kacamata`, `Kacamata Hitam Aviator`, `Kacamata Bulat`, `Kacamata Kotak Modern`, `Monokel` — seluruh bingkai berada di `z = headRadius + 0.035` lengkap dengan *nose bridge* & gagang samping (*temples*) menuju telinga.
  2. **Slot Headwear (6 Opsi):** `Tanpa Topi`, `Topi Fedora`, `Beanie`, `Topi Baseball`, `Mahkota Emas`, `Headphone` — rambut (*termasuk Spiky*) otomatis merapat rapi di bawah topi agar tidak pernah menembus keluar.

</details>

---

## 🎮 Kontrol & Shortcut Lengkap

| Konteks | Input / Tombol | Fungsi |
| :--- | :--- | :--- |
| **Casino Lounge** | `W` `A` `S` `D` / `Panah` | Berjalan bebas mengelilingi 4 zona permainan |
| **Casino Lounge & Meja** | `Klik Kanan + Geser` | Memutar sudut kamera 360° (anti tembus dinding) |
| **Casino Lounge & Meja** | `Scroll Wheel` | Zoom In / Zoom Out |
| **Casino Lounge** | `E` atau `Klik Kiri Meja` | Membuka panel aksi meja (Duduk Multiplayer / Solo VS CPU / Tonton) |
| **Di Dalam Meja Game** | `Klik Kiri` / `Drag & Drop` | Memilih & menyeret ubin Mahjong, bidak Catur, chip Blackjack, atau kartu Capsa |
| **Di Dalam Meja Game** | `V` | Berpindah mulus antara kamera **FPV** ↔ **TPV** |
| **Promosi Pion (Catur)** | `1` `2` `3` `4` | Memilih cepat Menteri / Benteng / Gajah / Kuda |
| **Global (Di Mana Saja)** | `ESC` | Membuka / menutup **Menu Pause & Keluar** (*Lanjutkan*, *Cara Bermain*, *Ganti Kamera*, *Edit Avatar*, *Keluar ke Lounge*, *Keluar ke Beranda*) |

---

## 🏗️ Arsitektur Monorepo & Plugin

```mermaid
flowchart LR
    Shared["packages/shared\n(AvatarConfig, Socket Events,\nBaseGameEngine, Game Types)"]
    Server["server (Node + Socket.IO)\nGameRegistry · SessionManager\nTableManager · SocketRouter"]
    Client["client (React + R3F + Tailwind)\nAvatarStudio · BrightLounge\nHallHUD · PauseMenuModal"]

    Shared --> Server
    Shared --> Client
    Server <-->|"Socket.IO Realtime\n(Room Isolation per Table)"| Client

    subgraph Plugins["4 Plugin Game Modular"]
      direction TB
      G1["🀄 Mahjong 3D"]
      G2["♟️ Chess 3D (FIDE)"]
      G3["🂡 Blackjack 3D"]
      G4["🃏 Capsa Banting 3D"]
    end

    Server --- Plugins
    Client --- Plugins
```

<details>
<summary><b>📁 Klik untuk melihat Struktur Direktori Lengkap</b></summary>

```text
3DGamesRepos/
├── packages/
│   └── shared/                 # Kontrak tipe bersama, AvatarConfig 2-slot, Socket events, aturan game
├── server/
│   ├── scripts/                # Test suites & simulator multiplayer (Mahjong, Chess, Blackjack, Capsa)
│   └── src/
│       ├── core/               # GameRegistry, SessionManager, TableManager, SocketRouter
│       └── games/
│           ├── mahjong/        # Engine Mahjong + Shanten/Defense AI
│           ├── chess/          # Engine FIDE + Alpha-Beta/TT/OpeningBook AI
│           ├── blackjack/      # Engine 6-Deck + Basic Strategy & Hi-Lo AI
│           └── capsa-banting/  # Engine Big Two + Hand Decomposition AI
├── client/
│   ├── index.html              # Google Fonts: Outfit & Plus Jakarta Sans
│   ├── vercel.json             # SPA rewrite rule untuk Vercel
│   └── src/
│       ├── core/
│       │   ├── avatar/         # ToonAvatar3D (anatomi & anti-clipping) + AvatarStudio
│       │   ├── components/     # HallHUD, PauseMenuModal, ExitToLoungeButton, HowToPlayModal, TableChat
│       │   └── scene/          # HallScene3D, BrightLoungeEnvironment, LoungePlayerController, CameraRig
│       └── games/
│           ├── mahjong/        # MahjongTable3D, MahjongTile3D, MahjongHUD, ScoreboardModal
│           ├── chess/          # ChessTable3D, ChessPiece3D, ChessHUD
│           ├── blackjack/      # BlackjackTable3D, BlackjackChip3D, PlayingCard3D, BlackjackHUD
│           └── capsa-banting/  # CapsaTable3D, CapsaCard3D, CapsaHUD, CapsaScoreboardModal
├── render.yaml                 # Blueprint deploy otomatis backend ke Render
├── Dockerfile                  # Image produksi backend (VPS/Docker)
└── docker-compose.yml          # Orkestrasi server + client untuk lokal/VPS
```

</details>

---

## 🚀 Cara Menjalankan di Lokal

### Prasyarat
- **Node.js** `>= 20` & **npm** `>= 10`

### Langkah Cepat
```bash
# 1. Install seluruh workspace monorepo
npm install

# 2. (Opsional) Salin file .env contoh
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Build paket shared (wajib sebelum menjalankan server pertama kali)
npm run build:shared

# 4. Jalankan Backend (Terminal 1) -> http://localhost:3001
npm run dev:server

# 5. Jalankan Frontend (Terminal 2) -> http://localhost:5173
npm run dev:client
```

> **Tip Windows PowerShell:** Jika `npm` terblokir ExecutionPolicy, gunakan `npm.cmd` (contoh: `npm.cmd run dev:server`, `npm.cmd run build:client`).

### 🧪 Perintah Build, Test & Simulasi

| Perintah | Deskripsi |
| :--- | :--- |
| `npm run build` | Build seluruh monorepo (`shared` → `server` → `client`) |
| `npm run test` | Uji AI Mahjong & stabilitas core platform |
| `npm run test:chess` | Uji aturan FIDE lengkap & AI Catur 4-tier |
| `npm run test:blackjack` | Uji aturan 6-deck, Split/Double/3:2 & Hi-Lo AI |
| `npm run test:capsa` | Uji aturan Big Two, BOM, skor & AI Capsa Banting |
| `npm run simulate` | Simulasi 8 bot serentak di 2 meja (isolasi room & anti-cheat) |
| `docker compose up --build` | Jalankan stack lengkap Frontend (`:5173`) & Backend (`:3001`) via Docker |

---

## ☁️ Panduan Deploy Gratis (Render + Vercel)

<details>
<summary><b>🛠️ A. Deploy Backend ke Render (Free Tier)</b></summary>

<br />

**Opsi 1 — Otomatis via Blueprint (`render.yaml`)**
1. Push repository ke GitHub, lalu buka [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint**.
2. Pilih repository `3DGamesRepos` (Render otomatis membaca `render.yaml`).
3. Set `CLIENT_ORIGIN` sementara ke `http://localhost:5173` lalu klik **Apply**.
4. Salin URL backend (contoh: `https://3dgamesrepos-server.onrender.com`) dan verifikasi `GET /health`.

**Opsi 2 — Manual Web Service**
- **Root Directory:** *(kosongkan — root monorepo)*
- **Build Command:**
  ```bash
  npm install --include=dev && npm run build --workspace=@3dgames/shared && npm run build --workspace=@3dgames/server
  ```
- **Start Command:**
  ```bash
  npm run start --workspace=@3dgames/server
  ```
- **Health Check Path:** `/health`
- **Env Vars:** `NODE_ENV=production`, `TABLE_COUNT=2`, `TURN_TIMEOUT_MS=15000`, `CLAIM_TIMEOUT_MS=8000`, `CLIENT_ORIGIN=http://localhost:5173,https://<app-anda>.vercel.app`

</details>

<details>
<summary><b>⚡ B. Deploy Frontend ke Vercel (Free Tier)</b></summary>

<br />

1. Buka [Vercel Dashboard](https://vercel.com/dashboard) → **Add New Project** → pilih repo `3DGamesRepos`.
2. Atur **Framework Preset:** `Vite` dan **Root Directory:** `client`.
3. Tambahkan Environment Variable:
   - `VITE_SOCKET_URL` = `https://<nama-render>.onrender.com` *(tanpa trailing slash)*
4. Klik **Deploy** (`client/vercel.json` otomatis menangani SPA rewrite).
5. **Sinkronisasi CORS:** Setelah URL Vercel aktif, perbarui `CLIENT_ORIGIN` di Render menjadi:
   ```text
   https://<nama-app>.vercel.app,http://localhost:5173
   ```

</details>

---

## 🧩 Menambahkan Game 3D Baru

Arsitektur plugin memisahkan core platform dari logika game. Untuk menambah game baru cukup 4 langkah:

1. **Kontrak Shared (`packages/shared/src/games/<game>/`)** — Definisikan tipe aksi (`TAction`), state client (`TClientView`), & konstanta lalu export dari `packages/shared/src/index.ts`.
2. **Engine Server (`server/src/games/<game>/`)** — Implementasikan `BaseGameEngine<TAction, TClientView>` dan export `GameDefinition`.
3. **Registrasi Server (`server/src/index.ts`)** — Daftarkan via `registry.registerGame(...)` dan tambahkan meja zona di Lounge.
4. **Komponen 3D & HUD Client (`client/src/games/<game>/`)** — Buat `Table3D` & `TableHUD` (gunakan `ExitToLoungeButton` & `HowToPlayModal`), lalu daftarkan lewat `registerClientGame(...)` di `client/src/main.tsx`.

---

<div align="center">
  <sub>Dibangun dengan arsitektur modular untuk pengalaman 3D Multiplayer Web yang cepat, terang, dan menyenangkan.</sub>
</div>
