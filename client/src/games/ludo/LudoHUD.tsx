import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CPU_DIFFICULTY_META,
  LUDO_COLOR_HEX,
  LUDO_COLOR_LABELS_ID,
  LUDO_GAME_ID,
  LUDO_SEAT_COLORS,
} from '@3dgames/shared';
import type { LudoClientState, SeatIndex } from '@3dgames/shared';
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

const LUDO_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Utama 3D Ludo (Gratis · Non-Judi)',
    accent: 'emerald',
    items: [
      'Setiap pemain memiliki 4 pion di markas. Lempar dadu 1–6 (diacak aman di server).',
      'Angka 6 mengeluarkan pion dari markas (atau memajukan pion) dan memberi BONUS lempar dadu lagi (maksimal 3× angka 6 berturut-turut; jika 6 ketiga kali, giliran hangus!).',
      'Masuk jalur rumah (Home Stretch) sesuai warna Anda, lalu capai kotak tengah (Finish) dengan ANGKA PAS. Pemain pertama memasukkan 4 pion menang!',
    ],
  },
  {
    title: 'Safe Zone Bintang & Tendang Lawan',
    accent: 'amber',
    items: [
      '8 Petak Bintang / Start (Safe Zone) melindungi pion dari tendangan lawan.',
      'Mendarat di petak non-safe yang ditempati pion lawan akan MENENDANG pion lawan kembali ke markas dan memberi Anda BONUS lempar dadu lagi!',
      'Timer giliran 15 detik (auto-roll / auto-move jika habis). Kemenangan langsung tampil di Live Atrium Ticker.',
    ],
  },
  {
    title: 'Kontrol Lempar Dadu & Gerak Pion (Desktop)',
    accent: 'sky',
    items: [
      'Klik tombol besar "Lempar Dadu" di pojok kanan bawah atau klik langsung Dadu 3D di meja.',
      'Klik Kiri 1× pada pion bercahaya (atau seret/drag ke petak tujuan) untuk melangkah — otomatis melangkah jika hanya ada 1 pion legal.',
    ],
  },
  {
    title: 'Kamera FPV / TPV & 4 Level CPU AI',
    accent: 'purple',
    items: [
      'Klik Kanan + Geser = Putar Kamera, Scroll Wheel = Zoom, tombol [V] = ganti FPV (default) / TPV.',
      'Tersedia 2–4 pemain (Merah, Hijau, Kuning, Biru) serta mode Solo VS CPU: Easy, Medium, Hard, hingga Unbeatable.',
    ],
  },
];

const LUDO_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Ludo (Gratis · Non-Judi)',
    accent: 'emerald',
    items: [
      'Angka 6 membuka pion keluar markas & memberi bonus lempar dadu lagi (3× angka 6 beruntun = giliran hangus).',
      'Petak bintang (Safe Zone) aman dari tendangan. Mendarat di petak non-safe lawan = tendang balik ke markas + bonus lempar!',
      'Masuk jalur rumah warna Anda & wajib angka pas menuju Finish. Pertama memasukkan 4/4 pion menang!',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape',
    accent: 'sky',
    items: [
      'Tap tombol besar "Lempar Dadu" di kanan bawah atau Tap langsung Dadu 3D di meja.',
      'Tap pion yang bercahaya (atau seret 1 jari ke petak tujuan) untuk melangkah — otomatis melangkah jika hanya 1 pion legal.',
      'Geser 2 jari untuk memutar kamera, Pinch 2 jari untuk Zoom, dan Tap FPV/TPV di kanan atas untuk ubah sudut pandang.',
    ],
  },
];

const DICE_UNICODE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'] as const;

export const LudoHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as LudoClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? LUDO_HOW_TO_PLAY_MOBILE : LUDO_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Buka HowToPlayModal otomatis saat pertama kali masuk meja Ludo
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(LUDO_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer 15 detik di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain 3D Ludo');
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
  const currentTurnColor = LUDO_SEAT_COLORS[currentTurn];
  const currentTurnHex = LUDO_COLOR_HEX[currentTurnColor];
  const currentTurnInfo = table.seats[currentTurn];

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && currentTurn === viewerSeat
  );
  const canRoll = Boolean(isMyTurn && state?.subPhase === 'await_roll');
  const isChoosingPawn = Boolean(isMyTurn && state?.subPhase === 'await_move');
  const onlyOneMove = Boolean(isChoosingPawn && state && state.legalMoves.length === 1);

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const canFillBots =
    viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats && isWaiting;

  const activeSeatList: SeatIndex[] = state?.activeSeats?.length
    ? state.activeSeats
    : (table.seats.filter((s) => s.playerId !== null).map((s) => s.seatIndex) as SeatIndex[]);

  const handleRollDice = () => {
    if (!canRoll) return;
    onAction({ type: 'roll' });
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

              {/* Compact Mobile Landscape Status Pill */}
              {device.isCompactHUD && (
                <div
                  className={`flex items-center gap-1.5 bg-[#0A2221]/95 backdrop-blur-md border border-teal-400/45 shadow-md ${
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
                        : currentTurnInfo?.nickname || LUDO_COLOR_LABELS_ID[currentTurnColor]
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
                          : 'bg-white/10 text-teal-200'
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
              <div className="flex flex-wrap items-center gap-3.5 rounded-2xl bg-[#0A2221]/95 backdrop-blur-md border border-teal-400/40 px-4 py-2.5 shadow-xl">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] font-extrabold text-white">
                      {table.name}
                    </span>
                    <span className="rounded-full bg-teal-500/20 border border-teal-400/45 px-2 py-0.5 text-[11px] font-extrabold text-teal-200">
                      GRATIS · NON-JUDI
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
                    <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-slate-200 mt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/70"
                          style={{ backgroundColor: currentTurnHex.main }}
                        />
                        Giliran:{' '}
                        <strong className={isMyTurn ? 'text-amber-300' : 'text-teal-200'}>
                          {isMyTurn
                            ? `Anda (${LUDO_COLOR_LABELS_ID[currentTurnColor]})`
                            : `${currentTurnInfo?.nickname || LUDO_COLOR_LABELS_ID[currentTurnColor]}`}
                        </strong>
                      </span>
                      {state?.diceValue && (
                        <>
                          <span className="text-slate-500">·</span>
                          <span className="font-bold text-amber-200">
                            Dadu: {DICE_UNICODE[state.diceValue]} {state.diceValue}
                          </span>
                        </>
                      )}
                      {state && state.consecutiveSixes > 0 && (
                        <span className="rounded-full bg-amber-500/25 border border-amber-400/50 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                          Angka 6 ×{state.consecutiveSixes}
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
                          secondsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-teal-300'
                        }`}
                      />
                    )}
                    <div className="w-24">
                      <div className="flex justify-between text-xs font-mono mb-1">
                        <span className={isPaused ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                          {isPaused ? 'DIJEDA' : 'Timer'}
                        </span>
                        <span
                          className={
                            isPaused
                              ? 'text-amber-200 font-bold'
                              : secondsLeft <= 5
                              ? 'text-rose-300 font-bold'
                              : 'text-teal-200'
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
                              : 'bg-teal-400'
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

          {/* Top-Right: Kamera FPV/TPV, Cara Bermain, Isi CPU, Fullscreen, Menu */}
          {device.isCompactHUD ? (
            <div className="pointer-events-auto relative flex items-center gap-1">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className={`inline-flex items-center gap-1 bg-[#0A2221]/95 active:scale-95 backdrop-blur-md border border-teal-400/45 font-bold text-teal-100 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Camera
                    className={
                      device.isPhoneLandscape ? 'w-3.5 h-3.5 text-teal-400' : 'w-4 h-4 text-teal-400'
                    }
                  />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-teal-400 font-extrabold text-[#042320] shadow-md transition active:scale-95 ${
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
                  className={`inline-flex items-center justify-center bg-[#0A2221]/95 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Ludo"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-teal-400/40 bg-[#0A2221]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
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
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0A2221]/95 hover:bg-[#113533] backdrop-blur-md border border-teal-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-teal-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-teal-400" />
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2221]/95 hover:bg-[#113533] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4 text-amber-300" />
                <span>Cara Bermain</span>
              </button>

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400 hover:bg-teal-300 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-[#042320] shadow-lg transition"
                >
                  <Bot className="w-4 h-4" />
                  Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              )}

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2221]/95 hover:bg-[#113533] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                Beranda
              </button>
            </div>
          )}
        </div>

        {/* === BOTTOM BAR (Ramping di HP Landscape agar papan 3D lega!) === */}
        <div className="flex items-end justify-between gap-2">
          {/* Pojok Kiri Bawah: Chat + Mini Skor 4 Warna */}
          <div className="pointer-events-auto flex items-end gap-1.5 shrink-0">
            <TableChat messages={chatMessages} onSend={onSendChat} compact={device.isCompactHUD} />

            {state && isPlaying && (
              <div
                className={`flex items-center gap-1 bg-[#0A2221]/90 backdrop-blur-md border border-teal-400/35 shadow-lg ${
                  device.isPhoneLandscape
                    ? 'h-8 rounded-lg px-2 text-[10px]'
                    : 'rounded-xl px-2.5 py-1.5 text-xs'
                }`}
              >
                {activeSeatList.map((sIdx) => {
                  const s = state.seats[sIdx];
                  if (!s) return null;
                  const hex = LUDO_COLOR_HEX[s.color];
                  const active = currentTurn === sIdx;
                  return (
                    <div
                      key={sIdx}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold transition ${
                        active ? 'bg-white/20 ring-1 ring-amber-300/80 text-white' : 'text-slate-300'
                      }`}
                      title={`${s.nickname || LUDO_COLOR_LABELS_ID[s.color]} — ${s.finishedCount}/4 Finish · ${s.kicksCount} Tendang`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: hex.main }}
                      />
                      <span>{s.finishedCount}/4</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tengah Bawah: Banner Ringkas (Menunggu / Info Event / Pause) */}
          <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
            {isWaiting && (
              <div
                className={`rounded-xl bg-[#0A2221]/95 backdrop-blur-md border border-amber-400/40 shadow-2xl flex items-center gap-2 ${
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
                    className={`inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 font-extrabold text-[#1f1603] shadow transition ${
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
              <div className="max-w-lg truncate rounded-xl bg-[#0A2221]/90 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-medium text-teal-100 shadow-lg">
                {state.lastEventText}
              </div>
            )}
          </div>

          {/* Pojok Kanan Bawah: Tombol Besar LEMPAR DADU / Status Pilih Pion */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            {isPlaying && viewerSeat !== null && (
              <>
                {canRoll ? (
                  <button
                    type="button"
                    onClick={handleRollDice}
                    className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 hover:brightness-105 active:scale-95 font-extrabold text-[#1E1505] border-2 border-amber-100/90 shadow-2xl transition animate-pulse ${
                      device.isPhoneLandscape
                        ? 'h-10 px-4 text-xs'
                        : 'h-12 sm:h-14 px-6 sm:px-8 text-sm sm:text-base'
                    }`}
                  >
                    <Dices className={device.isPhoneLandscape ? 'w-4 h-4' : 'w-6 h-6'} />
                    <span>Lempar Dadu</span>
                  </button>
                ) : isChoosingPawn ? (
                  <div
                    className={`inline-flex items-center gap-2 rounded-2xl bg-[#0A2221]/95 backdrop-blur-md border-2 border-emerald-400/75 font-extrabold text-emerald-200 shadow-2xl ${
                      device.isPhoneLandscape
                        ? 'h-9 px-3 text-[11px]'
                        : 'h-12 px-5 text-xs sm:text-sm'
                    }`}
                  >
                    <Zap className="w-4 h-4 text-amber-300 animate-bounce shrink-0" />
                    <span>
                      {onlyOneMove
                        ? `Dadu ${state?.diceValue} · Melangkah otomatis...`
                        : `Dadu ${state?.diceValue} · Pilih pion bercahaya!`}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl bg-[#0A2221]/90 backdrop-blur-md border border-white/15 text-slate-300 font-semibold ${
                      device.isPhoneLandscape
                        ? 'h-8 px-2.5 text-[11px]'
                        : 'h-10 px-4 text-xs'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 text-teal-300" />
                    <span className="truncate max-w-[140px]">
                      Giliran {currentTurnInfo?.nickname || LUDO_COLOR_LABELS_ID[currentTurnColor]}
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
          <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-amber-400/70 bg-[#081E1D]/95 text-white shadow-2xl overflow-hidden">
            <div
              className={`shrink-0 flex items-center gap-3 border-b border-white/10 bg-gradient-to-r from-teal-950 via-[#0C2F2D] to-amber-950/60 ${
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
                  Pemenang 3D Ludo · Ronde {state.roundSummary.roundNumber}
                </div>
                <h3
                  className={`font-display font-extrabold truncate ${
                    device.isShortLandscape ? 'text-base' : 'text-xl'
                  }`}
                >
                  {state.roundSummary.winnerName} (
                  {LUDO_COLOR_LABELS_ID[state.roundSummary.winnerColor]})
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
                  const hex = LUDO_COLOR_HEX[row.color];
                  return (
                    <div
                      key={row.seatIndex}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 ${
                        device.isShortLandscape ? 'py-1.5 text-xs' : 'py-2.5 text-sm'
                      } ${
                        row.isWinner
                          ? 'bg-amber-400/20 border-amber-400/60 text-amber-100'
                          : 'bg-white/5 border-white/10 text-slate-200'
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
                      <div className="flex items-center gap-2.5 shrink-0 font-mono text-xs">
                        <span className="text-emerald-300 font-bold">{row.finishedCount}/4</span>
                        <span className="text-rose-300">{row.kicksCount}× tendang</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onLeaveTable}
                  className={`inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 font-bold text-slate-100 transition ${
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
                    className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 hover:brightness-110 font-extrabold text-[#042320] shadow-lg transition ${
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
        gameId={LUDO_GAME_ID}
        gameTitle="3D Ludo"
        subtitle="Board Games Room · Gratis (Non-Judi) · 2–4 Pemain & 4-Tier CPU AI"
        sections={howToPlaySections}
        isTimerPaused={Boolean(isPlaying && viewerSeat !== null)}
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
