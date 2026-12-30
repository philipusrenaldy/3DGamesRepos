import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Camera,
  Clock,
  Cpu,
  Crown,
  Eye,
  Flame,
  HelpCircle,
  Home,
  Layers,
  MoreVertical,
  PauseCircle,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  COLOR_CARD_COLOR_HEX,
  COLOR_CARD_COLOR_LABELS_ID,
  COLOR_CARD_GLOW_HEX,
  COLOR_CARDS_GAME_ID,
  COLOR_CARDS_SEAT_LABELS_ID,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  getColorCardDisplayLabel,
  isWildCard,
} from '@3dgames/shared';
import type {
  CardColor,
  ColorCard,
  ColorCardsClientState,
  CpuDifficulty,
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
import { useColorCardsUIStore } from './useColorCardsUIStore';

const COLOR_CARDS_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Aturan Inti 3D Kartu Warna (Gaya UNO · Gratis)',
    accent: 'emerald',
    items: [
      'Menggunakan dek penuh 108 kartu (Merah, Biru, Hijau, Kuning: angka 0–9, Skip, Reverse, +2, serta kartu hitam Wild dan Wild +4). Setiap pemain mendapat 7 kartu awal.',
      'Mainkan kartu yang cocok WARNA atau ANGKA/SIMBOL dengan kartu teratas di Discard Pile, atau mainkan Wild / Wild +4 lalu pilih warna aktif baru.',
      'Jika tidak punya kartu sah, klik Draw Pile untuk ambil 1 kartu. Bila kartu yang baru diambil sah, Anda boleh langsung memainkannya atau klik Pass.',
      'Reverse membalik arah putaran (pada 2 pemain berfungsi seperti Skip). +2 bisa ditumpuk (stacking +2 di atas +2!) agar lawan mengambil lebih banyak kartu, sedangkan Wild +4 memaksa lawan berikutnya mengambil 4 kartu & dilewati.',
    ],
  },
  {
    title: 'Aturan Wajib "LAST CARD! / UNO!" & "Tangkap!"',
    accent: 'amber',
    items: [
      'Saat kartu Anda tersisa tepat 1 lembar, tombol besar "UNO!" akan menyala selama 3 detik — segera tekan agar aman!',
      'Jika seorang pemain lupa menekan "UNO!" lewat 3 detik, lawan dapat menekan tombol "TANGKAP! (+2)" untuk memberinya penalti +2 kartu!',
      'Pemain pertama yang menghabiskan kartunya hingga 0 langsung menang & diumumkan ke Live Atrium Ticker!',
    ],
  },
  {
    title: 'Kontrol Drag-and-Drop 3D & Kamera (Desktop)',
    accent: 'sky',
    items: [
      'Seret (Drag-and-Drop) kartu dari tangan 3D langsung ke Discard Pile di tengah meja — jika kartu Wild/+4, modal pilih 4 warna otomatis muncul.',
      'ATAU klik 1× kartu untuk memilih lalu klik lagi (atau tombol Mainkan), dan klik Draw Pile di tengah meja untuk mengambil kartu.',
      'Kamera FPV sebagai default. Tekan [V] untuk ganti FPV/TPV, Klik Kanan + Geser untuk putar kamera TPV, Scroll = Zoom, [ESC] = Menu Pause.',
    ],
  },
];

const COLOR_CARDS_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Aturan 3D Kartu Warna (Gaya UNO · Gratis)',
    accent: 'emerald',
    items: [
      'Dek 108 kartu (Merah, Biru, Hijau, Kuning + Wild & Wild +4), 7 kartu awal per pemain.',
      'Cocokkan warna atau angka/simbol, atau gunakan Wild/+4 untuk ganti warna aktif. Kartu +2 bisa ditumpuk (stacking +2)!',
      'Saat kartu tinggal 1 lembar, wajib tekan tombol jempol "UNO!" dalam 3 detik sebelum lawan menekan "TANGKAP! (+2)".',
    ],
  },
  {
    title: 'Kontrol Sentuh HP Landscape',
    accent: 'sky',
    items: [
      'Seret kartu 3D langsung ke tengah meja (Discard Pile), atau Tap 1× pilih lalu Tap lagi untuk mainkan!',
      'Tap tumpukan Draw Pile untuk ambil kartu. Drop kartu Wild/+4 otomatis memunculkan 4 tombol warna besar.',
      'Geser 2 jari = Putar Kamera, Pinch 2 jari = Zoom, Tap tombol FPV/TPV di kanan atas untuk ubah kamera.',
    ],
  },
];

const WILD_COLOR_BUTTONS: readonly {
  color: CardColor;
  label: string;
  bgClass: string;
  ringClass: string;
}[] = [
  {
    color: 'red',
    label: 'Merah',
    bgClass: 'from-[#EF4444] to-[#B91C1C] text-white',
    ringClass: 'border-red-200 hover:brightness-110',
  },
  {
    color: 'blue',
    label: 'Biru',
    bgClass: 'from-[#2563EB] to-[#1D4ED8] text-white',
    ringClass: 'border-sky-200 hover:brightness-110',
  },
  {
    color: 'green',
    label: 'Hijau',
    bgClass: 'from-[#22C55E] to-[#15803D] text-white',
    ringClass: 'border-emerald-200 hover:brightness-110',
  },
  {
    color: 'yellow',
    label: 'Kuning',
    bgClass: 'from-[#FACC15] to-[#D97706] text-[#1C1408]',
    ringClass: 'border-amber-100 hover:brightness-105',
  },
];

export const ColorCardsHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as ColorCardsClientState | null;

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);

  const pendingWildCardId = useColorCardsUIStore((s) => s.pendingWildCardId);
  const setPendingWildCardId = useColorCardsUIStore((s) => s.setPendingWildCardId);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? COLOR_CARDS_HOW_TO_PLAY_MOBILE : COLOR_CARDS_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Tick 100ms untuk hitung mundur timer giliran & jendela 3 detik UNO!
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 100);
    return () => window.clearInterval(id);
  }, []);

  // Reset UI saat pindah meja
  useEffect(() => {
    setCompactMenuOpen(false);
    setPendingWildCardId(null);
  }, [table.tableId, setPendingWildCardId]);

  // Auto-buka HowToPlay sekali saat pertama kali duduk di meja Color Cards
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;
    if (!getHowToPlayDismissed(COLOR_CARDS_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer server otomatis saat HowToPlayModal atau PauseMenu terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca Cara Bermain');
    } else if (isPauseMenuOpen) {
      onSetTimerPaused(true, 'Menu Pause');
    } else {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isPaused = Boolean(state?.isPaused);
  const localIsTurn = Boolean(
    isPlaying && viewerSeat !== null && state?.currentTurn === viewerSeat && !isPaused
  );
  const currentTurnSeat = state?.currentTurn ?? 0;
  const currentTurnInfo = state?.seats[currentTurnSeat];
  const viewerSeatState = viewerSeat !== null ? state?.seats[viewerSeat] ?? null : null;

  const playableSet = useMemo(
    () => new Set(state?.playableCardIds ?? []),
    [state?.playableCardIds]
  );

  const selectedCard: ColorCard | null = useMemo(() => {
    if (!selectedTileId || !viewerSeatState) return null;
    return viewerSeatState.hand.find((c) => c.id === selectedTileId) ?? null;
  }, [selectedTileId, viewerSeatState]);

  const pendingWildCard: ColorCard | null = useMemo(() => {
    if (!pendingWildCardId || !viewerSeatState) return null;
    return viewerSeatState.hand.find((c) => c.id === pendingWildCardId) ?? null;
  }, [pendingWildCardId, viewerSeatState]);

  // Jika kartu pendingWild hilang atau bukan giliran lagi, tutup modal warna otomatis
  useEffect(() => {
    if (pendingWildCardId && (!localIsTurn || !pendingWildCard)) {
      setPendingWildCardId(null);
    }
  }, [pendingWildCardId, localIsTurn, pendingWildCard, setPendingWildCardId]);

  // Status tombol "UNO!" untuk diri sendiri & "Tangkap!" untuk lawan yang lupa UNO!
  const myUnoAlert = useMemo(() => {
    if (!state || viewerSeat === null || !isPlaying) return null;
    return (
      state.unoAlerts.find((a) => a.seatIndex === viewerSeat && !a.called) ?? null
    );
  }, [state, viewerSeat, isPlaying]);

  const catchableOpponentAlert = useMemo(() => {
    if (!state || viewerSeat === null || !isPlaying) return null;
    return (
      state.unoAlerts.find(
        (a) =>
          a.seatIndex !== viewerSeat &&
          !a.called &&
          (a.catchable || nowMs >= a.deadline)
      ) ?? null
    );
  }, [state, viewerSeat, isPlaying, nowMs]);

  const unoCountdownSec = myUnoAlert
    ? Math.max(0, (myUnoAlert.deadline - nowMs) / 1000)
    : 0;

  const timeLeftMs = useMemo(() => {
    if (!state || !isPlaying) return 0;
    if (isPaused && state.pausedRemainingMs !== null) return state.pausedRemainingMs;
    if (!state.turnDeadline) return state.turnDurationMs;
    return Math.max(0, state.turnDeadline - nowMs);
  }, [state, isPlaying, isPaused, nowMs]);

  const secondsLeft = Math.ceil(timeLeftMs / 1000);
  const progressPct = state?.turnDurationMs
    ? Math.min(100, Math.max(0, (timeLeftMs / state.turnDurationMs) * 100))
    : 100;

  const emptySeatCount = table.seats.filter((s) => s.playerId === null).length;
  const canFillBots = Boolean(
    !isPlaying && !isRoundEnd && viewerSeat !== null && emptySeatCount > 0 && !table.isSoloTable
  );

  const activeColor: CardColor = state?.activeColor ?? 'red';
  const direction = state?.direction ?? 1;

  const handlePlaySelectedCard = () => {
    if (!selectedCard || !localIsTurn || !playableSet.has(selectedCard.id)) return;
    if (isWildCard(selectedCard)) {
      setPendingWildCardId(selectedCard.id);
    } else {
      onAction({ type: 'play', cardId: selectedCard.id });
      onSelectTile(null);
    }
  };

  const handleChooseWildColor = (chosenColor: CardColor) => {
    if (!pendingWildCardId) return;
    onAction({ type: 'play', cardId: pendingWildCardId, chosenColor });
    setPendingWildCardId(null);
    onSelectTile(null);
  };

  const handleDismissHowToPlay = (dontShowAgain: boolean) => {
    if (dontShowAgain) setHowToPlayDismissed(COLOR_CARDS_GAME_ID, true);
    setShowHowToPlay(false);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        showHowToPlay || pendingWildCard || isRoundEnd ? 'z-50' : 'z-20'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-4 sm:p-5'
      }`}
    >
      {/* ===================== TOP BAR ===================== */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-3">
        {/* Top-Left: Status Meja, Warna Aktif, Arah Putaran & Timer */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {device.isCompactHUD ? (
            <div
              className={`flex items-center gap-1.5 bg-[#091822]/94 backdrop-blur-md border border-white/20 text-white shadow-lg ${
                device.isPhoneLandscape
                  ? 'h-7 rounded-lg px-2 text-[10.5px]'
                  : 'h-8 rounded-xl px-2.5 text-xs'
              }`}
            >
              <span className="font-display font-extrabold text-amber-300 whitespace-nowrap">
                Kartu Warna
              </span>
              {isPlaying && state && (
                <>
                  <span className="text-white/30">·</span>
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold border"
                    style={{
                      borderColor: COLOR_CARD_GLOW_HEX[activeColor],
                      backgroundColor: `${COLOR_CARD_COLOR_HEX[activeColor]}33`,
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: COLOR_CARD_GLOW_HEX[activeColor] }}
                    />
                    {COLOR_CARD_COLOR_LABELS_ID[activeColor]}
                  </span>
                  <span className="inline-flex items-center text-cyan-200 font-bold" title="Arah Putaran">
                    {direction === 1 ? (
                      <RotateCw className="w-3 h-3" />
                    ) : (
                      <RotateCcw className="w-3 h-3 text-amber-300" />
                    )}
                  </span>
                  <span className="text-white/30">·</span>
                  <span
                    className={`font-bold truncate max-w-[82px] ${
                      localIsTurn ? 'text-emerald-300' : 'text-slate-200'
                    }`}
                  >
                    {localIsTurn
                      ? 'Giliran Anda!'
                      : currentTurnInfo?.nickname || COLOR_CARDS_SEAT_LABELS_ID[currentTurnSeat]}
                  </span>
                  <span
                    className={`rounded-md px-1 py-0 font-mono text-[10px] font-bold ${
                      isPaused
                        ? 'bg-amber-400/25 text-amber-200'
                        : secondsLeft <= 5
                        ? 'bg-rose-500/35 text-rose-200 animate-pulse'
                        : 'bg-white/10 text-cyan-200'
                    }`}
                  >
                    {isPaused ? '⏸' : `${secondsLeft}d`}
                  </span>
                </>
              )}
              {!isPlaying && !isRoundEnd && (
                <span className="text-slate-300 font-semibold">Menunggu ({table.seatedCount}/4)</span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3.5 rounded-2xl bg-[#091822]/94 backdrop-blur-md border border-white/20 px-4 py-2.5 text-white shadow-xl">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[15px] font-extrabold text-white">
                    🎨 {table.name}
                  </span>
                  <span className="text-[12.5px] font-semibold text-amber-300">
                    {isPlaying
                      ? `Ronde ${state.roundNumber}`
                      : isRoundEnd
                      ? 'Ronde Selesai'
                      : 'Menunggu Pemain'}
                  </span>
                  {table.mode === 'vs_cpu' && table.cpuDifficulty && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                      <Cpu className="w-3.5 h-3.5" />
                      Solo · {CPU_DIFFICULTY_META[table.cpuDifficulty].shortLabel}
                    </span>
                  )}
                  {isSpectator && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                      <Eye className="w-3.5 h-3.5" />
                      Penonton
                    </span>
                  )}
                </div>

                {isPlaying && state && (
                  <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-slate-200 mt-1">
                    <span>
                      Giliran:{' '}
                      <strong className={localIsTurn ? 'text-emerald-300' : 'text-cyan-200'}>
                        {localIsTurn
                          ? 'Anda'
                          : currentTurnInfo?.nickname ||
                            COLOR_CARDS_SEAT_LABELS_ID[currentTurnSeat]}
                      </strong>
                    </span>
                    <span className="text-white/30">·</span>
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold border"
                      style={{
                        borderColor: COLOR_CARD_GLOW_HEX[activeColor],
                        backgroundColor: `${COLOR_CARD_COLOR_HEX[activeColor]}38`,
                      }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: COLOR_CARD_GLOW_HEX[activeColor] }}
                      />
                      Warna: {COLOR_CARD_COLOR_LABELS_ID[activeColor]}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-cyan-200">
                      {direction === 1 ? (
                        <>
                          <RotateCw className="w-3.5 h-3.5" /> Searah
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 text-amber-300" /> Balik Arah
                        </>
                      )}
                    </span>
                    {state.pendingDrawStack > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600/90 border border-amber-300 px-2.5 py-0.5 text-xs font-black text-white animate-pulse">
                        ⚡ STACK +{state.pendingDrawStack}
                      </span>
                    )}
                  </div>
                )}
              </div>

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
                  <div className="w-24">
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
                            : 'bg-emerald-400'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Banner Event Singkat di Desktop */}
          {!device.isCompactHUD && isPlaying && state?.lastEventText && (
            <div className="hidden xl:flex items-center rounded-xl bg-[#091822]/85 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg max-w-md truncate">
              {state.lastEventText}
            </div>
          )}
        </div>

        {/* Top-Right: Kamera, CPU Fill, Panduan, Fullscreen, Keluar */}
        {device.isCompactHUD ? (
          <div className="pointer-events-auto relative flex items-center gap-1">
            {viewerSeat !== null && (
              <button
                type="button"
                onClick={onToggleCameraMode}
                className={`inline-flex items-center gap-1 bg-[#091822]/94 active:scale-95 backdrop-blur-md border border-cyan-400/45 font-bold text-cyan-100 shadow-md transition ${
                  device.isPhoneLandscape
                    ? 'h-7 rounded-lg px-2 text-[10.5px]'
                    : 'h-8 rounded-xl px-2.5 text-xs'
                }`}
              >
                <Camera className={device.isPhoneLandscape ? 'w-3.5 h-3.5 text-cyan-400' : 'w-4 h-4 text-cyan-400'} />
                <span>{cameraMode.toUpperCase()}</span>
              </button>
            )}

            {canFillBots && (
              <button
                type="button"
                onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                className={`inline-flex items-center gap-1 bg-amber-400 font-extrabold text-[#1E1408] shadow-md transition active:scale-95 ${
                  device.isPhoneLandscape
                    ? 'h-7 rounded-lg px-2 text-[10.5px]'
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
                className={`inline-flex items-center justify-center bg-[#091822]/94 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                  device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                }`}
                aria-label="Menu Kartu Warna"
              >
                <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
              </button>

              {compactMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setCompactMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-amber-400/40 bg-[#091822]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setCompactMenuOpen(false);
                        setShowHowToPlay(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-white/10 transition"
                    >
                      <HelpCircle className="w-4 h-4 text-amber-300" />
                      Cara Bermain
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompactMenuOpen(false);
                        onLeaveTable();
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20 transition"
                    >
                      <Home className="w-4 h-4" />
                      Keluar ke Hall
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-2">
            {viewerSeat !== null && (
              <button
                type="button"
                onClick={onToggleCameraMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#091822]/94 hover:bg-[#102838] backdrop-blur-md border border-cyan-400/40 px-3 py-2 text-xs font-bold text-cyan-100 shadow-lg transition"
                title="Ganti Kamera FPV / TPV (Shortcut V)"
              >
                <Camera className="w-4 h-4 text-cyan-400" />
                {cameraMode === 'fpv' ? 'FPV [V]' : 'TPV [V]'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHowToPlay(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#091822]/94 hover:bg-[#102838] backdrop-blur-md border border-amber-400/40 px-3 py-2 text-xs font-bold text-amber-200 shadow-lg transition"
            >
              <HelpCircle className="w-4 h-4" />
              Aturan
            </button>
            <FullscreenToggleButton variant="dark" />
            <ExitToLoungeButton
              tableName={table.name}
              isGameInProgress={Boolean(isPlaying && viewerSeat !== null)}
              onLeaveTable={onLeaveTable}
              exitLabel="Keluar ke Card Club"
              compactExitLabel="Card Club"
            />
          </div>
        )}
      </div>

      {/* ===================== WAITING LOBBY PANEL ===================== */}
      {!isPlaying && !isRoundEnd && viewerSeat !== null && (
        <div className="pointer-events-auto self-center w-full max-w-md rounded-2xl border-2 border-amber-400/60 bg-[#091822]/95 backdrop-blur-md p-4 text-white shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold text-amber-300">
                🎨 Meja 3D Kartu Warna (2–4 Pemain)
              </h3>
              <p className="text-xs text-slate-300">
                {table.seatedCount}/4 kursi terisi · Minimal 2 pemain untuk mulai.
              </p>
            </div>
            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
              GRATIS
            </span>
          </div>

          {canFillBots && (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-1.5">
                {CPU_DIFFICULTIES.map((diff: CpuDifficulty) => {
                  const meta = CPU_DIFFICULTY_META[diff];
                  const active = preferredCpuDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => onChangeCpuDifficulty(diff)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold transition ${
                        active
                          ? 'bg-amber-400 border-amber-200 text-[#1E1408]'
                          : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-105 py-2.5 text-sm font-extrabold text-[#1E1408] shadow-lg transition"
              >
                <Sparkles className="w-4 h-4" />
                Isi Kursi Kosong dengan CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================== PROMINENT THUMB BUTTONS: UNO! & TANGKAP! ===================== */}
      {isPlaying && viewerSeat !== null && (myUnoAlert || catchableOpponentAlert) && (
        <div
          className={`pointer-events-auto fixed z-30 flex flex-col items-end gap-2 ${
            device.isPhoneLandscape
              ? 'right-2.5 bottom-12'
              : device.isCompactHUD
              ? 'right-3 bottom-16'
              : 'right-6 bottom-24'
          }`}
        >
          {myUnoAlert && (
            <button
              type="button"
              onClick={() => onAction({ type: 'call_uno' })}
              className={`group relative inline-flex items-center gap-2 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-[#EF4444] via-[#F97316] to-[#FACC15] text-white font-black shadow-[0_0_28px_rgba(239,68,68,0.85)] animate-bounce active:scale-95 transition ${
                device.isPhoneLandscape
                  ? 'px-4 py-2 text-sm'
                  : 'px-6 py-3.5 text-lg'
              }`}
            >
              <Flame className={device.isPhoneLandscape ? 'w-5 h-5' : 'w-6 h-6'} />
              <span>
                LAST CARD! UNO!{' '}
                {unoCountdownSec > 0 ? `(${unoCountdownSec.toFixed(1)}d)` : 'CEPAT!'}
              </span>
            </button>
          )}

          {catchableOpponentAlert && (
            <button
              type="button"
              onClick={() =>
                onAction({
                  type: 'catch_uno',
                  targetSeat: catchableOpponentAlert.seatIndex,
                })
              }
              className={`inline-flex items-center gap-2 rounded-2xl border-2 border-rose-200 bg-gradient-to-r from-rose-600 to-pink-600 text-white font-black shadow-[0_0_24px_rgba(244,63,94,0.85)] animate-pulse active:scale-95 transition ${
                device.isPhoneLandscape
                  ? 'px-3.5 py-2 text-xs'
                  : 'px-5 py-3 text-base'
              }`}
            >
              <AlertTriangle className={device.isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
              <span>
                TANGKAP {catchableOpponentAlert.nickname}! (+2)
              </span>
            </button>
          )}
        </div>
      )}

      {/* ===================== BOTTOM BAR (ULTRA-COMPACT ON HP 915x300) ===================== */}
      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left: Chat Meja */}
        <div className="pointer-events-auto">
          <TableChat
            messages={chatMessages}
            onSend={onSendChat}
            compact={device.isCompactHUD}
          />
        </div>

        {/* Bottom-Center: Tombol Aksi Cepat Giliran Anda */}
        {isPlaying && viewerSeat !== null && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            {localIsTurn ? (
              <>
                {selectedCard && playableSet.has(selectedCard.id) && (
                  <button
                    type="button"
                    onClick={handlePlaySelectedCard}
                    className={`inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-500 to-teal-500 font-extrabold text-[#042117] shadow-lg active:scale-95 transition ${
                      device.isPhoneLandscape
                        ? 'h-8 px-3 text-xs'
                        : 'h-10 px-4 text-sm'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      Mainkan {getColorCardDisplayLabel(selectedCard)}
                    </span>
                  </button>
                )}

                {state?.canDraw && (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'draw' })}
                    className={`inline-flex items-center gap-1.5 rounded-xl border font-extrabold shadow-lg active:scale-95 transition ${
                      device.isPhoneLandscape
                        ? 'h-8 px-3 text-xs'
                        : 'h-10 px-4 text-sm'
                    } ${
                      state.pendingDrawStack > 0
                        ? 'border-amber-300 bg-rose-600 hover:bg-rose-500 text-white animate-pulse'
                        : playableSet.size === 0
                        ? 'border-amber-300 bg-amber-400 hover:bg-amber-300 text-[#1E1408] animate-pulse'
                        : 'border-white/25 bg-[#091822]/90 hover:bg-[#112B3C] text-white'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>
                      {state.pendingDrawStack > 0
                        ? `Ambil +${state.pendingDrawStack}`
                        : 'Ambil Kartu'}
                    </span>
                  </button>
                )}

                {state?.canPassDrawn && (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'pass_drawn' })}
                    className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-300/40 bg-slate-800/95 hover:bg-slate-700 font-extrabold text-white shadow-lg active:scale-95 transition ${
                      device.isPhoneLandscape
                        ? 'h-8 px-3 text-xs'
                        : 'h-10 px-4 text-sm'
                    }`}
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Pass</span>
                  </button>
                )}

                {!device.isPhoneLandscape && playableSet.size > 0 && !selectedCard && (
                  <div className="hidden md:inline-flex items-center rounded-xl bg-[#091822]/85 border border-emerald-400/35 px-3 py-1.5 text-xs font-semibold text-emerald-200 backdrop-blur-md">
                    {state?.pendingDrawStack
                      ? `⚡ Stack +${state.pendingDrawStack}! Seret kartu +2 atau klik Ambil.`
                      : state?.drawnPlayableCardId
                      ? '✨ Kartu baru cocok! Seret ke tengah untuk mainkan atau klik Pass.'
                      : 'Seret kartu bercahaya hijau ke Discard Pile (atau tap 2×).'}
                  </div>
                )}
              </>
            ) : (
              <div
                className={`rounded-xl bg-[#091822]/85 border border-white/15 backdrop-blur-md text-slate-200 font-semibold ${
                  device.isPhoneLandscape
                    ? 'px-2.5 py-1 text-[10.5px]'
                    : 'px-3.5 py-1.5 text-xs'
                }`}
              >
                {isPaused
                  ? `⏸ Dijeda${state?.pauseReason ? ` · ${state.pauseReason}` : ''}`
                  : `Menunggu ${
                      currentTurnInfo?.nickname || COLOR_CARDS_SEAT_LABELS_ID[currentTurnSeat]
                    }...`}
              </div>
            )}
          </div>
        )}

        {/* Bottom-Right: Identitas & Kartu Pemain Lokal */}
        {viewerSeatState && (
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-xl bg-[#091822]/94 backdrop-blur-md border border-white/20 text-white shadow-lg ${
              device.isPhoneLandscape
                ? 'h-8 px-2.5 text-[10.5px]'
                : 'px-3.5 py-2 text-xs'
            }`}
          >
            <div className="font-extrabold text-amber-300 truncate max-w-[90px]">
              {viewerSeatState.nickname || 'Anda'}
            </div>
            <span className="text-white/30">·</span>
            <span className="font-bold text-emerald-300 whitespace-nowrap">
              🃏 {viewerSeatState.handCount}
            </span>
            {viewerSeatState.unoSafe && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0 text-[10px] font-black text-[#1E1408]">
                UNO!
              </span>
            )}
            {!device.isPhoneLandscape && (
              <>
                <span className="text-white/30">·</span>
                <span className="text-slate-300 font-semibold">{viewerSeatState.score} pts</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* ===================== MODAL PILIH 4 WARNA WILD / WILD +4 ===================== */}
      {pendingWildCard && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm ${
            device.isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingWildCardId(null)}
        >
          <div
            className={`w-full max-w-sm rounded-3xl border-2 border-amber-300/80 bg-[#0D1520] text-white shadow-2xl overflow-hidden ${
              device.isPhoneLandscape ? 'p-3 space-y-2' : 'p-5 space-y-4'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3
                  className={`font-display font-extrabold text-amber-300 ${
                    device.isPhoneLandscape ? 'text-sm' : 'text-lg'
                  }`}
                >
                  🌈 Pilih Warna Aktif ({pendingWildCard.value === 'wild4' ? 'Wild +4' : 'Wild'})
                </h3>
                {!device.isPhoneLandscape && (
                  <p className="text-xs text-slate-300 mt-0.5">
                    Pilih warna aktif baru untuk giliran berikutnya.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingWildCardId(null)}
                className="h-8 w-8 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
                aria-label="Batal pilih warna"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`grid grid-cols-2 ${device.isPhoneLandscape ? 'gap-2' : 'gap-3'}`}>
              {WILD_COLOR_BUTTONS.map((btn) => (
                <button
                  key={btn.color}
                  type="button"
                  onClick={() => handleChooseWildColor(btn.color)}
                  className={`rounded-2xl border-2 bg-gradient-to-br font-black shadow-lg active:scale-95 transition flex items-center justify-center gap-2 ${
                    btn.bgClass
                  } ${btn.ringClass} ${
                    device.isPhoneLandscape ? 'h-12 text-sm' : 'h-16 text-base'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: COLOR_CARD_GLOW_HEX[btn.color] }}
                  />
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL RINGKASAN RONDE SELESAI ===================== */}
      {isRoundEnd && state?.roundSummary && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm ${
            device.isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-amber-400/80 bg-[#0C1724] text-white shadow-2xl overflow-hidden`}
          >
            <div
              className={`shrink-0 flex items-center gap-3 bg-gradient-to-r from-[#8C1D24] via-[#B45309] to-[#0E7490] ${
                device.isPhoneLandscape ? 'px-4 py-2' : 'px-5 py-4'
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-300/20 border border-amber-200/60 text-amber-200">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  Ronde {state.roundSummary.roundNumber} Selesai · Live Ticker Updated
                </div>
                <h3
                  className={`font-display font-extrabold truncate ${
                    device.isPhoneLandscape ? 'text-base' : 'text-lg'
                  }`}
                >
                  🏆 {state.roundSummary.winnerName} Menang!
                </h3>
              </div>
            </div>

            <div
              className={`flex-1 min-h-0 overflow-y-auto ${
                device.isPhoneLandscape ? 'p-3 space-y-2' : 'p-5 space-y-3.5'
              }`}
            >
              <div className="space-y-1.5">
                {state.roundSummary.standings.map((entry) => (
                  <div
                    key={entry.seatIndex}
                    className={`flex items-center justify-between rounded-xl border px-3 ${
                      device.isPhoneLandscape ? 'py-1.5 text-xs' : 'py-2.5 text-sm'
                    } ${
                      entry.isWinner
                        ? 'bg-amber-400/15 border-amber-300/70 text-amber-100'
                        : 'bg-white/5 border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {entry.isWinner && <Crown className="w-4 h-4 text-amber-300 shrink-0" />}
                      <span className="font-extrabold truncate">{entry.nickname}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <span className="text-slate-300">
                        {entry.isWinner ? '0 kartu!' : `Sisa ${entry.remainingCards} kartu`}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 font-bold text-amber-300">
                        {entry.totalScore} pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                {viewerSeat !== null && (
                  <button
                    type="button"
                    onClick={onStartNextRound}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 font-extrabold text-[#042117] shadow-lg transition ${
                      device.isPhoneLandscape ? 'h-9 text-xs' : 'h-11 text-sm'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    Ronde Berikutnya
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeaveTable}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 font-bold text-white transition ${
                    device.isPhoneLandscape ? 'h-9 px-3 text-xs' : 'h-11 px-4 text-sm'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  Keluar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL CARA BERMAIN (AUTO-JEDA TIMER) ===================== */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={COLOR_CARDS_GAME_ID}
        gameTitle="Cara Bermain 3D Kartu Warna"
        subtitle="Gaya UNO · 108 Kartu · Card Club Gratis"
        sections={howToPlaySections}
        isTimerPaused={Boolean(isPlaying && isPaused)}
        onClose={handleDismissHowToPlay}
      />
    </div>
  );
};
