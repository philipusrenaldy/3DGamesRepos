import React from 'react';
import { Bot, Cpu, Eye, Home, Users, Zap } from 'lucide-react';
import {
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  MAHJONG_GAME_ID,
  SEAT_WINDS,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, SeatIndex, TableSummary } from '@3dgames/shared';
import { usePlatformStore } from '../usePlatformStore';

const STATUS_BADGE: Record<TableSummary['status'], { label: string; className: string }> = {
  empty: {
    label: 'Kosong',
    className: 'bg-slate-500/20 text-slate-300 border-slate-400/30',
  },
  waiting: {
    label: 'Menunggu',
    className: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  playing: {
    label: 'Bermain',
    className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  round_end: {
    label: 'Selesai Ronde',
    className: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  },
};

export const HallHUD: React.FC = () => {
  const player = usePlatformStore((s) => s.player);
  const overview = usePlatformStore((s) => s.overview);
  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const quickJoin = usePlatformStore((s) => s.quickJoin);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);
  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const spectateTable = usePlatformStore((s) => s.spectateTable);
  const fillBots = usePlatformStore((s) => s.fillBots);
  const backToHub = usePlatformStore((s) => s.backToHub);

  const tables = overview?.tables ?? [];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-4 2xl:p-6">
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* Top Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 rounded-2xl bg-[#071611]/88 backdrop-blur-md border border-emerald-400/25 px-4 py-2.5 shadow-xl">
            <div>
              <h2 className="text-sm 2xl:text-base font-bold text-white leading-tight">
                3D<span className="text-emerald-400">Games</span>Repos · Multiplayer 3D Hall
              </h2>
              <p className="text-[11px] 2xl:text-xs text-emerald-200/75">
                Halo, <span className="font-semibold text-amber-300">{player?.nickname}</span> · Pilih kursi kosong di 3D atau mulai Solo VS CPU
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Solo VS CPU launcher */}
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/90 backdrop-blur-md border border-amber-400/35 p-1 shadow-lg">
              <select
                value={preferredCpuDifficulty}
                onChange={(e) => setPreferredCpuDifficulty(e.target.value as CpuDifficulty)}
                className="rounded-lg bg-black/45 px-2.5 py-1.5 text-xs font-semibold text-amber-200 focus:outline-none"
                aria-label="Level CPU Solo"
              >
                {CPU_DIFFICULTIES.map((diff) => (
                  <option key={diff} value={diff} className="bg-[#081c15]">
                    {CPU_DIFFICULTY_META[diff].label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => void startSoloGame(preferredCpuDifficulty, player?.nickname, MAHJONG_GAME_ID)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-xs font-extrabold text-[#1f1603] transition"
              >
                <Cpu className="w-3.5 h-3.5" />
                Solo VS CPU
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/88 backdrop-blur-md border border-white/15 px-3 py-2 text-xs text-slate-200 shadow-lg">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {overview
                  ? `${overview.totalSeated}/${overview.maxSeats} Aktif · ${overview.totalPlayers} Online`
                  : '...'}
              </span>
            </div>

            <button
              onClick={() => quickJoin('mahjong')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-[#051a12] shadow-lg transition"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              Quick Join
            </button>

            <button
              onClick={backToHub}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/88 hover:bg-[#112e24] backdrop-blur-md border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-200 shadow-lg transition"
            >
              <Home className="w-3.5 h-3.5" />
              Game Hub
            </button>
          </div>
        </div>

        {/* Bottom Table Cards */}
        <div className="pointer-events-auto mx-auto w-full max-w-5xl 2xl:max-w-6xl grid grid-cols-1 md:grid-cols-2 gap-3">
          {tables.map((table) => {
            const badge = STATUS_BADGE[table.status];
            const isFull = table.seatedCount >= table.maxSeats;

            return (
              <div
                key={table.tableId}
                className="rounded-2xl bg-[#071611]/90 backdrop-blur-md border border-emerald-400/25 p-3.5 2xl:p-4 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm 2xl:text-base font-bold text-white">
                      {table.name}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badge.className}`}
                    >
                      {table.seatedCount}/{table.maxSeats} {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isFull && (
                      <button
                        onClick={() => fillBots(table.tableId, preferredCpuDifficulty)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition"
                        title={`Isi kursi kosong dengan CPU (${CPU_DIFFICULTY_META[preferredCpuDifficulty].label})`}
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                      </button>
                    )}
                    <button
                      onClick={() => spectateTable(table.tableId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Tonton
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {table.seats.map((seat) => {
                    const occupied = seat.playerId !== null;
                    const windLabel = WIND_LABELS_ID[SEAT_WINDS[seat.seatIndex]];
                    return (
                      <button
                        key={seat.seatIndex}
                        disabled={occupied}
                        onClick={() => sitAtTable(table.tableId, seat.seatIndex as SeatIndex)}
                        className={`rounded-xl border px-2 py-1.5 text-left transition ${
                          occupied
                            ? 'bg-black/30 border-white/10 text-slate-300 cursor-default'
                            : 'bg-emerald-500/10 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-200 cursor-pointer'
                        }`}
                      >
                        <div className="text-[10px] text-amber-300/80 font-semibold leading-none mb-0.5">
                          {windLabel}
                        </div>
                        <div className="text-[11px] font-medium truncate">
                          {occupied ? seat.nickname : '+ Duduk'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
