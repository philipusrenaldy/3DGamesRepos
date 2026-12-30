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
  Trophy,
  X,
} from 'lucide-react';
import {
  CONNECT_FOUR_COLOR_LABELS_ID,
  CONNECT_FOUR_GAME_ID,
  CPU_DIFFICULTY_META,
} from '@3dgames/shared';
import type { ConnectFourClientState, ConnectFourColor } from '@3dgames/shared';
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

const CONNECT_FOUR_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Utama 3D Connect Four / Empat Berderet (Gratis)',
    accent: 'emerald',
    items: [
      'Papan vertikal standar terdiri dari 7 kolom × 6 baris (42 slot). Pemain 1 memakai koin Merah Metalik dan Pemain 2 memakai koin Kuning Emas.',
      'Pada giliran Anda, pilih salah satu kolom (1–7) yang belum penuh; koin jatuh ke baris kosong terbawah pada kolom tersebut.',
      'Pemain pertama yang membentuk 4 koin berderet secara horizontal, vertikal, atau diagonal menang! Keempat koin pemenang akan langsung menyala & berdenyut emas.',
      'Jika seluruh 42 slot penuh tanpa ada pemenang, pertandingan berakhir Seri (Draw).',
    ],
  },
  {
    title: 'Kontrol 1-Klik, Ghost Preview & Drag-and-Drop 3D (Desktop)',
    accent: 'sky',
    items: [
      'Arahkan kursor ke salah satu kolom untuk melihat koin bayangan (ghost coin) mengambang di atas kolom beserta cincin slot pendaratan.',
      'Klik 1× langsung pada kolom untuk menjatuhkan koin, ATAU klik-tahan koin dari baki samping meja lalu seret ke atas kolom pilihan Anda.',
      'Timer giliran 20 detik dijeda otomatis saat panduan ini dibuka. Klik Kanan + Geser = Putar Kamera, Scroll = Zoom, [V] = FPV/TPV, [ESC] = Menu Jeda.',
    ],
  },
  {
    title: '4 Tingkat Kesulitan CPU AI',
    accent: 'amber',
    items: [
      'Easy (acak + sesekali blokir 3-berderet), Medium (Minimax depth 2 — selalu ambil kemenangan & blokir 3-berderet), Hard (Alpha-Beta depth 5 + kontrol kolom tengah), hingga Unbeatable (Alpha-Beta depth 8 + transposition cache).',
      'Tips: Kuasai kolom tengah (kolom 4) sejak awal karena membuka jalur 4-berderet horizontal dan diagonal terbanyak!',
    ],
  },
];

const CONNECT_FOUR_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Connect Four (Empat Berderet)',
    accent: 'emerald',
    items: [
      'Papan vertikal 7 kolom × 6 baris. Merah Metalik vs Kuning Emas — jatuhkan koin ke kolom yang belum penuh.',
      'Bentuk 4 koin berderet (horizontal, vertikal, atau diagonal) untuk menang! Jika 42 slot penuh tanpa pemenang, hasil Seri.',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape',
    accent: 'sky',
    items: [
      '1-Tap langsung pada kolom pilihan Anda untuk menjatuhkan koin secara instan.',
      'ATAU sentuh-tahan & seret koin dari baki samping meja (atau geser jari di papan) untuk melihat ghost coin preview, lalu lepas di kolom tujuan!',
      'Geser 2 jari = Putar Kamera, Pinch 2 jari = Zoom, Tap FPV/TPV di kanan atas untuk ubah sudut kamera.',
    ],
  },
];

const CoinDot: React.FC<{ color: ConnectFourColor; size?: 'sm' | 'md' | 'lg' }> = ({
  color,
  size = 'md',
}) => {
  const dims = size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
  return (
    <span
      className={`inline-block shrink-0 rounded-full border shadow-sm ${dims} ${
        color === 'R'
          ? 'bg-gradient-to-br from-[#F87171] via-[#DC2626] to-[#991B1B] border-[#FCA5A5]/80'
          : 'bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#CA8A04] border-[#FEF9C3]/85'
      }`}
    />
  );
};

export const ConnectFourHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as ConnectFourClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(20_000);

  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () =>
      device.isTouchDevice
        ? CONNECT_FOUR_HOW_TO_PLAY_MOBILE
        : CONNECT_FOUR_HOW_TO_PLAY_DESKTOP,
    [device.isTouchDevice]
  );

  useEffect(() => {
    setConfirmResign(false);
    setCompactMenuOpen(false);
  }, [table.tableId, state?.phase]);

  // Auto-open Cara Bermain saat pertama kali masuk meja Connect Four
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(CONNECT_FOUR_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer giliran di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain 3D Connect Four');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Sinkronisasi countdown timer giliran dari server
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
  }, [
    state?.turnDeadline,
    state?.isPaused,
    state?.pausedRemainingMs,
    state?.turnDurationMs,
    state?.phase,
  ]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';
  const isPaused = Boolean(state?.isPaused);

  const redSeat = state?.seats[0];
  const yellowSeat = state?.seats[1];
  const redWins = redSeat?.wins ?? 0;
  const yellowWins = yellowSeat?.wins ?? 0;
  const currentTurnSeat: 0 | 1 = state?.currentTurnSeat ?? 0;
  const currentTurnColor: ConnectFourColor = state?.currentTurnColor ?? 'R';

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && currentTurnSeat === viewerSeat
  );
  const viewerColor: ConnectFourColor | null =
    viewerSeat === 0 ? 'R' : viewerSeat === 1 ? 'Y' : null;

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

  const redName = redSeat?.nickname ?? table.seats[0]?.nickname ?? 'Merah';
  const yellowName = yellowSeat?.nickname ?? table.seats[1]?.nickname ?? 'Kuning';

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${modalOpen ? 'z-50' : 'z-20'} flex flex-col justify-between ${
        isSlim ? 'p-1.5 sm:p-2' : 'p-3 sm:p-4'
      }`}
    >
      {/* ==================== TOP BAR (RAPI BARIS 1 — BEBAS TUMPUKAN MUTE/MIC) ==================== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        {/* KIRI: Tombol Keluar persisten + Info Meja */}
        <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
          <ExitToLoungeButton
            tableName={table.name}
            isGameInProgress={isPlaying && !isSpectator}
            onLeaveTable={onLeaveTable}
            exitLabel="Keluar ke Board Games"
            compactExitLabel="Keluar"
          />
          {!isSlim && (
            <div className="hidden md:flex items-center gap-2 rounded-2xl border border-blue-400/40 bg-[#0F1B33]/88 backdrop-blur-md px-3 py-1.5 text-white shadow-lg">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-400 shrink-0" />
              <div className="leading-tight">
                <div className="text-xs font-extrabold tracking-wide text-blue-100 truncate max-w-[175px]">
                  {table.name}
                </div>
                <div className="text-[10px] text-blue-200/80">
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

        {/* TENGAH: SKOR MERAH VS KUNING + TIMER GILIRAN 20 DETIK */}
        <div
          className={`pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-md shadow-xl transition ${
            isLowTime
              ? 'border-rose-400/90 bg-[#221118]/92'
              : 'border-blue-400/45 bg-[#0E1930]/92'
          } ${isSlim ? 'px-2 py-1' : 'px-3.5 py-1.5'}`}
        >
          <div className={`flex items-center ${isSlim ? 'gap-1.5' : 'gap-3'}`}>
            {/* Pemain 1: MERAH METALIK (Seat 0) */}
            <div
              className={`flex items-center rounded-xl transition ${
                isSlim ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2.5 py-1'
              } ${
                isPlaying && currentTurnSeat === 0
                  ? 'bg-red-500/30 ring-1 ring-red-300/90'
                  : 'bg-white/5'
              }`}
            >
              <CoinDot color="R" size={isSlim ? 'sm' : 'md'} />
              <div className="min-w-0 leading-none">
                <div
                  className={`font-bold text-blue-50 truncate ${
                    isSlim ? 'text-[10px] max-w-[64px]' : 'text-[11px] max-w-[96px]'
                  }`}
                >
                  {redName}
                  {viewerSeat === 0 ? ' (Anda)' : ''}
                </div>
                {!isSlim && redSeat?.isBot && redSeat.botDifficulty && (
                  <div className="text-[9px] text-amber-300/90 font-semibold mt-0.5">
                    CPU · {CPU_DIFFICULTY_META[redSeat.botDifficulty].shortLabel}
                  </div>
                )}
              </div>
              <span
                className={`font-black tabular-nums text-white ${
                  isSlim ? 'text-sm pl-0.5' : 'text-lg pl-1'
                }`}
                title="Total Kemenangan Merah"
              >
                {redWins}
              </span>
            </div>

            {/* Timer Tengah */}
            <div className="flex flex-col items-center justify-center min-w-[44px] sm:min-w-[56px]">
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
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200/80">
                  VS
                </span>
              )}
              {!isSlim && isPlaying && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-blue-200/80">
                  {currentTurnColor === 'R' ? 'Giliran Merah' : 'Giliran Kuning'}
                </span>
              )}
            </div>

            {/* Pemain 2: KUNING EMAS (Seat 1) */}
            <div
              className={`flex items-center rounded-xl transition ${
                isSlim ? 'gap-1 px-1.5 py-0.5' : 'gap-2 px-2.5 py-1'
              } ${
                isPlaying && currentTurnSeat === 1
                  ? 'bg-amber-400/28 ring-1 ring-amber-200/90'
                  : 'bg-white/5'
              }`}
            >
              <span
                className={`font-black tabular-nums text-white ${
                  isSlim ? 'text-sm pr-0.5' : 'text-lg pr-1'
                }`}
                title="Total Kemenangan Kuning"
              >
                {yellowWins}
              </span>
              <div className="min-w-0 text-right leading-none">
                <div
                  className={`font-bold text-blue-50 truncate ${
                    isSlim ? 'text-[10px] max-w-[64px]' : 'text-[11px] max-w-[96px]'
                  }`}
                >
                  {yellowName}
                  {viewerSeat === 1 ? ' (Anda)' : ''}
                </div>
                {!isSlim && yellowSeat?.isBot && yellowSeat.botDifficulty && (
                  <div className="text-[9px] text-amber-300/90 font-semibold mt-0.5">
                    CPU · {CPU_DIFFICULTY_META[yellowSeat.botDifficulty].shortLabel}
                  </div>
                )}
              </div>
              <CoinDot color="Y" size={isSlim ? 'sm' : 'md'} />
            </div>
          </div>

          {/* Progress Bar Timer */}
          {isPlaying && (
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
              <div
                className={`h-full transition-all duration-150 ${
                  isLowTime
                    ? 'bg-rose-400'
                    : currentTurnSeat === 0
                    ? 'bg-red-400'
                    : 'bg-amber-300'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* KANAN (BARIS 1 RAPI — AMAN DARI MUTE & MIC DI BAWAHNYA) */}
        <div className="pointer-events-auto relative flex items-center gap-1">
          {viewerSeat !== null && !isSpectator && (
            <button
              type="button"
              onClick={onToggleCameraMode}
              title="Ubah Sudut Kamera (V)"
              className={`inline-flex items-center gap-1 rounded-xl border border-blue-300/40 bg-[#0E1930]/90 hover:bg-[#17284B] text-blue-50 font-extrabold shadow-lg transition ${
                isSlim ? 'h-7 px-2 text-[10px]' : 'h-9 px-2.5 text-xs'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-sky-300" />
              <span>{cameraMode.toUpperCase()}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            title="Cara Bermain & Aturan (Timer Dijeda)"
            className={`inline-flex items-center justify-center rounded-xl border border-amber-300/45 bg-[#201A0E]/90 hover:bg-[#312814] text-amber-200 font-bold shadow-lg transition ${
              isSlim ? 'h-7 w-7' : 'h-9 px-2.5 gap-1 text-xs'
            }`}
          >
            <HelpCircle className={isSlim ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            {!isSlim && <span className="hidden sm:inline">Panduan</span>}
          </button>

          <FullscreenToggleButton compact={isSlim} />

          {viewerSeat !== null && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setCompactMenuOpen((o) => !o)}
                className={`inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#0E1930]/90 hover:bg-[#17284B] text-blue-100 shadow-lg transition ${
                  isSlim ? 'h-7 w-7' : 'h-9 w-9'
                }`}
                aria-label="Menu meja Connect Four"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {compactMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setCompactMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 z-50 w-48 rounded-2xl border border-blue-400/35 bg-[#0E182B]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-xs text-white">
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
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-bold text-blue-100 hover:bg-white/10 transition"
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

      {/* ==================== BANNER JEDA TIMER ==================== */}
      <div className="flex flex-col items-center gap-1.5 my-auto pointer-events-none">
        {isPaused && isPlaying && !showHowToPlay && !isPauseMenuOpen && (
          <div className="rounded-2xl border border-amber-300/70 bg-[#1C160C]/90 backdrop-blur-md px-4 py-2 text-center shadow-xl">
            <div className="inline-flex items-center gap-1.5 text-amber-200 font-extrabold text-xs sm:text-sm">
              <PauseCircle className="w-4 h-4" />
              Timer Dijeda {state?.pauseReason ? `· ${state.pauseReason}` : ''}
            </div>
          </div>
        )}
      </div>

      {/* ==================== BOTTOM BAR (CHAT & STATUS GILIRAN) ==================== */}
      <div className="flex items-end justify-between gap-2">
        <div className="pointer-events-auto">
          <TableChat messages={chatMessages} onSend={onSendChat} compact={device.isCompactHUD} />
        </div>

        <div className="pointer-events-auto flex items-center gap-2 ml-auto">
          {isWaiting && (
            <div
              className={`flex items-center gap-2 rounded-2xl border border-blue-400/40 bg-[#0E1930]/90 backdrop-blur-md text-white shadow-xl ${
                isSlim ? 'px-2.5 py-1.5' : 'px-4 py-2.5'
              }`}
            >
              <span
                className={
                  isSlim ? 'text-[11px] font-bold text-blue-100' : 'text-xs font-bold text-blue-100'
                }
              >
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
                  ? viewerColor === 'R'
                    ? 'border-red-300/80 bg-[#2C1014]/90 text-red-50'
                    : 'border-amber-300/80 bg-[#281E0B]/90 text-amber-50'
                  : 'border-white/15 bg-[#0E182B]/88 text-blue-100/85'
              } ${isSlim ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs'}`}
            >
              {isMyTurn && viewerColor ? (
                <>
                  <CoinDot color={viewerColor} size="sm" />
                  <span className="font-extrabold">
                    Giliran Anda ({CONNECT_FOUR_COLOR_LABELS_ID[viewerColor]})
                  </span>
                  {!isSlim && (
                    <span className="hidden lg:inline text-white/80">
                      · Klik/Tap kolom 1–7 atau seret koin dari baki samping
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Cpu className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="font-bold">
                    Giliran {currentTurnSeat === 0 ? redName : yellowName} (
                    {CONNECT_FOUR_COLOR_LABELS_ID[currentTurnColor]})...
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
                <h3 className="font-display font-extrabold text-base">
                  Menyerah di Pertandingan Ini?
                </h3>
                <p className="text-xs text-rose-200/80">
                  Lawan akan langsung dinyatakan menang ronde ini.
                </p>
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

      {/* ==================== MODAL HASIL AKHIR + TOMBOL MAIN LAGI (REMATCH) ==================== */}
      {isRoundEnd && state?.roundSummary && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-sm p-2 sm:p-4">
          <div
            className={`w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-blue-400/65 bg-[#0D182F]/95 text-white shadow-2xl overflow-hidden ${
              isSlim ? 'max-w-lg' : ''
            }`}
          >
            <div
              className={`shrink-0 flex items-center justify-between gap-3 bg-gradient-to-r from-[#163472] to-[#1E40AF] border-b border-blue-300/25 ${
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
                      ? 'Pertandingan Seri (Draw)!'
                      : viewerSeat !== null && state.roundSummary.winnerSeat === viewerSeat
                      ? 'Empat Berderet! Anda Menang!'
                      : `${state.roundSummary.winnerName} Menang!`}
                  </h3>
                  <p className="text-[11px] text-blue-100/85">
                    {state.roundSummary.reason === 'connect_four'
                      ? `4 Koin Berderet selesai dalam ${state.roundSummary.totalMoves} langkah`
                      : state.roundSummary.reason === 'draw'
                      ? 'Seluruh 42 slot penuh tanpa pemenang'
                      : 'Pertandingan selesai karena menyerah'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLeaveTable}
                className="h-8 w-8 flex items-center justify-center rounded-xl text-blue-100/80 hover:bg-white/10"
                aria-label="Tutup hasil"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`flex-1 min-h-0 overflow-y-auto ${
                isSlim ? 'p-3 space-y-2.5' : 'p-5 space-y-4'
              }`}
            >
              {/* Kartu Skor Kemenangan Merah vs Kuning */}
              <div className="grid grid-cols-2 gap-2.5">
                <div
                  className={`rounded-2xl border p-2.5 sm:p-3 flex items-center justify-between ${
                    state.roundSummary.winnerSeat === 0
                      ? 'border-amber-300 bg-red-500/20'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CoinDot color="R" size={isSlim ? 'md' : 'lg'} />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-red-200/85">
                        Merah Metalik
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold truncate">{redName}</div>
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums">{redWins}</div>
                </div>

                <div
                  className={`rounded-2xl border p-2.5 sm:p-3 flex items-center justify-between ${
                    state.roundSummary.winnerSeat === 1
                      ? 'border-amber-300 bg-amber-400/20'
                      : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CoinDot color="Y" size={isSlim ? 'md' : 'lg'} />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase text-amber-200/85">
                        Kuning Emas
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold truncate">
                        {yellowName}
                      </div>
                    </div>
                  </div>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums">{yellowWins}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {viewerSeat !== null && (
                  <button
                    type="button"
                    onClick={onStartNextRound}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 hover:brightness-110 font-extrabold text-white shadow-lg transition ${
                      isSlim ? 'h-9 px-3 text-xs' : 'h-11 px-4 text-sm'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Main Lagi (Rematch)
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

      {/* ==================== MODAL PANDUAN CARA BERMAIN (OTOMATIS JEDA TIMER) ==================== */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={CONNECT_FOUR_GAME_ID}
        gameTitle="3D Connect Four (Empat Berderet)"
        subtitle="Board Games Room · Papan Vertikal 7×6 Biru Safir & Alpha-Beta AI"
        sections={howToPlaySections}
        isTimerPaused={Boolean(isPlaying && viewerSeat !== null)}
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
