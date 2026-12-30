import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Camera,
  Clock,
  Cpu,
  Crown,
  Eye,
  HelpCircle,
  Home,
  Layers,
  MoreVertical,
  PauseCircle,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  DOMINO_GAME_ID,
  DOMINO_PIP_COLORS,
} from '@3dgames/shared';
import type {
  CpuDifficulty,
  DominoClientState,
  DominoEnd,
  DominoPip,
  DominoTile,
} from '@3dgames/shared';
import { ExitToLoungeButton } from '../../core/components/ExitToLoungeButton';
import { FullscreenToggleButton } from '../../core/components/FullscreenToggleButton';
import {
  getHowToPlayDismissed,
  HowToPlayModal,
  HowToPlaySection,
  setHowToPlayDismissed,
} from '../../core/components/HowToPlayModal';
import { TableChat } from '../../core/components/TableChat';
import type { ClientTableHUDProps } from '../../core/gameClientRegistry';
import { useDeviceMode } from '../../core/useDeviceMode';
import { usePlatformStore } from '../../core/usePlatformStore';

const DOMINO_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Utama 3D Domino Gaple (Gratis · 2–4 Pemain)',
    accent: 'emerald',
    items: [
      'Menggunakan 28 batu domino standar (0–0 sampai 6–6). Setiap pemain mendapat 7 batu; sisa batu (jika 2–3 pemain) menjadi tumpukan ambil (Boneyard).',
      'Ronde pertama dimulai oleh pemegang balak tertinggi (prioritas 6–6, lalu 5–5, dst.). Pada ronde berikutnya, pemenang ronde sebelumnya membuka bebas.',
      'Letakkan batu yang cocok dengan ujung kiri atau ujung kanan rantai terbuka. Rantai domino di meja otomatis membelok (pola ular) agar selalu rapi.',
      'Jika tidak punya batu cocok: pada mode 2–3 pemain Anda mengambil dari Boneyard sampai dapat batu cocok atau Boneyard habis; jika Boneyard kosong, giliran otomatis Lewat (Pass).',
    ],
  },
  {
    title: 'Kondisi Menang & Deadlock (Gaple)',
    accent: 'amber',
    items: [
      'Habis Batu (Domino): pemain pertama yang menghabiskan seluruh batu di tangannya langsung menang dan meraih poin dari total pip lawan.',
      'Deadlock / Gaple: jika Boneyard habis dan seluruh pemain buntu berturut-turut, pemenang adalah pemain dengan jumlah total pip terkecil di tangan (tie-breaker: jumlah batu paling sedikit).',
    ],
  },
  {
    title: 'Kontrol Drag & Drop 3D, 1-Tap & Kamera (Desktop)',
    accent: 'sky',
    items: [
      'Seret (Drag-and-Drop) batu dari rak 3D tangan Anda ke ujung rantai kiri/kanan — Ghost Preview hijau akan muncul saat posisi valid, lalu lepaskan!',
      'ATAU cukup klik 1× batu di rak 3D / bar bawah untuk memilihnya, lalu klik Ghost hijau di meja (atau tombol Kiri/Kanan).',
      'Kamera FPV sebagai default. Tekan [V] untuk ganti FPV/TPV, Klik Kanan + Geser untuk memutar kamera TPV, Scroll = Zoom, [ESC] = Menu Pause.',
    ],
  },
];

const DOMINO_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Domino Gaple (Gratis · 2–4 Pemain)',
    accent: 'emerald',
    items: [
      '28 batu standar (0–0 s.d. 6–6), 7 batu per pemain. Sisa batu (mode 2–3 pemain) menjadi Boneyard.',
      'Ronde 1 dibuka pemegang balak tertinggi (6–6, 5–5, dst.); ronde berikutnya dibuka pemenang sebelumnya.',
      'Habiskan batu pertama untuk menang! Jika buntu (Gaple), pemenang ditentukan total pip terkecil (tie-breaker: batu paling sedikit).',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape (1-Tap & Drag 3D)',
    accent: 'sky',
    items: [
      '1-Tap batu di tepi bawah (atau rak 3D) untuk memilih -> Tap ujung target hijau di meja atau tombol cepat Kiri/Kanan.',
      'ATAU tekan-tahan dan seret batu langsung dari rak 3D ke ujung rantai hingga Ghost hijau menyala, lalu lepas.',
      'Geser 2 jari = Putar Kamera, Pinch 2 jari = Zoom, Tap tombol FPV/TPV di kanan atas untuk ubah kamera.',
    ],
  },
];

const MINI_PIP_POSITIONS: Record<DominoPip, readonly (readonly [number, number])[]> = {
  0: [],
  1: [[50, 50]],
  2: [
    [25, 25],
    [75, 75],
  ],
  3: [
    [25, 25],
    [50, 50],
    [75, 75],
  ],
  4: [
    [25, 25],
    [75, 25],
    [25, 75],
    [75, 75],
  ],
  5: [
    [25, 25],
    [75, 25],
    [50, 50],
    [25, 75],
    [75, 75],
  ],
  6: [
    [25, 22],
    [75, 22],
    [25, 50],
    [75, 50],
    [25, 78],
    [75, 78],
  ],
};

/** Setengah wajah pip SVG tajam berwarna per angka (terbaca jelas di HP 915x300) */
const PipFaceMini: React.FC<{ pip: DominoPip; sizeClass: string }> = ({ pip, sizeClass }) => {
  const dots = MINI_PIP_POSITIONS[pip];
  const color = DOMINO_PIP_COLORS[pip];
  return (
    <svg viewBox="0 0 100 100" className={sizeClass} aria-hidden="true">
      {dots.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={pip === 1 ? 15 : 11.5} fill={color} />
      ))}
    </svg>
  );
};

/** Kartu batu domino mini untuk dock tangan bawah & ringkasan ronde */
const MiniDominoTile: React.FC<{
  tile: DominoTile;
  compact?: boolean;
  tiny?: boolean;
  playable?: boolean;
  selected?: boolean;
  recommended?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}> = ({
  tile,
  compact = false,
  tiny = false,
  playable = false,
  selected = false,
  recommended = false,
  disabled = false,
  onClick,
}) => {
  if (tiny) {
    return (
      <span
        className="inline-flex items-center rounded-md border border-[#C9B796] bg-[#FFFDF8] px-0.5 py-0.5 shadow-sm"
        title={`[${tile.a}|${tile.b}]`}
      >
        <PipFaceMini pip={tile.a} sizeClass="w-3.5 h-3.5" />
        <span className="w-[1px] h-3 bg-[#C8A24A] mx-[1px]" />
        <PipFaceMini pip={tile.b} sizeClass="w-3.5 h-3.5" />
      </span>
    );
  }

  // Horizontal compact di HP Landscape agar tinggi bar bawah sangat ramping (~42px)
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`Batu domino ${tile.a}-${tile.b}`}
      className={`relative shrink-0 inline-flex items-center justify-center rounded-xl border-2 bg-gradient-to-b from-[#FFFDF9] to-[#F3EBD8] shadow-md transition-all select-none ${
        compact ? 'h-9 px-1 gap-0.5' : 'h-12 px-1.5 gap-1'
      } ${
        selected
          ? '-translate-y-2 border-amber-400 ring-2 ring-amber-300/90 shadow-amber-400/35'
          : recommended && playable
          ? '-translate-y-1 border-amber-300 ring-2 ring-amber-300/70'
          : playable
          ? 'border-emerald-400 hover:-translate-y-1 hover:border-emerald-300 active:scale-95 cursor-pointer'
          : 'border-[#C9B99B]/60 opacity-45 cursor-not-allowed'
      }`}
    >
      <PipFaceMini pip={tile.a} sizeClass={compact ? 'w-6 h-6' : 'w-8 h-8'} />
      <span className={`w-[2px] rounded-full bg-[#C8A24A] ${compact ? 'h-6' : 'h-8'}`} />
      <PipFaceMini pip={tile.b} sizeClass={compact ? 'w-6 h-6' : 'w-8 h-8'} />
      {recommended && playable && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-1 py-0 text-[8px] font-black text-[#1E1408] shadow whitespace-nowrap">
          BALAK
        </span>
      )}
    </button>
  );
};

export const DominoHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as DominoClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(20_000);
  const [visiblePassBanner, setVisiblePassBanner] = useState<string | null>(null);

  const autoShownForTableRef = useRef<string | null>(null);
  const lastPassSeqRef = useRef<number>(0);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? DOMINO_HOW_TO_PLAY_MOBILE : DOMINO_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Reset seleksi & menu saat pindah meja atau ronde baru
  useEffect(() => {
    onSelectTile(null);
    setCompactMenuOpen(false);
  }, [table.tableId, state?.roundNumber, onSelectTile]);

  // Auto-open HowToPlayModal saat pertama masuk meja (menjeda timer giliran)
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(DOMINO_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer giliran di server selama HowToPlayModal terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Cara Bermain 3D Domino Gaple');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Countdown timer giliran sinkron dari server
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

  // Banner notifikasi Auto-Pass
  useEffect(() => {
    const passEvent = state?.lastPassEvent;
    if (!passEvent) {
      setVisiblePassBanner(null);
      return;
    }
    if (passEvent.seq !== lastPassSeqRef.current) {
      lastPassSeqRef.current = passEvent.seq;
      setVisiblePassBanner(passEvent.reason);
      const timer = window.setTimeout(() => {
        setVisiblePassBanner((cur) => (cur === passEvent.reason ? null : cur));
      }, 3600);
      return () => window.clearTimeout(timer);
    }
  }, [state?.lastPassEvent]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';
  const isPaused = Boolean(state?.isPaused);
  const isSlim = device.isPhoneLandscape || device.isShortLandscape;

  const isMyTurn = Boolean(
    viewerSeat !== null && isPlaying && !isPaused && state?.currentTurn === viewerSeat
  );

  const localSeatView = viewerSeat !== null ? state?.seats[viewerSeat] ?? null : null;
  const localHand: DominoTile[] = localSeatView?.hand ?? [];

  const legalMovesByTile = useMemo(() => {
    const map = new Map<string, DominoEnd[]>();
    if (!state?.legalMoves) return map;
    for (const m of state.legalMoves) {
      const list = map.get(m.tileId) ?? [];
      if (!list.includes(m.end)) list.push(m.end);
      map.set(m.tileId, list);
    }
    return map;
  }, [state?.legalMoves]);

  const selectedTile: DominoTile | null = useMemo(() => {
    if (!selectedTileId) return null;
    return localHand.find((t) => t.id === selectedTileId) ?? null;
  }, [localHand, selectedTileId]);

  const selectedTileEnds: DominoEnd[] = useMemo(() => {
    if (!selectedTile) return [];
    return legalMovesByTile.get(selectedTile.id) ?? [];
  }, [selectedTile, legalMovesByTile]);

  const currentTurnSeat = state?.currentTurn ?? 0;
  const currentTurnName =
    state?.seats[currentTurnSeat]?.nickname ??
    table.seats[currentTurnSeat]?.nickname ??
    `Kursi ${currentTurnSeat + 1}`;

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const isLowTime = isPlaying && !isPaused && secondsLeft <= 5 && secondsLeft > 0;

  const canFillBots =
    viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats && isWaiting;

  const modalOpen =
    showHowToPlay || compactMenuOpen || Boolean(isRoundEnd && state?.roundSummary);

  const handlePlayTile = (tileId: string, end: DominoEnd) => {
    if (!isMyTurn) return;
    onAction({ type: 'play', tileId, end });
    onSelectTile(null);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${modalOpen ? 'z-50' : 'z-20'} flex flex-col justify-between ${
        isSlim ? 'p-1 sm:p-1.5' : 'p-3 sm:p-4'
      }`}
    >
      {/* ==================== TOP BAR (RAMPING & BEBAS TABRAKAN MUTE/MIC) ==================== */}
      <div className="flex items-start justify-between gap-1.5">
        {/* KIRI: Tombol Keluar + Info Meja */}
        <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
          <ExitToLoungeButton
            tableName={table.name}
            isGameInProgress={isPlaying && !isSpectator}
            onLeaveTable={onLeaveTable}
            exitLabel="Keluar ke Classic Lounge"
            compactExitLabel="Keluar"
          />
          {!isSlim && (
            <div className="hidden md:flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-[#1B140E]/88 backdrop-blur-md px-3 py-1.5 text-white shadow-lg">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400 shrink-0" />
              <div className="leading-tight">
                <div className="text-xs font-extrabold tracking-wide text-amber-100 truncate max-w-[165px]">
                  {table.name}
                </div>
                <div className="text-[10px] text-amber-300/80">
                  {isSpectator
                    ? 'Mode Penonton'
                    : state?.roundNumber
                    ? `Ronde ${state.roundNumber} · Gratis`
                    : 'Classic Lounge · Gratis'}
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

        {/* TENGAH: UJUNG RANTAI TERBUKA + GILIRAN + TIMER */}
        <div
          className={`pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-md shadow-xl transition ${
            isLowTime
              ? 'border-rose-400/90 bg-[#241215]/92'
              : isMyTurn
              ? 'border-emerald-400/80 bg-[#0E2219]/92'
              : 'border-amber-400/45 bg-[#1B140E]/90'
          } ${isSlim ? 'px-2 py-1' : 'px-3.5 py-1.5'}`}
        >
          <div className={`flex items-center ${isSlim ? 'gap-1.5' : 'gap-3'}`}>
            {/* Indikator Ujung Rantai Kiri & Kanan */}
            {isPlaying && state && (
              <div className="flex items-center gap-1 rounded-xl bg-white/10 px-2 py-0.5">
                {state.leftEnd !== null && state.rightEnd !== null ? (
                  <>
                    <span className="text-[10px] font-bold text-amber-200/80">Ujung:</span>
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FFFDF8] font-black text-xs shadow-sm"
                      style={{ color: DOMINO_PIP_COLORS[state.leftEnd] }}
                      title={`Ujung Kiri: ${state.leftEnd}`}
                    >
                      {state.leftEnd}
                    </span>
                    <span className="text-[10px] text-amber-200/60">·</span>
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#FFFDF8] font-black text-xs shadow-sm"
                      style={{ color: DOMINO_PIP_COLORS[state.rightEnd] }}
                      title={`Ujung Kanan: ${state.rightEnd}`}
                    >
                      {state.rightEnd}
                    </span>
                  </>
                ) : (
                  <span className="text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                    Meja Kosong · Buka
                  </span>
                )}
              </div>
            )}

            {/* Status Giliran */}
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`font-extrabold truncate ${
                  isSlim ? 'text-[11px] max-w-[96px]' : 'text-xs max-w-[140px]'
                } ${isMyTurn ? 'text-emerald-300' : 'text-amber-100'}`}
              >
                {isPlaying
                  ? isMyTurn
                    ? 'Giliran Anda!'
                    : `Giliran ${currentTurnName}`
                  : isRoundEnd
                  ? 'Ronde Selesai'
                  : `Menunggu (${table.seatedCount}/${table.maxSeats})`}
              </span>
            </div>

            {/* Boneyard Counter (jika 2–3 pemain) */}
            {state && state.boneyardCount > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/45 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 whitespace-nowrap"
                title="Sisa batu di Boneyard"
              >
                <Layers className="w-3 h-3" />
                {state.boneyardCount}
              </span>
            )}

            {/* Timer */}
            <div className="flex items-center justify-center min-w-[38px]">
              {isPaused ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-300">
                  <PauseCircle className="w-3 h-3" />
                  JEDA
                </span>
              ) : isPlaying ? (
                <span
                  className={`inline-flex items-center gap-0.5 font-mono font-black tabular-nums ${
                    isLowTime ? 'text-rose-300 animate-pulse' : 'text-amber-200'
                  } ${isSlim ? 'text-[11px]' : 'text-xs'}`}
                >
                  <Clock className="w-3 h-3" />
                  {secondsLeft}d
                </span>
              ) : null}
            </div>
          </div>

          {isPlaying && (
            <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-white/10">
              <div
                className={`h-full transition-all duration-150 ${
                  isLowTime ? 'bg-rose-400' : isMyTurn ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* KANAN: FPV/TPV, Panduan (?), Fullscreen, Menu (baris 1 rapi, aman dari Mute/Mic) */}
        <div className="pointer-events-auto relative flex items-center gap-1">
          {viewerSeat !== null && !isSpectator && (
            <button
              type="button"
              onClick={onToggleCameraMode}
              title="Ubah Sudut Kamera (V)"
              className={`inline-flex items-center gap-1 rounded-xl border border-amber-300/35 bg-[#1B140E]/90 hover:bg-[#2B2016] text-amber-50 font-extrabold shadow-lg transition ${
                isSlim ? 'h-7 px-2 text-[10px]' : 'h-9 px-2.5 text-xs'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span>{cameraMode.toUpperCase()}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHowToPlay(true)}
            title="Cara Bermain & Aturan (Timer Dijeda)"
            className={`inline-flex items-center justify-center rounded-xl border border-amber-300/45 bg-[#231B0E]/90 hover:bg-[#332714] text-amber-200 font-bold shadow-lg transition ${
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
                className={`inline-flex items-center justify-center rounded-xl border border-white/20 bg-[#1B140E]/90 hover:bg-[#2B2016] text-amber-100 shadow-lg transition ${
                  isSlim ? 'h-7 w-7' : 'h-9 w-9'
                }`}
                aria-label="Menu meja Domino"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {compactMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setCompactMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 z-50 w-48 rounded-2xl border border-amber-400/35 bg-[#19130D]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-xs text-white">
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

      {/* ==================== BANNER AUTO-PASS / WAITING FILL BOTS ==================== */}
      <div className="flex flex-col items-center gap-2 my-auto pointer-events-none">
        {visiblePassBanner && isPlaying && (
          <div className="animate-bounce rounded-2xl border-2 border-amber-300/90 bg-[#1F170A]/95 backdrop-blur-md px-4 py-1.5 text-center shadow-2xl max-w-md">
            <div className="inline-flex items-center gap-1.5 text-amber-300 font-black text-xs uppercase tracking-wider">
              <SkipForward className="w-3.5 h-3.5" />
              Otomatis Lewat (Pass)
            </div>
            <p className="text-[11px] font-semibold text-amber-50 mt-0.5 leading-snug">
              {visiblePassBanner}
            </p>
          </div>
        )}

        {canFillBots && (
          <div className="pointer-events-auto rounded-2xl border border-amber-400/50 bg-[#1B140E]/92 backdrop-blur-md px-4 py-3 text-center text-white shadow-2xl max-w-sm">
            <div className="text-xs font-extrabold text-amber-200">
              Menunggu Pemain Lain ({table.seatedCount}/{table.maxSeats})
            </div>
            <p className="text-[11px] text-amber-100/75 mt-0.5">
              Permainan otomatis mulai saat ≥2 pemain duduk, atau isi kursi kosong dengan Bot AI:
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {CPU_DIFFICULTIES.map((diff: CpuDifficulty) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => onChangeCpuDifficulty(diff)}
                  className={`rounded-lg px-1.5 py-1 text-[10px] font-bold transition ${
                    preferredCpuDifficulty === diff
                      ? 'bg-amber-400 text-[#1E1408]'
                      : 'bg-white/10 text-amber-100 hover:bg-white/20'
                  }`}
                >
                  {CPU_DIFFICULTY_META[diff].shortLabel}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
              className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:brightness-110 px-3 py-2 text-xs font-extrabold text-[#1E1308] shadow transition"
            >
              <Bot className="w-4 h-4" />
              Isi Kursi dengan CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
            </button>
          </div>
        )}
      </div>

      {/* ==================== BOTTOM DOCK: TANGAN DOMINO COMPACT & AKSI 1-TAP ==================== */}
      <div className="flex items-end justify-between gap-2">
        {/* Kiri Bawah: Info Pemain Lokal (Desktop) */}
        {!isSlim && viewerSeat !== null && localSeatView && (
          <div className="pointer-events-auto hidden sm:flex flex-col gap-1 rounded-2xl border border-amber-400/35 bg-[#19130D]/90 backdrop-blur-md px-3 py-2 text-white shadow-xl min-w-[148px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-amber-200 truncate max-w-[100px]">
                {localSeatView.nickname ?? 'Anda'}
              </span>
              <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                {localSeatView.score} pts
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-amber-100/80">
              <span>Batu: {localHand.length}</span>
              <span>Pip: {localSeatView.pipTotal ?? 0}</span>
            </div>
          </div>
        )}

        {/* Tengah Bawah: Tombol Cepat Pilih Ujung / Ambil Boneyard + Dock Batu Domino */}
        {viewerSeat !== null && !isSpectator && isPlaying && (
          <div className="pointer-events-auto mx-auto flex flex-col items-center gap-1 max-w-full">
            {/* Bar Aksi Kontekstual (1-Tap Target / Boneyard Draw) */}
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {isMyTurn && state?.canDrawFromBoneyard && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'draw' })}
                  className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-[#042117] font-black shadow-lg animate-pulse transition active:scale-95 ${
                    isSlim ? 'h-7 px-3 text-[11px]' : 'h-9 px-4 text-xs'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Ambil dari Boneyard (sisa {state.boneyardCount})
                </button>
              )}

              {isMyTurn && selectedTile && selectedTileEnds.length > 0 && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/70 bg-[#0A1E16]/92 backdrop-blur-md px-2 py-1 shadow-xl">
                  {state && state.chain.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => handlePlayTile(selectedTile.id, 'left')}
                      className={`inline-flex items-center gap-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 font-black text-[#042117] transition active:scale-95 ${
                        isSlim ? 'h-6 px-2.5 text-[11px]' : 'h-7 px-3 text-xs'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      Pasang [{selectedTile.a}|{selectedTile.b}] di Tengah
                    </button>
                  ) : (
                    <>
                      {selectedTileEnds.includes('left') && (
                        <button
                          type="button"
                          onClick={() => handlePlayTile(selectedTile.id, 'left')}
                          className={`inline-flex items-center gap-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 font-black text-[#042117] transition active:scale-95 ${
                            isSlim ? 'h-6 px-2.5 text-[11px]' : 'h-7 px-3 text-xs'
                          }`}
                        >
                          <ArrowLeft className="w-3 h-3" />
                          Ujung Kiri ({state?.leftEnd})
                        </button>
                      )}
                      {selectedTileEnds.includes('right') && (
                        <button
                          type="button"
                          onClick={() => handlePlayTile(selectedTile.id, 'right')}
                          className={`inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 font-black text-[#1E1308] transition active:scale-95 ${
                            isSlim ? 'h-6 px-2.5 text-[11px]' : 'h-7 px-3 text-xs'
                          }`}
                        >
                          Ujung Kanan ({state?.rightEnd})
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {isMyTurn && !selectedTile && !state?.canDrawFromBoneyard && state && state.legalMoves.length > 0 && !isSlim && (
                <div className="rounded-full bg-[#19130D]/80 border border-amber-400/35 px-3 py-0.5 text-[11px] font-semibold text-amber-100/90 backdrop-blur-sm">
                  Seret batu 3D ke ujung rantai, atau klik 1× batu lalu pilih target hijau
                </div>
              )}
            </div>

            {/* Dock Tangan Domino Compact di Tepi Bawah (Optimal untuk HP Landscape 915×300px) */}
            <div
              className={`flex items-center gap-1 overflow-x-auto max-w-[96vw] rounded-2xl border backdrop-blur-md shadow-2xl ${
                isMyTurn
                  ? 'border-emerald-400/55 bg-[#0D1E17]/88'
                  : 'border-amber-400/30 bg-[#18120C]/82'
              } ${isSlim ? 'px-2 py-1' : 'px-3 py-2'}`}
            >
              {isSlim && localSeatView && (
                <div className="shrink-0 pr-1.5 mr-0.5 border-r border-white/15 text-center leading-tight">
                  <div className="text-[9px] font-bold text-amber-300">PIP</div>
                  <div className="text-xs font-black text-white tabular-nums">
                    {localSeatView.pipTotal ?? 0}
                  </div>
                </div>
              )}

              {localHand.map((tile) => {
                const ends = legalMovesByTile.get(tile.id) ?? [];
                const playable = isMyTurn && ends.length > 0;
                const isSelected = selectedTileId === tile.id;
                const isRec = state?.recommendedOpeningTileId === tile.id;

                return (
                  <MiniDominoTile
                    key={tile.id}
                    tile={tile}
                    compact={isSlim}
                    playable={playable}
                    selected={isSelected}
                    recommended={isRec}
                    disabled={!playable}
                    onClick={() => {
                      if (!playable) return;
                      onSelectTile(isSelected ? null : tile.id);
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Kanan Bawah: Chat Meja (Desktop/Tablet) */}
        {!isSlim && (
          <div className="pointer-events-auto hidden md:block">
            <TableChat messages={chatMessages} onSend={onSendChat} />
          </div>
        )}
      </div>

      {/* ==================== MODAL RINGKASAN RONDE (HABIS BATU / GAPLE) ==================== */}
      {isRoundEnd && state?.roundSummary && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#120D08]/70 backdrop-blur-sm p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-3xl border-2 border-amber-400/75 bg-[#1B140E] text-white shadow-2xl overflow-hidden">
            <div
              className={`shrink-0 flex items-center justify-between gap-3 bg-gradient-to-r from-[#2D1F12] to-[#3B2613] border-b border-amber-400/35 ${
                isSlim ? 'px-4 py-2' : 'px-5 py-3.5'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 border border-amber-300/40">
                  {state.roundSummary.reason === 'domino' ? (
                    <Trophy className="w-5 h-5" />
                  ) : (
                    <Crown className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className={`font-display font-extrabold text-amber-200 ${isSlim ? 'text-sm' : 'text-lg'}`}>
                    {state.roundSummary.reason === 'domino'
                      ? 'Habis Batu — Domino!'
                      : 'Deadlock — Gaple!'}
                  </h3>
                  <p className="text-[11px] text-amber-100/80 leading-snug">
                    {state.roundSummary.message}
                  </p>
                </div>
              </div>
            </div>

            <div className={`flex-1 min-h-0 overflow-y-auto ${isSlim ? 'p-2.5 space-y-1.5' : 'p-4 space-y-2.5'}`}>
              {state.roundSummary.standings.map((entry, idx) => (
                <div
                  key={entry.seatIndex}
                  className={`flex items-center justify-between gap-2 rounded-2xl border ${
                    isSlim ? 'px-2.5 py-1.5' : 'px-3.5 py-2.5'
                  } ${
                    entry.isWinner
                      ? 'bg-emerald-950/75 border-emerald-400/70'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-amber-300">#{idx + 1}</span>
                      <span className="text-xs sm:text-sm font-extrabold truncate">
                        {entry.nickname}
                        {entry.seatIndex === viewerSeat ? ' (Anda)' : ''}
                      </span>
                      {entry.isWinner && (
                        <span className="rounded-full bg-emerald-400/25 border border-emerald-300/60 px-1.5 py-0 text-[9px] font-black text-emerald-200">
                          MENANG
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      {entry.hand.length === 0 ? (
                        <span className="text-[10px] font-bold text-emerald-300">
                          0 batu tersisa (Habis!)
                        </span>
                      ) : (
                        entry.hand.map((t) => <MiniDominoTile key={t.id} tile={t} tiny />)
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs sm:text-sm font-black tabular-nums text-amber-200">
                      {entry.pipTotal} pip
                    </div>
                    <div className="text-[10px] text-amber-100/65">
                      {entry.tileCount} batu · {entry.totalScore} pts
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              className={`shrink-0 flex items-center justify-end gap-2 border-t border-white/10 bg-[#140F0A] ${
                isSlim ? 'px-3 py-2' : 'px-4 py-3'
              }`}
            >
              <button
                type="button"
                onClick={onLeaveTable}
                className={`rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 font-bold text-amber-100 transition ${
                  isSlim ? 'h-8 px-3 text-xs' : 'px-4 py-2 text-sm'
                }`}
              >
                Keluar
              </button>
              {viewerSeat !== null && !isSpectator && (
                <button
                  type="button"
                  onClick={() => void onStartNextRound()}
                  className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:brightness-110 font-black text-[#1E1308] shadow-lg transition ${
                    isSlim ? 'h-8 px-3.5 text-xs' : 'px-4 py-2 text-sm'
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                  Main Ronde Berikutnya
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CARA BERMAIN (AUTO-OPEN & JEDA TIMER) ==================== */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={DOMINO_GAME_ID}
        gameTitle="Cara Bermain 3D Domino Gaple"
        subtitle="Timer giliran dijeda otomatis saat panduan ini dibuka"
        sections={howToPlaySections}
        isTimerPaused={viewerSeat !== null && isPlaying}
        onClose={(dontShowAgain) => {
          if (dontShowAgain) {
            setHowToPlayDismissed(DOMINO_GAME_ID, true);
          }
          setShowHowToPlay(false);
        }}
      />
    </div>
  );
};
