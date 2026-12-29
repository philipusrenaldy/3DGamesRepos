import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  Coins,
  Cpu,
  Flame,
  HelpCircle,
  Layers,
  Minus,
  MoreVertical,
  PauseCircle,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  CARD_SUIT_SYMBOLS,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  isHiddenCard,
  PlayingCard,
  POKER_GAME_ID,
  PokerClientState,
  PokerStreet,
} from '@3dgames/shared';
import type { ClientTableHUDProps } from '../../core/gameClientRegistry';
import { ExitToLoungeButton } from '../../core/components/ExitToLoungeButton';
import { FullscreenToggleButton } from '../../core/components/FullscreenToggleButton';
import {
  getHowToPlayDismissed,
  HowToPlayModal,
  HowToPlaySection,
} from '../../core/components/HowToPlayModal';
import { TableChat } from '../../core/components/TableChat';
import { useDeviceMode } from '../../core/useDeviceMode';
import { usePlatformStore } from '../../core/usePlatformStore';

const POKER_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Urutan 10 Peringkat Tangan (Tertinggi → Terendah)',
    accent: 'amber',
    items: [
      '1. Royal Flush (A-K-Q-J-10 satu suit) → 2. Straight Flush (5 berurutan satu suit) → 3. Four of a Kind (4 kartu sama).',
      '4. Full House (3 sama + 2 sama) → 5. Flush (5 satu suit) → 6. Straight (5 berurutan, termasuk A-2-3-4-5).',
      '7. Three of a Kind → 8. Two Pair → 9. One Pair → 10. High Card (kartu tertinggi penentu).',
    ],
  },
  {
    title: 'Alur Ronde No-Limit Texas Hold’em',
    accent: 'emerald',
    items: [
      'Tombol Dealer (D) berputar searah jarum jam tiap ronde. Small Blind ($1) & Big Blind ($2) ditarik otomatis di awal ronde.',
      'Pre-Flop (2 hole cards privat) → Flop (3 community cards) → Turn (kartu ke-4) → River (kartu ke-5) → Showdown.',
      'Jika ada pemain All-In dengan saldo berbeda, sistem otomatis membentuk Main Pot & Side Pot serta Split Pot saat seri.',
    ],
  },
  {
    title: 'Kontrol Taruhan & Drag Chip 3D (Desktop)',
    accent: 'sky',
    items: [
      'Seret (drag-and-drop) chip 3D ($1–$20) dari rak di depan Anda ke tengah Pot untuk Call/Raise, atau klik langsung tombol Fold / Check / Call / Raise / All-In.',
      'Gunakan preset cepat ($2, $5, $10, Half Pot, All-In) dan slider untuk mengatur nominal Raise dengan presisi.',
      'Timer giliran 20 detik otomatis Check/Fold bila habis, dan otomatis dijeda saat panduan atau menu ESC terbuka.',
    ],
  },
  {
    title: 'Wallet $40, 2 Bodyguard & Kamera FPV/TPV',
    accent: 'purple',
    items: [
      'Saldo chip terhubung langsung dengan Wallet VIP Casino (default $40). Jika saldo habis ($0) setelah ronde, 2 Bodyguard akan mengawal Anda kembali ke Grand Atrium.',
      'Klik Kanan + Geser untuk memutar kamera, Scroll untuk Zoom, Klik Kiri 100% untuk drag chip 3D.',
      'Tekan [V] untuk ganti FPV / TPV, dan [ESC] untuk membuka Menu Pause atau keluar ke VIP Casino.',
    ],
  },
];

const POKER_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Urutan 10 Peringkat Kartu Poker',
    accent: 'amber',
    items: [
      'Royal Flush > Straight Flush > Four of a Kind > Full House > Flush > Straight.',
      'Three of a Kind > Two Pair > One Pair > High Card.',
    ],
  },
  {
    title: 'Alur Flop → Turn → River → Showdown',
    accent: 'emerald',
    items: [
      'Blinds $1 / $2 dengan rotasi tombol Dealer (D). Tiap pemain mendapat 2 kartu privat & berbagi 5 community cards.',
      'Mendukung penuh All-In, Side Pot, dan Split Pot otomatis.',
    ],
  },
  {
    title: 'Kontrol Sentuh, Drag Chip & Slider',
    accent: 'sky',
    items: [
      'Seret chip 3D dengan 1 jari ke lingkaran Pot di tengah meja untuk Call/Raise, atau tap tombol ibu jari Fold / Check / Call / Raise / All-In.',
      'Buka slider Raise untuk preset $2, $5, $10, Half Pot, dan All-In.',
    ],
  },
  {
    title: 'Wallet $40 & Kamera 2 Jari',
    accent: 'purple',
    items: [
      'Saldo $0 setelah ronde memicu 2 Bodyguard mengawal Anda keluar ke Grand Atrium (isi ulang gratis di Counter Top Up).',
      'Geser 2 jari untuk putar kamera & Pinch 2 jari untuk Zoom. Tap tombol FPV/TPV di kanan atas untuk ganti sudut pandang.',
    ],
  },
];

const STREET_LABELS: Record<PokerStreet, string> = {
  waiting: 'MENUNGGU',
  preflop: 'PRE-FLOP',
  flop: 'FLOP',
  turn: 'TURN',
  river: 'RIVER',
  showdown: 'SHOWDOWN',
  round_end: 'HASIL RONDE',
};

export const PokerHUD: React.FC<ClientTableHUDProps> = ({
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
  onSendChat,
}) => {
  const device = useDeviceMode();
  const state = gameState as PokerClientState | null;
  const casinoChips = usePlatformStore((s) => s.casinoChips);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const isBankruptLocked = Boolean(bankruptCutscene);

  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [raiseDrawerOpen, setRaiseDrawerOpen] = useState(false);
  const [raiseAmount, setRaiseAmount] = useState<number>(4);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? POKER_HOW_TO_PLAY_MOBILE : POKER_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Buka otomatis HowToPlayModal saat pertama kali duduk di meja Poker
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(POKER_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer giliran 20 detik di server selama modal Cara Bermain terbuka
  useEffect(() => {
    if (viewerSeat === null) return;
    if (showHowToPlay) {
      onSetTimerPaused(true, 'Membaca panduan Texas Hold’em Poker');
    } else if (!isPauseMenuOpen) {
      onSetTimerPaused(false);
    }
  }, [showHowToPlay, isPauseMenuOpen, viewerSeat, onSetTimerPaused]);

  useEffect(() => {
    return () => {
      onSetTimerPaused(false);
    };
  }, [onSetTimerPaused]);

  // Countdown timer halus 20 detik
  useEffect(() => {
    if (!state) {
      setCountdownSec(null);
      return;
    }
    if (state.isPaused) {
      setCountdownSec(
        state.turnRemainingMs !== null ? Math.ceil(state.turnRemainingMs / 1000) : null
      );
      return;
    }
    if (!state.turnDeadlineAt) {
      setCountdownSec(null);
      return;
    }
    const deadline = state.turnDeadlineAt;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [state]);

  const localSeat = viewerSeat !== null && state ? state.seats[viewerSeat] ?? null : null;
  const avail = state?.availableActions;
  const street: PokerStreet = state?.street ?? 'waiting';
  const isPaused = Boolean(state?.isPaused);
  const canFillBots =
    viewerSeat !== null && !isSpectator && !table.isSoloTable && table.seatedCount < table.maxSeats;

  const isLocalTurn = Boolean(
    state &&
      state.phase === 'playing' &&
      viewerSeat !== null &&
      state.activeTurnSeat === viewerSeat &&
      !isBankruptLocked
  );
  const isRoundEnd = street === 'round_end';

  // Sinkronkan slider Raise saat giliran aktif berubah
  useEffect(() => {
    if (!avail?.canRaise) {
      setRaiseDrawerOpen(false);
      return;
    }
    setRaiseAmount((prev) => {
      if (prev < avail.minRaiseTo || prev > avail.maxRaiseTo) {
        return avail.minRaiseTo;
      }
      return prev;
    });
  }, [avail?.canRaise, avail?.minRaiseTo, avail?.maxRaiseTo, state?.roundNumber, state?.street]);

  const displayChips = localSeat ? localSeat.chips : casinoChips;

  const clampRaise = (val: number) => {
    if (!avail) return val;
    return Math.max(avail.minRaiseTo, Math.min(avail.maxRaiseTo, Math.round(val)));
  };

  const applyPresetRaise = (target: number) => {
    if (!avail?.canRaise) return;
    setRaiseAmount(clampRaise(target));
  };

  const submitRaise = () => {
    if (!avail?.canRaise || isPaused || isBankruptLocked) return;
    const clamped = clampRaise(raiseAmount);
    if (clamped >= avail.maxRaiseTo && avail.canAllIn) {
      onAction({ type: 'all_in' });
    } else {
      onAction({ type: 'raise', amount: clamped });
    }
    setRaiseDrawerOpen(false);
  };

  const halfPotTarget = state
    ? clampRaise(state.currentBet + Math.max(state.bigBlind, Math.round(state.potTotal * 0.5)))
    : 4;

  const localVisibleCards = useMemo(() => {
    if (!localSeat) return [];
    return localSeat.cards.filter((c): c is PlayingCard => !isHiddenCard(c));
  }, [localSeat]);

  const localRoleTag =
    viewerSeat !== null && state
      ? state.dealerSeat === viewerSeat && state.smallBlindSeat === viewerSeat
        ? 'DEALER / SB'
        : state.dealerSeat === viewerSeat
        ? 'DEALER (D)'
        : state.smallBlindSeat === viewerSeat
        ? 'SMALL BLIND ($1)'
        : state.bigBlindSeat === viewerSeat
        ? 'BIG BLIND ($2)'
        : null
      : null;

  const activeTurnSeatObj =
    state && state.activeTurnSeat !== null ? state.seats[state.activeTurnSeat] : null;

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        compactMenuOpen || showHowToPlay ? 'z-50' : 'z-20'
      } flex flex-col justify-between select-none ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-2 sm:p-3.5'
      }`}
    >
      {/* ==================== TOP BAR ==================== */}
      <div className="flex items-start justify-between gap-1.5">
        {/* Kiri Atas: Tombol Keluar ke VIP Casino + ESC + Info Meja & Pot */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <ExitToLoungeButton
            tableName={table.name}
            isGameInProgress={state?.phase === 'playing'}
            onLeaveTable={onLeaveTable}
            exitLabel="Keluar ke VIP Casino"
            compactExitLabel="VIP"
          />

          <div
            className={`pointer-events-auto flex items-center border border-amber-400/45 bg-[#0b1524]/90 backdrop-blur-md text-slate-100 shadow-lg ${
              device.isPhoneLandscape
                ? 'h-7 rounded-lg gap-1.5 px-2 text-[11px]'
                : device.isCompactHUD
                ? 'h-8 rounded-xl gap-1.5 px-2.5 text-xs'
                : 'rounded-2xl gap-2 px-3.5 py-2 text-xs sm:text-sm'
            }`}
          >
            <span
              className={`rounded bg-amber-400/20 border border-amber-300/45 font-black tracking-wide text-amber-300 leading-none ${
                device.isPhoneLandscape ? 'px-1.5 py-0.5 text-[10px]' : 'rounded-lg px-2 py-0.5 text-[11px]'
              }`}
            >
              {STREET_LABELS[street]}
            </span>
            <span className="font-bold text-slate-300 hidden md:inline">
              Blinds ${state?.smallBlind ?? 1}/${state?.bigBlind ?? 2}
            </span>
            <span className="inline-flex items-center gap-1 font-black text-amber-300">
              <Coins className={device.isPhoneLandscape ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              Pot ${state?.potTotal ?? 0}
            </span>
            {state && state.roundNumber > 0 && !device.isCompactHUD && (
              <span className="text-[11px] text-slate-400 font-semibold">
                Ronde #{state.roundNumber}
              </span>
            )}
            {countdownSec !== null && state?.phase === 'playing' && (
              <span
                className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono font-black leading-none ${
                  device.isPhoneLandscape ? 'text-[10px]' : 'rounded-lg px-2 text-xs'
                } ${
                  isPaused
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                    : countdownSec <= 6
                    ? 'bg-rose-600/90 text-white animate-pulse'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                }`}
              >
                {isPaused ? <PauseCircle className="w-3 h-3" /> : null}
                {countdownSec}d
              </span>
            )}
          </div>
        </div>

        {/* Kanan Atas: Wallet Saldo Chip + Fullscreen + Kamera FPV/TPV + Fill CPU + Panduan */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
          {/* Badge Saldo Chip Kasino */}
          <div
            className={`inline-flex items-center border border-amber-400/60 bg-gradient-to-r from-[#1a1309]/95 to-[#2a1d0b]/95 backdrop-blur-md font-extrabold text-amber-300 shadow-md ${
              device.isPhoneLandscape
                ? 'h-7 rounded-lg gap-1 px-2 text-[11px]'
                : device.isCompactHUD
                ? 'h-8 rounded-xl gap-1.5 px-2.5 text-xs'
                : 'rounded-xl gap-1.5 px-3.5 py-2 text-xs sm:text-sm'
            }`}
          >
            <Coins className={device.isPhoneLandscape ? 'w-3 h-3 text-amber-400 shrink-0' : 'w-4 h-4 text-amber-400 shrink-0'} />
            <span>${displayChips.toLocaleString('id-ID')}</span>
          </div>

          {!device.isCompactHUD ? (
            <>
              {viewerSeat !== null && (
                <button
                  type="button"
                  onClick={onToggleCameraMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/35 bg-[#0b1524]/90 hover:bg-[#15243b] px-3 py-2 text-xs sm:text-sm font-bold text-slate-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (Tombol V)"
                >
                  <Camera className="w-4 h-4 text-sky-300" />
                  <span>{cameraMode.toUpperCase()}</span>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                    V
                  </kbd>
                </button>
              )}

              {canFillBots && (
                <button
                  type="button"
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-600/90 hover:bg-emerald-500 px-3 py-2 text-xs sm:text-sm font-extrabold text-white shadow-lg transition"
                >
                  <Bot className="w-4 h-4" />
                  <span>Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-[#0b1524]/90 hover:bg-[#15243b] px-3 py-2 text-xs sm:text-sm font-bold text-amber-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4" />
                <span className="hidden lg:inline">Cara Bermain</span>
              </button>

              <FullscreenToggleButton variant="dark" />
            </>
          ) : (
            <>
              <FullscreenToggleButton variant="dark" compact />
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCompactMenuOpen((v) => !v)}
                  className={`inline-flex items-center justify-center border border-amber-400/45 bg-[#0b1524]/90 text-amber-200 shadow-md active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Poker"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>
                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-48 rounded-2xl border border-amber-400/50 bg-[#0b1524]/95 p-1.5 shadow-2xl space-y-1 text-slate-100">
                    {viewerSeat !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleCameraMode();
                          setCompactMenuOpen(false);
                        }}
                        className="w-full min-h-[34px] flex items-center justify-between rounded-xl bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-sky-300" />
                          Kamera FPV / TPV
                        </span>
                        <span className="text-amber-300">{cameraMode.toUpperCase()}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowHowToPlay(true);
                        setCompactMenuOpen(false);
                      }}
                      className="w-full min-h-[34px] flex items-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-amber-200"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Cara Bermain Poker
                    </button>
                    {canFillBots && (
                      <button
                        type="button"
                        onClick={() => {
                          onFillBots(table.tableId, preferredCpuDifficulty);
                          setCompactMenuOpen(false);
                        }}
                        className="w-full min-h-[34px] flex items-center gap-1.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-extrabold text-white"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                      </button>
                    )}
                  </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ==================== STATUS BANNER TENGAH ATAS ==================== */}
      <div className={`flex flex-col items-center ${device.isPhoneLandscape ? 'gap-0.5 my-0.5' : 'gap-1.5 my-1'}`}>
        {state?.lastEventText && !isRoundEnd && !device.isPhoneLandscape && (
          <div className="max-w-[92vw] sm:max-w-xl rounded-full border border-amber-400/35 bg-[#091220]/80 px-3.5 py-1 text-[11px] sm:text-xs font-bold text-amber-100 shadow-lg backdrop-blur-sm text-center truncate">
            {state.lastEventText}
          </div>
        )}

        {state?.phase === 'playing' && activeTurnSeatObj && !isLocalTurn && (
          <div
            className={`inline-flex items-center gap-1 rounded-full bg-slate-900/85 border border-sky-400/40 font-bold text-sky-200 shadow ${
              device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-0.5 text-[11px]'
            }`}
          >
            <Cpu className="w-3 h-3 animate-pulse" />
            Giliran {activeTurnSeatObj.nickname ?? `Kursi ${activeTurnSeatObj.seatIndex + 1}`}...
          </div>
        )}

        {isSpectator && (
          <div className="rounded-full bg-indigo-950/90 border border-indigo-400/50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
            Mode Penonton
          </div>
        )}
      </div>

      {/* ==================== PANEL TENGAH: WAITING / SHOWDOWN ==================== */}
      <div className="flex-1 flex items-center justify-center pointer-events-none min-h-0">
        {street === 'waiting' && (
          <div
            className={`pointer-events-auto max-w-md w-[88vw] max-h-[70dvh] overflow-y-auto border border-amber-400/55 bg-[#0b1524]/90 text-center text-slate-100 shadow-2xl backdrop-blur-md ${
              device.isPhoneLandscape ? 'rounded-2xl p-2.5 space-y-1.5' : 'rounded-3xl p-4 sm:p-5 space-y-3'
            }`}
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
              <Layers className="w-3.5 h-3.5" />
              Meja Menunggu Pemain ({table.seatedCount}/{table.maxSeats})
            </div>
            {!device.isPhoneLandscape && (
              <p className="text-xs sm:text-sm text-slate-200">
                Minimal 2 pemain dengan saldo chip aktif untuk memulai Texas Hold&apos;em Poker.
              </p>
            )}
            {canFillBots && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap justify-center gap-1">
                  {CPU_DIFFICULTIES.map((d: CpuDifficulty) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChangeCpuDifficulty(d)}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold border transition ${
                        preferredCpuDifficulty === d
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-white/5 text-slate-200 border-white/15 hover:bg-white/10'
                      }`}
                    >
                      {CPU_DIFFICULTY_META[d].shortLabel}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 font-extrabold text-slate-950 shadow-lg transition ${
                    device.isPhoneLandscape ? 'h-8 px-3 text-xs' : 'px-4 py-2.5 text-sm'
                  }`}
                >
                  <Bot className="w-4 h-4" />
                  Isi Kursi dengan CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              </div>
            )}
          </div>
        )}

        {isRoundEnd && state && (
          <div
            className={`pointer-events-auto w-[90vw] max-w-lg max-h-[72dvh] flex flex-col border-2 border-amber-400/70 bg-[#0a1322]/95 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden ${
              device.isPhoneLandscape ? 'rounded-2xl p-2.5 space-y-1.5' : 'rounded-3xl p-4 sm:p-5 space-y-3'
            }`}
          >
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
              <div className="flex items-center gap-2">
                <Trophy className={device.isPhoneLandscape ? 'w-4 h-4 text-amber-400 shrink-0' : 'w-5 h-5 text-amber-400 shrink-0'} />
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    Hasil Ronde #{state.roundNumber}
                  </div>
                  <div className="text-xs font-bold text-white leading-tight">
                    {state.payouts.length > 1
                      ? 'Main Pot & Side Pot Diselesaikan'
                      : state.payouts[0]?.winners.length > 1
                      ? 'Split Pot (Seri!)'
                      : 'Showdown Selesai'}
                  </div>
                </div>
              </div>
              {localSeat && (
                <span
                  className={`rounded-lg px-2 py-0.5 text-xs font-black ${
                    localSeat.roundNetProfit > 0
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                      : localSeat.roundNetProfit < 0
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-400/45'
                      : 'bg-slate-700/60 text-slate-200 border border-slate-500/40'
                  }`}
                >
                  {localSeat.roundNetProfit >= 0
                    ? `+$${localSeat.roundNetProfit}`
                    : `-$${Math.abs(localSeat.roundNetProfit)}`}
                </span>
              )}
            </div>

            {/* Rincian Pembayaran Pot / Side Pot */}
            <div className="flex-1 min-h-0 space-y-1 overflow-y-auto">
              {state.payouts.map((p) => {
                const names = p.winners
                  .map((s) => state.seats[s]?.nickname ?? `Kursi ${s + 1}`)
                  .join(' & ');
                return (
                  <div
                    key={p.potIndex}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-extrabold text-amber-300">
                        {p.potIndex === 0 ? 'Main Pot' : `Side Pot ${p.potIndex}`} (${p.amount})
                      </span>
                      <div className="text-slate-200 truncate">
                        {names} · <span className="text-emerald-300 font-bold">{p.handLabel}</span>
                      </div>
                    </div>
                    <span className="shrink-0 font-black text-amber-200">
                      +${p.share}
                      {p.winners.length > 1 ? '/org' : ''}
                    </span>
                  </div>
                );
              })}
            </div>

            {isBankruptLocked || (localSeat && localSeat.chips <= 0) ? (
              <div className="shrink-0 flex items-center gap-2 rounded-xl border border-rose-400/60 bg-rose-950/80 px-2.5 py-1.5 text-[11px] font-bold text-rose-200">
                <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
                <span>Saldo chip Anda $0! 2 Bodyguard mengawal Anda keluar dari VIP Casino.</span>
              </div>
            ) : (
              viewerSeat !== null && (
                <button
                  type="button"
                  onClick={onStartNextRound}
                  className={`shrink-0 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-105 font-black text-slate-950 shadow-lg transition ${
                    device.isPhoneLandscape ? 'h-8 px-3 text-xs' : 'min-h-[42px] px-4 py-2 text-sm'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Ronde Berikutnya
                </button>
              )
            )}
          </div>
        )}
      </div>

      {/* ==================== BOTTOM BAR: INFO KARTU & AKSI TARUHAN (1 BARIS RAMPING) ==================== */}
      <div className="flex items-end justify-between gap-1.5">
        {/* Kiri Bawah: Chat Kompak + Mini Preview 2 Kartu Lokal & Kekuatan Tangan Live */}
        <div className="pointer-events-auto flex items-end gap-1 shrink-0">
          {device.isCompactHUD && (
            <TableChat messages={chatMessages} onSend={onSendChat} compact />
          )}

          {localSeat && (
            <div
              className={`flex items-center border border-amber-400/40 bg-[#091322]/90 backdrop-blur-md shadow-xl ${
                device.isPhoneLandscape
                  ? 'h-9 rounded-lg gap-1.5 px-2'
                  : device.isCompactHUD
                  ? 'rounded-xl gap-2 px-2.5 py-1'
                  : 'rounded-2xl gap-2 px-3.5 py-2.5'
              }`}
            >
              {localVisibleCards.length > 0 && (
                <div className="flex items-center gap-0.5">
                  {localVisibleCards.map((c) => {
                    const isRed = c.suit === 'hearts' || c.suit === 'diamonds';
                    return (
                      <div
                        key={c.id}
                        className={`flex flex-col items-center justify-center rounded bg-[#fffdf8] border border-amber-400/60 font-black shadow ${
                          device.isPhoneLandscape
                            ? 'w-6 h-7 text-[10px]'
                            : device.isCompactHUD
                            ? 'w-7 h-9 text-[11px]'
                            : 'w-10 h-14 text-sm py-0.5 rounded-lg'
                        } ${isRed ? 'text-red-600' : 'text-slate-900'}`}
                      >
                        <span className="leading-none">{c.rank}</span>
                        <span className="leading-none text-[9px]">{CARD_SUIT_SYMBOLS[c.suit]}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1">
                  {localRoleTag && (
                    <span className="rounded bg-amber-400/20 border border-amber-400/40 px-1 py-0 text-[9px] font-black text-amber-300">
                      {device.isPhoneLandscape
                        ? localRoleTag === 'DEALER / SB'
                          ? 'D/SB'
                          : localRoleTag.startsWith('DEALER')
                          ? 'D'
                          : localRoleTag.startsWith('SMALL')
                          ? 'SB'
                          : 'BB'
                        : localRoleTag}
                    </span>
                  )}
                  {localSeat.currentStreetBet > 0 && (
                    <span className="text-[10px] font-bold text-sky-300">
                      ${localSeat.currentStreetBet}
                    </span>
                  )}
                </div>
                <div
                  className={`font-extrabold truncate max-w-[110px] ${
                    localSeat.folded
                      ? 'text-slate-400 line-through'
                      : 'text-emerald-300'
                  } ${device.isPhoneLandscape ? 'text-[10px]' : 'text-xs sm:text-sm'}`}
                >
                  {localSeat.folded
                    ? 'Folded'
                    : localSeat.handEvaluation?.description ?? 'Siap'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Kanan Bawah: Panel Aksi 1 Baris Ramping + Slider & Preset Raise */}
        {isLocalTurn && avail && (
          <div className="pointer-events-auto flex flex-col items-end gap-1 max-w-[74vw] sm:max-w-xl">
            {/* Drawer Slider + Preset Raise ($2, $5, $10, Half Pot, All-In) */}
            {raiseDrawerOpen && avail.canRaise && (
              <div
                className={`w-full rounded-xl border border-amber-400/70 bg-[#0b1524]/95 text-slate-100 shadow-2xl backdrop-blur-md ${
                  device.isPhoneLandscape ? 'p-2 space-y-1.5' : 'rounded-2xl border-2 p-3 space-y-2'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    {state?.currentBet === 0 ? 'Bet' : 'Raise Ke'}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-amber-400/20 border border-amber-400/50 px-2 py-0.5 text-xs font-black text-amber-300">
                      ${raiseAmount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRaiseDrawerOpen(false)}
                      className="rounded p-0.5 text-slate-300 hover:bg-white/10"
                      aria-label="Tutup panel Raise"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Preset cepat: $2, $5, $10, Half Pot, All-In */}
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '$2', target: Math.max(avail.minRaiseTo, (state?.currentBet ?? 0) + 2) },
                    { label: '$5', target: Math.max(avail.minRaiseTo, (state?.currentBet ?? 0) + 5) },
                    { label: '$10', target: Math.max(avail.minRaiseTo, (state?.currentBet ?? 0) + 10) },
                    { label: '½ Pot', target: halfPotTarget },
                    { label: 'All-In', target: avail.maxRaiseTo },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPresetRaise(preset.target)}
                      className={`rounded-lg border font-extrabold transition ${
                        device.isPhoneLandscape ? 'h-6 px-2 text-[10px]' : 'min-h-[30px] px-2.5 py-0.5 text-xs'
                      } ${
                        raiseAmount === clampRaise(preset.target)
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-white/10 hover:bg-white/15 text-slate-100 border-white/15'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Slider + tombol +/- + konfirmasi sejajar rapi */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRaiseAmount((v) => clampRaise(v - 1))}
                    className={`flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 ${
                      device.isPhoneLandscape ? 'h-7 w-7' : 'h-8 w-8'
                    }`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={avail.minRaiseTo}
                    max={avail.maxRaiseTo}
                    step={1}
                    value={raiseAmount}
                    onChange={(e) => setRaiseAmount(Number(e.target.value))}
                    className="flex-1 accent-amber-400 h-1.5 cursor-pointer min-w-[70px]"
                  />
                  <button
                    type="button"
                    onClick={() => setRaiseAmount((v) => clampRaise(v + 1))}
                    className={`flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 ${
                      device.isPhoneLandscape ? 'h-7 w-7' : 'h-8 w-8'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={submitRaise}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 hover:brightness-105 font-black text-slate-950 shadow-lg transition shrink-0 whitespace-nowrap ${
                      device.isPhoneLandscape ? 'h-7 px-2.5 text-[11px]' : 'h-8 px-3 text-xs'
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    {raiseAmount >= avail.maxRaiseTo
                      ? `ALL-IN $${avail.allInAmount}`
                      : state?.currentBet === 0
                      ? `Bet $${raiseAmount}`
                      : `Raise $${raiseAmount}`}
                  </button>
                </div>
              </div>
            )}

            {/* Baris Tombol Utama 1 Baris Ramping (Fold / Check / Call / Raise / All-In) */}
            <div
              className={`flex items-center justify-end border border-amber-400/45 bg-[#091322]/95 shadow-2xl backdrop-blur-md ${
                device.isPhoneLandscape
                  ? 'flex-nowrap gap-1 rounded-xl p-1'
                  : 'flex-wrap gap-1.5 sm:gap-2 rounded-2xl p-1.5 sm:p-2'
              }`}
            >
              {/* FOLD */}
              <button
                type="button"
                disabled={!avail.canFold || isPaused}
                onClick={() => onAction({ type: 'fold' })}
                className={`inline-flex items-center justify-center gap-1 bg-zinc-700 hover:bg-zinc-600 active:scale-95 disabled:opacity-40 border border-zinc-400/50 font-extrabold text-white shadow transition whitespace-nowrap ${
                  device.isPhoneLandscape
                    ? 'h-8 rounded-lg px-2.5 text-[11px]'
                    : device.isCompactHUD
                    ? 'h-9 rounded-xl px-3 text-xs'
                    : 'min-h-[42px] rounded-xl px-4 py-2 text-sm'
                }`}
              >
                <X className="w-3.5 h-3.5" />
                <span>Fold</span>
              </button>

              {/* CHECK atau CALL */}
              {avail.canCheck ? (
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() => onAction({ type: 'check' })}
                  className={`inline-flex items-center justify-center gap-1 bg-teal-600 hover:bg-teal-500 active:scale-95 disabled:opacity-40 border border-teal-300/60 font-extrabold text-white shadow transition whitespace-nowrap ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2.5 text-[11px]'
                      : device.isCompactHUD
                      ? 'h-9 rounded-xl px-3 text-xs'
                      : 'min-h-[42px] rounded-xl px-5 py-2 text-sm'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Check</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!avail.canCall || isPaused}
                  onClick={() => onAction({ type: 'call' })}
                  className={`inline-flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-500 active:scale-95 disabled:opacity-40 border border-emerald-300/60 font-extrabold text-white shadow transition whitespace-nowrap ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2.5 text-[11px]'
                      : device.isCompactHUD
                      ? 'h-9 rounded-xl px-3 text-xs'
                      : 'min-h-[42px] rounded-xl px-5 py-2 text-sm'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Call ${avail.callAmount}</span>
                </button>
              )}

              {/* RAISE */}
              {avail.canRaise && (
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() => setRaiseDrawerOpen((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1 border font-extrabold shadow transition active:scale-95 whitespace-nowrap ${
                    raiseDrawerOpen
                      ? 'bg-amber-300 text-slate-950 border-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-200'
                  } ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2.5 text-[11px]'
                      : device.isCompactHUD
                      ? 'h-9 rounded-xl px-3 text-xs'
                      : 'min-h-[42px] rounded-xl px-5 py-2 text-sm'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{state?.currentBet === 0 ? 'Bet' : 'Raise'}</span>
                </button>
              )}

              {/* ALL-IN */}
              {avail.canAllIn && (
                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() => onAction({ type: 'all_in' })}
                  className={`inline-flex items-center justify-center gap-1 bg-gradient-to-r from-rose-600 to-red-600 hover:brightness-110 active:scale-95 disabled:opacity-40 border border-rose-300/60 font-black text-white shadow transition whitespace-nowrap ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2.5 text-[11px]'
                      : device.isCompactHUD
                      ? 'h-9 rounded-xl px-3 text-xs'
                      : 'min-h-[42px] rounded-xl px-4 py-2 text-sm'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>All-In ${avail.allInAmount}</span>
                </button>
              )}
            </div>

            {!device.isCompactHUD && (
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200/80 pr-1">
                <Sparkles className="w-3 h-3" />
                Tip: Seret chip 3D di meja ke tengah Pot untuk Call/Raise cepat
              </div>
            )}
          </div>
        )}

        {/* Chat Meja (Desktop di kanan bawah; pada compact HUD sudah terpasang di kiri bawah) */}
        {!device.isCompactHUD && (
          <div className="pointer-events-auto">
            <TableChat messages={chatMessages} onSend={onSendChat} />
          </div>
        )}
      </div>

      {/* Modal Panduan Cara Bermain Texas Hold'em Poker (Jeda Timer Otomatis) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={POKER_GAME_ID}
        gameTitle="3D Texas Hold'em Poker"
        subtitle="No-Limit Hold'em · Blinds $1/$2 · Wallet $40 · 4-Tier CPU AI"
        sections={howToPlaySections}
        isTimerPaused={isPaused}
        pauseNotice="Timer giliran 20 detik otomatis dijeda selama jendela panduan Texas Hold'em Poker terbuka."
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
