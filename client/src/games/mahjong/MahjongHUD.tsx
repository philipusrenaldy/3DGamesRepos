import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Camera,
  Clock,
  Cpu,
  Eye,
  HelpCircle,
  Home,
  Layers,
  PauseCircle,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import {
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  MAHJONG_GAME_ID,
  SEAT_WINDS,
  WIND_KANJI,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, MahjongClientState, SeatIndex } from '@3dgames/shared';
import type { ClientTableHUDProps } from '../../core/gameClientRegistry';
import {
  getHowToPlayDismissed,
  HowToPlayModal,
  HowToPlaySection,
} from '../../core/components/HowToPlayModal';
import { ExitToLoungeButton } from '../../core/components/ExitToLoungeButton';
import { TableChat } from '../../core/components/TableChat';
import { usePlatformStore } from '../../core/usePlatformStore';
import { ScoreboardModal } from './ScoreboardModal';
import { getTileFaceDataUrl } from './tileTextures';

const MAHJONG_HOW_TO_PLAY_SECTIONS: HowToPlaySection[] = [
  {
    title: 'Aturan Inti & Syarat Menang (HU)',
    accent: 'emerald',
    items: [
      'Susun 14 ubin menjadi 4 Set (Chow, Pong, atau Kong) + 1 Pasang (2 ubin identik) untuk menang (HU).',
      'Chow: 3 ubin berurutan dalam 1 suit (hanya bisa diklaim dari pemain sebelumnya).',
      'Pong / Kong: 3 atau 4 ubin identik (bisa diklaim dari buangan pemain mana pun).',
      'Menang dari tarikan sendiri disebut Tsumo; menang dari buangan lawan disebut Ron.',
    ],
  },
  {
    title: 'Kontrol Drag & Drop 3D',
    accent: 'amber',
    items: [
      'Saat giliran Anda: klik-tahan ubin di rak, seret ke Zona Buang bercahaya di tengah meja, lalu lepas untuk membuang.',
      'Jika dilepas di luar Zona Buang, ubin otomatis kembali mulus ke rak Anda.',
      'Alternatif cepat: klik 1x pada ubin untuk memilihnya, lalu tekan tombol "Buang Ubin" di panel bawah.',
    ],
  },
  {
    title: 'Kamera FPV / TPV (V) & Klik Kanan Putar',
    accent: 'sky',
    items: [
      'Klik Kanan + Geser = Putar Kamera (terutama di mode TPV), Scroll Wheel = Zoom In / Out.',
      'Klik Kiri 100% dikhususkan untuk memilih & menyeret ubin 3D — tidak pernah memutar kamera.',
      'Tekan tombol V di keyboard atau tombol FPV/TPV di pojok kanan atas untuk berpindah mulus antara FPV & TPV.',
    ],
  },
  {
    title: 'Tips & Mode VS CPU',
    accent: 'purple',
    items: [
      'Fokus pada ubin tengah (3–7) untuk peluang urutan lebih luas, dan pantau ubin yang sudah dibuang lawan.',
      'Coba 4 level CPU (Easy, Medium, Hard, hingga Unbeatable) untuk melatih strategi shanten & pertahanan.',
    ],
  },
];

export const MahjongHUD: React.FC<ClientTableHUDProps> = ({
  table,
  viewerSeat,
  isSpectator,
  cameraMode,
  onToggleCameraMode,
  preferredCpuDifficulty,
  onChangeCpuDifficulty,
  gameState,
  chatMessages,
  selectedTileId,
  onSelectTile,
  onAction,
  onFillBots,
  onSetTimerPaused,
  onStartNextRound,
  onLeaveTable,
  onBackToHub,
  onSendChat,
}) => {
  const state = gameState as MahjongClientState | null;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

  // Munculkan HowToPlayModal otomatis saat pertama kali masuk meja jika belum dinonaktifkan
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(MAHJONG_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer giliran di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  // Pastikan jeda dilepas saat komponen HUD di-unmount
  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Update countdown timer giliran (menghormati state.isPaused)
  useEffect(() => {
    if (state?.isPaused) {
      setTimeLeftMs(state.pausedRemainingMs ?? state.turnDurationMs ?? 0);
      return;
    }
    if (!state?.turnDeadline) {
      setTimeLeftMs(0);
      return;
    }
    const tick = () => {
      setTimeLeftMs(Math.max(0, state.turnDeadline! - Date.now()));
    };
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, [state?.turnDeadline, state?.isPaused, state?.pausedRemainingMs, state?.turnDurationMs]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';
  const isPaused = Boolean(state?.isPaused);

  const isMyDiscardTurn =
    viewerSeat !== null &&
    isPlaying &&
    !isPaused &&
    state?.subPhase === 'discard' &&
    state.currentTurn === viewerSeat;

  const claims = !isPaused ? state?.availableClaims ?? null : null;
  const currentTurnSeat = state?.currentTurn ?? 0;
  const currentTurnInfo = table.seats[currentTurnSeat];
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const secondsLeft = Math.ceil(timeLeftMs / 1000);

  const myHand = viewerSeat !== null ? state?.seats[viewerSeat]?.hand ?? [] : [];
  const selectedTile = myHand.find((t) => t.id === selectedTileId) || null;
  const canFillBots = table.seatedCount < table.maxSeats;

  const localSeatInfo = viewerSeat !== null ? table.seats[viewerSeat] : null;
  const localSeatView = viewerSeat !== null ? state?.seats[viewerSeat] : null;
  const localIsDealer =
    viewerSeat !== null && isPlaying && state?.dealerSeat === viewerSeat;
  const localIsTurn =
    viewerSeat !== null && isPlaying && state?.currentTurn === viewerSeat;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 2xl:p-6">
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* Top Bar */}
        <div className="flex flex-wrap items-start justify-between gap-3 2xl:gap-4">
          <div className="pointer-events-auto flex flex-col gap-2">
            <ExitToLoungeButton
              tableName={table.name}
              isGameInProgress={Boolean(isPlaying && viewerSeat !== null)}
              onLeaveTable={onLeaveTable}
            />
            <div className="flex flex-wrap items-center gap-3.5 2xl:gap-4 rounded-2xl bg-[#071611]/92 backdrop-blur-md border border-emerald-400/30 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[15px] 2xl:text-base font-extrabold text-white">
                    {table.name}
                  </span>
                  <span className="text-[13px] font-semibold text-amber-300">
                    {isPlaying
                      ? `Ronde ${state.roundNumber}`
                      : isRoundEnd
                      ? 'Ronde Selesai'
                      : 'Menunggu'}
                  </span>
                  {table.mode === 'vs_cpu' && table.cpuDifficulty && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/18 border border-amber-400/45 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                      <Cpu className="w-3.5 h-3.5" />
                      VS CPU · {CPU_DIFFICULTY_META[table.cpuDifficulty].shortLabel}
                    </span>
                  )}
                  {isSpectator && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                      <Eye className="w-3.5 h-3.5" />
                      Penonton
                    </span>
                  )}
                </div>
                {isPlaying && (
                  <div className="flex items-center gap-3 text-[13px] text-slate-200 mt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      Wall:{' '}
                      <strong className="text-white font-mono">{state.wallRemaining}</strong>
                    </span>
                    <span>
                      Giliran:{' '}
                      <strong className={localIsTurn ? 'text-amber-300' : 'text-emerald-200'}>
                        {localIsTurn
                          ? 'Anda'
                          : `${currentTurnInfo?.nickname || WIND_LABELS_ID[SEAT_WINDS[currentTurnSeat]]}`}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Timer Giliran / Status Dijeda */}
              {isPlaying && (state.turnDeadline || isPaused) && (
                <div className="flex items-center gap-2.5 pl-3.5 border-l border-white/15">
                  {isPaused ? (
                    <PauseCircle className="w-4 h-4 text-amber-300 animate-pulse" />
                  ) : (
                    <Clock
                      className={`w-4 h-4 ${
                        secondsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                      }`}
                    />
                  )}
                  <div className="w-28">
                    <div className="flex justify-between text-xs font-mono mb-1">
                      <span className={isPaused ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                        {isPaused ? 'DIJEDA' : state.subPhase === 'claim' ? 'Klaim' : 'Waktu'}
                      </span>
                      <span
                        className={
                          isPaused
                            ? 'text-amber-200 font-bold'
                            : secondsLeft <= 5
                            ? 'text-rose-300 font-bold'
                            : 'text-amber-200'
                        }
                      >
                        {secondsLeft}d
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-100 ${
                          isPaused
                            ? 'bg-amber-300/70'
                            : secondsLeft <= 5
                            ? 'bg-rose-500'
                            : 'bg-amber-400'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Tombol Kontrol Kanan Atas */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {/* Tombol Toggle Kamera FPV / TPV + Shortcut V */}
            {viewerSeat !== null && (
              <button
                onClick={onToggleCameraMode}
                className="inline-flex items-center gap-2 rounded-xl bg-[#071611]/92 hover:bg-[#112e24] backdrop-blur-md border border-emerald-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-emerald-100 shadow-lg transition"
                title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
              >
                <Camera className="w-4 h-4 text-emerald-400" />
                <span>{cameraMode === 'fpv' ? 'FPV' : 'TPV · Klik Kanan Putar'}</span>
                <kbd className="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-xs font-mono text-amber-200">
                  V
                </kbd>
              </button>
            )}

            {/* Tombol ? Cara Bermain */}
            <button
              onClick={() => setShowHowToPlay(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/92 hover:bg-[#112e24] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
              title="Buka panduan aturan & kontrol"
            >
              <HelpCircle className="w-4 h-4 text-amber-300" />
              <span>Cara Bermain</span>
            </button>

            {canFillBots && (
              <button
                onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-[#051a12] shadow-lg transition"
              >
                <Bot className="w-4 h-4" />
                Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
              </button>
            )}

            {state && (
              <button
                onClick={() => setShowScoreboard(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/92 hover:bg-[#112e24] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
              >
                <Award className="w-4 h-4 text-amber-400" />
                Skor
              </button>
            )}

            <button
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/92 hover:bg-[#112e24] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
              title="Keluar ke Beranda / Avatar Studio"
            >
              <Home className="w-4 h-4" />
              Beranda
            </button>
          </div>
        </div>

        {/* Bottom Area: Chat (Kiri Bawah) · Aksi Kontekstual (Tengah Bawah) · Info Pemain Lokal (Kanan Bawah) */}
        <div className="flex flex-col-reverse lg:flex-row lg:items-end justify-between gap-3">
          {/* Pojok Kiri Bawah: Chat Meja */}
          <div className="flex items-end">
            <TableChat messages={chatMessages} onSend={onSendChat} />
          </div>

          {/* Tengah Bawah: Contextual Action Bar */}
          <div className="pointer-events-auto flex-1 flex justify-center">
            {/* Status Menunggu */}
            {isWaiting && (
              <div className="rounded-2xl bg-[#071611]/94 backdrop-blur-md border border-amber-400/35 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
                <div className="text-xs 2xl:text-sm text-amber-200 font-medium">
                  Menunggu pemain lain ({table.seatedCount}/{table.maxSeats})...
                </div>
                {canFillBots && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={preferredCpuDifficulty}
                      onChange={(e) =>
                        onChangeCpuDifficulty(e.target.value as CpuDifficulty)
                      }
                      className="rounded-lg bg-black/50 border border-emerald-400/35 px-2.5 py-1.5 text-xs text-emerald-100 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                      aria-label="Pilih tingkat kesulitan CPU"
                    >
                      {CPU_DIFFICULTIES.map((diff) => (
                        <option key={diff} value={diff} className="bg-[#081c15]">
                          CPU {CPU_DIFFICULTY_META[diff].label}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold text-[#1f1603] transition"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Mulai dengan CPU
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Banner Jeda jika sedang paused dan modal tidak terbuka (misal pemain lain sedang membaca) */}
            {isPlaying && isPaused && !showHowToPlay && (
              <div className="rounded-2xl bg-amber-950/90 backdrop-blur-md border border-amber-400/50 px-4 py-2.5 text-xs 2xl:text-sm text-amber-200 shadow-xl inline-flex items-center gap-2">
                <PauseCircle className="w-4 h-4 text-amber-300" />
                <span>Timer dijeda: {state?.pauseReason || 'Pemain membuka panduan'}</span>
              </div>
            )}

            {/* Panel Klaim (Hu / Kong / Pong / Chow / Pass) */}
            {isPlaying && claims && claims.length > 0 && state.lastDiscard && (
              <div className="rounded-2xl bg-[#0a2219]/96 backdrop-blur-md border-2 border-amber-400/70 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
                <div className="flex items-center gap-2 pr-2 border-r border-white/15">
                  <img
                    src={getTileFaceDataUrl(state.lastDiscard.tile.code)}
                    alt={state.lastDiscard.tile.code}
                    className="w-8 h-11 rounded border border-amber-300 shadow"
                  />
                  <div className="text-xs leading-tight">
                    <div className="font-bold text-amber-300">Opsi Klaim!</div>
                    <div className="text-slate-300 text-[10px]">
                      Sisa {secondsLeft} detik
                    </div>
                  </div>
                </div>

                {claims.map((opt) => {
                  if (opt.type === 'hu') {
                    return (
                      <button
                        key="hu"
                        onClick={() => onAction({ type: 'claim', claimType: 'hu' })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 px-4 py-2 text-xs font-extrabold text-white shadow-lg animate-pulse"
                      >
                        <Sparkles className="w-4 h-4" />
                        HU! (MENANG)
                      </button>
                    );
                  }
                  if (opt.type === 'kong') {
                    return (
                      <button
                        key="kong"
                        onClick={() => onAction({ type: 'claim', claimType: 'kong' })}
                        className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3.5 py-2 text-xs font-bold text-white shadow"
                      >
                        KONG
                      </button>
                    );
                  }
                  if (opt.type === 'pong') {
                    return (
                      <button
                        key="pong"
                        onClick={() => onAction({ type: 'claim', claimType: 'pong' })}
                        className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-[#051a12] shadow"
                      >
                        PONG
                      </button>
                    );
                  }
                  if (opt.type === 'chow' && opt.chowCombos) {
                    return opt.chowCombos.map((combo, idx) => (
                      <button
                        key={`chow-${idx}`}
                        onClick={() =>
                          onAction({ type: 'claim', claimType: 'chow', chowTileIds: combo })
                        }
                        className="rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-bold text-white shadow"
                      >
                        CHOW{opt.chowCombos!.length > 1 ? ` #${idx + 1}` : ''}
                      </button>
                    ));
                  }
                  return null;
                })}

                <button
                  onClick={() => onAction({ type: 'claim', claimType: 'pass' })}
                  className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-semibold text-slate-200"
                >
                  PASS
                </button>
              </div>
            )}

            {/* Panel Aksi Giliran Buang (Drag-and-Drop 3D atau 1x Klik + Tombol Buang) */}
            {isMyDiscardTurn && (!claims || claims.length === 0) && (
              <div className="rounded-2xl bg-[#071611]/92 backdrop-blur-md border border-emerald-400/45 px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
                {selectedTile ? (
                  <>
                    <img
                      src={getTileFaceDataUrl(selectedTile.code)}
                      alt={selectedTile.code}
                      className="w-7 h-10 rounded border border-emerald-300"
                    />
                    <button
                      onClick={() => {
                        onAction({ type: 'discard', tileId: selectedTile.id });
                        onSelectTile(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs 2xl:text-sm font-bold text-[#1f1603] shadow transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Buang Ubin
                    </button>
                  </>
                ) : (
                  <span className="text-xs 2xl:text-sm text-emerald-200">
                    Giliran Anda — <strong className="text-amber-300">Seret ubin ke tengah meja</strong> atau klik 1x lalu tekan Buang
                  </span>
                )}

                {state.canSelfHu && (
                  <button
                    onClick={() => onAction({ type: 'self_hu' })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 px-4 py-2 text-xs 2xl:text-sm font-extrabold text-white shadow-lg animate-pulse"
                  >
                    <Sparkles className="w-4 h-4" />
                    HU! (TSUMO)
                  </button>
                )}

                {state.concealedKongCodes.map((code) => (
                  <button
                    key={code}
                    onClick={() => onAction({ type: 'concealed_kong', tileCode: code })}
                    className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3 py-2 text-xs font-bold text-white shadow"
                  >
                    KONG ({code.toUpperCase()})
                  </button>
                ))}
              </div>
            )}

            {/* Status menunggu saat klaim pemain lain */}
            {isPlaying && !isPaused && state.subPhase === 'claim' && (!claims || claims.length === 0) && (
              <div className="rounded-2xl bg-[#071611]/88 backdrop-blur-md border border-white/15 px-4 py-2 text-xs 2xl:text-sm text-slate-300 shadow-lg">
                {state.hasRespondedClaim
                  ? 'Menunggu respons klaim pemain lain...'
                  : 'Pemain lain sedang mempertimbangkan klaim...'}
              </div>
            )}
          </div>

          {/* Pojok Kanan Bawah: Info Pemain Lokal (Pengganti Badge 3D agar tidak overlap rak ubin) */}
          <div className="pointer-events-auto flex justify-end lg:w-72 2xl:w-80 shrink-0">
            {viewerSeat !== null && localSeatInfo ? (
              <div
                className={`w-full sm:w-auto lg:w-full rounded-2xl backdrop-blur-md border px-3.5 py-2.5 2xl:px-4 2xl:py-3 shadow-2xl transition ${
                  localIsTurn
                    ? 'bg-[#0b251b]/95 border-amber-400/75 shadow-amber-950/50'
                    : 'bg-[#071611]/90 border-emerald-400/30'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex h-9 w-9 2xl:h-10 2xl:w-10 shrink-0 items-center justify-center rounded-xl border font-bold text-base 2xl:text-lg ${
                        localIsTurn
                          ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      }`}
                    >
                      {WIND_KANJI[SEAT_WINDS[viewerSeat]]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="text-xs 2xl:text-sm font-bold text-white truncate">
                          {localSeatInfo.nickname || 'Anda'}
                        </span>
                        {localIsDealer && (
                          <span className="rounded bg-amber-400/25 border border-amber-400/40 px-1.5 py-0.2 text-[9px] 2xl:text-[10px] font-bold text-amber-200 shrink-0">
                            Bandar
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] 2xl:text-xs text-slate-300 mt-0.5">
                        <span className="text-amber-300/90 font-semibold">
                          Angin {WIND_LABELS_ID[SEAT_WINDS[viewerSeat]]}
                        </span>
                        {localIsTurn && (
                          <span className="text-emerald-300 font-bold">● Giliran Anda</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-2 border-l border-white/10">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Skor</div>
                    <div className="font-mono text-sm 2xl:text-base font-extrabold text-emerald-300">
                      {localSeatView?.score ?? localSeatInfo.score}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="hidden lg:block w-72 shrink-0" />
            )}
          </div>
        </div>
      </div>

      {/* Modal Panduan Cara Bermain (dengan jeda timer otomatis) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={MAHJONG_GAME_ID}
        gameTitle="3D Mahjong"
        subtitle="Aturan kasual 136 ubin · Drag-and-Drop 3D · Kamera FPV/TPV"
        sections={MAHJONG_HOW_TO_PLAY_SECTIONS}
        isTimerPaused={isPlaying && (isPaused || showHowToPlay)}
        onClose={() => setShowHowToPlay(false)}
      />

      {/* Modal Skor / Akhir Ronde */}
      {state && (isRoundEnd || showScoreboard) && (
        <ScoreboardModal
          table={table}
          state={state}
          viewerSeat={viewerSeat as SeatIndex | null}
          isRoundEnd={isRoundEnd}
          onClose={() => setShowScoreboard(false)}
          onStartNextRound={onStartNextRound}
          onLeaveTable={onLeaveTable}
        />
      )}
    </div>
  );
};
