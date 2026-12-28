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
import { TableChat } from '../../core/components/TableChat';
import { usePlatformStore } from '../../core/usePlatformStore';
import { CapsaScoreboardModal } from './CapsaScoreboardModal';
import { useCapsaUIStore } from './useCapsaUIStore';

const CAPSA_HOW_TO_PLAY_SECTIONS: HowToPlaySection[] = [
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
    title: 'Kontrol Drag & Drop 3D + Kamera (Klik Kanan)',
    accent: 'sky',
    items: [
      'Klik Kiri 1× pada 1–5 kartu untuk memilihnya, lalu SERET ke Zona Banting di tengah meja (Klik Kiri 100% untuk interaksi objek 3D).',
      'Klik Kanan + Geser = Putar Kamera (terutama saat mode TPV), dan Scroll Wheel = Zoom In / Out.',
      'Tekan tombol V atau tombol FPV/TPV di kanan atas untuk berganti kamera (FPV default menyembunyikan avatar lokal agar 13 kartu super jelas).',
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
  const state = gameState as CapsaClientState | null;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [timeLeftMs, setTimeLeftMs] = useState(0);
  const autoShownForTableRef = useRef<string | null>(null);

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

  const canFillBots = table.seatedCount < table.maxSeats;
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
            <div className="flex flex-wrap items-center gap-3.5 2xl:gap-4 rounded-2xl bg-[#07161c]/92 backdrop-blur-md border border-cyan-400/35 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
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
          </div>

          {/* Tombol Kontrol Kanan Atas */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {viewerSeat !== null && (
              <button
                onClick={onToggleCameraMode}
                className="inline-flex items-center gap-2 rounded-xl bg-[#07161c]/92 hover:bg-[#0e2a35] backdrop-blur-md border border-cyan-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-cyan-100 shadow-lg transition"
                title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
              >
                <Camera className="w-4 h-4 text-cyan-400" />
                <span>{cameraMode === 'fpv' ? 'FPV' : 'TPV · Klik Kanan Putar'}</span>
                <kbd className="rounded bg-white/10 border border-white/15 px-1.5 py-0.5 text-xs font-mono text-amber-200">
                  V
                </kbd>
              </button>
            )}

            <button
              onClick={() => setShowHowToPlay(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/92 hover:bg-[#0e2a35] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/92 hover:bg-[#0e2a35] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
              >
                <Award className="w-4 h-4 text-amber-400" />
                Skor
              </button>
            )}

            <button
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#07161c]/92 hover:bg-[#0e2a35] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
              title="Keluar ke Beranda / Avatar Studio"
            >
              <Home className="w-4 h-4" />
              Beranda
            </button>
          </div>
        </div>

        {/* Bottom Area: Chat (Kiri) · Aksi Banting/Pass/Sortir (Tengah) · Info Pemain Lokal (Kanan) */}
        <div className="flex flex-col-reverse lg:flex-row lg:items-end justify-between gap-3">
          {/* Pojok Kiri Bawah: Chat Meja */}
          <div className="flex items-end">
            <TableChat messages={chatMessages} onSend={onSendChat} />
          </div>

          {/* Tengah Bawah: Contextual Action Bar */}
          <div className="pointer-events-auto flex-1 flex flex-col items-center gap-2">
            {/* Status Menunggu */}
            {isWaiting && (
              <div className="rounded-2xl bg-[#07161c]/94 backdrop-blur-md border border-amber-400/35 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold text-[#1f1603] transition"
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
              <div className="rounded-2xl bg-[#06151b]/92 backdrop-blur-md border border-cyan-400/40 px-3.5 py-2 2xl:px-4 2xl:py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-2">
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
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs 2xl:text-sm font-extrabold shadow transition disabled:opacity-40 disabled:cursor-not-allowed ${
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed border border-white/20 px-3.5 py-2 text-xs 2xl:text-sm font-bold text-slate-100 transition"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Pass
                  </button>

                  {/* Tombol Batal Pilih */}
                  {selectedCards.length > 0 && (
                    <button
                      onClick={clearSelection}
                      className="inline-flex items-center gap-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 px-2.5 py-2 text-xs font-semibold text-slate-300 transition"
                      title="Batalkan pilihan kartu"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Tombol Sortir (Angka / Bunga) */}
                  <button
                    onClick={toggleSortMode}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 px-3 py-2 text-xs 2xl:text-sm font-bold text-cyan-200 transition"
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
      </div>

      {/* Modal Cara Bermain khusus Capsa Banting (dengan jeda timer otomatis) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={CAPSA_BANTING_GAME_ID}
        gameTitle="3D Capsa Banting (Big Two)"
        subtitle="Urutan 3..2 & ♦♣♥♠ · Syarat 3♦ · Pass/Control & Bom · Drag & Drop 3D"
        sections={CAPSA_HOW_TO_PLAY_SECTIONS}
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
