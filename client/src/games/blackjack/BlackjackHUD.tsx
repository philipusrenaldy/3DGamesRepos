import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  Coins,
  Cpu,
  Eye,
  Hand,
  HelpCircle,
  Home,
  Layers,
  MoreVertical,
  PauseCircle,
  Plus,
  RotateCcw,
  Split,
  Trash2,
  User,
} from 'lucide-react';
import {
  BLACKJACK_CHIP_DENOMINATIONS,
  BLACKJACK_GAME_ID,
  BLACKJACK_MAX_BET,
  BLACKJACK_MIN_BET,
  BlackjackClientState,
  BlackjackHandOutcome,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
} from '@3dgames/shared';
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

const BLACKJACK_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Target Nilai 21 & Aturan Dealer',
    accent: 'emerald',
    items: [
      'Kalahkan tangan Dealer dengan total nilai kartu sedekat mungkin ke 21 tanpa melebihi 21 (Bust).',
      'Kartu 2–10 sesuai angka, J/Q/K = 10, dan As (Ace) fleksibel bernilai 1 atau 11 (Soft Hand).',
      'Natural Blackjack (As + 10/J/Q/K pada 2 kartu awal) membayar 3:2! Dealer wajib Hit hingga 17 dan Stand di Soft 17.',
      'Shoe menggunakan 6 deck (312 kartu) dan dikocok ulang otomatis saat Cut Card tercapai.',
    ],
  },
  {
    title: 'Arti Aksi: Hit, Stand, Double, Split',
    accent: 'amber',
    items: [
      'HIT: Tarik 1 kartu tambahan untuk mendekati 21 (hati-hati Bust bila > 21).',
      'STAND: Hentikan giliran dengan total kartu saat ini dan serahkan ke pemain berikutnya / Dealer.',
      'DOUBLE DOWN: Gandakan taruhan pada 2 kartu awal, tarik tepat 1 kartu terakhir, lalu otomatis Stand.',
      'SPLIT: Pisahkan 2 kartu kembar (mis. 8-8 atau A-A) menjadi 2 tangan terpisah dengan taruhan setara.',
    ],
  },
  {
    title: 'Cara Seret Chip 3D (Desktop)',
    accent: 'sky',
    items: [
      'Pada fase taruhan, seret (drag-and-drop) chip 3D dari rak di depan Anda ke Lingkaran Taruhan (Betting Circle) yang bercahaya di meja.',
      'Atau cukup klik 1x pada chip 3D maupun tombol cepat nominal (+$5 s/d +$100) di HUD bawah — tanpa perlu double click.',
      'Klik "Deal / Kunci Taruhan" untuk langsung membagikan kartu setelah taruhan siap.',
    ],
  },
  {
    title: 'Kamera FPV / TPV (Klik Kanan Putar) & CPU AI',
    accent: 'purple',
    items: [
      'Klik Kanan + Geser = Putar Kamera, Scroll Wheel = Zoom, sedangkan Klik Kiri 100% untuk klik/seret chip 3D.',
      'Tekan tombol V atau tombol FPV/TPV di pojok kanan atas untuk berpindah antara FPV (avatar lokal tersembunyi) dan TPV.',
      '4 Tier CPU: Easy (acak), Medium (aturan 16/17), Hard (Basic Strategy Chart penuh), hingga Unbeatable (Basic Strategy + Hi-Lo Card Counting).',
    ],
  },
];

const BLACKJACK_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Target Nilai 21 & Aturan Dealer',
    accent: 'emerald',
    items: [
      'Kalahkan Dealer dengan total kartu sedekat mungkin ke 21 tanpa Bust (> 21).',
      'Natural Blackjack (As + 10/J/Q/K) membayar 3:2! Dealer wajib Hit hingga 17 dan Stand di Soft 17.',
      'Shoe berisi 6 deck (312 kartu) dan dikocok ulang otomatis di Cut Card.',
    ],
  },
  {
    title: 'Tombol Aksi Kanan Bawah',
    accent: 'amber',
    items: [
      'HIT: Tarik 1 kartu tambahan. STAND: Hentikan giliran dengan total saat ini.',
      'DOUBLE: Gandakan taruhan di 2 kartu awal & tarik tepat 1 kartu terakhir.',
      'SPLIT: Pisahkan 2 kartu kembar menjadi 2 tangan terpisah.',
    ],
  },
  {
    title: 'Kontrol Sentuh Chip & Taruhan',
    accent: 'sky',
    items: [
      'Tap chip 3D di meja atau tombol nominal (+$5 s/d +$100) untuk menambah taruhan, ATAU seret chip 3D dengan 1 jari ke Lingkaran Taruhan.',
      'Tekan tombol "DEAL" untuk mengunci taruhan dan mulai membagikan kartu.',
    ],
  },
  {
    title: 'Kamera FPV / TPV & Geser 2 Jari',
    accent: 'purple',
    items: [
      'Sentuhan 1 jari 100% bebas untuk tap/seret chip tanpa bentrok kamera.',
      'Gunakan Geser 2 Jari untuk memutar kamera meja & Pinch 2 Jari untuk Zoom. Tap FPV/TPV di kanan atas untuk ganti sudut pandang.',
    ],
  },
];

const CHIP_BTN_STYLES: Record<number, string> = {
  5: 'bg-amber-600 hover:bg-amber-500 border-amber-200 text-white',
  10: 'bg-blue-700 hover:bg-blue-600 border-blue-300 text-white',
  20: 'bg-red-700 hover:bg-red-600 border-amber-200 text-white',
  50: 'bg-emerald-700 hover:bg-emerald-600 border-amber-200 text-white',
  100: 'bg-zinc-900 hover:bg-zinc-800 border-amber-400 text-amber-300',
};

const OUTCOME_SUMMARY_TEXT: Record<BlackjackHandOutcome, { label: string; color: string }> = {
  pending: { label: 'Menunggu', color: 'text-slate-300' },
  blackjack: { label: 'BLACKJACK 3:2!', color: 'text-amber-300' },
  win: { label: 'MENANG', color: 'text-emerald-300' },
  push: { label: 'SERI (PUSH)', color: 'text-sky-300' },
  lose: { label: 'KALAH', color: 'text-rose-300' },
  bust: { label: 'BUST', color: 'text-rose-400' },
};

export const BlackjackHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as BlackjackClientState | null;
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const isBankruptLocked = Boolean(bankruptCutscene);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const autoShownForTableRef = useRef<string | null>(null);

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? BLACKJACK_HOW_TO_PLAY_MOBILE : BLACKJACK_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  // Buka otomatis HowToPlayModal saat pertama kali duduk di meja Blackjack
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(BLACKJACK_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Jeda timer taruhan/giliran di server selama panduan Cara Bermain terbuka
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

  // Hitung mundur timer taruhan / giliran halus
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
  const subPhase = state?.subPhase ?? 'waiting';
  const isPaused = Boolean(state?.isPaused);
  const canFillBots =
    viewerSeat !== null && !isSpectator && !table.isSoloTable && table.seatedCount < table.maxSeats;

  const isLocalBetting = Boolean(
    subPhase === 'betting' && localSeat && localSeat.participating && !localSeat.betConfirmed
  );
  const isLocalTurn = Boolean(
    subPhase === 'player_turn' && viewerSeat !== null && state?.activeTurnSeat === viewerSeat
  );
  const isRoundEnd = subPhase === 'round_end';

  const localTotalBet =
    subPhase === 'betting'
      ? localSeat?.pendingBet ?? 0
      : localSeat?.hands.reduce((acc, h) => acc + h.bet, 0) ?? 0;

  const localRoundNet =
    isRoundEnd && localSeat
      ? localSeat.hands.reduce((acc, h) => acc + h.netProfit, 0)
      : 0;

  const shoePct = state ? Math.round((state.shoeRemaining / state.shoeTotal) * 100) : 100;

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        compactMenuOpen || showHowToPlay ? 'z-50' : 'z-20'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-3 sm:p-4 2xl:p-6'
      }`}
    >
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* === TOP BAR === */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 2xl:gap-4">
          {/* Top-Left: Tombol Keluar ke Lounge + Info Meja & Shoe */}
          <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 max-w-md">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <ExitToLoungeButton
                tableName={table.name}
                isGameInProgress={Boolean(
                  viewerSeat !== null &&
                    (subPhase === 'betting' ||
                      subPhase === 'player_turn' ||
                      subPhase === 'dealer_turn')
                )}
                onLeaveTable={onLeaveTable}
              />
              {device.isCompactHUD && state && (
                <div
                  className={`flex items-center gap-1.5 bg-[#081611]/95 backdrop-blur-md border border-rose-400/35 shadow-md ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <span className="font-bold text-rose-200">R#{state.roundNumber}</span>
                  <span className="text-slate-300 font-mono text-[10px]">
                    Shoe:{state.shoeRemaining}
                  </span>
                  {countdownSec !== null &&
                    (subPhase === 'betting' || subPhase === 'player_turn') && (
                      <span
                        className={`rounded px-1 py-0.5 font-mono text-[10px] font-bold leading-none ${
                          countdownSec <= 5
                            ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                            : 'bg-white/10 text-amber-200'
                        }`}
                      >
                        {isPaused ? '⏸' : `${countdownSec}d`}
                      </span>
                    )}
                </div>
              )}
            </div>

            {!device.isCompactHUD && (
              <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-rose-400/35 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[15px] 2xl:text-base font-extrabold text-white">
                    {table.name}
                  </span>
                  <span className="rounded-full bg-rose-500/20 border border-rose-400/45 px-2.5 py-0.5 text-xs font-bold text-rose-200">
                    {state ? `Ronde #${state.roundNumber}` : 'Menunggu'}
                  </span>
                  {table.mode === 'vs_cpu' && table.cpuDifficulty && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/45 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                      <Cpu className="w-3.5 h-3.5" />
                      {table.botCount} CPU · {CPU_DIFFICULTY_META[table.cpuDifficulty].shortLabel}
                    </span>
                  )}
                  {isSpectator && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                      <Eye className="w-3.5 h-3.5" />
                      Penonton
                    </span>
                  )}
                  {isPaused && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                      <PauseCircle className="w-3.5 h-3.5" />
                      DIJEDA
                    </span>
                  )}
                </div>

                {/* Shoe 6-Deck Indicator + Timer */}
                {state && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[13px] text-slate-200">
                    <div className="inline-flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-amber-400" />
                      <span>
                        Shoe: <strong className="text-white">{state.shoeRemaining}</strong>/
                        {state.shoeTotal}
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            state.shoeRemaining <= state.cutCardRemaining + 20
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                          }`}
                          style={{ width: `${shoePct}%` }}
                        />
                      </div>
                    </div>

                    {countdownSec !== null &&
                      (subPhase === 'betting' || subPhase === 'player_turn') && (
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                            countdownSec <= 5
                              ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                              : 'bg-white/10 text-amber-200'
                          }`}
                        >
                          ⏱ {countdownSec}d
                        </span>
                      )}
                  </div>
                )}

                {state?.lastEventText && (
                  <p className="mt-1 text-[13px] text-emerald-200/95 truncate">
                    {state.lastEventText}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Top-Right: Compact Drawer di Mobile vs Tombol Lengkap di Desktop */}
          {device.isCompactHUD ? (
            <div className="pointer-events-auto relative flex items-center gap-1">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className={`inline-flex items-center gap-1 bg-[#081611]/95 active:scale-95 backdrop-blur-md border border-amber-400/45 font-bold text-amber-200 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Camera className={device.isPhoneLandscape ? 'w-3.5 h-3.5 text-amber-400' : 'w-4 h-4 text-amber-400'} />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-emerald-500 font-extrabold text-[#041d14] shadow-md transition active:scale-95 ${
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
                  className={`inline-flex items-center justify-center bg-[#081611]/95 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Blackjack"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-amber-400/40 bg-[#081611]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
                    <button
                      onClick={() => {
                        setCompactMenuOpen(false);
                        setShowHowToPlay(true);
                      }}
                      className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 text-left text-emerald-200"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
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
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#081611]/95 hover:bg-[#112e24] backdrop-blur-md border border-amber-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>
                    {cameraMode === 'fpv'
                      ? 'FPV'
                      : device.isTouchDevice
                      ? 'TPV · 2 Jari Putar'
                      : 'TPV · Klik Kanan Putar'}
                  </span>
                  {!device.isTouchDevice && (
                    <kbd className="hidden sm:inline-block rounded bg-black/40 border border-white/15 px-1.5 text-xs text-slate-200">
                      V
                    </kbd>
                  )}
                </button>
              )}

              {canFillBots && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#081611]/95 backdrop-blur-md border border-emerald-400/40 p-1 shadow-lg">
                  <select
                    value={preferredCpuDifficulty}
                    onChange={(e) => onChangeCpuDifficulty(e.target.value as CpuDifficulty)}
                    className="rounded-lg bg-black/45 px-2.5 py-1 text-xs font-bold text-emerald-200 focus:outline-none"
                    aria-label="Level CPU Blackjack"
                  >
                    {CPU_DIFFICULTIES.map((d) => (
                      <option key={d} value={d} className="bg-[#081c15]">
                        {CPU_DIFFICULTY_META[d].shortLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 px-3 py-1.5 text-xs font-extrabold text-emerald-100 transition"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Isi CPU
                  </button>
                </div>
              )}

              <button
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#081611]/95 hover:bg-[#112e24] backdrop-blur-md border border-emerald-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-emerald-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4" />
                <span className="hidden sm:inline">Cara Bermain</span>
              </button>

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#081611]/95 hover:bg-[#112e24] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                <span className="hidden sm:inline">Beranda</span>
              </button>
            </div>
          )}
        </div>

        {/* === BOTTOM AREA === */}
        {device.isCompactHUD ? (
          /* Layout Mobile Landscape: 1 Baris Ramping Bawah (Kiri: Chat + Saldo · Kanan: Taruhan / Hit-Stand-Double-Split) */
          <div className="flex items-end justify-between gap-1.5">
            {/* Bottom-Left: Chat kompak + Saldo & Taruhan */}
            <div className="pointer-events-auto flex items-end gap-1 shrink-0">
              <TableChat messages={chatMessages} onSend={onSendChat} compact />
              {localSeat && (
                <div
                  className={`bg-[#081611]/95 backdrop-blur-md border border-amber-400/40 shadow-xl flex items-center ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2 text-[11px]'
                      : 'h-9 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono">
                    <span className="inline-flex items-center gap-1 text-amber-300 font-black">
                      <Coins className="w-3 h-3" />
                      ${localSeat.chips.toLocaleString('id-ID')}
                    </span>
                    <span className="text-emerald-300 font-bold border-l border-white/15 pl-1.5">
                      ${localTotalBet.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom-Right: Taruhan / Hit-Stand-Double-Split / Akhir Ronde — 1 BARIS RAMPING di HP Landscape */}
            <div className="pointer-events-auto flex items-end justify-end gap-1 max-w-[74vw]">
              {!isBankruptLocked && isLocalBetting && localSeat && (
                <div
                  className={`rounded-xl bg-[#081611]/95 backdrop-blur-md border border-emerald-400/50 shadow-2xl flex items-center ${
                    device.isPhoneLandscape
                      ? 'flex-nowrap overflow-x-auto p-1 gap-1'
                      : 'flex-col items-end p-2 gap-1.5'
                  }`}
                >
                  <div className="flex items-center gap-1 shrink-0">
                    {BLACKJACK_CHIP_DENOMINATIONS.map((denom) => {
                      const disabled =
                        isPaused ||
                        localSeat.chips < denom ||
                        localSeat.pendingBet + denom > BLACKJACK_MAX_BET;
                      return (
                        <button
                          key={denom}
                          disabled={disabled}
                          onClick={() => onAction({ type: 'place_bet', amount: denom })}
                          className={`rounded-full border font-black shadow transition active:scale-95 disabled:opacity-35 ${
                            device.isPhoneLandscape
                              ? 'h-8 min-w-[32px] px-1 text-[9.5px]'
                              : 'h-9 w-9 text-[11px] border-2'
                          } ${CHIP_BTN_STYLES[denom]}`}
                        >
                          +${denom}
                        </button>
                      );
                    })}
                    {localSeat.chips > 0 && (
                      <button
                        disabled={isPaused || localSeat.pendingBet >= BLACKJACK_MAX_BET}
                        onClick={() =>
                          onAction({
                            type: 'place_bet',
                            amount: Math.min(localSeat.chips, BLACKJACK_MAX_BET - localSeat.pendingBet),
                          })
                        }
                        className={`rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 border border-amber-200 font-black text-white shadow transition active:scale-95 disabled:opacity-35 ${
                          device.isPhoneLandscape ? 'h-8 px-2 text-[10px]' : 'h-9 px-2.5 text-[10px]'
                        }`}
                      >
                        ALL-IN
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      disabled={isPaused || localSeat.pendingBet === 0}
                      onClick={() => onAction({ type: 'clear_bet' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 disabled:opacity-40 border border-white/15 font-bold text-slate-200 ${
                        device.isPhoneLandscape ? 'h-8 w-8' : 'h-9 px-2.5 text-xs'
                      }`}
                      title="Hapus taruhan"
                      aria-label="Hapus taruhan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {!device.isPhoneLandscape && <span>Hapus</span>}
                    </button>
                    <button
                      disabled={
                        isPaused || localSeat.chips + localSeat.pendingBet <= 0
                      }
                      onClick={() => onAction({ type: 'rebet' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500/20 disabled:opacity-40 border border-amber-400/45 font-bold text-amber-200 ${
                        device.isPhoneLandscape ? 'h-8 w-8' : 'h-9 px-2.5 text-xs'
                      }`}
                      title="Ulangi taruhan sebelumnya"
                      aria-label="Ulang taruhan"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {!device.isPhoneLandscape && <span>Ulang</span>}
                    </button>
                    <button
                      disabled={
                        isPaused ||
                        (localSeat.pendingBet < BLACKJACK_MIN_BET &&
                          !(localSeat.pendingBet > 0 && localSeat.chips === 0))
                      }
                      onClick={() => onAction({ type: 'confirm_bet' })}
                      className={`inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 disabled:opacity-40 font-black text-[#041d14] shadow-lg active:scale-95 whitespace-nowrap ${
                        device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3.5 text-xs'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      DEAL (${localSeat.pendingBet})
                    </button>
                  </div>
                </div>
              )}

              {!isBankruptLocked && subPhase === 'betting' && localSeat?.betConfirmed && (
                <div className="rounded-lg bg-[#081611]/95 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 shadow-xl">
                  Bet ${localSeat.pendingBet} dikunci...
                </div>
              )}

              {/* HIT / STAND / DOUBLE / SPLIT dalam 1 BARIS RAMPING (h-8/h-9) di HP Landscape */}
              {!isBankruptLocked && isLocalTurn && state && (
                <div className="rounded-xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/60 p-1 shadow-2xl">
                  <div className="flex flex-nowrap items-center gap-1">
                    <button
                      disabled={isPaused || !state.availableActions.canHit}
                      onClick={() => onAction({ type: 'hit' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-green-500 active:scale-95 disabled:opacity-35 font-black text-[#041d14] shadow ${
                        device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      HIT
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canStand}
                      onClick={() => onAction({ type: 'stand' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-rose-500 to-red-600 active:scale-95 disabled:opacity-35 font-black text-white shadow ${
                        device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                      }`}
                    >
                      <Hand className="w-3.5 h-3.5" />
                      STAND
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canDouble}
                      onClick={() => onAction({ type: 'double' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 active:scale-95 disabled:opacity-35 font-black text-[#1d1302] shadow ${
                        device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                      }`}
                    >
                      <span>2×</span>
                      DOUBLE
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canSplit}
                      onClick={() => onAction({ type: 'split' })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-sky-400 to-indigo-400 active:scale-95 disabled:opacity-35 font-black text-slate-950 shadow ${
                        device.isPhoneLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                      }`}
                    >
                      <Split className="w-3.5 h-3.5" />
                      SPLIT
                    </button>
                  </div>
                </div>
              )}

              {!isBankruptLocked &&
                subPhase === 'player_turn' &&
                !isLocalTurn &&
                state &&
                state.activeTurnSeat !== null && (
                  <div className="rounded-lg bg-[#081611]/90 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-200 shadow-xl">
                    Giliran{' '}
                    <strong className="text-amber-300">
                      {state.seats[state.activeTurnSeat]?.nickname ||
                        `Kursi ${state.activeTurnSeat + 1}`}
                    </strong>
                  </div>
                )}

              {!isBankruptLocked && subPhase === 'dealer_turn' && (
                <div className="rounded-lg bg-[#081611]/95 border border-amber-400/45 px-2.5 py-1 text-[11px] font-bold text-amber-200 shadow-xl">
                  Giliran Dealer...
                </div>
              )}

              {!isBankruptLocked && isRoundEnd && state && (
                <div className="rounded-xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/55 px-2.5 py-1 shadow-2xl flex items-center gap-2">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-bold text-slate-300">
                      Dealer{' '}
                      <span className="text-amber-300">
                        {state.dealer.isBust
                          ? `Bust (${state.dealer.visibleTotal})`
                          : state.dealer.visibleTotal}
                      </span>
                    </span>
                    {localSeat && localSeat.hands.length > 0 && (
                      <span
                        className={`font-black ${
                          localRoundNet > 0
                            ? 'text-emerald-300'
                            : localRoundNet < 0
                            ? 'text-rose-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {localRoundNet > 0
                          ? `+$${localRoundNet}`
                          : localRoundNet < 0
                          ? `-$${Math.abs(localRoundNet)}`
                          : 'Push'}
                      </span>
                    )}
                  </div>
                  {viewerSeat !== null && (localSeat?.chips ?? 0) > 0 && (
                    <button
                      onClick={onStartNextRound}
                      className="h-8 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 active:scale-95 px-3 text-[11px] font-black text-[#041d14] shadow-lg"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Lanjut
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Desktop / Tablet Standard Layout */
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            {/* Bottom-Left: Anti-Overlap Local Player Chip Balance & Hand Summary */}
            {localSeat ? (
              <div className="pointer-events-auto w-full lg:w-72 2xl:w-80 rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/40 p-3.5 shadow-2xl">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs 2xl:text-sm font-extrabold text-white truncate">
                        {localSeat.nickname}
                      </div>
                      <div className="text-[10px] text-emerald-300/85">
                        Kursi {localSeat.seatIndex + 1} · Menang {localSeat.roundsWon}/
                        {localSeat.roundsPlayed}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold ${
                      localSeat.netSessionProfit > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : localSeat.netSessionProfit < 0
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {localSeat.netSessionProfit > 0
                      ? `+$${localSeat.netSessionProfit}`
                      : localSeat.netSessionProfit < 0
                      ? `-$${Math.abs(localSeat.netSessionProfit)}`
                      : '$0'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-black/40 border border-amber-400/25 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-amber-300/80 font-bold">
                      <Coins className="w-3 h-3" />
                      Saldo Chip
                    </div>
                    <div className="text-base 2xl:text-lg font-black text-amber-300 font-mono">
                      ${localSeat.chips.toLocaleString('id-ID')}
                    </div>
                  </div>

                  <div className="rounded-xl bg-black/40 border border-emerald-400/25 px-2.5 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-300/80 font-bold">
                      Taruhan Aktif
                    </div>
                    <div className="text-base 2xl:text-lg font-black text-emerald-300 font-mono">
                      ${localTotalBet.toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>

                {/* Ringkasan nilai tangan lokal */}
                {localSeat.hands.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {localSeat.hands.map((hand, idx) => {
                      const out = OUTCOME_SUMMARY_TEXT[hand.outcome];
                      const isFocused = isLocalTurn && state?.activeHandIndex === idx;
                      return (
                        <div
                          key={idx}
                          className={`flex-1 min-w-[110px] rounded-lg border px-2 py-1 text-[11px] ${
                            isFocused
                              ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                              : 'bg-black/35 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>
                              {localSeat.hands.length > 1 ? `Tangan ${idx + 1}` : 'Tangan Anda'}
                            </span>
                            <span className="font-mono">
                              {hand.isBlackjack
                                ? 'BJ 21'
                                : `${hand.isSoft ? 'Soft ' : ''}${hand.total}`}
                            </span>
                          </div>
                          {hand.outcome !== 'pending' && (
                            <div className={`text-[10px] font-extrabold ${out.color}`}>
                              {out.label}
                              {hand.netProfit !== 0
                                ? ` (${
                                    hand.netProfit > 0
                                      ? `+$${hand.netProfit}`
                                      : `-$${Math.abs(hand.netProfit)}`
                                  })`
                                : ''}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden lg:block w-64" />
            )}

            {/* Bottom-Center: Betting Controls / Hit-Stand-Double-Split / Next Round */}
            <div className="pointer-events-auto flex flex-col items-center gap-2">
              {/* FASE TARUHAN */}
              {!isBankruptLocked && isLocalBetting && localSeat && (
                <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-emerald-400/45 px-4 py-3 shadow-2xl max-w-xl w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-extrabold text-emerald-300">
                      Fase Taruhan · Seret Chip 3D ke Lingkaran atau Klik Nominal:
                    </span>
                    <span className="text-[11px] text-amber-200 font-mono">
                      Min ${BLACKJACK_MIN_BET} · Max ${BLACKJACK_MAX_BET}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
                    {BLACKJACK_CHIP_DENOMINATIONS.map((denom) => {
                      const disabled =
                        isPaused ||
                        localSeat.chips < denom ||
                        localSeat.pendingBet + denom > BLACKJACK_MAX_BET;
                      return (
                        <button
                          key={denom}
                          disabled={disabled}
                          onClick={() => onAction({ type: 'place_bet', amount: denom })}
                          className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full border-2 font-black text-xs shadow-lg transition transform active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed ${CHIP_BTN_STYLES[denom]}`}
                        >
                          +${denom}
                        </button>
                      );
                    })}
                    {localSeat.chips > 0 && (
                      <button
                        disabled={isPaused || localSeat.pendingBet >= BLACKJACK_MAX_BET}
                        onClick={() =>
                          onAction({
                            type: 'place_bet',
                            amount: Math.min(localSeat.chips, BLACKJACK_MAX_BET - localSeat.pendingBet),
                          })
                        }
                        className="h-11 sm:h-12 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 border-2 border-amber-200 px-3.5 font-black text-xs text-white shadow-lg transition transform active:scale-95 disabled:opacity-35"
                        title="Pasang seluruh sisa chip Anda"
                      >
                        ALL-IN (${Math.min(localSeat.chips, BLACKJACK_MAX_BET - localSeat.pendingBet)})
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      disabled={isPaused || localSeat.pendingBet === 0}
                      onClick={() => onAction({ type: 'clear_bet' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/15 px-3 py-2 text-xs font-bold text-slate-200 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>

                    <button
                      disabled={isPaused || localSeat.chips + localSeat.pendingBet <= 0}
                      onClick={() => onAction({ type: 'rebet' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 border border-amber-400/45 px-3 py-2 text-xs font-bold text-amber-200 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Ulangi (${Math.min(localSeat.lastBet, BLACKJACK_MAX_BET)})
                    </button>

                    <button
                      disabled={
                        isPaused ||
                        (localSeat.pendingBet < BLACKJACK_MIN_BET &&
                          !(localSeat.pendingBet > 0 && localSeat.chips === 0))
                      }
                      onClick={() => onAction({ type: 'confirm_bet' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-40 px-5 py-2 text-xs sm:text-sm font-black text-[#041d14] shadow-lg transition"
                    >
                      <Check className="w-4 h-4" />
                      DEAL (${localSeat.pendingBet})
                    </button>
                  </div>
                </div>
              )}

              {/* MENUNGGU PEMAIN LAIN MENGUNCI TARUHAN */}
              {!isBankruptLocked && subPhase === 'betting' && localSeat?.betConfirmed && (
                <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-emerald-400/40 px-5 py-2.5 text-xs font-bold text-emerald-200 shadow-xl">
                  Taruhan ${localSeat.pendingBet} dikunci — menunggu kursi lain...
                </div>
              )}

              {/* FASE GILIRAN PEMAIN LOKAL: HIT / STAND / DOUBLE DOWN / SPLIT */}
              {!isBankruptLocked && isLocalTurn && state && (
                <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/55 px-4 py-3 shadow-2xl">
                  <div className="text-center text-[11px] font-bold text-amber-300 mb-2">
                    Giliran Anda
                    {localSeat && localSeat.hands.length > 1
                      ? ` · Tangan ${state.activeHandIndex + 1}/${localSeat.hands.length}`
                      : ''}{' '}
                    — Pilih Aksi:
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      disabled={isPaused || !state.availableActions.canHit}
                      onClick={() => onAction({ type: 'hit' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 disabled:opacity-35 px-5 py-2.5 text-xs sm:text-sm font-black text-[#041d14] shadow-lg transition"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" />
                      HIT
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canStand}
                      onClick={() => onAction({ type: 'stand' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 disabled:opacity-35 px-5 py-2.5 text-xs sm:text-sm font-black text-white shadow-lg transition"
                    >
                      <Hand className="w-4 h-4" />
                      STAND
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canDouble}
                      onClick={() => onAction({ type: 'double' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 disabled:opacity-35 disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-black text-[#1d1302] shadow-lg transition"
                      title="Gandakan taruhan & ambil 1 kartu terakhir"
                    >
                      <span>2×</span>
                      DOUBLE
                    </button>

                    <button
                      disabled={isPaused || !state.availableActions.canSplit}
                      onClick={() => onAction({ type: 'split' })}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 hover:from-sky-300 hover:to-indigo-300 disabled:opacity-35 disabled:cursor-not-allowed px-4 py-2.5 text-xs sm:text-sm font-black text-slate-950 shadow-lg transition"
                      title="Pisahkan 2 kartu kembar menjadi 2 tangan"
                    >
                      <Split className="w-4 h-4" />
                      SPLIT
                    </button>
                  </div>
                </div>
              )}

              {/* GILIRAN DEALER / PEMAIN LAIN */}
              {!isBankruptLocked &&
                subPhase === 'player_turn' &&
                !isLocalTurn &&
                state &&
                state.activeTurnSeat !== null && (
                  <div className="rounded-2xl bg-[#081611]/90 backdrop-blur-md border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 shadow-xl">
                    Giliran{' '}
                    <strong className="text-amber-300">
                      {state.seats[state.activeTurnSeat]?.nickname ||
                        `Kursi ${state.activeTurnSeat + 1}`}
                    </strong>
                    ...
                  </div>
                )}

              {!isBankruptLocked && subPhase === 'dealer_turn' && (
                <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/45 px-5 py-2 text-xs font-bold text-amber-200 shadow-xl">
                  Giliran Dealer membuka kartu &amp; menarik hingga 17...
                </div>
              )}

              {/* AKHIR RONDE */}
              {!isBankruptLocked && isRoundEnd && state && (
                <div className="rounded-2xl bg-[#081611]/95 backdrop-blur-md border border-amber-400/50 px-5 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-4">
                  <div className="text-center sm:text-left">
                    <div className="text-xs font-bold text-slate-300">
                      Ronde #{state.roundNumber} Selesai ·{' '}
                      <span className="text-amber-300">
                        Dealer{' '}
                        {state.dealer.isBust
                          ? `Bust (${state.dealer.visibleTotal})`
                          : state.dealer.visibleTotal}
                      </span>
                    </div>
                    {localSeat && localSeat.hands.length > 0 && (
                      <div
                        className={`text-sm font-black ${
                          localRoundNet > 0
                            ? 'text-emerald-300'
                            : localRoundNet < 0
                            ? 'text-rose-300'
                            : 'text-sky-300'
                        }`}
                      >
                        {localRoundNet > 0
                          ? `Anda Menang +$${localRoundNet}!`
                          : localRoundNet < 0
                          ? `Ronde ini -$${Math.abs(localRoundNet)}`
                          : 'Seri (Taruhan Kembali)'}
                      </div>
                    )}
                  </div>

                  {viewerSeat !== null && (localSeat?.chips ?? 0) > 0 && (
                    <button
                      onClick={onStartNextRound}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 px-5 py-2.5 text-xs sm:text-sm font-black text-[#041d14] shadow-lg transition"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Ronde Berikutnya
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom-Right: TableChat */}
            <div className="pointer-events-auto flex justify-end">
              <TableChat messages={chatMessages} onSend={onSendChat} />
            </div>
          </div>
        )}
      </div>

      {/* Modal Cara Bermain (otomatis adaptif Mobile Sentuh vs Desktop) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={BLACKJACK_GAME_ID}
        gameTitle="3D Blackjack (6-Deck Casino)"
        subtitle={
          device.isTouchDevice
            ? 'Target 21 · Tap / Seret Chip 1 Jari · Hit/Stand/Double/Split Kanan Bawah'
            : 'Target 21 · Blackjack 3:2 · Drag & Drop Chip 3D · 4-Tier CPU AI'
        }
        sections={howToPlaySections}
        isTimerPaused={viewerSeat !== null && showHowToPlay}
        pauseNotice="Timer taruhan dan giliran Blackjack dijeda otomatis selama panduan ini terbuka agar taruhan/giliran Anda tidak terlewat. Timer berlanjut begitu panduan ditutup."
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
