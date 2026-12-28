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
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  MAHJONG_GAME_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, GameCatalogItem } from '@3dgames/shared';
import { usePlatformStore } from '../usePlatformStore';

const FALLBACK_CATALOG: GameCatalogItem[] = [
  {
    id: 'mahjong',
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
    id: 'chess-3d',
    name: '3D Catur',
    subtitle: 'Duel Strategi Klasik',
    description:
      'Pertandingan catur 3D head-to-head dengan papan kayu marmer dan mode penonton.',
    status: 'coming_soon',
    seatsPerTable: 2,
    minPlayers: 2,
    maxPlayers: 2,
    badge: 'COMING SOON',
    accentColor: '#f59e0b',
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
  const registerAndEnterHall = usePlatformStore((s) => s.registerAndEnterHall);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);

  const [nickname, setNickname] = useState(savedNickname || '');
  const [playMode, setPlayMode] = useState<'multiplayer' | 'vs_cpu'>('multiplayer');
  const [submitting, setSubmitting] = useState(false);

  const catalog = overview?.catalog?.length ? overview.catalog : FALLBACK_CATALOG;
  const isConnected = connectionStatus === 'connected';

  const resolveNickname = () =>
    nickname.trim() || `Pemain-${Math.floor(100 + Math.random() * 899)}`;

  const handleEnterHall = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isConnected || submitting) return;
    setSubmitting(true);
    if (playMode === 'vs_cpu') {
      await startSoloGame(preferredCpuDifficulty, resolveNickname(), MAHJONG_GAME_ID);
    } else {
      await registerAndEnterHall(resolveNickname());
    }
    setSubmitting(false);
  };

  const handleStartSoloQuick = async (difficulty: CpuDifficulty) => {
    if (!isConnected || submitting) return;
    setSubmitting(true);
    await startSoloGame(difficulty, resolveNickname(), MAHJONG_GAME_ID);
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
                FPV/TPV 3D · Drag &amp; Drop · 4-Tier CPU AI
              </div>
              <h2 className="text-2xl md:text-4xl font-bold text-white leading-tight">
                Main bersama teman di <span className="text-amber-300">3D Hall</span> atau tantang{' '}
                <span className="text-emerald-300">Solo VS CPU</span>.
              </h2>
              <p className="mt-2.5 text-sm 2xl:text-base text-slate-300 max-w-2xl leading-relaxed">
                Nikmati 3D Mahjong interaktif dengan sudut pandang mata pemain (FPV), seret ubin langsung ke tengah meja, dan 4 level AI mulai dari santai hingga{' '}
                <strong className="text-rose-300">Unbeatable</strong> berbasis Shanten &amp; Ukeire.
              </p>
            </div>

            <form onSubmit={handleEnterHall} className="lg:col-span-6 space-y-4">
              {/* Mode Switcher Tabs */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/35 border border-white/10">
                <button
                  type="button"
                  onClick={() => setPlayMode('multiplayer')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition ${
                    playMode === 'multiplayer'
                      ? 'bg-emerald-500 text-[#051a12] shadow-lg'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  Multiplayer Hall
                </button>
                <button
                  type="button"
                  onClick={() => setPlayMode('vs_cpu')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold transition ${
                    playMode === 'vs_cpu'
                      ? 'bg-amber-400 text-[#1e1502] shadow-lg'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                  Solo VS CPU
                </button>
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
                    placeholder="Contoh: Budi, Sinta, Dragon88"
                    className="flex-1 rounded-xl bg-black/40 border border-emerald-500/30 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
                  />
                  <button
                    type="submit"
                    disabled={!isConnected || submitting}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-sm font-bold shadow-lg transition ${
                      playMode === 'vs_cpu'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-[#1f1302]'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-[#051a12]'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {submitting
                      ? 'Memuat...'
                      : playMode === 'vs_cpu'
                      ? 'Mulai Solo'
                      : 'Masuk Hall'}
                  </button>
                </div>
              </div>

              {/* 4-Tier CPU Difficulty Picker (muncul saat mode Solo VS CPU aktif) */}
              {playMode === 'vs_cpu' && (
                <div className="rounded-2xl bg-black/30 border border-amber-400/25 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-300">
                      Pilih Tingkat Kesulitan CPU (3 Lawan AI)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {CPU_DIFFICULTY_META[preferredCpuDifficulty].label}
                    </span>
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
                    {CPU_DIFFICULTY_META[preferredCpuDifficulty].description}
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {catalog.map((game) => {
              const isActive = game.status === 'active';
              const gameTables = overview?.tables.filter((t) => t.gameId === game.id) || [];
              const seatedCount = gameTables.reduce((a, t) => a + t.seatedCount, 0);
              const maxSeats = gameTables.reduce((a, t) => a + t.maxSeats, 0);

              return (
                <div
                  key={game.id}
                  className={`group relative overflow-hidden rounded-2xl border p-5 flex flex-col justify-between transition duration-200 ${
                    isActive
                      ? 'border-emerald-400/50 bg-gradient-to-b from-[#113126]/95 to-[#0b1f18]/95 hover:border-emerald-300 shadow-xl shadow-emerald-950/50'
                      : 'border-white/10 bg-[#0c1814]/70 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                          isActive
                            ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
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
                          ? 'radial-gradient(circle at center, rgba(16,185,129,0.28), rgba(6,28,20,0.9))'
                          : 'radial-gradient(circle at center, rgba(148,163,184,0.12), rgba(10,18,16,0.9))',
                      }}
                    >
                      <span className="text-5xl select-none drop-shadow-md">
                        {game.id === 'mahjong' ? '🀄' : game.id === 'chess-3d' ? '♟️' : '🃏'}
                      </span>
                      {isActive && gameTables.length > 0 && (
                        <div className="absolute bottom-2 right-2 rounded-lg bg-black/60 backdrop-blur px-2 py-0.5 text-[11px] text-emerald-200 border border-emerald-400/30">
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
                        <button
                          onClick={() => {
                            setPlayMode('multiplayer');
                            void registerAndEnterHall(resolveNickname());
                          }}
                          disabled={!isConnected || submitting}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-[#051a12] transition"
                        >
                          <Globe className="w-4 h-4" />
                          Multiplayer Hall
                        </button>
                        <button
                          onClick={() => void handleStartSoloQuick(preferredCpuDifficulty)}
                          disabled={!isConnected || submitting}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 disabled:opacity-50 px-4 py-2 text-xs font-bold text-amber-200 transition"
                        >
                          <Cpu className="w-3.5 h-3.5" />
                          Solo VS CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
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
