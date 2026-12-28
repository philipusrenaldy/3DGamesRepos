import React from 'react';
import { Bot, Cpu, Eye, Home, Users, Zap } from 'lucide-react';
import {
  BLACKJACK_GAME_ID,
  BLACKJACK_SEAT_LABELS_ID,
  CAPSA_BANTING_GAME_ID,
  CAPSA_SEAT_LABELS_ID,
  CHESS_GAME_ID,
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
  const hallGameId = usePlatformStore((s) => s.hallGameId);
  const setHallGameId = usePlatformStore((s) => s.setHallGameId);
  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const preferredChessColor = usePlatformStore((s) => s.preferredChessColor);
  const setPreferredChessColor = usePlatformStore((s) => s.setPreferredChessColor);
  const preferredBlackjackCpuCount = usePlatformStore((s) => s.preferredBlackjackCpuCount);
  const setPreferredBlackjackCpuCount = usePlatformStore((s) => s.setPreferredBlackjackCpuCount);
  const quickJoin = usePlatformStore((s) => s.quickJoin);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);
  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const spectateTable = usePlatformStore((s) => s.spectateTable);
  const fillBots = usePlatformStore((s) => s.fillBots);
  const backToHub = usePlatformStore((s) => s.backToHub);

  const isChessHall = hallGameId === CHESS_GAME_ID;
  const isBlackjackHall = hallGameId === BLACKJACK_GAME_ID;
  const isCapsaHall = hallGameId === CAPSA_BANTING_GAME_ID;
  const allTables = overview?.tables ?? [];
  const tables = allTables.filter((t) => t.gameId === hallGameId);
  const hallSeated = tables.reduce((acc, t) => acc + t.seatedCount, 0);
  const hallMaxSeats = tables.reduce((acc, t) => acc + t.maxSeats, 0);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-4 2xl:p-6">
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* Top Bar */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#071611]/88 backdrop-blur-md border border-emerald-400/25 px-4 py-2.5 shadow-xl">
            <div>
              <h2 className="text-sm 2xl:text-base font-bold text-white leading-tight">
                3D<span className="text-emerald-400">Games</span>Repos ·{' '}
                <span
                  className={
                    isCapsaHall
                      ? 'text-cyan-300'
                      : isBlackjackHall
                      ? 'text-rose-300'
                      : isChessHall
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }
                >
                  {isCapsaHall
                    ? '3D Capsa Banting Hall'
                    : isBlackjackHall
                    ? '3D Casino Hall'
                    : isChessHall
                    ? '3D Chess Hall'
                    : '3D Mahjong Hall'}
                </span>
              </h2>
              <p className="text-[11px] 2xl:text-xs text-emerald-200/75">
                Halo, <span className="font-semibold text-amber-300">{player?.nickname}</span> · Pilih kursi kosong di 3D atau mulai Solo VS CPU
              </p>
            </div>

            {/* Hall Switcher Pill */}
            <div className="flex items-center gap-1 rounded-xl bg-black/40 border border-white/10 p-1">
              <button
                onClick={() => setHallGameId(MAHJONG_GAME_ID)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  hallGameId === MAHJONG_GAME_ID
                    ? 'bg-emerald-500 text-[#051a12] shadow'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                🀄 Mahjong
              </button>
              <button
                onClick={() => setHallGameId(CHESS_GAME_ID)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  isChessHall
                    ? 'bg-amber-400 text-[#1d1302] shadow'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                ♟️ Catur
              </button>
              <button
                onClick={() => setHallGameId(BLACKJACK_GAME_ID)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  isBlackjackHall
                    ? 'bg-rose-500 text-white shadow'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                🂡 Blackjack
              </button>
              <button
                onClick={() => setHallGameId(CAPSA_BANTING_GAME_ID)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                  isCapsaHall
                    ? 'bg-cyan-400 text-[#041d22] shadow'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                🃏 Capsa
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Solo VS CPU launcher */}
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-[#071611]/90 backdrop-blur-md border border-amber-400/35 p-1 shadow-lg">
              {isChessHall && (
                <div className="inline-flex rounded-lg bg-black/45 p-0.5">
                  <button
                    onClick={() => setPreferredChessColor('w')}
                    className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                      preferredChessColor === 'w'
                        ? 'bg-[#f4ebd9] text-slate-900'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="Main sebagai Putih"
                  >
                    ♔ Putih
                  </button>
                  <button
                    onClick={() => setPreferredChessColor('b')}
                    className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                      preferredChessColor === 'b'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="Main sebagai Hitam"
                  >
                    ♚ Hitam
                  </button>
                </div>
              )}

              {isBlackjackHall && (
                <div className="inline-flex rounded-lg bg-black/45 p-0.5">
                  {([1, 2, 3] as const).map((cnt) => (
                    <button
                      key={cnt}
                      onClick={() => setPreferredBlackjackCpuCount(cnt)}
                      className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                        preferredBlackjackCpuCount === cnt
                          ? 'bg-rose-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                      title={`Main dengan ${cnt} teman meja CPU`}
                    >
                      +{cnt} CPU
                    </button>
                  ))}
                </div>
              )}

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
                onClick={() =>
                  void startSoloGame(
                    preferredCpuDifficulty,
                    player?.nickname,
                    hallGameId,
                    isChessHall ? (preferredChessColor === 'w' ? 0 : 1) : isBlackjackHall ? 1 : 0,
                    isBlackjackHall ? preferredBlackjackCpuCount : undefined
                  )
                }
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
                  ? `${hallSeated}/${hallMaxSeats} Kursi · ${overview.totalPlayers} Online`
                  : '...'}
              </span>
            </div>

            <button
              onClick={() => quickJoin(hallGameId)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-lg transition ${
                isCapsaHall
                  ? 'bg-cyan-400 hover:bg-cyan-300 text-[#041d22]'
                  : isBlackjackHall
                  ? 'bg-rose-500 hover:bg-rose-400 text-white'
                  : isChessHall
                  ? 'bg-amber-400 hover:bg-amber-300 text-[#1d1302]'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-[#051a12]'
              }`}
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
            const tableIsChess = table.gameId === CHESS_GAME_ID;
            const tableIsBlackjack = table.gameId === BLACKJACK_GAME_ID;
            const tableIsCapsa = table.gameId === CAPSA_BANTING_GAME_ID;

            return (
              <div
                key={table.tableId}
                className={`rounded-2xl bg-[#071611]/90 backdrop-blur-md border p-3.5 2xl:p-4 shadow-2xl ${
                  tableIsCapsa
                    ? 'border-cyan-400/35'
                    : tableIsBlackjack
                    ? 'border-rose-400/35'
                    : tableIsChess
                    ? 'border-amber-400/30'
                    : 'border-emerald-400/25'
                }`}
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

                <div
                  className={`grid gap-1.5 ${
                    tableIsChess ? 'grid-cols-2' : 'grid-cols-4'
                  }`}
                >
                  {table.seats.map((seat) => {
                    const occupied = seat.playerId !== null;
                    const seatLabel = tableIsChess
                      ? seat.seatIndex === 0
                        ? '♔ Putih'
                        : '♚ Hitam'
                      : tableIsBlackjack
                      ? BLACKJACK_SEAT_LABELS_ID[seat.seatIndex]
                      : tableIsCapsa
                      ? CAPSA_SEAT_LABELS_ID[seat.seatIndex]
                      : WIND_LABELS_ID[SEAT_WINDS[seat.seatIndex]];

                    return (
                      <button
                        key={seat.seatIndex}
                        disabled={occupied}
                        onClick={() => sitAtTable(table.tableId, seat.seatIndex as SeatIndex)}
                        className={`rounded-xl border px-2.5 py-1.5 text-left transition ${
                          occupied
                            ? 'bg-black/30 border-white/10 text-slate-300 cursor-default'
                            : tableIsCapsa
                            ? 'bg-cyan-500/12 hover:bg-cyan-500/28 border-cyan-400/40 text-cyan-200 cursor-pointer'
                            : tableIsBlackjack
                            ? 'bg-rose-500/12 hover:bg-rose-500/28 border-rose-400/40 text-rose-200 cursor-pointer'
                            : tableIsChess
                            ? 'bg-amber-500/12 hover:bg-amber-500/28 border-amber-400/40 text-amber-200 cursor-pointer'
                            : 'bg-emerald-500/10 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-200 cursor-pointer'
                        }`}
                      >
                        <div className="text-[10px] text-amber-300/85 font-semibold leading-none mb-0.5">
                          {seatLabel}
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
