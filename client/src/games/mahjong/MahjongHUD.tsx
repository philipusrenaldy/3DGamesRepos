import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  MoreVertical,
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
import { FullscreenToggleButton } from '../../core/components/FullscreenToggleButton';
import { TableChat } from '../../core/components/TableChat';
import { useDeviceMode } from '../../core/useDeviceMode';
import { usePlatformStore } from '../../core/usePlatformStore';
import { ScoreboardModal } from './ScoreboardModal';
import { getTileFaceDataUrl } from './tileTextures';

const MAHJONG_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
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
    title: 'Kontrol Drag & Drop 3D (Desktop)',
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

const MAHJONG_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan Inti & Syarat Menang (HU)',
    accent: 'emerald',
    items: [
      'Susun 14 ubin menjadi 4 Set (Chow, Pong, atau Kong) + 1 Pasang (2 ubin identik) untuk menang (HU).',
      'Chow: 3 ubin berurutan (dari pemain sebelumnya). Pong / Kong: 3 atau 4 ubin identik (dari pemain mana pun).',
      'Menang dari tarikan sendiri = Tsumo; menang dari buangan lawan = Ron.',
    ],
  },
  {
    title: 'Kontrol Sentuh (Tap & Seret 1 Jari)',
    accent: 'amber',
    items: [
      'Tap 1x pada ubin untuk memilihnya (ubin terangkat), lalu tekan tombol besar "Buang" di pojok kanan bawah.',
      'ATAU tekan-tahan & seret ubin dengan 1 jari ke Zona Buang bercahaya di tengah meja lalu lepas.',
      'Saat muncul opsi klaim, tekan tombol besar Chow / Pong / Kong / Hu / Pass di bagian bawah.',
    ],
  },
  {
    title: 'Kamera FPV / TPV & Geser 2 Jari',
    accent: 'sky',
    items: [
      'Sentuhan 1 jari 100% bebas untuk memilih/menyeret ubin tanpa pernah menggeser kamera.',
      'Gunakan Geser 2 Jari untuk memutar sudut kamera (terutama di mode TPV) dan Pinch 2 Jari untuk Zoom.',
      'Tap tombol FPV / TPV di pojok kanan atas untuk berpindah sudut pandang kapan saja.',
    ],
  },
  {
    title: 'Tips & Mode VS CPU',
    accent: 'purple',
    items: [
      'Fokus pada ubin tengah (3–7) untuk peluang urutan lebih luas dan pantau buangan lawan.',
      'Timer Solo VS CPU otomatis dijeda jika panduan dibuka atau perangkat berputar ke Portrait.',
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
  const device = useDeviceMode();
  const state = gameState as MahjongClientState | null;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? MAHJONG_HOW_TO_PLAY_MOBILE : MAHJONG_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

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
  const canFillBots = viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats;

  const localSeatInfo = viewerSeat !== null ? table.seats[viewerSeat] : null;
  const localSeatView = viewerSeat !== null ? state?.seats[viewerSeat] : null;
  const localIsDealer =
    viewerSeat !== null && isPlaying && state?.dealerSeat === viewerSeat;
  const localIsTurn =
    viewerSeat !== null && isPlaying && state?.currentTurn === viewerSeat;

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        compactMenuOpen || showHowToPlay || showScoreboard ? 'z-50' : 'z-20'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-3 sm:p-4 2xl:p-6'
      }`}
    >
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 2xl:gap-4">
          <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <ExitToLoungeButton
                tableName={table.name}
                isGameInProgress={Boolean(isPlaying && viewerSeat !== null)}
                onLeaveTable={onLeaveTable}
              />
              {device.isCompactHUD && (
                <div
                  className={`flex items-center gap-1.5 bg-[#071611]/95 backdrop-blur-md border border-emerald-400/35 shadow-md ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <span className="font-bold text-amber-300">
                    {isPlaying ? `R${state.roundNumber}` : isRoundEnd ? 'Selesai' : 'Tunggu'}
                  </span>
                  {isPlaying && (
                    <>
                      <span className="text-slate-300 font-mono">W:{state.wallRemaining}</span>
                      <span
                        className={
                          localIsTurn
                            ? 'text-amber-300 font-extrabold'
                            : 'text-emerald-200 font-bold truncate max-w-[74px]'
                        }
                      >
                        {localIsTurn
                          ? 'Anda'
                          : currentTurnInfo?.nickname || WIND_LABELS_ID[SEAT_WINDS[currentTurnSeat]]}
                      </span>
                      {(state.turnDeadline || isPaused) && (
                        <span
                          className={`rounded px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${
                            isPaused
                              ? 'bg-amber-400/25 text-amber-200'
                              : secondsLeft <= 5
                              ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                              : 'bg-white/10 text-amber-200'
                          }`}
                        >
                          {isPaused ? '⏸' : `${secondsLeft}d`}
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {!device.isCompactHUD && (
              <div className="flex flex-wrap items-center gap-3.5 2xl:gap-4 rounded-2xl bg-[#071611]/95 backdrop-blur-md border border-emerald-400/30 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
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
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-2.5 py-0.5 text-xs font-bold text-amber-200">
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
            )}
          </div>

          {/* Tombol Kontrol Kanan Atas */}
          {device.isCompactHUD ? (
            <div className="pointer-events-auto relative flex items-center gap-1">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className={`inline-flex items-center gap-1 bg-[#071611]/95 active:scale-95 backdrop-blur-md border border-emerald-400/45 font-bold text-emerald-100 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                  title="Ganti kamera FPV / TPV"
                >
                  <Camera className={device.isPhoneLandscape ? 'w-3.5 h-3.5 text-emerald-400' : 'w-4 h-4 text-emerald-400'} />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-emerald-500 font-extrabold text-[#051a12] shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Bot className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                  CPU
                </button>
              )}

              <FullscreenToggleButton variant="dark" compact />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCompactMenuOpen((v) => !v)}
                  className={`inline-flex items-center justify-center bg-[#071611]/95 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Tambahan"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-emerald-400/40 bg-[#081b15]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
                    {state && (
                      <button
                        onClick={() => {
                          setCompactMenuOpen(false);
                          setShowScoreboard(true);
                        }}
                        className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 text-left"
                      >
                        <Award className="w-3.5 h-3.5 text-amber-400" />
                        Papan Skor
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setCompactMenuOpen(false);
                        setShowHowToPlay(true);
                      }}
                      className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 text-left text-amber-200"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
                      Cara Bermain
                    </button>
                    <button
                      onClick={() => {
                        setCompactMenuOpen(false);
                        onBackToHub();
                      }}
                      className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 text-left"
                    >
                      <Home className="w-3.5 h-3.5" />
                      Beranda
                    </button>
                  </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              {/* Tombol Toggle Kamera FPV / TPV + Shortcut V */}
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#071611]/95 hover:bg-[#112e24] backdrop-blur-md border border-emerald-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-emerald-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span>
                    {cameraMode === 'fpv'
                      ? 'FPV'
                      : device.isTouchDevice
                      ? 'TPV · 2 Jari Putar'
                      : 'TPV · Klik Kanan Putar'}
                  </span>
                  {!device.isTouchDevice && (
                    <kbd className="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-xs font-mono text-amber-200">
                      V
                    </kbd>
                  )}
                </button>
              )}

              {/* Tombol ? Cara Bermain */}
              <button
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/95 hover:bg-[#112e24] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/95 hover:bg-[#112e24] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                >
                  <Award className="w-4 h-4 text-amber-400" />
                  Skor
                </button>
              )}

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/95 hover:bg-[#112e24] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                Beranda
              </button>
            </div>
          )}
        </div>

        {/* Bottom Area */}
        <div
          className={`flex items-end justify-between gap-1.5 sm:gap-3 ${
            device.isCompactHUD ? 'flex-row' : 'flex-col-reverse lg:flex-row lg:items-end'
          }`}
        >
          {/* Pojok Kiri Bawah: Chat Meja (kompak di mobile) */}
          <div className="flex items-end shrink-0">
            <TableChat
              messages={chatMessages}
              onSend={onSendChat}
              compact={device.isCompactHUD}
            />
          </div>

          {/* Tengah Bawah: Contextual Action Bar */}
          <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
            {/* Status Menunggu */}
            {isWaiting && (
              <div
                className={`rounded-xl bg-[#071611]/95 backdrop-blur-md border border-amber-400/35 shadow-2xl flex flex-wrap items-center justify-center gap-1.5 ${
                  device.isPhoneLandscape ? 'px-2.5 py-1' : 'rounded-2xl px-3 sm:px-4 py-2 sm:py-3 gap-2'
                }`}
              >
                <div className="text-[11px] sm:text-xs 2xl:text-sm text-amber-200 font-medium">
                  Menunggu ({table.seatedCount}/{table.maxSeats})...
                </div>
                {canFillBots && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={preferredCpuDifficulty}
                      onChange={(e) =>
                        onChangeCpuDifficulty(e.target.value as CpuDifficulty)
                      }
                      className={`rounded-lg bg-black/50 border border-emerald-400/35 text-emerald-100 focus:outline-none focus:ring-1 focus:ring-emerald-400 ${
                        device.isPhoneLandscape ? 'h-7 px-2 text-[11px]' : 'px-2.5 py-1.5 text-xs'
                      }`}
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
                      className={`inline-flex items-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 font-bold text-[#1f1603] transition ${
                        device.isPhoneLandscape ? 'h-7 px-2.5 text-[11px]' : 'min-h-[38px] px-3.5 py-1.5 text-xs'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Mulai CPU
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Banner Jeda jika sedang paused dan modal tidak terbuka */}
            {isPlaying && isPaused && !showHowToPlay && (
              <div className="rounded-xl bg-amber-950/90 backdrop-blur-md border border-amber-400/50 px-2.5 py-1 text-[11px] sm:text-xs text-amber-200 shadow-xl inline-flex items-center gap-1.5">
                <PauseCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Dijeda: {state?.pauseReason || 'Panduan terbuka'}</span>
              </div>
            )}

            {/* Panel Klaim (Hu / Kong / Pong / Chow / Pass) — 1 baris ramping di HP Landscape */}
            {isPlaying && claims && claims.length > 0 && state.lastDiscard && (
              <div
                className={`rounded-xl bg-[#0a2219]/95 backdrop-blur-md border border-amber-400/75 shadow-2xl flex items-center justify-center ${
                  device.isPhoneLandscape
                    ? 'flex-nowrap overflow-x-auto max-w-[74vw] px-2 py-1 gap-1'
                    : 'flex-wrap rounded-2xl border-2 px-3 sm:px-4 py-2 sm:py-3 gap-2'
                }`}
              >
                <div className="flex items-center gap-1.5 pr-1.5 border-r border-white/15 shrink-0">
                  <img
                    src={getTileFaceDataUrl(state.lastDiscard.tile.code)}
                    alt={state.lastDiscard.tile.code}
                    className={
                      device.isPhoneLandscape
                        ? 'w-5 h-7 rounded border border-amber-300 shadow'
                        : 'w-7 h-10 sm:w-8 sm:h-11 rounded border border-amber-300 shadow'
                    }
                  />
                  <div className="leading-tight">
                    <div className={device.isPhoneLandscape ? 'text-[10px] font-bold text-amber-300' : 'text-xs font-bold text-amber-300'}>
                      Klaim
                    </div>
                    <div className="text-slate-300 text-[9px] font-mono">{secondsLeft}d</div>
                  </div>
                </div>

                {claims.map((opt) => {
                  const claimBtnSize = device.isPhoneLandscape
                    ? 'h-8 px-2.5 text-[11px] rounded-lg shrink-0'
                    : 'min-h-[42px] min-w-[44px] px-4 py-2 text-xs sm:text-sm rounded-xl';
                  if (opt.type === 'hu') {
                    return (
                      <button
                        key="hu"
                        onClick={() => onAction({ type: 'claim', claimType: 'hu' })}
                        className={`inline-flex items-center justify-center gap-1 bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 active:scale-95 font-extrabold text-white shadow-lg animate-pulse ${claimBtnSize}`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        HU!
                      </button>
                    );
                  }
                  if (opt.type === 'kong') {
                    return (
                      <button
                        key="kong"
                        onClick={() => onAction({ type: 'claim', claimType: 'kong' })}
                        className={`bg-purple-500 hover:bg-purple-400 active:scale-95 font-bold text-white shadow ${claimBtnSize}`}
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
                        className={`bg-emerald-500 hover:bg-emerald-400 active:scale-95 font-bold text-[#051a12] shadow ${claimBtnSize}`}
                      >
                        PONG
                      </button>
                    );
                  }
                  if (opt.type === 'chow' && opt.chowCombos) {
                    const handById = new Map(myHand.map((t) => [t.id, t.code]));
                    const discardCode = state.lastDiscard!.tile.code;
                    return opt.chowCombos.map((combo, idx) => {
                      const codes = [
                        handById.get(combo[0]),
                        handById.get(combo[1]),
                        discardCode,
                      ].filter(Boolean) as string[];
                      let chowLabel = opt.chowCombos!.length > 1 ? `CHOW #${idx + 1}` : 'CHOW';
                      if (codes.length === 3) {
                        const [suit] = codes[0].split('-');
                        const nums = codes
                          .map((c) => Number(c.split('-')[1]))
                          .filter((n) => !Number.isNaN(n))
                          .sort((a, b) => a - b);
                        const suitName =
                          suit === 'man'
                            ? 'Wan'
                            : suit === 'pin'
                            ? 'Pin'
                            : suit === 'sou'
                            ? 'Sou'
                            : suit;
                        if (nums.length === 3) {
                          chowLabel =
                            opt.chowCombos!.length > 1
                              ? `CHOW (${nums.join('-')} ${suitName})`
                              : `CHOW (${nums.join('-')})`;
                        }
                      }
                      return (
                        <button
                          key={`chow-${idx}`}
                          onClick={() =>
                            onAction({ type: 'claim', claimType: 'chow', chowTileIds: combo })
                          }
                          className={`bg-sky-500 hover:bg-sky-400 active:scale-95 font-bold text-white shadow ${claimBtnSize}`}
                        >
                          {chowLabel}
                        </button>
                      );
                    });
                  }
                  return null;
                })}

                <button
                  onClick={() => onAction({ type: 'claim', claimType: 'pass' })}
                  className={`bg-white/10 hover:bg-white/20 active:scale-95 border border-white/25 font-bold text-slate-100 ${
                    device.isPhoneLandscape
                      ? 'h-8 px-2.5 text-[11px] rounded-lg shrink-0'
                      : 'min-h-[42px] min-w-[44px] px-4 py-2 text-xs sm:text-sm rounded-xl'
                  }`}
                >
                  PASS
                </button>
              </div>
            )}

            {/* Panel Aksi Giliran Buang (Desktop di tengah bawah; di Mobile/Touch & Phone Landscape satu baris ramping) */}
            {!device.isTouchDevice && isMyDiscardTurn && (!claims || claims.length === 0) && (
              <div
                className={`rounded-xl bg-[#071611]/95 backdrop-blur-md border border-emerald-400/45 shadow-2xl flex items-center justify-center ${
                  device.isPhoneLandscape
                    ? 'flex-nowrap px-2.5 py-1 gap-1.5'
                    : 'flex-wrap rounded-2xl px-4 py-2.5 gap-2.5'
                }`}
              >
                {selectedTile ? (
                  <>
                    <img
                      src={getTileFaceDataUrl(selectedTile.code)}
                      alt={selectedTile.code}
                      className={
                        device.isPhoneLandscape
                          ? 'w-5 h-7 rounded border border-emerald-300'
                          : 'w-7 h-10 rounded border border-emerald-300'
                      }
                    />
                    <button
                      onClick={() => {
                        onAction({ type: 'discard', tileId: selectedTile.id });
                        onSelectTile(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 font-bold text-[#1f1603] shadow transition ${
                        device.isPhoneLandscape ? 'h-8 px-3 text-[11px]' : 'rounded-xl px-4 py-2 text-xs 2xl:text-sm'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      Buang
                    </button>
                  </>
                ) : (
                  <span className={device.isPhoneLandscape ? 'text-[11px] text-emerald-200 truncate' : 'text-xs 2xl:text-sm text-emerald-200'}>
                    {device.isPhoneLandscape
                      ? 'Giliran Anda — Tap / seret ubin untuk buang'
                      : (
                        <>
                          Giliran Anda — <strong className="text-amber-300">Seret ubin ke tengah meja</strong> atau klik 1x lalu tekan Buang
                        </>
                      )}
                  </span>
                )}

                {state.canSelfHu && (
                  <button
                    onClick={() => onAction({ type: 'self_hu' })}
                    className={`inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 font-extrabold text-white shadow-lg animate-pulse ${
                      device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'rounded-xl px-4 py-2 text-xs 2xl:text-sm'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    HU!
                  </button>
                )}

                {state.concealedKongCodes.map((code) => (
                  <button
                    key={code}
                    onClick={() => onAction({ type: 'concealed_kong', tileCode: code })}
                    className={`rounded-lg bg-purple-500 hover:bg-purple-400 font-bold text-white shadow ${
                      device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'rounded-xl px-3 py-2 text-xs'
                    }`}
                  >
                    KONG ({code.toUpperCase()})
                  </button>
                ))}
              </div>
            )}

            {/* Status menunggu saat klaim pemain lain */}
            {isPlaying && !isPaused && state.subPhase === 'claim' && (!claims || claims.length === 0) && (
              <div className="rounded-xl bg-[#071611]/90 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] sm:text-xs text-slate-300 shadow-lg">
                {state.hasRespondedClaim
                  ? 'Menunggu klaim lawan...'
                  : 'Lawan mempertimbangkan klaim...'}
              </div>
            )}
          </div>

          {/* Pojok Kanan Bawah: Baris tunggal ramping "Buang" (Mobile/Touch) + Info Pemain Lokal */}
          <div className="pointer-events-auto flex items-center justify-end gap-1.5 shrink-0">
            {/* Kontrol Sentuh 1 Baris Ramping saat giliran buang */}
            {device.isTouchDevice && isMyDiscardTurn && (!claims || claims.length === 0) && (
              <div className="flex flex-nowrap items-center justify-end gap-1">
                {state.canSelfHu && (
                  <button
                    onClick={() => onAction({ type: 'self_hu' })}
                    className={`inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-rose-500 active:scale-95 font-black text-white shadow-lg animate-pulse ${
                      device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-10 px-3.5 text-xs rounded-xl'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    HU!
                  </button>
                )}

                {state.concealedKongCodes.map((code) => (
                  <button
                    key={code}
                    onClick={() => onAction({ type: 'concealed_kong', tileCode: code })}
                    className={`rounded-lg bg-purple-500 active:scale-95 font-extrabold text-white shadow-md ${
                      device.isPhoneLandscape ? 'h-8 px-2 text-[11px]' : 'h-10 px-3 text-xs rounded-xl'
                    }`}
                  >
                    KONG
                  </button>
                ))}

                <button
                  type="button"
                  disabled={!selectedTile}
                  onClick={() => {
                    if (!selectedTile) return;
                    onAction({ type: 'discard', tileId: selectedTile.id });
                    onSelectTile(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 border font-black shadow-xl transition active:scale-95 ${
                    device.isPhoneLandscape
                      ? 'h-8 px-3 rounded-lg text-[11px]'
                      : 'h-10 min-w-[96px] px-3.5 rounded-xl border-2 text-xs'
                  } ${
                    selectedTile
                      ? 'bg-gradient-to-r from-amber-400 to-orange-400 border-amber-100 text-[#1d1202] shadow-amber-500/40'
                      : 'bg-[#071611]/75 border-emerald-400/35 text-emerald-200/75 opacity-80'
                  }`}
                >
                  {selectedTile && !device.isPhoneLandscape && (
                    <img
                      src={getTileFaceDataUrl(selectedTile.code)}
                      alt={selectedTile.code}
                      className="w-5 h-7 rounded border border-[#1d1202]/40 shadow"
                    />
                  )}
                  <Send className="w-3.5 h-3.5" />
                  <span>Buang</span>
                </button>
              </div>
            )}

            {/* Info Pemain Lokal (Ringkas di Mobile Landscape, Lengkap di Desktop) */}
            {viewerSeat !== null && localSeatInfo ? (
              device.isCompactHUD ? (
                <div
                  className={`backdrop-blur-md border shadow-xl flex items-center gap-1.5 ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2 text-[11px]'
                      : 'h-9 rounded-xl px-2.5 text-xs'
                  } ${
                    localIsTurn
                      ? 'bg-[#0b251b]/95 border-amber-400/80'
                      : 'bg-[#071611]/90 border-emerald-400/30'
                  }`}
                >
                  <span className="font-bold text-amber-300">
                    {WIND_KANJI[SEAT_WINDS[viewerSeat]]}
                  </span>
                  <span className="font-bold text-white max-w-[66px] truncate">
                    {localSeatInfo.nickname || 'Anda'}
                  </span>
                  <span className="font-mono font-extrabold text-emerald-300 pl-1.5 border-l border-white/15">
                    {localSeatView?.score ?? localSeatInfo.score}
                  </span>
                </div>
              ) : (
                <div
                  className={`w-full sm:w-auto lg:w-72 2xl:w-80 rounded-2xl backdrop-blur-md border px-3.5 py-2.5 2xl:px-4 2xl:py-3 shadow-2xl transition ${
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
              )
            ) : (
              <div className="hidden lg:block w-72 shrink-0" />
            )}
          </div>
        </div>
      </div>

      {/* Modal Panduan Cara Bermain (otomatis adaptif Mobile Sentuh vs Desktop) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={MAHJONG_GAME_ID}
        gameTitle="3D Mahjong"
        subtitle={
          device.isTouchDevice
            ? 'Aturan 136 ubin · Tap + Buang / Seret 1 Jari · Geser 2 Jari Putar Kamera'
            : 'Aturan kasual 136 ubin · Drag-and-Drop 3D · Kamera FPV/TPV'
        }
        sections={howToPlaySections}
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
