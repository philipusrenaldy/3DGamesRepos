import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Camera,
  Clock,
  Cpu,
  Crown,
  Dices,
  Eye,
  HelpCircle,
  Home,
  MoreVertical,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  CPU_DIFFICULTY_META,
  SNAKES_COLOR_HEX,
  SNAKES_COLOR_LABELS_ID,
  SNAKES_LADDERS_GAME_ID,
  SNAKES_SEAT_COLORS,
} from '@3dgames/shared';
import type { SeatIndex, SnakesClientState } from '@3dgames/shared';
import { ExitToLoungeButton } from '../../core/components/ExitToLoungeButton';
import { FullscreenToggleButton } from '../../core/components/FullscreenToggleButton';
import {
  getHowToPlayDismissed,
  HowToPlayModal,
  HowToPlaySection,
} from '../../core/components/HowToPlayModal';
import { TableChat } from '../../core/components/TableChat';
import type { ClientTableHUDProps } from '../../core/gameClientRegistry';
import { useDeviceMode } from '../../core/useDeviceMode';
import { usePlatformStore } from '../../core/usePlatformStore';

const SNAKES_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Utama 3D Ular Tangga (Gratis · Non-Judi)',
    accent: 'emerald',
    items: [
      'Papan klasik 10×10 (petak 1–100) mengikuti jalur zig-zag (boustrophedon). Pemain pertama yang mendarat tepat di Petak 100 menang!',
      'Lempar dadu 1–6 di server. Angka 6 memberi BONUS lempar dadu lagi (maksimal 2× bonus per giliran).',
      'Jika hasil dadu melebihi 100, pion memantul mundur sejumlah sisa langkah (dan tetap terkena ular jika mendarat di kepala ular!).',
    ],
  },
  {
    title: 'Tangga 3D, Ular 3D & 2 Kartu Reroll Taktis',
    accent: 'amber',
    items: [
      'Mendarat di kaki Tangga Kayu 3D membuat pion memanjat cepat ke atas; mendarat di kepala Ular 3D membuat pion meluncur turun mengikuti badan ular.',
      'Setiap pemain dibekali 2 Kartu Reroll per pertandingan — bisa dipakai sekali tepat setelah lempar dadu jika angka jatuh ke kepala ular atau melewati tangga!',
      'Timer giliran 15 detik (auto-roll / auto-jalan bila habis). Pemenang langsung disiarkan di Live Atrium Ticker.',
    ],
  },
  {
    title: 'Kontrol & Kamera FPV / TPV (Desktop)',
    accent: 'sky',
    items: [
      'Klik tombol "Lempar Dadu" (atau tekan Spasi/Enter) atau klik langsung Dadu 3D di pojok meja.',
      'Saat masih memiliki Kartu Reroll, pilih "Jalan" untuk melangkah atau "Pakai Reroll (×2)" untuk mengulang lemparan.',
      'Klik Kanan + Geser = Putar Kamera, Scroll Wheel = Zoom, tombol [V] = ganti FPV (default) / TPV, [ESC] = Menu Jeda.',
    ],
  },
  {
    title: '4 Level CPU AI (Solo VS CPU)',
    accent: 'purple',
    items: [
      'Easy (reroll acak), Medium (hindari ular besar ≥25), Hard (Expected Value 1–6: hindari semua ular & kejar tangga dekat), dan Unbeatable (Markov EV + posisi lawan, hemat Reroll untuk zona kritis 70–99).',
    ],
  },
];

const SNAKES_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Ular Tangga (Gratis · Non-Judi)',
    accent: 'emerald',
    items: [
      'Papan 10×10 zig-zag 1–100. Angka 6 = bonus lempar lagi (maks 2×). Melebihi 100 = memantul mundur!',
      'Kaki Tangga = naik cepat, Kepala Ular = meluncur turun. Pertama mencapai Petak 100 menang!',
      'Setiap pemain punya 2 Kartu Reroll — pakai tepat setelah lempar dadu untuk menghindari ular atau mengejar tangga!',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape',
    accent: 'sky',
    items: [
      'Tap "Lempar Dadu" di kanan bawah atau Tap langsung Dadu 3D di pojok meja.',
      'Pilih "Jalan" atau "Pakai Reroll (×N)" di pojok kanan bawah.',
      'Geser 2 jari untuk putar kamera, Pinch 2 jari untuk Zoom, Tap FPV/TPV di kanan atas untuk ubah sudut pandang.',
    ],
  },
];

const DICE_UNICODE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'] as const;

export const SnakesLaddersHUD: React.FC<ClientTableHUDProps> = ({
  table,
  viewerSeat,
  isSpectator,
  cameraMode,
  onToggleCameraMode,
  preferredCpuDifficulty,
  gameState,
  chatMessages,
  onAction,
  onFillBots,
  onSetTimerPaused,
  onStartNextRound,
  onLeaveTable,
  onBackToHub,
  onSendChat,
}) => {
  const device = useDeviceMode();
  const state = gameState as SnakesClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? SNAKES_HOW_TO_PLAY_MOBILE : SNAKES_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Buka HowToPlayModal otomatis saat pertama kali masuk meja Ular Tangga
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(SNAKES_LADDERS_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer 15 detik di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain 3D Ular Tangga');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Countdown timer giliran 15 detik
  useEffect(() => {
    if (state?.isPaused) {
      setTimeLeftMs(state.pausedRemainingMs ?? state.turnDurationMs ?? 15000);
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

  const currentTurn: SeatIndex = state?.currentTurn ?? 0;
  const currentTurnColor = SNAKES_SEAT_COLORS[currentTurn];
  const currentTurnHex = SNAKES_COLOR_HEX[currentTurnColor];
  const currentTurnInfo = table.seats[currentTurn];

  const mySeatView = viewerSeat !== null && state ? state.seats[viewerSeat] : null;
  const myRerollCards = mySeatView?.rerollCards ?? 0;

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && currentTurn === viewerSeat
  );
  const canRoll = Boolean(isMyTurn && state?.subPhase === 'await_roll');
  const isDecidingReroll = Boolean(
    isMyTurn && state?.subPhase === 'await_reroll_decision' && state?.pendingRoll
  );
  const canUseReroll = Boolean(isDecidingReroll && myRerollCards > 0);
  const pendingRoll = state?.pendingRoll ?? null;

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const canFillBots =
    viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats && isWaiting;

  const activeSeatList: SeatIndex[] = state?.activeSeats?.length
    ? state.activeSeats
    : (table.seats.filter((s) => s.playerId !== null).map((s) => s.seatIndex) as SeatIndex[]);

  // Pintasan keyboard desktop: Spasi/Enter = Lempar Dadu atau Jalan, R = Pakai Reroll
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (showHowToPlay || isPauseMenuOpen || isRoundEnd) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        if (canRoll) {
          e.preventDefault();
          onAction({ type: 'roll' });
        } else if (isDecidingReroll) {
          e.preventDefault();
          onAction({ type: 'confirm_move' });
        }
      } else if ((e.key === 'r' || e.key === 'R') && canUseReroll) {
        e.preventDefault();
        onAction({ type: 'reroll' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canRoll, isDecidingReroll, canUseReroll, showHowToPlay, isPauseMenuOpen, isRoundEnd, onAction]);

  const handleRollDice = () => {
    if (!canRoll) return;
    onAction({ type: 'roll' });
  };

  const handleConfirmMove = () => {
    if (!isDecidingReroll) return;
    onAction({ type: 'confirm_move' });
  };

  const handleUseReroll = () => {
    if (!canUseReroll) return;
    onAction({ type: 'reroll' });
  };

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        compactMenuOpen || showHowToPlay || isRoundEnd ? 'z-50' : 'z-20'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-3 sm:p-4 2xl:p-6'
      }`}
    >
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* === TOP BAR === */}
        <div className="flex items-start justify-between gap-1.5 sm:gap-3">
          {/* Top-Left: Tombol Keluar + Status Giliran & Timer */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <ExitToLoungeButton
                tableName={table.name}
                isGameInProgress={Boolean(isPlaying && viewerSeat !== null)}
                onLeaveTable={onLeaveTable}
              />

              {/* Compact Mobile Landscape Status Pill (915x300 friendly) */}
              {device.isCompactHUD && (
                <div
                  className={`flex items-center gap-1.5 bg-[#221509]/95 backdrop-blur-md border border-amber-400/50 shadow-md ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-white/60"
                    style={{ backgroundColor: currentTurnHex.main }}
                  />
                  <span className="font-bold text-white truncate max-w-[82px]">
                    {isPlaying
                      ? isMyTurn
                        ? 'Giliran Anda'
                        : currentTurnInfo?.nickname || SNAKES_COLOR_LABELS_ID[currentTurnColor]
                      : isRoundEnd
                      ? 'Selesai'
                      : `Tunggu ${table.seatedCount}/4`}
                  </span>
                  {isPlaying && state?.diceValue && (
                    <span className="rounded bg-white/10 px-1 py-0.5 text-[10px] font-extrabold text-amber-200 leading-none">
                      {DICE_UNICODE[state.diceValue]} {state.diceValue}
                    </span>
                  )}
                  {isPlaying && (state.turnDeadline || isPaused) && (
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${
                        isPaused
                          ? 'bg-amber-400/25 text-amber-200'
                          : secondsLeft <= 5
                          ? 'bg-rose-500/35 text-rose-200 animate-pulse'
                          : 'bg-white/10 text-amber-200'
                      }`}
                    >
                      {isPaused ? '⏸' : `${secondsLeft}d`}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Desktop Full Status Card */}
            {!device.isCompactHUD && (
              <div className="flex flex-wrap items-center gap-3.5 rounded-2xl bg-[#221509]/95 backdrop-blur-md border border-amber-400/45 px-4 py-2.5 shadow-xl">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] font-extrabold text-white">
                      {table.name}
                    </span>
                    <span className="rounded-full bg-amber-500/20 border border-amber-400/45 px-2 py-0.5 text-[11px] font-extrabold text-amber-200">
                      GRATIS · NON-JUDI
                    </span>
                    {table.mode === 'vs_cpu' && table.cpuDifficulty && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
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
                    <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-amber-50/90 mt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/70"
                          style={{ backgroundColor: currentTurnHex.main }}
                        />
                        Giliran:{' '}
                        <strong className={isMyTurn ? 'text-amber-300' : 'text-emerald-200'}>
                          {isMyTurn
                            ? `Anda (${SNAKES_COLOR_LABELS_ID[currentTurnColor]})`
                            : `${currentTurnInfo?.nickname || SNAKES_COLOR_LABELS_ID[currentTurnColor]}`}
                        </strong>
                      </span>
                      {state?.diceValue && (
                        <>
                          <span className="text-amber-200/40">·</span>
                          <span className="font-bold text-amber-200">
                            Dadu: {DICE_UNICODE[state.diceValue]} {state.diceValue}
                          </span>
                        </>
                      )}
                      {state && state.bonusRollsUsed > 0 && (
                        <span className="rounded-full bg-amber-500/25 border border-amber-400/50 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                          Bonus 6 ×{state.bonusRollsUsed}/2
                        </span>
                      )}
                      {viewerSeat !== null && mySeatView && (
                        <span className="rounded-full bg-purple-500/25 border border-purple-300/45 px-2 py-0.5 text-[11px] font-bold text-purple-200">
                          Kartu Reroll: ×{myRerollCards}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Timer 15 Detik */}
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
                    <div className="w-24">
                      <div className="flex justify-between text-xs font-mono mb-1">
                        <span className={isPaused ? 'text-amber-300 font-bold' : 'text-amber-100/75'}>
                          {isPaused ? 'DIJEDA' : 'Timer'}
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

          {/* Top-Right: Kamera FPV/TPV, Cara Bermain, Isi CPU, Fullscreen, Beranda */}
          {device.isCompactHUD ? (
            <div className="pointer-events-auto relative flex items-center gap-1">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className={`inline-flex items-center gap-1 bg-[#221509]/95 active:scale-95 backdrop-blur-md border border-amber-400/50 font-bold text-amber-100 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Camera
                    className={
                      device.isPhoneLandscape ? 'w-3.5 h-3.5 text-amber-400' : 'w-4 h-4 text-amber-400'
                    }
                  />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-amber-400 font-extrabold text-[#1f1303] shadow-md transition active:scale-95 ${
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
                  className={`inline-flex items-center justify-center bg-[#221509]/95 backdrop-blur-md border border-white/25 text-amber-50 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Ular Tangga"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-amber-400/45 bg-[#221509]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-amber-50">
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
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#221509]/95 hover:bg-[#35200E] backdrop-blur-md border border-amber-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>{cameraMode === 'fpv' ? 'FPV' : 'TPV · Klik Kanan Putar'}</span>
                  {!device.isTouchDevice && (
                    <kbd className="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-xs font-mono text-amber-200">
                      V
                    </kbd>
                  )}
                </button>
              )}

              <button
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#221509]/95 hover:bg-[#35200E] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4 text-amber-300" />
                <span>Cara Bermain</span>
              </button>

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-[#1f1303] shadow-lg transition"
                >
                  <Bot className="w-4 h-4" />
                  Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              )}

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#221509]/95 hover:bg-[#35200E] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-50 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                Beranda
              </button>
            </div>
          )}
        </div>

        {/* === BOTTOM BAR (Kompak & ramah HP Landscape 915x300) === */}
        <div className="flex items-end justify-between gap-2">
          {/* Pojok Kiri Bawah: Chat + Mini Tracker Petak & Kartu Reroll */}
          <div className="pointer-events-auto flex items-end gap-1.5 shrink-0">
            <TableChat messages={chatMessages} onSend={onSendChat} compact={device.isCompactHUD} />

            {state && isPlaying && (
              <div
                className={`flex items-center gap-1 bg-[#221509]/90 backdrop-blur-md border border-amber-400/40 shadow-lg ${
                  device.isPhoneLandscape
                    ? 'h-8 rounded-lg px-1.5 text-[10px]'
                    : 'rounded-xl px-2.5 py-1.5 text-xs'
                }`}
              >
                {activeSeatList.map((sIdx) => {
                  const s = state.seats[sIdx];
                  if (!s) return null;
                  const hex = SNAKES_COLOR_HEX[s.color];
                  const active = currentTurn === sIdx;
                  return (
                    <div
                      key={sIdx}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold transition ${
                        active ? 'bg-white/20 ring-1 ring-amber-300/80 text-white' : 'text-amber-100/75'
                      }`}
                      title={`${s.nickname || SNAKES_COLOR_LABELS_ID[s.color]} — Petak #${s.position} · Reroll ×${s.rerollCards}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: hex.main }}
                      />
                      <span>#{s.position}</span>
                      {!device.isPhoneLandscape && (
                        <span className="text-[10px] text-purple-200/90">🎲×{s.rerollCards}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tengah Bawah: Banner Menunggu / Paused / Event Feed Desktop */}
          <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
            {isWaiting && (
              <div
                className={`rounded-xl bg-[#221509]/95 backdrop-blur-md border border-amber-400/45 shadow-2xl flex items-center gap-2 ${
                  device.isPhoneLandscape ? 'px-2.5 py-1' : 'px-4 py-2'
                }`}
              >
                <span
                  className={`text-amber-200 font-semibold ${
                    device.isPhoneLandscape ? 'text-[11px]' : 'text-xs sm:text-sm'
                  }`}
                >
                  Menunggu pemain ({table.seatedCount}/4, min. 2)...
                </span>
                {canFillBots && (
                  <button
                    onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                    className={`inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 font-extrabold text-[#1f1303] shadow transition ${
                      device.isPhoneLandscape ? 'h-7 px-2.5 text-[11px]' : 'px-3 py-1.5 text-xs'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Isi CPU
                  </button>
                )}
              </div>
            )}

            {isPlaying && isPaused && !showHowToPlay && (
              <div className="rounded-lg bg-amber-950/90 border border-amber-400/50 px-3 py-1 text-xs text-amber-200 shadow-xl inline-flex items-center gap-1.5">
                <PauseCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Timer Dijeda</span>
              </div>
            )}

            {isPlaying && !isPaused && !device.isPhoneLandscape && state?.lastEventText && (
              <div className="max-w-lg truncate rounded-xl bg-[#221509]/90 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-medium text-amber-100 shadow-lg">
                {state.lastEventText}
              </div>
            )}
          </div>

          {/* Pojok Kanan Bawah: Tombol "Lempar Dadu" / "Jalan" & "Pakai Reroll (x2)" */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isPlaying && viewerSeat !== null && (
              <>
                {canRoll ? (
                  <button
                    type="button"
                    onClick={handleRollDice}
                    className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 hover:brightness-105 active:scale-95 font-extrabold text-[#1E1505] border-2 border-amber-100/90 shadow-2xl transition animate-pulse ${
                      device.isPhoneLandscape
                        ? 'h-9 px-3.5 text-xs'
                        : 'h-12 sm:h-14 px-6 sm:px-8 text-sm sm:text-base'
                    }`}
                  >
                    <Dices className={device.isPhoneLandscape ? 'w-4 h-4' : 'w-6 h-6'} />
                    <span>Lempar Dadu</span>
                  </button>
                ) : isDecidingReroll && pendingRoll ? (
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {/* Lencana pratinjau hasil dadu sebelum konfirmasi/reroll */}
                    <div
                      className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-xl border font-extrabold shadow-lg backdrop-blur-md ${
                        device.isPhoneLandscape
                          ? 'h-9 px-2 text-[11px]'
                          : 'px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs'
                      } ${
                        pendingRoll.portal?.type === 'snake'
                          ? 'bg-rose-950/90 border-rose-400/70 text-rose-100'
                          : pendingRoll.portal?.type === 'ladder'
                          ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-100'
                          : 'bg-[#221509]/90 border-amber-400/50 text-amber-100'
                      }`}
                    >
                      <span>
                        {DICE_UNICODE[pendingRoll.diceValue]} {pendingRoll.diceValue}
                      </span>
                      <span>→</span>
                      <span>
                        {pendingRoll.portal?.type === 'snake'
                          ? `🐍 ${pendingRoll.landingSquare}→${pendingRoll.finalSquare}!`
                          : pendingRoll.portal?.type === 'ladder'
                          ? `🪜 ${pendingRoll.landingSquare}→${pendingRoll.finalSquare}!`
                          : `#${pendingRoll.finalSquare}`}
                      </span>
                    </div>

                    {/* Tombol Pakai Reroll (xN) */}
                    {canUseReroll && (
                      <button
                        type="button"
                        onClick={handleUseReroll}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border-2 font-extrabold text-white shadow-2xl transition active:scale-95 ${
                          pendingRoll.portal?.type === 'snake'
                            ? 'bg-gradient-to-r from-rose-600 via-fuchsia-600 to-purple-600 border-rose-200 animate-pulse'
                            : 'bg-gradient-to-r from-purple-600 to-indigo-600 border-purple-200/80 hover:brightness-110'
                        } ${
                          device.isPhoneLandscape
                            ? 'h-9 px-3 text-[11px]'
                            : 'h-12 px-4 sm:px-5 text-xs sm:text-sm'
                        }`}
                      >
                        <RefreshCw className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                        <span>Pakai Reroll (×{myRerollCards})</span>
                      </button>
                    )}

                    {/* Tombol Jalan / Konfirmasi */}
                    <button
                      type="button"
                      onClick={handleConfirmMove}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-95 font-extrabold text-white border-2 border-emerald-100/85 shadow-2xl transition ${
                        device.isPhoneLandscape
                          ? 'h-9 px-3 text-[11px]'
                          : 'h-12 px-5 text-xs sm:text-sm'
                      }`}
                    >
                      <span>
                        {pendingRoll.portal?.type === 'ladder'
                          ? `Naik Tangga!`
                          : pendingRoll.portal?.type === 'snake'
                          ? `Jalan (#${pendingRoll.finalSquare})`
                          : `Jalan (#${pendingRoll.finalSquare})`}
                      </span>
                      <ArrowRight className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                    </button>
                  </div>
                ) : (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl bg-[#221509]/90 backdrop-blur-md border border-white/15 text-amber-100/85 font-semibold ${
                      device.isPhoneLandscape
                        ? 'h-8 px-2.5 text-[11px]'
                        : 'h-10 px-4 text-xs'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 text-amber-300" />
                    <span className="truncate max-w-[140px]">
                      Giliran {currentTurnInfo?.nickname || SNAKES_COLOR_LABELS_ID[currentTurnColor]}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* === MODAL KEMENANGAN RONDE === */}
      {isRoundEnd && state?.roundSummary && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm ${
            device.isShortLandscape ? 'p-2' : 'p-4'
          }`}
        >
          <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-amber-400/75 bg-[#1F1308]/95 text-white shadow-2xl overflow-hidden">
            <div
              className={`shrink-0 flex items-center gap-3 border-b border-white/10 bg-gradient-to-r from-amber-950 via-[#311D0C] to-emerald-950/60 ${
                device.isShortLandscape ? 'px-4 py-2.5' : 'px-6 py-4'
              }`}
            >
              <div
                className={`flex shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-300/60 text-amber-300 ${
                  device.isShortLandscape ? 'h-9 w-9' : 'h-12 w-12'
                }`}
              >
                <Trophy className={device.isShortLandscape ? 'w-5 h-5' : 'w-6 h-6'} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  Pemenang 3D Ular Tangga · Ronde {state.roundSummary.roundNumber}
                </div>
                <h3
                  className={`font-display font-extrabold truncate ${
                    device.isShortLandscape ? 'text-base' : 'text-xl'
                  }`}
                >
                  {state.roundSummary.winnerName} (
                  {SNAKES_COLOR_LABELS_ID[state.roundSummary.winnerColor]})
                </h3>
              </div>
            </div>

            <div
              className={`flex-1 min-h-0 overflow-y-auto ${
                device.isShortLandscape ? 'p-3 space-y-2' : 'p-5 space-y-3'
              }`}
            >
              <div className="space-y-1.5">
                {state.roundSummary.rankings.map((row, idx) => {
                  const hex = SNAKES_COLOR_HEX[row.color];
                  return (
                    <div
                      key={row.seatIndex}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 ${
                        device.isShortLandscape ? 'py-1.5 text-xs' : 'py-2.5 text-sm'
                      } ${
                        row.isWinner
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-100'
                          : 'bg-white/5 border-white/10 text-amber-50/90'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-extrabold text-amber-300 w-5">
                          #{idx + 1}
                        </span>
                        <span
                          className="h-3 w-3 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: hex.main }}
                        />
                        <span className="font-bold truncate">{row.nickname}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                        <span className="text-amber-300 font-bold">Petak {row.position}</span>
                        <span className="text-emerald-300">🪜{row.laddersClimbed}</span>
                        <span className="text-rose-300">🐍{row.snakesHit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onLeaveTable}
                  className={`inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 font-bold text-amber-50 transition ${
                    device.isShortLandscape ? 'h-8 px-3 text-xs' : 'px-4 py-2.5 text-sm'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Ke Ruangan
                </button>
                {viewerSeat !== null && (
                  <button
                    type="button"
                    onClick={onStartNextRound}
                    className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 font-extrabold text-[#1f1303] shadow-lg transition ${
                      device.isShortLandscape ? 'h-8 px-4 text-xs' : 'px-5 py-2.5 text-sm'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    Main Lagi!
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === MODAL CARA BERMAIN (Dengan Jeda Timer Otomatis) === */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={SNAKES_LADDERS_GAME_ID}
        gameTitle="3D Ular Tangga"
        subtitle="Board Games Room · Gratis (Non-Judi) · 2–4 Pemain, Kartu Reroll & 4-Tier CPU AI"
        sections={howToPlaySections}
        isTimerPaused={Boolean(isPlaying && viewerSeat !== null)}
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
