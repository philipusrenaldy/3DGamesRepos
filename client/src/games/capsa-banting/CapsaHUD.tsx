import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Award,
  Bot,
  Camera,
  Clock,
  Cpu,
  Crown,
  Eye,
  Flame,
  HelpCircle,
  Home,
  MoreVertical,
  PauseCircle,
  RotateCcw,
  Send,
  SkipForward,
  User,
} from 'lucide-react';
import {
  CAPSA_BANTING_GAME_ID,
  CAPSA_SEAT_LABELS_ID,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  validateCapsaPlay,
} from '@3dgames/shared';
import type { CapsaClientState, CpuDifficulty, PlayingCard, SeatIndex } from '@3dgames/shared';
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
import { CapsaScoreboardModal } from './CapsaScoreboardModal';
import { useCapsaUIStore } from './useCapsaUIStore';

const CAPSA_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Urutan Angka & Bunga (Tie-Breaker)',
    accent: 'emerald',
    items: [
      'Urutan angka: 3 < 4 < 5 < 6 < 7 < 8 < 9 < 10 < J < Q < K < A < 2 (angka 2 adalah yang TERKUAT!).',
      'Urutan bunga: Wajik (♦) < Keriting (♣) < Hati (♥) < Sekop (♠).',
      'Maka 3♦ adalah kartu terkecil dan 2♠ adalah kartu terkuat di seluruh deck (52 kartu).',
      'Pemain pertama yang menghabiskan seluruh 13 kartunya langsung menang! Lawan terkena penalti 2× bila sisa ≥ 10 kartu atau masih memegang angka 2.',
    ],
  },
  {
    title: 'Pembukaan 3♦, Pass & Control',
    accent: 'amber',
    items: [
      'Pemegang 3♦ selalu jalan pertama dan WAJIB menyertakan 3♦ di bantingan pembuka (Single, Pair, Tris, atau 5 Kartu).',
      'Giliran berputar searah jarum jam (Kursi 1 → 2 → 3 → 4). Lawan harus membanting kombinasi dengan jumlah kartu sama & nilai lebih tinggi, atau memilih Pass.',
      'Jika 3 pemain lain memilih Pass, pemain terakhir yang membanting memegang Control dan bebas membuka putaran baru dengan kombinasi apa saja!',
    ],
  },
  {
    title: 'Kombinasi 1/2/3/5 Kartu & Aturan BOM',
    accent: 'purple',
    items: [
      'Kombinasi sah: Single (1), Pair (2 kembar), Tris (3 kembar), dan 5 Kartu.',
      'Urutan 5 Kartu: Straight < Flush < Full House < Four of a Kind (+1 kicker) < Straight Flush.',
      'Aturan BOM: Four of a Kind (+1) atau Straight Flush dapat MEMOTONG Single 2 (bunga apa saja)!',
    ],
  },
  {
    title: 'Kontrol Drag & Drop 3D + Kamera (Desktop)',
    accent: 'sky',
    items: [
      'Klik Kiri 1× pada 1–5 kartu untuk memilihnya, lalu SERET ke Zona Banting di tengah meja (Klik Kiri 100% untuk interaksi objek 3D).',
      'Klik Kanan + Geser = Putar Kamera (terutama saat mode TPV), dan Scroll Wheel = Zoom In / Out.',
      'Tekan tombol V atau tombol FPV/TPV di kanan atas untuk berganti kamera (FPV default menyembunyikan avatar lokal agar 13 kartu super jelas).',
    ],
  },
];

const CAPSA_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Urutan Angka & Bunga',
    accent: 'emerald',
    items: [
      'Angka: 3 < 4 < ... < K < A < 2 (angka 2 TERKUAT). Bunga: ♦ < ♣ < ♥ < ♠ (3♦ terkecil, 2♠ terkuat).',
      'Habiskan seluruh 13 kartu untuk menang! Sisa ≥ 10 kartu atau masih pegang angka 2 kena penalti 2×.',
    ],
  },
  {
    title: 'Pembukaan 3♦, Pass & BOM',
    accent: 'amber',
    items: [
      'Pemegang 3♦ jalan pertama dan wajib menyertakan 3♦. Bila 3 lawan Pass, Anda memegang Control bebas banting.',
      'Kombinasi: Single (1), Pair (2), Tris (3), dan 5 Kartu (Straight < Flush < Full House < 4-of-a-Kind < Straight Flush). BOM (4-of-a-Kind / Straight Flush) bisa memotong Single 2!',
    ],
  },
  {
    title: 'Kontrol Sentuh 13 Kartu (Tap & Seret)',
    accent: 'sky',
    items: [
      'Tap 1–5 kartu untuk memilih (kartu terangkat dengan hit-box sentuh ekstra besar di FPV), lalu tekan tombol besar "Banting" atau "Pass" di kanan bawah.',
      'ATAU seret kartu terpilih langsung dengan 1 jari ke Zona Banting di tengah meja lalu lepas.',
      'Gunakan tombol Sortir (Angka / Bunga) di pojok kiri bawah untuk merapikan tangan.',
    ],
  },
  {
    title: 'Kamera FPV / TPV & Geser 2 Jari',
    accent: 'purple',
    items: [
      'Sentuhan 1 jari 100% bebas untuk memilih/menyeret kartu tanpa bentrok kamera.',
      'Gunakan Geser 2 Jari untuk putar kamera meja & Pinch 2 Jari untuk Zoom. Tap FPV/TPV di kanan atas untuk ganti sudut pandang.',
    ],
  },
];

export const CapsaHUD: React.FC<ClientTableHUDProps> = ({
  table,
  viewerSeat,
  isSpectator,
  cameraMode,
  onToggleCameraMode,
  preferredCpuDifficulty,
  onChangeCpuDifficulty,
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
  const state = gameState as CapsaClientState | null;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? CAPSA_HOW_TO_PLAY_MOBILE : CAPSA_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  const selectedCardIds = useCapsaUIStore((s) => s.selectedCardIds);
  const sortMode = useCapsaUIStore((s) => s.sortMode);
  const clearSelection = useCapsaUIStore((s) => s.clearSelection);
  const toggleSortMode = useCapsaUIStore((s) => s.toggleSortMode);

  // Bersihkan seleksi saat berpindah meja atau ronde berakhir
  useEffect(() => {
    clearSelection();
  }, [table.tableId, state?.roundNumber, clearSelection]);

  // Munculkan HowToPlayModal otomatis saat pertama kali masuk meja jika belum dinonaktifkan
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(CAPSA_BANTING_GAME_ID)) {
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

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && state?.currentTurn === viewerSeat
  );

  const localHand: PlayingCard[] = useMemo(() => {
    if (!state || viewerSeat === null) return [];
    return state.seats[viewerSeat]?.hand ?? [];
  }, [state, viewerSeat]);

  const selectedCards: PlayingCard[] = useMemo(() => {
    if (selectedCardIds.length === 0) return [];
    const byId = new Map(localHand.map((c) => [c.id, c]));
    return selectedCardIds
      .map((id) => byId.get(id))
      .filter((c): c is PlayingCard => Boolean(c));
  }, [localHand, selectedCardIds]);

  const selectionValidation = useMemo(() => {
    if (!state || selectedCards.length === 0) return null;
    return validateCapsaPlay(
      selectedCards,
      state.isFreeTurn ? null : state.currentPlay?.combo ?? null,
      state.isFirstMoveOfRound
    );
  }, [state, selectedCards]);

  const canPlaySelected = Boolean(isMyTurn && selectionValidation?.ok);
  const canPass = Boolean(isMyTurn && state && !state.isFreeTurn && !state.isFirstMoveOfRound);

  const currentTurnSeat = state?.currentTurn ?? 0;
  const currentTurnInfo = table.seats[currentTurnSeat];
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const secondsLeft = Math.ceil(timeLeftMs / 1000);

  const canFillBots = viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats;
  const localSeatInfo = viewerSeat !== null ? table.seats[viewerSeat] : null;
  const localSeatView = viewerSeat !== null ? state?.seats[viewerSeat] : null;
  const localIsTurn = viewerSeat !== null && isPlaying && state?.currentTurn === viewerSeat;

  const handlePlaySelected = () => {
    if (!canPlaySelected) return;
    onAction({ type: 'play', cardIds: selectedCards.map((c) => c.id) });
    clearSelection();
  };

  const handlePass = () => {
    if (!canPass) return;
    onAction({ type: 'pass' });
    clearSelection();
  };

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
                  className={`flex items-center gap-1.5 bg-[#07161c]/95 backdrop-blur-md border border-cyan-400/35 shadow-md ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <span className="font-bold text-cyan-300">
                    {isPlaying ? `R${state.roundNumber}` : isRoundEnd ? 'Selesai' : 'Tunggu'}
                  </span>
                  {isPlaying && (
                    <>
                      <span
                        className={
                          localIsTurn
                            ? 'text-amber-300 font-extrabold'
                            : 'text-cyan-100 font-bold truncate max-w-[74px]'
                        }
                      >
                        {localIsTurn
                          ? 'Anda'
                          : currentTurnInfo?.nickname || CAPSA_SEAT_LABELS_ID[currentTurnSeat]}
                      </span>
                      {(state.turnDeadline || isPaused) && (
                        <span
                          className={`rounded px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${
                            isPaused
                              ? 'bg-amber-400/25 text-amber-200'
                              : secondsLeft <= 5
                              ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                              : 'bg-white/10 text-cyan-200'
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
              <div className="flex flex-wrap items-center gap-3.5 2xl:gap-4 rounded-2xl bg-[#07161c]/95 backdrop-blur-md border border-cyan-400/35 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] 2xl:text-base font-extrabold text-white">
                      {table.name}
                    </span>
                    <span className="text-[13px] font-semibold text-cyan-300">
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
                    <div className="flex flex-wrap items-center gap-3 text-[13px] text-slate-200 mt-1">
                      <span>
                        Giliran:{' '}
                        <strong className={localIsTurn ? 'text-amber-300' : 'text-cyan-200'}>
                          {localIsTurn
                            ? 'Anda'
                            : currentTurnInfo?.nickname || CAPSA_SEAT_LABELS_ID[currentTurnSeat]}
                        </strong>
                      </span>
                      <span className="text-slate-500">·</span>
                      <span>
                        Meja:{' '}
                        <strong className="text-white">
                          {state.isFreeTurn
                            ? state.isFirstMoveOfRound
                              ? 'Pembukaan 3♦'
                              : 'Bebas (Control)'
                            : state.currentPlay?.combo.label ?? '-'}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Timer Giliran / Dijeda */}
                {isPlaying && (state.turnDeadline || isPaused) && (
                  <div className="flex items-center gap-2.5 pl-3.5 border-l border-white/15">
                    {isPaused ? (
                      <PauseCircle className="w-4 h-4 text-amber-300 animate-pulse" />
                    ) : (
                      <Clock
                        className={`w-4 h-4 ${
                          secondsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-cyan-300'
                        }`}
                      />
                    )}
                    <div className="w-28">
                      <div className="flex justify-between text-xs font-mono mb-1">
                        <span className={isPaused ? 'text-amber-300 font-bold' : 'text-slate-300'}>
                          {isPaused ? 'DIJEDA' : 'Waktu'}
                        </span>
                        <span
                          className={
                            isPaused
                              ? 'text-amber-200 font-bold'
                              : secondsLeft <= 5
                              ? 'text-rose-300 font-bold'
                              : 'text-cyan-200'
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
                              : 'bg-cyan-400'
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
                  className={`inline-flex items-center gap-1 bg-[#07161c]/95 active:scale-95 backdrop-blur-md border border-cyan-400/45 font-bold text-cyan-100 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Camera className={device.isPhoneLandscape ? 'w-3.5 h-3.5 text-cyan-400' : 'w-4 h-4 text-cyan-400'} />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-cyan-500 font-extrabold text-[#041d22] shadow-md transition active:scale-95 ${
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
                  className={`inline-flex items-center justify-center bg-[#07161c]/95 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Capsa"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-cyan-400/40 bg-[#07161c]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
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
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#07161c]/95 hover:bg-[#0e2a35] backdrop-blur-md border border-cyan-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-cyan-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-cyan-400" />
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

              <button
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/95 hover:bg-[#0e2a35] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4 text-amber-300" />
                <span>Cara Bermain</span>
              </button>

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-[#041d22] shadow-lg transition"
                >
                  <Bot className="w-4 h-4" />
                  Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              )}

              {state && (
                <button
                  onClick={() => setShowScoreboard(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/95 hover:bg-[#0e2a35] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                >
                  <Award className="w-4 h-4 text-amber-400" />
                  Skor
                </button>
              )}

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/95 hover:bg-[#0e2a35] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                Beranda
              </button>
            </div>
          )}
        </div>

        {/* Bottom Area */}
        {device.isCompactHUD ? (
          /* Mobile Landscape: 1 Baris Ramping Bawah (Kiri: Chat + Sortir · Kanan: Skor + Pass + Banting) — >= 75-80% layar 3D lega! */
          <div className="flex items-end justify-between gap-1.5">
            {/* Pojok Kiri Bawah: Chat + Sortir + Batal Pilih */}
            <div className="pointer-events-auto flex items-center gap-1 shrink-0">
              <TableChat messages={chatMessages} onSend={onSendChat} compact />
              {isPlaying && viewerSeat !== null && (
                <>
                  <button
                    onClick={toggleSortMode}
                    className={`inline-flex items-center gap-1 bg-[#07161c]/95 backdrop-blur-md border border-cyan-400/45 font-bold text-cyan-200 shadow-lg active:scale-95 ${
                      device.isPhoneLandscape
                        ? 'h-8 rounded-lg px-2 text-[11px]'
                        : 'h-9 rounded-xl px-2.5 text-xs'
                    }`}
                    title="Sortir Angka / Bunga"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5" />
                    <span>{sortMode === 'rank' ? 'Angka' : 'Bunga'}</span>
                  </button>
                  {selectedCards.length > 0 && (
                    <button
                      onClick={clearSelection}
                      className={`inline-flex items-center justify-center bg-[#07161c]/95 border border-white/25 text-slate-200 shadow-lg active:scale-95 ${
                        device.isPhoneLandscape ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl'
                      }`}
                      aria-label="Batalkan pilihan kartu"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Tengah Bawah: Hanya Waiting / Pause banner (saat bermain kosong agar 13 kartu lega!) */}
            <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
              {isWaiting && (
                <div className="rounded-xl bg-[#07161c]/95 backdrop-blur-md border border-amber-400/35 px-2.5 py-1 shadow-2xl flex items-center justify-center gap-1.5">
                  <div className="text-[11px] text-amber-200 font-medium">
                    Menunggu ({table.seatedCount}/{table.maxSeats})...
                  </div>
                  {canFillBots && (
                    <button
                      onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                      className="h-7 inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 text-[11px] font-bold text-[#1f1603]"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Mulai CPU
                    </button>
                  )}
                </div>
              )}

              {isPlaying && isPaused && !showHowToPlay && (
                <div className="rounded-lg bg-amber-950/90 border border-amber-400/50 px-2.5 py-1 text-[11px] text-amber-200 shadow-xl inline-flex items-center gap-1">
                  <PauseCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">Dijeda</span>
                </div>
              )}
            </div>

            {/* Pojok Kanan Bawah: Validasi mini + 1 BARIS RAMPING (Skor + Pass + Banting) */}
            <div className="pointer-events-auto flex flex-col items-end gap-1 shrink-0">
              {isPlaying && viewerSeat !== null && selectedCards.length > 0 && selectionValidation && (
                <div
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold backdrop-blur-md border shadow leading-tight ${
                    selectionValidation.ok
                      ? selectionValidation.isBombCut
                        ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                        : 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                      : 'bg-rose-950/90 border-rose-400/60 text-rose-300'
                  }`}
                >
                  {selectionValidation.ok
                    ? `${selectionValidation.isBombCut ? '💥 BOM ' : '✓ '}${selectionValidation.combo?.label}`
                    : selectionValidation.error}
                </div>
              )}

              <div className="flex flex-nowrap items-center gap-1">
                {viewerSeat !== null && localSeatInfo && (
                  <div
                    className={`backdrop-blur-md border shadow-xl flex items-center gap-1.5 ${
                      device.isPhoneLandscape
                        ? 'h-8 rounded-lg px-2 text-[11px]'
                        : 'h-9 rounded-xl px-2.5 text-xs'
                    } ${
                      localIsTurn
                        ? 'bg-[#0b2730]/95 border-amber-400/80'
                        : 'bg-[#07161c]/90 border-cyan-400/30'
                    }`}
                  >
                    <span className="font-mono font-extrabold text-cyan-300">
                      🃏{localSeatView?.handCount ?? 0}
                    </span>
                    <span
                      className={`font-mono font-extrabold pl-1 border-l border-white/15 ${
                        (localSeatView?.score ?? localSeatInfo.score) >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {(localSeatView?.score ?? localSeatInfo.score) >= 0
                        ? `+${localSeatView?.score ?? localSeatInfo.score}`
                        : localSeatView?.score ?? localSeatInfo.score}
                    </span>
                  </div>
                )}

                {isPlaying && viewerSeat !== null && (
                  <>
                    <button
                      onClick={handlePass}
                      disabled={!canPass}
                      className={`inline-flex items-center justify-center gap-1 bg-[#0b1f28]/95 active:scale-95 disabled:opacity-35 border border-white/25 font-extrabold text-slate-100 shadow-lg transition ${
                        device.isPhoneLandscape
                          ? 'h-8 rounded-lg px-2.5 text-[11px]'
                          : 'h-9 rounded-xl px-3 text-xs'
                      }`}
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Pass
                    </button>

                    <button
                      onClick={handlePlaySelected}
                      disabled={!canPlaySelected}
                      className={`inline-flex items-center justify-center gap-1 border font-black shadow-xl transition active:scale-95 disabled:opacity-35 ${
                        device.isPhoneLandscape
                          ? 'h-8 rounded-lg px-3 text-[11px]'
                          : 'h-9 rounded-xl border-2 px-3.5 text-xs'
                      } ${
                        selectionValidation?.isBombCut && canPlaySelected
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 border-amber-200 text-white animate-pulse'
                          : 'bg-gradient-to-r from-amber-400 to-orange-400 border-amber-100 text-[#1d1202]'
                      }`}
                    >
                      {selectionValidation?.isBombCut ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {selectionValidation?.isBombCut ? 'BOM!' : 'Banting'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Desktop / Tablet Standard Layout */
          <div className="flex flex-col-reverse lg:flex-row lg:items-end justify-between gap-3">
            {/* Pojok Kiri Bawah: Chat Meja */}
            <div className="flex items-end">
              <TableChat messages={chatMessages} onSend={onSendChat} />
            </div>

            {/* Tengah Bawah: Contextual Action Bar */}
            <div className="pointer-events-auto flex-1 flex flex-col items-center gap-2">
              {/* Status Menunggu */}
              {isWaiting && (
                <div className="rounded-2xl bg-[#07161c]/95 backdrop-blur-md border border-amber-400/35 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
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
                        className="rounded-lg bg-black/50 border border-cyan-400/35 px-2.5 py-1.5 text-xs text-cyan-100 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                        aria-label="Pilih tingkat kesulitan CPU"
                      >
                        {CPU_DIFFICULTIES.map((diff) => (
                          <option key={diff} value={diff} className="bg-[#07191f]">
                            CPU {CPU_DIFFICULTY_META[diff].label}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold text-[#1f1603] transition"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Mulai dengan CPU
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Banner Jeda */}
              {isPlaying && isPaused && !showHowToPlay && (
                <div className="rounded-2xl bg-amber-950/90 backdrop-blur-md border border-amber-400/50 px-4 py-2 text-xs 2xl:text-sm text-amber-200 shadow-xl inline-flex items-center gap-2">
                  <PauseCircle className="w-4 h-4 text-amber-300" />
                  <span>Timer dijeda: {state?.pauseReason || 'Pemain membuka panduan'}</span>
                </div>
              )}

              {/* Panel Kontrol Bermain (Banting, Pass, Sortir, Status Validasi Pilihan) */}
              {isPlaying && viewerSeat !== null && (
                <div className="rounded-2xl bg-[#06151b]/95 backdrop-blur-md border border-cyan-400/40 px-3.5 py-2 2xl:px-4 2xl:py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-2">
                  {/* Status pilihan kombinasi secara live */}
                  <div className="px-1.5 text-xs 2xl:text-sm">
                    {selectedCards.length > 0 && selectionValidation ? (
                      selectionValidation.ok ? (
                        <span
                          className={`font-bold ${
                            selectionValidation.isBombCut
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {selectionValidation.isBombCut ? '💥 BOM! ' : '✓ '}
                          {selectionValidation.combo?.label}
                        </span>
                      ) : (
                        <span className="text-rose-300 font-medium">
                          {selectionValidation.error}
                        </span>
                      )
                    ) : isMyTurn ? (
                      <span className="text-cyan-100">
                        {state.isFirstMoveOfRound
                          ? 'Giliran pembuka — pilih kartu termasuk 3♦ lalu seret ke meja'
                          : state.isFreeTurn
                          ? 'Anda pegang Control! Pilih 1–5 kartu & seret ke tengah meja'
                          : 'Pilih 1–5 kartu & seret ke meja, atau tekan Banting / Pass'}
                      </span>
                    ) : localSeatView?.hasPassed ? (
                      <span className="text-slate-300 font-semibold">
                        Anda memilih PASS di putaran ini
                      </span>
                    ) : (
                      <span className="text-slate-300">
                        Menunggu{' '}
                        <strong className="text-cyan-200">
                          {currentTurnInfo?.nickname || CAPSA_SEAT_LABELS_ID[currentTurnSeat]}
                        </strong>
                        ...
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Tombol Banting (Play) */}
                    <button
                      onClick={handlePlaySelected}
                      disabled={!canPlaySelected}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs 2xl:text-sm font-extrabold shadow transition disabled:opacity-40 disabled:cursor-not-allowed ${
                        selectionValidation?.isBombCut && canPlaySelected
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 hover:brightness-110 text-white animate-pulse'
                          : 'bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-[#1d1202]'
                      }`}
                    >
                      {selectionValidation?.isBombCut ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {selectionValidation?.isBombCut ? 'BOM! Banting' : 'Banting'}
                    </button>

                    {/* Tombol Pass */}
                    <button
                      onClick={handlePass}
                      disabled={!canPass}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed border border-white/20 px-3.5 py-2 text-xs 2xl:text-sm font-bold text-slate-100 transition"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Pass
                    </button>

                    {/* Tombol Batal Pilih */}
                    {selectedCards.length > 0 && (
                      <button
                        onClick={clearSelection}
                        className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 px-2.5 py-2 text-xs font-semibold text-slate-300 transition"
                        title="Batalkan pilihan kartu"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Tombol Sortir (Angka / Bunga) */}
                    <button
                      onClick={toggleSortMode}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 px-3 py-2 text-xs 2xl:text-sm font-bold text-cyan-200 transition"
                      title="Ubah urutan kartu tangan: Angka (3..2) atau Bunga (♦♣♥♠)"
                    >
                      <ArrowDownUp className="w-3.5 h-3.5" />
                      <span>Sortir: {sortMode === 'rank' ? 'Angka' : 'Bunga'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Pojok Kanan Bawah: Info Pemain Lokal (Anti-Overlap dengan 13 kartu tangan!) */}
            <div className="pointer-events-auto flex justify-end lg:w-72 2xl:w-80 shrink-0">
              {viewerSeat !== null && localSeatInfo ? (
                <div
                  className={`w-full sm:w-auto lg:w-full rounded-2xl backdrop-blur-md border px-3.5 py-2.5 2xl:px-4 2xl:py-3 shadow-2xl transition ${
                    localIsTurn
                      ? 'bg-[#0b2730]/95 border-amber-400/80 shadow-amber-950/50'
                      : 'bg-[#07161c]/90 border-cyan-400/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-9 w-9 2xl:h-10 2xl:w-10 shrink-0 items-center justify-center rounded-xl border font-extrabold text-sm 2xl:text-base ${
                          localIsTurn
                            ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                            : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300'
                        }`}
                      >
                        {localSeatView?.handCount ?? 0}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span className="text-xs 2xl:text-sm font-bold text-white truncate">
                            {localSeatInfo.nickname || 'Anda'}
                          </span>
                          {localSeatView?.hasControl && isPlaying && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-400/25 border border-amber-400/50 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 shrink-0">
                              <Crown className="w-2.5 h-2.5" />
                              CTRL
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] 2xl:text-xs text-slate-300 mt-0.5">
                          <span className="text-cyan-300/90 font-semibold">
                            {CAPSA_SEAT_LABELS_ID[viewerSeat]}
                          </span>
                          {localIsTurn && (
                            <span className="text-amber-300 font-bold">● Giliran Anda</span>
                          )}
                          {localSeatView?.hasPassed && isPlaying && (
                            <span className="rounded bg-slate-600/60 px-1.5 text-[9px] font-bold text-slate-200">
                              PASS
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 pl-2 border-l border-white/10">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Skor
                      </div>
                      <div
                        className={`font-mono text-sm 2xl:text-base font-extrabold ${
                          (localSeatView?.score ?? localSeatInfo.score) >= 0
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {(localSeatView?.score ?? localSeatInfo.score) >= 0
                          ? `+${localSeatView?.score ?? localSeatInfo.score}`
                          : localSeatView?.score ?? localSeatInfo.score}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="hidden lg:block w-72 shrink-0" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Cara Bermain khusus Capsa Banting (otomatis adaptif Mobile Sentuh vs Desktop) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={CAPSA_BANTING_GAME_ID}
        gameTitle="3D Capsa Banting (Big Two)"
        subtitle={
          device.isTouchDevice
            ? 'Tap 1–5 Kartu + Banting / Seret 1 Jari · Geser 2 Jari Putar Kamera'
            : 'Urutan 3..2 & ♦♣♥♠ · Syarat 3♦ · Pass/Control & Bom · Drag & Drop 3D'
        }
        sections={howToPlaySections}
        isTimerPaused={isPlaying && (isPaused || showHowToPlay)}
        pauseNotice="Timer giliran otomatis dijeda selama jendela panduan ini terbuka agar kartu Anda tidak terbuang atau Pass otomatis. Timer akan lanjut begitu Anda menutup panduan."
        onClose={() => setShowHowToPlay(false)}
      />

      {/* Modal Skor / Ringkasan Akhir Ronde */}
      {state && (isRoundEnd || showScoreboard) && (
        <CapsaScoreboardModal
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
