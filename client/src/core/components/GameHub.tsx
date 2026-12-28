import React, { useState } from 'react';
import {
  Cpu,
  Crown,
  Gamepad2,
  Globe,
  Lock,
  Play,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS,
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CAPSA_CPU_DIFFICULTY_DESCRIPTIONS,
  CHESS_CPU_DIFFICULTY_DESCRIPTIONS,
  CHESS_GAME_ID,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  MAHJONG_GAME_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, GameCatalogItem, SeatIndex } from '@3dgames/shared';
import { usePlatformStore } from '../usePlatformStore';

const FALLBACK_CATALOG: GameCatalogItem[] = [
  {
    id: MAHJONG_GAME_ID,
    name: '3D Mahjong',
    subtitle: 'Standard Kasual · 136 Ubin',
    description:
      'Mainkan Mahjong 4 pemain secara real-time di meja 3D dengan aturan kasual (Man, Sou, Pin, Angin, Naga), klaim Chow/Pong/Kong/Hu, dan CPU AI 4 tingkat kesulitan.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#10b981',
  },
  {
    id: CHESS_GAME_ID,
    name: '3D Catur',
    subtitle: 'FIDE Klasik · 4-Tier CPU AI',
    description:
      'Duel catur 3D aturan FIDE penuh (rokade, en passant, promosi, timer 10 menit, notasi SAN), kontrol Drag & Drop 3D, FPV/TPV, dan 4 level CPU AI hingga Unbeatable.',
    status: 'active',
    seatsPerTable: 2,
    minPlayers: 1,
    maxPlayers: 2,
    badge: 'AKTIF',
    accentColor: '#f59e0b',
  },
  {
    id: BLACKJACK_GAME_ID,
    name: '3D Blackjack',
    subtitle: 'Casino 6-Deck · 4-Tier CPU AI',
    description:
      'Meja Blackjack 3D melengkung (4 kursi lawan 1 Dealer) dengan Shoe 6 deck, Hit/Stand/Double/Split, Drag & Drop chip 3D, FPV/TPV, & AI hingga Hi-Lo Card Counting.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#e11d48',
  },
  {
    id: CAPSA_BANTING_GAME_ID,
    name: '3D Capsa Banting',
    subtitle: 'Big Two · 4-Tier CPU AI',
    description:
      'Adu strategi 13 kartu (3♦ terlemah hingga 2♠ terkuat) di meja 3D 4 kursi dengan kombinasi 1/2/3/5 kartu + Bom potong 2, Drag & Drop 3D, FPV/TPV, dan AI Card Counting.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#06b6d4',
  },
  {
    id: 'poker-3d',
    name: '3D Poker',
    subtitle: "Texas Hold'em Kasual",
    description:
      'Meja poker oval 3D dengan chip animasi dan putaran taruhan cepat untuk 6 pemain.',
    status: 'coming_soon',
    seatsPerTable: 6,
    minPlayers: 2,
    maxPlayers: 6,
    badge: 'COMING SOON',
    accentColor: '#3b82f6',
  },
];

export const GameHub: React.FC = () => {
  const savedNickname = usePlatformStore((s) => s.savedNickname);
  const connectionStatus = usePlatformStore((s) => s.connectionStatus);
  const overview = usePlatformStore((s) => s.overview);
  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const preferredChessColor = usePlatformStore((s) => s.preferredChessColor);
  const setPreferredChessColor = usePlatformStore((s) => s.setPreferredChessColor);
  const preferredBlackjackCpuCount = usePlatformStore((s) => s.preferredBlackjackCpuCount);
  const setPreferredBlackjackCpuCount = usePlatformStore((s) => s.setPreferredBlackjackCpuCount);
  const registerAndEnterHall = usePlatformStore((s) => s.registerAndEnterHall);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);

  const [nickname, setNickname] = useState(savedNickname || '');
  const [selectedGameId, setSelectedGameId] = useState<string>(CAPSA_BANTING_GAME_ID);
  const [playMode, setPlayMode] = useState<'multiplayer' | 'vs_cpu'>('multiplayer');
  const [submitting, setSubmitting] = useState(false);

  const catalog = overview?.catalog?.length ? overview.catalog : FALLBACK_CATALOG;
  const isConnected = connectionStatus === 'connected';
  const isChessSelected = selectedGameId === CHESS_GAME_ID;
  const isBlackjackSelected = selectedGameId === BLACKJACK_GAME_ID;
  const isCapsaSelected = selectedGameId === CAPSA_BANTING_GAME_ID;

  const resolveNickname = () =>
    nickname.trim() || `Pemain-${Math.floor(100 + Math.random() * 899)}`;

  const handleEnterHall = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isConnected || submitting) return;
    setSubmitting(true);
    if (playMode === 'vs_cpu') {
      const seat: SeatIndex | undefined = isChessSelected
        ? preferredChessColor === 'w'
          ? 0
          : 1
        : isBlackjackSelected
        ? 1
        : 0;
      const cpuCount = isBlackjackSelected ? preferredBlackjackCpuCount : undefined;
      await startSoloGame(preferredCpuDifficulty, resolveNickname(), selectedGameId, seat, cpuCount);
    } else {
      await registerAndEnterHall(resolveNickname(), selectedGameId);
    }
    setSubmitting(false);
  };

  const handleCardMultiplayer = async (gameId: string) => {
    if (!isConnected || submitting) return;
    setSubmitting(true);
    await registerAndEnterHall(resolveNickname(), gameId);
    setSubmitting(false);
  };

  const handleCardSolo = async (
    gameId: string,
    difficulty: CpuDifficulty,
    preferredSeat?: SeatIndex,
    cpuCount?: number
  ) => {
    if (!isConnected || submitting) return;
    setSubmitting(true);
    await startSoloGame(difficulty, resolveNickname(), gameId, preferredSeat, cpuCount);
    setSubmitting(false);
  };

  return (
    <div className="relative w-full h-full overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#14382b_0%,_#091712_55%,_#040a08_100%)] text-slate-100">
      {/* Decorative grid glow */}
      <div className="pointer-events-none fixed inset-0 bg-[linear-gradient(rgba(16,185,129,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.04)_1px,transparent_1px)] bg-[size:48px_48px]" />

      <div className="relative z-10 mx-auto max-w-6xl 2xl:max-w-7xl px-5 sm:px-8 py-8 md:py-12 2xl:py-16">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8 2xl:mb-12">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-700 shadow-lg shadow-emerald-900/50 border border-emerald-300/40">
              <Gamepad2 className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl 2xl:text-4xl font-extrabold tracking-tight text-white">
                3D<span className="text-emerald-400">Games</span>Repos
              </h1>
              <p className="text-xs md:text-sm text-emerald-200/75">
                Platform 3D Multiplayer Game Hub Modular
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium border ${
                isConnected
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              }`}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isConnected ? 'Server Terhubung' : 'Menghubungkan...'}
            </div>
            <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium bg-white/5 border border-white/10 text-slate-200">
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {overview
                  ? `${overview.totalPlayers} Online · ${overview.totalSeated}/${overview.maxSeats} Kursi Hall`
                  : 'Memuat lobby...'}
              </span>
            </div>
          </div>
        </header>

        {/* Nickname & Mode Portal Bar */}
        <section className="mb-10 rounded-3xl border border-emerald-400/25 bg-[#0c211a]/85 backdrop-blur-md p-6 md:p-8 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                Mahjong · Catur · Blackjack · Capsa Banting · FPV/TPV
              </div>
              <h2 className="text-2xl md:text-4xl font-bold text-white leading-tight">
                Main bersama teman di <span className="text-amber-300">3D Hall</span> atau tantang{' '}
                <span className="text-emerald-300">Solo VS CPU</span>.
              </h2>
              <p className="mt-2.5 text-sm 2xl:text-base text-slate-300 max-w-2xl leading-relaxed">
                Baru hadir: <strong className="text-cyan-300">3D Capsa Banting (Big Two)</strong>{' '}
                (13 kartu, urutan 3♦→2♠, Bom potong 2, Drag &amp; Drop 3D, &amp; AI{' '}
                <strong className="text-amber-300">Card Counting</strong>) melengkapi{' '}
                <strong className="text-rose-300">3D Blackjack</strong>,{' '}
                <strong className="text-amber-300">3D Catur</strong>, &amp;{' '}
                <strong className="text-emerald-300">3D Mahjong</strong>!
              </p>
            </div>

            <form onSubmit={handleEnterHall} className="lg:col-span-6 space-y-3.5">
              {/* Game & Mode Switcher */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-2xl bg-black/35 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setSelectedGameId(MAHJONG_GAME_ID)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      selectedGameId === MAHJONG_GAME_ID
                        ? 'bg-emerald-500 text-[#051a12] shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    🀄 Mahjong
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGameId(CHESS_GAME_ID)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      isChessSelected
                        ? 'bg-amber-400 text-[#1e1402] shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    ♟️ Catur
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGameId(BLACKJACK_GAME_ID)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      isBlackjackSelected
                        ? 'bg-rose-500 text-white shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    🂡 Blackjack
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGameId(CAPSA_BANTING_GAME_ID)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-bold transition ${
                      isCapsaSelected
                        ? 'bg-cyan-400 text-[#041d22] shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    🃏 Capsa
                  </button>
                </div>

                <div className="sm:col-span-4 grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/35 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPlayMode('multiplayer')}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold transition ${
                      playMode === 'multiplayer'
                        ? 'bg-emerald-500 text-[#051a12] shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Hall
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayMode('vs_cpu')}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-bold transition ${
                      playMode === 'vs_cpu'
                        ? 'bg-amber-400 text-[#1e1502] shadow'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    Solo CPU
                  </button>
                </div>
              </div>

              {/* Nickname input */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-emerald-200/80 mb-1.5">
                  Nickname Pemain
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    placeholder="Contoh: Budi, Sinta, CardCounter"
                    className="flex-1 rounded-xl bg-black/40 border border-emerald-500/30 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
                  />
                  <button
                    type="submit"
                    disabled={!isConnected || submitting}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-sm font-bold shadow-lg transition ${
                      playMode === 'vs_cpu'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-[#1f1302]'
                        : isCapsaSelected
                        ? 'bg-gradient-to-r from-cyan-400 to-teal-400 hover:from-cyan-300 hover:to-teal-300 text-[#041d22]'
                        : isBlackjackSelected
                        ? 'bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white'
                        : isChessSelected
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-[#1f1302]'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-[#051a12]'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {submitting
                      ? 'Memuat...'
                      : playMode === 'vs_cpu'
                      ? 'Mulai Solo'
                      : isCapsaSelected
                      ? 'Masuk Capsa Hall'
                      : isBlackjackSelected
                      ? 'Masuk Casino Hall'
                      : isChessSelected
                      ? 'Masuk Chess Hall'
                      : 'Masuk Mahjong Hall'}
                  </button>
                </div>
              </div>

              {/* 4-Tier CPU Difficulty Picker (+ Chess Color / Blackjack CPU Count 1-3) */}
              {playMode === 'vs_cpu' && (
                <div className="rounded-2xl bg-black/30 border border-amber-400/25 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-300">
                      {isChessSelected
                        ? 'Pilih Warna & Tingkat Kesulitan CPU Catur'
                        : isBlackjackSelected
                        ? 'Pilih Jumlah Teman Meja CPU (1–3) & Level AI'
                        : 'Pilih Tingkat Kesulitan CPU (3 Lawan AI)'}
                    </span>
                    {isChessSelected && (
                      <div className="inline-flex rounded-lg bg-black/50 border border-white/10 p-0.5">
                        <button
                          type="button"
                          onClick={() => setPreferredChessColor('w')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                            preferredChessColor === 'w'
                              ? 'bg-[#f4ebd9] text-slate-900 shadow'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          ♔ Putih
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreferredChessColor('b')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                            preferredChessColor === 'b'
                              ? 'bg-slate-700 text-white shadow'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          ♚ Hitam
                        </button>
                      </div>
                    )}
                    {isBlackjackSelected && (
                      <div className="inline-flex rounded-lg bg-black/50 border border-white/10 p-0.5">
                        {([1, 2, 3] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setPreferredBlackjackCpuCount(cnt)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                              preferredBlackjackCpuCount === cnt
                                ? 'bg-rose-500 text-white shadow'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            +{cnt} CPU
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CPU_DIFFICULTIES.map((diff) => {
                      const meta = CPU_DIFFICULTY_META[diff];
                      const active = preferredCpuDifficulty === diff;
                      return (
                        <button
                          key={diff}
                          type="button"
                          onClick={() => setPreferredCpuDifficulty(diff)}
                          className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition text-center ${
                            active
                              ? 'bg-white/15 border-amber-300 text-white shadow'
                              : 'bg-black/30 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                          style={
                            active
                              ? { boxShadow: `0 0 0 1px ${meta.accentColor}` }
                              : undefined
                          }
                        >
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-1.5"
                            style={{ backgroundColor: meta.accentColor }}
                          />
                          {meta.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {isChessSelected
                      ? CHESS_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                      : isBlackjackSelected
                      ? BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                      : isCapsaSelected
                      ? CAPSA_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                      : CPU_DIFFICULTY_META[preferredCpuDifficulty].description}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                *Tanpa registrasi akun — cukup masukkan nickname (2–20 karakter).
              </p>
            </form>
          </div>
        </section>

        {/* Game Catalog Grid */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" />
              Katalog Game Platform
            </h3>
            <span className="text-xs text-slate-400">
              {catalog.filter((g) => g.status === 'active').length} Game Aktif ·{' '}
              {catalog.filter((g) => g.status === 'coming_soon').length} Segera Hadir
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {catalog.map((game) => {
              const isActive = game.status === 'active';
              const isChess = game.id === CHESS_GAME_ID;
              const isBlackjack = game.id === BLACKJACK_GAME_ID;
              const isCapsa = game.id === CAPSA_BANTING_GAME_ID;
              const gameTables = overview?.tables.filter((t) => t.gameId === game.id) || [];
              const seatedCount = gameTables.reduce((a, t) => a + t.seatedCount, 0);
              const maxSeats = gameTables.reduce((a, t) => a + t.maxSeats, 0);

              return (
                <div
                  key={game.id}
                  className={`group relative overflow-hidden rounded-2xl border p-5 flex flex-col justify-between transition duration-200 ${
                    isActive
                      ? isCapsa
                        ? 'border-cyan-400/55 bg-gradient-to-b from-[#0f2933]/95 to-[#0b151a]/95 hover:border-cyan-300 shadow-xl shadow-cyan-950/40'
                        : isBlackjack
                        ? 'border-rose-400/55 bg-gradient-to-b from-[#2a1118]/95 to-[#121116]/95 hover:border-rose-300 shadow-xl shadow-rose-950/40'
                        : isChess
                        ? 'border-amber-400/55 bg-gradient-to-b from-[#241c11]/95 to-[#121613]/95 hover:border-amber-300 shadow-xl shadow-amber-950/40'
                        : 'border-emerald-400/50 bg-gradient-to-b from-[#113126]/95 to-[#0b1f18]/95 hover:border-emerald-300 shadow-xl shadow-emerald-950/50'
                      : 'border-white/10 bg-[#0c1814]/70 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                          isActive
                            ? isCapsa
                              ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/45'
                              : isBlackjack
                              ? 'bg-rose-500/20 text-rose-200 border border-rose-400/45'
                              : isChess
                              ? 'bg-amber-400/20 text-amber-300 border border-amber-400/45'
                              : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                            : 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                        }`}
                      >
                        {isActive ? '● ' : <Lock className="w-3 h-3 mr-0.5" />}
                        {game.badge}
                      </span>
                      <span className="text-xs text-slate-400">
                        {game.seatsPerTable} pemain/meja
                      </span>
                    </div>

                    {/* Visual emblem */}
                    <div
                      className="h-28 rounded-xl mb-4 flex items-center justify-center border border-white/10 relative overflow-hidden"
                      style={{
                        background: isActive
                          ? isCapsa
                            ? 'radial-gradient(circle at center, rgba(6,182,212,0.34), rgba(7,24,30,0.94))'
                            : isBlackjack
                            ? 'radial-gradient(circle at center, rgba(225,29,72,0.32), rgba(24,10,16,0.92))'
                            : isChess
                            ? 'radial-gradient(circle at center, rgba(245,158,11,0.28), rgba(20,16,10,0.92))'
                            : 'radial-gradient(circle at center, rgba(16,185,129,0.28), rgba(6,28,20,0.9))'
                          : 'radial-gradient(circle at center, rgba(148,163,184,0.12), rgba(10,18,16,0.9))',
                      }}
                    >
                      <span className="text-5xl select-none drop-shadow-md">
                        {game.id === MAHJONG_GAME_ID
                          ? '🀄'
                          : isChess
                          ? '♟️'
                          : isBlackjack
                          ? '🂡'
                          : isCapsa
                          ? '🂢'
                          : '🃏'}
                      </span>
                      {isActive && gameTables.length > 0 && (
                        <div className="absolute bottom-2 right-2 rounded-lg bg-black/60 backdrop-blur px-2 py-0.5 text-[11px] text-amber-100 border border-white/15">
                          {gameTables.length} Meja · {seatedCount}/{maxSeats} Kursi
                        </div>
                      )}
                    </div>

                    <h4 className="text-xl font-bold text-white">{game.name}</h4>
                    <p className="text-xs font-medium text-amber-300/90 mt-0.5">{game.subtitle}</p>
                    <p className="text-xs text-slate-300/90 mt-2.5 leading-relaxed">
                      {game.description}
                    </p>
                  </div>

                  <div className="mt-5 space-y-2">
                    {isActive ? (
                      <>
                        {isChess && (
                          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/35 border border-white/10 p-1">
                            <button
                              type="button"
                              onClick={() => setPreferredChessColor('w')}
                              className={`rounded-lg py-1 text-[11px] font-bold transition ${
                                preferredChessColor === 'w'
                                  ? 'bg-[#f4ebd9] text-slate-900 shadow'
                                  : 'text-slate-300 hover:bg-white/5'
                              }`}
                            >
                              ♔ Main Putih
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreferredChessColor('b')}
                              className={`rounded-lg py-1 text-[11px] font-bold transition ${
                                preferredChessColor === 'b'
                                  ? 'bg-slate-700 text-white shadow'
                                  : 'text-slate-300 hover:bg-white/5'
                              }`}
                            >
                              ♚ Main Hitam
                            </button>
                          </div>
                        )}

                        {isBlackjack && (
                          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/35 border border-white/10 p-1">
                            {([1, 2, 3] as const).map((cnt) => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setPreferredBlackjackCpuCount(cnt)}
                                className={`rounded-lg py-1 text-[11px] font-bold transition ${
                                  preferredBlackjackCpuCount === cnt
                                    ? 'bg-rose-500 text-white shadow'
                                    : 'text-slate-300 hover:bg-white/5'
                                }`}
                              >
                                +{cnt} CPU
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() => void handleCardMultiplayer(game.id)}
                          disabled={!isConnected || submitting}
                          className={`w-full inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-4 py-2.5 text-sm font-bold transition ${
                            isCapsa
                              ? 'bg-cyan-400 hover:bg-cyan-300 text-[#041d22]'
                              : isBlackjack
                              ? 'bg-rose-500 hover:bg-rose-400 text-white'
                              : isChess
                              ? 'bg-amber-400 hover:bg-amber-300 text-[#1d1302]'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-[#051a12]'
                          }`}
                        >
                          <Globe className="w-4 h-4" />
                          {isCapsa
                            ? '3D Capsa Hall (2 Meja)'
                            : isBlackjack
                            ? '3D Casino Hall (2 Meja)'
                            : isChess
                            ? '3D Chess Hall (2 Meja)'
                            : '3D Mahjong Hall'}
                        </button>

                        <button
                          onClick={() =>
                            void handleCardSolo(
                              game.id,
                              preferredCpuDifficulty,
                              isChess ? (preferredChessColor === 'w' ? 0 : 1) : isBlackjack ? 1 : 0,
                              isBlackjack ? preferredBlackjackCpuCount : undefined
                            )
                          }
                          disabled={!isConnected || submitting}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 disabled:opacity-50 px-4 py-2 text-xs font-bold text-amber-200 transition"
                        >
                          <Cpu className="w-3.5 h-3.5" />
                          Solo VS CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel}
                          {isChess
                            ? ` · ${preferredChessColor === 'w' ? 'Putih' : 'Hitam'}`
                            : isBlackjack
                            ? ` · +${preferredBlackjackCpuCount} CPU`
                            : ''}
                          )
                        </button>
                      </>
                    ) : (
                      <button
                        disabled
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-xs font-semibold text-slate-400 cursor-not-allowed"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Segera Hadir
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="mt-10 text-center text-xs text-slate-500">
          3DGamesRepos · Siap di-deploy ke Vercel (Frontend) &amp; Render (Backend) + Docker
        </footer>
      </div>
    </div>
  );
};
