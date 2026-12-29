import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Camera,
  Clock,
  Cpu,
  Crown,
  Eye,
  Flag,
  HelpCircle,
  Home,
  MoreVertical,
  PauseCircle,
  RotateCcw,
  SkipForward,
  Trophy,
  X,
} from 'lucide-react';
import {
  CPU_DIFFICULTY_META,
  OTHELLO_COLOR_LABELS_ID,
  OTHELLO_GAME_ID,
} from '@3dgames/shared';
import type { OthelloClientState, OthelloDisc } from '@3dgames/shared';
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

const OTHELLO_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Utama 3D Othello / Reversi (Gratis · Non-Judi)',
    accent: 'emerald',
    items: [
      'Papan 8×8 dimulai dengan 4 keping bersilang di tengah (2 Hitam, 2 Putih). Hitam selalu melangkah pertama.',
      'Letakkan keping di kotak kosong yang menjepit minimal 1 keping lawan secara horizontal, vertikal, atau diagonal (8 arah). Seluruh keping lawan yang terjepit otomatis membalik 180° menjadi warna Anda!',
      'Auto-Pass: jika seorang pemain tidak memiliki langkah legal, gilirannya otomatis dilewati (Pass) dengan notifikasi jelas dan lawan langsung melangkah lagi.',
      'Permainan berakhir saat 64 kotak penuh atau kedua pemain sama-sama tidak punya langkah legal. Pemilik keping terbanyak menang (sama = Seri).',
    ],
  },
  {
    title: 'Kontrol Klik Kotak & Drag Keping 3D (Desktop)',
    accent: 'sky',
    items: [
      'Semua kotak langkah legal ditandai cincin lembut. Arahkan kursor ke kotak legal untuk melihat angka jumlah keping lawan yang akan dibalik (+N) beserta preview keping yang terangkat.',
      'Klik 1× kotak legal untuk langsung menaruh keping, ATAU klik-tahan keping cadangan di baki pinggir meja lalu seret ke kotak legal.',
      'Timer giliran 20 detik (jeda otomatis saat panduan ini dibuka). Klik Kanan + Geser = Putar Kamera, Scroll = Zoom, [V] = FPV/TPV, [ESC] = Menu Jeda.',
    ],
  },
  {
    title: 'Strategi & 4 Level CPU AI',
    accent: 'amber',
    items: [
      'Kuasai 4 sudut (A1, H1, A8, H8) karena keping di sudut tidak pernah bisa dibalik! Hindari menaruh di X-square (B2, G2, B7, G7) saat sudutnya masih kosong.',
      'Tantang CPU Easy (acak), Medium (greedy), Hard (Alpha-Beta depth 4 + bobot sudut), hingga Unbeatable (Iterative Deepening depth 6+ + Endgame Exact Solver ≤10 kotak kosong).',
    ],
  },
];

const OTHELLO_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Othello / Reversi (Gratis)',
    accent: 'emerald',
    items: [
      'Papan 8×8 mulai dari 4 keping tengah bersilang. Hitam melangkah pertama.',
      'Jepit keping lawan di 8 arah (lurus/diagonal) agar seluruh keping terjepit membalik 180° menjadi warna Anda.',
      'Jika tidak ada langkah legal, giliran otomatis Auto-Pass. Pemenang ditentukan oleh jumlah keping terbanyak saat papan penuh atau keduanya buntu.',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape',
    accent: 'sky',
    items: [
      'Tap langsung kotak legal bercincin lembut untuk meletakkan keping.',
      'ATAU tekan-tahan & seret 1 jari keping cadangan dari baki pinggir meja ke atas papan untuk melihat angka +N keping yang dibalik, lalu lepas di kotak legal!',
      'Geser 2 jari = Putar Kamera, Pinch 2 jari = Zoom, Tap FPV/TPV di kanan atas untuk ubah sudut pandang.',
    ],
  },
];

const DiscDot: React.FC<{ disc: OthelloDisc; size?: 'sm' | 'md' | 'lg' }> = ({
  disc,
  size = 'md',
}) => {
  const dims =
    size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
  return (
    <span
      className={`inline-block shrink-0 rounded-full border shadow-sm ${dims} ${
        disc === 'B'
          ? 'bg-gradient-to-br from-[#353B48] to-[#111318] border-[#64748B]/70'
          : 'bg-gradient-to-br from-[#FFFFFF] to-[#E5DFD0] border-[#B8AD98]'
      }`}
    />
  );
};

export const OthelloHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as OthelloClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(20_000);
  const [visiblePassBanner, setVisiblePassBanner] = useState<string | null>(null);

  const autoShownForTableRef = useRef<string | null>(null);
  const lastPassBannerSeqRef = useRef<number>(0);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? OTHELLO_HOW_TO_PLAY_MOBILE : OTHELLO_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Reset modal lokal saat berpindah meja atau fase berubah
  useEffect(() => {
    setConfirmResign(false);
    setCompactMenuOpen(false);
  }, [table.tableId, state?.phase]);

  // Auto-open HowToPlayModal saat pertama kali masuk meja Othello
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(OTHELLO_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer 20 detik di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain 3D Othello');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Countdown timer giliran 20 detik sinkron dari server
  useEffect(() => {
    if (state?.isPaused) {
      setTimeLeftMs(state.pausedRemainingMs ?? state.turnDurationMs ?? 20_000);
      return;
    }
    if (!state?.turnDeadline || state.phase !== 'playing') {
      setTimeLeftMs(0);
      return;
    }
    const tick = () => {
      setTimeLeftMs(Math.max(0, state.turnDeadline! - Date.now()));
    };
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, [state?.turnDeadline, state?.isPaused, state?.pausedRemainingMs, state?.turnDurationMs, state?.phase]);

  // Tampilkan notifikasi banner jelas saat terjadi Auto-Pass
  useEffect(() => {
    const passEvent = state?.lastPassEvent;
    if (!passEvent) {
      setVisiblePassBanner(null);
      return;
    }
    if (passEvent.seq !== lastPassBannerSeqRef.current) {
      lastPassBannerSeqRef.current = passEvent.seq;
      setVisiblePassBanner(passEvent.reason);
      const timer = window.setTimeout(() => {
        setVisiblePassBanner((cur) => (cur === passEvent.reason ? null : cur));
      }, 4200);
      return () => window.clearTimeout(timer);
    }
  }, [state?.lastPassEvent]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';
  const isPaused = Boolean(state?.isPaused);

  const blackSeat = state?.seats[0];
  const whiteSeat = state?.seats[1];
  const blackCount = state?.blackCount ?? 2;
  const whiteCount = state?.whiteCount ?? 2;
  const currentTurnSeat: 0 | 1 = state?.currentTurnSeat ?? 0;
  const currentTurnDisc: OthelloDisc = state?.currentTurnDisc ?? 'B';

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && currentTurnSeat === viewerSeat
  );
  const viewerDisc: OthelloDisc | null =
    viewerSeat === 0 ? 'B' : viewerSeat === 1 ? 'W' : null;

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const isLowTime = isPlaying && !isPaused && secondsLeft <= 5 && secondsLeft > 0;

  const canFillBots =
    viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats && isWaiting;
  const isSlim = device.isPhoneLandscape || device.isShortLandscape;
  const modalOpen =
    showHowToPlay ||
    confirmResign ||
    compactMenuOpen ||
    Boolean(isRoundEnd && state?.roundSummary);

  const blackName = blackSeat?.nickname ?? table.seats[0]?.nickname ?? 'Hitam';
  const whiteName = whiteSeat?.nickname ?? table.seats[1]?.nickname ?? 'Putih';

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${modalOpen ? 'z-50' : 'z-20'} flex flex-col justify-between ${
        isSlim ? 'p-1.5 sm:p-2' : 'p-3 sm:p-4'
      }`}
    >
      {/* ==================== TOP BAR (RAMPING UNTUK HP LANDSCAPE 915x300) ==================== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        {/* KIRI: Tombol Keluar + ESC Menu + Info Meja */}
        <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
          <ExitToLoungeButton
            tableName={table.name}
            isGameInProgress={isPlaying && !isSpectator}
            onLeaveTable={onLeaveTable}
            exitLabel="Keluar ke Board Games"
            compactExitLabel="Keluar"
          />
          {!isSlim && (
            <div className="hidden md:flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-[#121D18]/85 backdrop-blur-md px-3 py-1.5 text-white shadow-lg">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shrink-0" />
              <div className="leading-tight">
                <div className="text-xs font-extrabold tracking-wide text-emerald-100 truncate max-w-[160px]">
                  {table.name}
                </div>
                <div className="text-[10px] text-emerald-300/80">
                  {isSpectator
                    ? 'Mode Penonton'
                    : state?.roundNumber
                    ? `Ronde ${state.roundNumber} · Gratis`
                    : 'Board Games Room · Gratis'}
                </div>
              </div>
            </div>
          )}
          {isSpectator && isSlim && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-950/85 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-200">
              <Eye className="w-3 h-3" />
              Tonton
            </span>
          )}
        </div>

        {/* TENGAH: HUD SKOR KEPING HITAM VS PUTIH + TIMER 20 DETIK */}
        <div
          className={`pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-md shadow-xl transition ${
            isLowTime
              ? 'border-rose-400/90 bg-[#1B1215]/90'
              : 'border-emerald-400/45 bg-[#101D17]/90'
          } ${isSlim ? 'px-2 py-1' : 'px-3.5 py-1.5'}`}
        >
          <div className={`flex items-center ${isSlim ? 'gap-1.5' : 'gap-3'}`}>
            {/* Sisi HITAM (Seat 0) */}
            <div
              className={`flex items-center rounded-xl transition ${
                isSlim ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2.5 py-1'
              } ${
                isPlaying && currentTurnSeat === 0
                  ? 'bg-emerald-500/25 ring-1 ring-emerald-300/80'
                  : 'bg-white/5'
              }`}
            >
              <DiscDot disc="B" size={isSlim ? 'sm' : 'md'} />
              <div className="min-w-0 leading-none">
                <div
                  className={`font-bold text-emerald-100/90 truncate ${
                    isSlim ? 'text-[10px] max-w-[64px]' : 'text-[11px] max-w-[92px]'
                  }`}
                >
                  {blackName}
                  {viewerSeat === 0 ? ' (Anda)' : ''}
                </div>
                {!isSlim && blackSeat?.isBot && blackSeat.botDifficulty && (
                  <div className="text-[9px] text-amber-300/85 font-semibold mt-0.5">
                    CPU · {CPU_DIFFICULTY_META[blackSeat.botDifficulty].shortLabel}
                  </div>
                )}
              </div>
              <span
                className={`font-black tabular-nums text-white ${
                  isSlim ? 'text-sm pl-0.5' : 'text-lg pl-1'
                }`}
              >
                {blackCount}
              </span>
            </div>

            {/* Timer 20 Detik / Status Tengah */}
            <div className="flex flex-col items-center justify-center min-w-[44px] sm:min-w-[54px]">
              {isPaused ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                  <PauseCircle className="w-3 h-3" />
                  JEDA
                </span>
              ) : isPlaying ? (
                <div
                  className={`inline-flex items-center gap-1 font-mono font-black tabular-nums ${
                    isLowTime ? 'text-rose-300 animate-pulse' : 'text-amber-200'
                  } ${isSlim ? 'text-xs' : 'text-sm'}`}
                >
                  <Clock className={isSlim ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                  {secondsLeft}d
                </div>
              ) : (
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300/80">
                  VS
                </span>
              )}
              {!isSlim && isPlaying && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-200/75">
                  {currentTurnDisc === 'B' ? 'Giliran Hitam' : 'Giliran Putih'}
                </span>
              )}
            </div>

            {/* Sisi PUTIH (Seat 1) */}
            <div
              className={`flex items-center rounded-xl transition ${
                isSlim ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2.5 py-1'
              } ${
                isPlaying && currentTurnSeat === 1
                  ? 'bg-amber-400/25 ring-1 ring-amber-200/90'
                  : 'bg-white/5'
              }`}
            >
              <span
                className={`font-black tabular-nums text-white ${
                  isSlim ? 'text-sm pr-0.5' : 'text-lg pr-1'
                }`}
              >
                {whiteCount}
              </span>
              <div className="min-w-0 text-right leading-none">
                <div
                  className={`font-bold text-emerald-100/90 truncate ${
                    isSlim ? 'text-[10px] max-w-[64px]' : 'text-[11px] max-w-[92px]'
                  }`}
                >
                  {whiteName}
                  {viewerSeat === 1 ? ' (Anda)' : ''}
                </div>
                {!isSlim && whiteSeat?.isBot && whiteSeat.botDifficulty && (
                  <div className="text-[9px] text-amber-300/85 font-semibold mt-0.5">
                    CPU · {CPU_DIFFICULTY_META[whiteSeat.botDifficulty].shortLabel}
                  </div>
                )}
              </div>
              <DiscDot disc="W" size={isSlim ? 'sm' : 'md'} />
            </div>
          </div>

          {/* Progress Bar Timer 20 Detik */}
          {isPlaying && (
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
              <div
                className={`h-full transition-all duration-150 ${
                  isLowTime
                    ? 'bg-rose-400'
                    : currentTurnSeat === 0
                    ? 'bg-emerald-400'
                    : 'bg-amber-300'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* KANAN: Kamera FPV/TPV, Cara Bermain (?), Fullscreen, Menu */}
        <div className="pointer-events-auto relative flex items-center gap-1 sm:gap-1.5">
          {viewerSeat !== null && !isSpectator && (
            <button
              type="button"
              onClick={onToggleCameraMode}
              title="Ubah Sudut Kamera (V)"
              className={`inline-flex items-center gap-1 rounded-xl border border-emerald-300/35 bg-[#101D17]/90 hover:bg-[#192E24] text-emerald-50 font-extrabold shadow-lg transition ${
                isSlim ? 'h-8 px-2 text-[10px]' : 'h-9 px-2.5 text-xs'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-emerald-300" />
              <span>{cameraMode.toUpperCase()}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            title="Cara Bermain & Aturan (Timer Dijeda)"
            className={`inline-flex items-center justify-center rounded-xl border border-amber-300/45 bg-[#1E1A11]/90 hover:bg-[#2C2517] text-amber-200 font-bold shadow-lg transition ${
              isSlim ? 'h-8 w-8' : 'h-9 px-2.5 gap-1 text-xs'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            {!isSlim && <span className="hidden sm:inline">Panduan</span>}
          </button>

          <FullscreenToggleButton compact={isSlim} />

          {/* Menu tambahan (Menyerah / Kembali ke Lobi) */}
          {viewerSeat !== null && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setCompactMenuOpen((o) => !o)}
                className={`inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#101D17]/90 hover:bg-[#1A2D24] text-emerald-100 shadow-lg transition ${
                  isSlim ? 'h-8 w-8' : 'h-9 w-9'
                }`}
                aria-label="Menu meja Othello"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {compactMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setCompactMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 z-50 w-48 rounded-2xl border border-emerald-400/35 bg-[#101A15]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-xs text-white">
                    {isPlaying && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompactMenuOpen(false);
                          setConfirmResign(true);
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-bold text-rose-300 hover:bg-rose-500/20 transition"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Menyerah (Resign)
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCompactMenuOpen(false);
                        onLeaveTable();
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-bold text-emerald-100 hover:bg-white/10 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Kembali ke Ruangan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompactMenuOpen(false);
                        onBackToHub();
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-bold text-amber-200 hover:bg-white/10 transition"
                    >
                      <Home className="w-3.5 h-3.5" />
                      Ke Grand Atrium
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ==================== BANNER NOTIFIKASI AUTO-PASS / JEDA ==================== */}
      <div className="flex flex-col items-center gap-1.5 my-auto pointer-events-none">
        {visiblePassBanner && isPlaying && (
          <div className="animate-bounce rounded-2xl border-2 border-amber-300/90 bg-[#1F170A]/95 backdrop-blur-md px-4 py-2 text-center shadow-2xl max-w-md">
            <div className="inline-flex items-center gap-1.5 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-wider">
              <SkipForward className="w-4 h-4" />
              Auto-Pass!
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-amber-50 mt-0.5 leading-snug">
              {visiblePassBanner}
            </p>
          </div>
        )}

        {isPaused && isPlaying && !showHowToPlay && !isPauseMenuOpen && (
          <div className="rounded-2xl border border-amber-300/70 bg-[#1C160C]/90 backdrop-blur-md px-4 py-2 text-center shadow-xl">
            <div className="inline-flex items-center gap-1.5 text-amber-200 font-extrabold text-xs sm:text-sm">
              <PauseCircle className="w-4 h-4" />
              Timer Dijeda {state?.pauseReason ? `· ${state.pauseReason}` : ''}
            </div>
          </div>
        )}
      </div>

      {/* ==================== BOTTOM BAR (STATUS GILIRAN, ISI BOT & CHAT) ==================== */}
      <div className="flex items-end justify-between gap-2">
        {/* Kiri Bawah: Chat Meja (ramping) */}
        <div className="pointer-events-auto">
          <TableChat messages={chatMessages} onSend={onSendChat} compact={device.isCompactHUD} />
        </div>

        {/* Tengah/Kanan Bawah: Prompt Aksi / Status Giliran */}
        <div className="pointer-events-auto flex items-center gap-2 ml-auto">
          {isWaiting && (
            <div
              className={`flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-[#101D17]/90 backdrop-blur-md text-white shadow-xl ${
                isSlim ? 'px-2.5 py-1.5' : 'px-4 py-2.5'
              }`}
            >
              <span className={isSlim ? 'text-[11px] font-bold text-emerald-100' : 'text-xs font-bold text-emerald-100'}>
                Menunggu lawan ({table.seatedCount}/{table.maxSeats})...
              </span>
              {canFillBots && (
                <button
                  type="button"
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:brightness-110 font-extrabold text-white shadow transition ${
                    isSlim ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" />
                  Lawan CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              )}
            </div>
          )}

          {isPlaying && (
            <div
              className={`flex items-center gap-2 rounded-2xl border backdrop-blur-md shadow-xl ${
                isMyTurn
                  ? 'border-emerald-300/80 bg-[#0D2B1E]/90 text-emerald-50'
                  : 'border-white/15 bg-[#111916]/85 text-emerald-100/85'
              } ${isSlim ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs'}`}
            >
              {isMyTurn && viewerDisc ? (
                <>
                  <DiscDot disc={viewerDisc} size="sm" />
                  <span className="font-extrabold">
                    Giliran Anda ({OTHELLO_COLOR_LABELS_ID[viewerDisc]})
                  </span>
                  <span className="rounded-full bg-emerald-400/25 border border-emerald-300/50 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                    {state?.legalMoves.length ?? 0} langkah
                  </span>
                  {!isSlim && (
                    <span className="hidden lg:inline text-emerald-200/80">
                      · Tap kotak legal atau seret keping dari pinggir meja
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Cpu className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="font-bold">
                    Giliran {currentTurnSeat === 0 ? blackName : whiteName} (
                    {OTHELLO_COLOR_LABELS_ID[currentTurnDisc]})...
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ==================== MODAL KONFIRMASI MENYERAH ==================== */}
      {confirmResign && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3"
          onClick={() => setConfirmResign(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-rose-400/50 bg-[#171214] text-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base">Menyerah di Pertandingan Ini?</h3>
                <p className="text-xs text-rose-200/80">Lawan akan langsung dinyatakan menang ronde ini.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResign(false)}
                className="rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResign(false);
                  onAction({ type: 'resign' });
                }}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-extrabold text-white shadow"
              >
                Ya, Menyerah
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL HASIL AKHIR PERTANDINGAN ==================== */}
      {isRoundEnd && state?.roundSummary && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-2 sm:p-4">
          <div
            className={`w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-emerald-400/65 bg-[#0F1E18]/95 text-white shadow-2xl overflow-hidden ${
              isSlim ? 'max-w-lg' : ''
            }`}
          >
            <div
              className={`shrink-0 flex items-center justify-between gap-3 bg-gradient-to-r from-[#0E4F34] to-[#136B46] border-b border-emerald-300/25 ${
                isSlim ? 'px-4 py-2' : 'px-5 py-3.5'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex items-center justify-center rounded-2xl bg-amber-400/20 border border-amber-300/50 text-amber-300 ${
                    isSlim ? 'h-8 w-8' : 'h-10 w-10'
                  }`}
                >
                  {state.roundSummary.isDraw ? (
                    <Crown className="w-5 h-5" />
                  ) : (
                    <Trophy className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className={`font-display font-extrabold ${isSlim ? 'text-sm' : 'text-lg'}`}>
                    {state.roundSummary.isDraw
                      ? 'Pertandingan Seri!'
                      : viewerSeat !== null && state.roundSummary.winnerSeat === viewerSeat
                      ? 'Selamat! Anda Menang!'
                      : `${state.roundSummary.winnerName} Menang!`}
                  </h3>
                  <p className="text-[11px] text-emerald-100/85">
                    {state.roundSummary.reason === 'board_full'
                      ? 'Papan 8×8 penuh'
                      : state.roundSummary.reason === 'double_pass'
                      ? 'Kedua pemain tidak memiliki langkah legal'
                      : 'Pertandingan selesai karena menyerah'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLeaveTable}
                className="h-8 w-8 flex items-center justify-center rounded-xl text-emerald-100/80 hover:bg-white/10"
                aria-label="Tutup hasil"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`flex-1 min-h-0 overflow-y-auto ${isSlim ? 'p-3 space-y-2.5' : 'p-5 space-y-4'}`}>
              {/* Kartu Skor Akhir Hitam vs Putih */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  className={`rounded-2xl border p-2.5 sm:p-3 flex items-center justify-between ${
                    state.roundSummary.winnerSeat === 0
                      ? 'border-amber-300 bg-emerald-500/20'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <DiscDot disc="B" size={isSlim ? 'md' : 'lg'} />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-emerald-200/80">Hitam</div>
                      <div className="text-xs sm:text-sm font-extrabold truncate">{blackName}</div>
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums">
                    {state.roundSummary.blackCount}
                  </div>
                </div>

                <div
                  className={`rounded-2xl border p-2.5 sm:p-3 flex items-center justify-between ${
                    state.roundSummary.winnerSeat === 1
                      ? 'border-amber-300 bg-emerald-500/20'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <DiscDot disc="W" size={isSlim ? 'md' : 'lg'} />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-emerald-200/80">Putih</div>
                      <div className="text-xs sm:text-sm font-extrabold truncate">{whiteName}</div>
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums">
                    {state.roundSummary.whiteCount}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {viewerSeat !== null && (
                  <button
                    type="button"
                    onClick={onStartNextRound}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 font-extrabold text-white shadow-lg transition ${
                      isSlim ? 'h-9 px-3 text-xs' : 'h-11 px-4 text-sm'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Main Lagi
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeaveTable}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 font-bold text-white transition ${
                    isSlim ? 'h-9 px-3 text-xs' : 'h-11 px-4 text-sm'
                  }`}
                >
                  Keluar Meja
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL PANDUAN CARA BERMAIN (JEDA TIMER) ==================== */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={OTHELLO_GAME_ID}
        gameTitle="3D Othello (Reversi)"
        subtitle="Board Games Room · Papan 8×8 Hijau Zamrud & Wave-Flip 3D"
        sections={howToPlaySections}
        isTimerPaused={Boolean(isPlaying && viewerSeat !== null)}
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
