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
  ListOrdered,
  MoreVertical,
  PauseCircle,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import {
  CHESS_COLOR_LABELS_ID,
  CHESS_GAME_ID,
  CHESS_PIECE_NAMES_ID,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
} from '@3dgames/shared';
import type {
  ChessClientState,
  ChessColor,
  ChessPieceType,
  ChessPromotionPiece,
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
import { useChessUIStore } from './useChessUIStore';

const PIECE_UNICODE: Record<ChessColor, Record<ChessPieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const PROMOTION_CHOICES: Array<{
  type: ChessPromotionPiece;
  label: string;
  keyHint: string;
}> = [
  { type: 'q', label: 'Menteri', keyHint: '1' },
  { type: 'r', label: 'Benteng', keyHint: '2' },
  { type: 'b', label: 'Gajah', keyHint: '3' },
  { type: 'n', label: 'Kuda', keyHint: '4' },
];

const CHESS_HOW_TO_PLAY_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Cara Gerak & Aturan FIDE Penuh',
    accent: 'emerald',
    items: [
      'Pion maju 1 kotak (atau 2 kotak pada langkah awal), makan diagonal, mendukung En Passant, dan Promosi (pilih Menteri/Benteng/Gajah/Kuda) di baris ujung.',
      'Rokade (Castling): geser Raja 2 kotak ke arah Benteng jika keduanya belum bergerak, jalur kosong, dan Raja tidak sedang/melintasi Skak.',
      'Kuda melompat pola L; Gajah diagonal; Benteng lurus; Menteri segala arah; Raja 1 kotak ke segala arah.',
    ],
  },
  {
    title: 'Tujuan Checkmate & Kondisi Seri',
    accent: 'amber',
    items: [
      'Menang dengan Skakmat (Checkmate) — Raja lawan terancam dan tidak memiliki langkah penyelamatan legal — atau saat timer lawan (10:00) habis.',
      'Seri (Draw) terjadi otomatis pada Pat (Stalemate), Material Tidak Cukup, Aturan 50 Langkah, atau Pengulangan Posisi 3 Kali (Threefold Repetition).',
    ],
  },
  {
    title: 'Kontrol Drag & Drop 3D + 1x Klik (Desktop)',
    accent: 'sky',
    items: [
      'Drag & Drop 3D: klik-tahan bidak Anda, seret ke kotak legal yang bercahaya (hijau = gerak, merah = makan, biru = rokade), lalu lepas.',
      'Jika dilepas di kotak ilegal, bidak otomatis kembali ke kotak asal. Kamera Orbit otomatis terkunci saat Anda menyeret bidak.',
      'Alternatif 1x Klik: klik 1x bidak Anda, lalu klik 1x kotak tujuan legal (tanpa perlu double click).',
    ],
  },
  {
    title: 'Kamera FPV / TPV (Klik Kanan Putar) & CPU AI',
    accent: 'purple',
    items: [
      'Klik Kanan + Geser = Putar Kamera, Scroll Wheel = Zoom In / Out, sedangkan Klik Kiri 100% untuk pilih/seret bidak 3D.',
      'Kamera otomatis menghadap sesuai warna Anda (Putih/Hitam). Tekan tombol V atau tombol FPV/TPV di kanan atas untuk berpindah sudut pandang.',
      'Tantang 4 tier CPU: Easy, Medium, Hard, hingga Unbeatable (Iterative Deepening + Transposition Table + Quiescence + Opening Book).',
    ],
  },
];

const CHESS_HOW_TO_PLAY_MOBILE: HowToPlaySection[] = [
  {
    title: 'Cara Gerak & Aturan FIDE Penuh',
    accent: 'emerald',
    items: [
      'Pion maju 1/2 kotak, makan diagonal, En Passant, dan Promosi (Menteri/Benteng/Gajah/Kuda) di baris ujung.',
      'Rokade (Castling): pindahkan Raja 2 kotak ke arah Benteng jika keduanya belum bergerak & jalur aman.',
      'Kuda pola L; Gajah diagonal; Benteng lurus; Menteri segala arah; Raja 1 kotak ke segala arah.',
    ],
  },
  {
    title: 'Tujuan Checkmate & Kondisi Seri',
    accent: 'amber',
    items: [
      'Menang dengan Skakmat (Checkmate) atau saat jam catur lawan (10:00) habis.',
      'Seri (Draw) otomatis pada Pat (Stalemate), Material Tidak Cukup, Aturan 50 Langkah, atau Pengulangan 3×.',
    ],
  },
  {
    title: 'Kontrol Sentuh (Tap atau Seret 1 Jari)',
    accent: 'sky',
    items: [
      'Tap bidak Anda untuk melihat highlight kotak legal (hijau = gerak, merah = makan, biru = rokade), lalu Tap kotak tujuan.',
      'ATAU tekan-tahan & seret bidak langsung dengan 1 jari ke kotak tujuan lalu lepas.',
      'Sentuhan 1 jari 100% bebas untuk memindahkan bidak tanpa bentrok dengan kamera.',
    ],
  },
  {
    title: 'Kamera FPV / TPV & Geser 2 Jari',
    accent: 'purple',
    items: [
      'Gunakan Geser 2 Jari untuk memutar kamera di sekitar papan catur & Pinch 2 Jari untuk Zoom.',
      'Tap tombol FPV / TPV di pojok kanan atas untuk berpindah sudut pandang, dan buka menu titik tiga untuk Notasi SAN atau Menyerah.',
    ],
  },
];

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ChessHUD: React.FC<ClientTableHUDProps> = ({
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
  const state = gameState as ChessClientState | null;
  const pendingPromotion = useChessUIStore((s) => s.pendingPromotion);
  const setPendingPromotion = useChessUIStore((s) => s.setPendingPromotion);

  const showHowToPlay = usePlatformStore((s) => s.isHowToPlayOpen);
  const setShowHowToPlay = usePlatformStore((s) => s.setHowToPlayOpen);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const [showHistory, setShowHistory] = useState(() => !device.isCompactHUD);
  const [compactMenuOpen, setCompactMenuOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [liveTimes, setLiveTimes] = useState<{ 0: number; 1: number }>({
    0: state?.initialTimeMs ?? 600000,
    1: state?.initialTimeMs ?? 600000,
  });

  const howToPlaySections = useMemo(
    () => (device.isTouchDevice ? CHESS_HOW_TO_PLAY_MOBILE : CHESS_HOW_TO_PLAY_DESKTOP),
    [device.isTouchDevice]
  );

  useEffect(() => {
    if (device.isCompactHUD) {
      setShowHistory(false);
    }
  }, [device.isCompactHUD]);

  const autoShownForTableRef = useRef<string | null>(null);
  const historyEndRef = useRef<HTMLDivElement | null>(null);

  // Clear pending promotion when table changes or match ends
  useEffect(() => {
    setPendingPromotion(null);
    setConfirmResign(false);
  }, [table.tableId, state?.phase, setPendingPromotion]);

  // Auto-open HowToPlayModal on first visit to a Chess table
  useEffect(() => {
    if (viewerSeat === null) return;
    if (autoShownForTableRef.current === table.tableId) return;
    autoShownForTableRef.current = table.tableId;

    if (!getHowToPlayDismissed(CHESS_GAME_ID)) {
      setShowHowToPlay(true);
    }
  }, [table.tableId, viewerSeat, setShowHowToPlay]);

  // Pause chess timer on server while HowToPlayModal is open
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

  // Smooth client-side chess clock interpolation synced to server snapshot
  useEffect(() => {
    if (!state) return;
    const base0 = state.seats[0].timeMs;
    const base1 = state.seats[1].timeMs;

    if (state.phase !== 'playing' || state.isPaused || state.clockUpdatedAt === null) {
      setLiveTimes({ 0: base0, 1: base1 });
      return;
    }

    const updatedAt = state.clockUpdatedAt;
    const activeSeat = state.currentTurnSeat;

    const tick = () => {
      const elapsed = Math.max(0, Date.now() - updatedAt);
      setLiveTimes({
        0: activeSeat === 0 ? Math.max(0, base0 - elapsed) : base0,
        1: activeSeat === 1 ? Math.max(0, base1 - elapsed) : base1,
      });
    };
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, [state]);

  // Auto-scroll SAN history to latest move
  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [state?.moveHistory.length]);

  // Keyboard shortcuts 1-4 for Promotion Picker Modal
  useEffect(() => {
    if (!pendingPromotion) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPendingPromotion(null);
        return;
      }
      const map: Record<string, ChessPromotionPiece> = {
        '1': 'q',
        '2': 'r',
        '3': 'b',
        '4': 'n',
      };
      const piece = map[e.key];
      if (piece) {
        onAction({
          type: 'move',
          from: pendingPromotion.from,
          to: pendingPromotion.to,
          promotion: piece,
        });
        setPendingPromotion(null);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [pendingPromotion, onAction, setPendingPromotion]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';
  const isPaused = Boolean(state?.isPaused);
  const canFillBots = viewerSeat !== null && !isSpectator && table.seatedCount < table.maxSeats;

  const localSeatIdx: 0 | 1 = viewerSeat === 1 ? 1 : 0;
  const oppSeatIdx: 0 | 1 = localSeatIdx === 0 ? 1 : 0;

  const localSeat = state?.seats[localSeatIdx] ?? null;
  const oppSeat = state?.seats[oppSeatIdx] ?? null;
  const localColor: ChessColor = localSeatIdx === 0 ? 'w' : 'b';
  const oppColor: ChessColor = oppSeatIdx === 0 ? 'w' : 'b';
  const isLocalTurn = Boolean(isPlaying && viewerSeat !== null && state?.currentTurnSeat === viewerSeat);
  const isOppTurn = Boolean(isPlaying && state?.currentTurnSeat === oppSeatIdx);

  // Pair moves into standard SAN rows: [1. e4 e5], [2. Nf3 Nc6], ...
  const moveRows = useMemo(() => {
    const history = state?.moveHistory ?? [];
    const rows: Array<{
      num: number;
      white?: (typeof history)[number];
      black?: (typeof history)[number];
    }> = [];
    for (const rec of history) {
      if (rec.color === 'w') {
        rows.push({ num: rec.moveNumber, white: rec });
      } else {
        const last = rows[rows.length - 1];
        if (last && last.num === rec.moveNumber && !last.black) {
          last.black = rec;
        } else {
          rows.push({ num: rec.moveNumber, black: rec });
        }
      }
    }
    return rows;
  }, [state?.moveHistory]);

  const handleChoosePromotion = (promotion: ChessPromotionPiece) => {
    if (!pendingPromotion) return;
    onAction({
      type: 'move',
      from: pendingPromotion.from,
      to: pendingPromotion.to,
      promotion,
    });
    setPendingPromotion(null);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        compactMenuOpen || showHowToPlay || confirmResign || pendingPromotion ? 'z-50' : 'z-20'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-3 sm:p-4 2xl:p-6'
      }`}
    >
      <div className="mx-auto w-full max-w-[2200px] flex-1 flex flex-col justify-between">
        {/* TOP BAR */}
        <div className="flex items-start justify-between gap-2 sm:gap-3 2xl:gap-4">
          {/* Top-Left: Exit to Lounge + Table Info + Opponent Clock Card */}
          <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <ExitToLoungeButton
                tableName={table.name}
                isGameInProgress={Boolean(isPlaying && viewerSeat !== null)}
                onLeaveTable={onLeaveTable}
              />
              {device.isCompactHUD && oppSeat && (
                <div
                  className={`flex items-center gap-1.5 backdrop-blur-md border shadow-md ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  } ${
                    isOppTurn && !isPaused
                      ? 'bg-amber-950/90 border-amber-400/70'
                      : 'bg-[#091511]/90 border-white/20'
                  }`}
                >
                  <span className="font-bold text-white max-w-[76px] truncate">
                    {PIECE_UNICODE[oppColor].k} {oppSeat.nickname || CHESS_COLOR_LABELS_ID[oppColor]}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none ${
                      liveTimes[oppSeatIdx] <= 20000 && isPlaying
                        ? 'bg-rose-500/30 text-rose-200 animate-pulse'
                        : isOppTurn && !isPaused
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'bg-black/40 text-slate-200'
                    }`}
                  >
                    {formatClock(liveTimes[oppSeatIdx])}
                  </span>
                  {state?.inCheck && (
                    <span className="rounded bg-rose-500/35 border border-rose-400 px-1 py-0.5 text-[9px] font-black text-rose-100 animate-pulse leading-none">
                      SKAK!
                    </span>
                  )}
                </div>
              )}
            </div>

            {!device.isCompactHUD && (
              <>
                <div className="flex flex-wrap items-center gap-3 2xl:gap-4 rounded-2xl bg-[#091511]/95 backdrop-blur-md border border-amber-400/35 px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-xl">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[15px] 2xl:text-base font-extrabold text-white">
                        {table.name}
                      </span>
                      <span className="text-[13px] font-semibold text-amber-300">
                        {isPlaying
                          ? `Partai #${state.roundNumber}`
                          : isRoundEnd
                          ? 'Selesai'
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
                      {isPaused && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/50 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                          <PauseCircle className="w-3.5 h-3.5" />
                          DIJEDA
                        </span>
                      )}
                    </div>

                    {isPlaying && (
                      <div className="flex items-center gap-2.5 text-[13px] text-slate-200 mt-1">
                        <span>
                          Giliran:{' '}
                          <strong className={isLocalTurn ? 'text-amber-300' : 'text-emerald-200'}>
                            {isLocalTurn
                              ? `Anda (${CHESS_COLOR_LABELS_ID[localColor]})`
                              : `${state.seats[state.currentTurnSeat === 1 ? 1 : 0].nickname || CHESS_COLOR_LABELS_ID[state.turn]} (${CHESS_COLOR_LABELS_ID[state.turn]})`}
                          </strong>
                        </span>
                        {state.inCheck && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/25 border border-rose-400/60 px-2 py-0.5 text-xs font-extrabold text-rose-200 animate-pulse">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            SKAK!
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Opponent Info & Clock Pill (Top-Left corner, clear of board) */}
                {oppSeat && (
                  <div
                    className={`flex items-center justify-between gap-3 rounded-2xl backdrop-blur-md border px-3.5 py-2 shadow-xl transition ${
                      isOppTurn && !isPaused
                        ? 'bg-amber-950/90 border-amber-400/60'
                        : 'bg-[#091511]/90 border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-sm font-bold ${
                          oppColor === 'w'
                            ? 'bg-[#f4ebd9] border-amber-300 text-slate-900'
                            : 'bg-[#1c1a22] border-slate-500 text-slate-100'
                        }`}
                      >
                        {PIECE_UNICODE[oppColor].k}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                          <span className="truncate">
                            {oppSeat.nickname || `Menunggu (${CHESS_COLOR_LABELS_ID[oppColor]})`}
                          </span>
                          <span className="text-[10px] text-amber-300/90 font-mono">
                            Skor {oppSeat.score}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[11px] text-slate-300 min-h-[16px]">
                          {oppSeat.capturedPieces.slice(0, 10).map((pt, idx) => (
                            <span key={idx} className="leading-none">
                              {PIECE_UNICODE[localColor][pt]}
                            </span>
                          ))}
                          {oppSeat.materialAdvantage > 0 && (
                            <span className="ml-1 rounded bg-white/10 px-1 text-[10px] font-mono text-emerald-300">
                              +{oppSeat.materialAdvantage}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Opponent Chess Clock */}
                    <div
                      className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 font-mono text-sm font-extrabold border ${
                        liveTimes[oppSeatIdx] <= 20000 && isPlaying
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                          : isOppTurn && !isPaused
                          ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                          : 'bg-black/40 border-white/10 text-slate-300'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {formatClock(liveTimes[oppSeatIdx])}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Top-Right Controls */}
          {device.isCompactHUD ? (
            <div className="pointer-events-auto relative flex items-center gap-1">
              {viewerSeat !== null && (
                <button
                  onClick={onToggleCameraMode}
                  className={`inline-flex items-center gap-1 bg-[#091511]/95 active:scale-95 backdrop-blur-md border border-emerald-400/45 font-bold text-emerald-100 shadow-md transition ${
                    device.isPhoneLandscape
                      ? 'h-7 rounded-lg px-2 text-[11px]'
                      : 'h-8 rounded-xl px-2.5 text-xs'
                  }`}
                >
                  <Camera className={device.isPhoneLandscape ? 'w-3.5 h-3.5 text-emerald-400' : 'w-4 h-4 text-emerald-400'} />
                  <span>{cameraMode.toUpperCase()}</span>
                </button>
              )}

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className={`inline-flex items-center gap-1 bg-amber-400 font-extrabold text-[#1e1402] shadow-md transition active:scale-95 ${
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
                  className={`inline-flex items-center justify-center bg-[#091511]/95 backdrop-blur-md border border-white/25 text-slate-100 shadow-md transition active:scale-95 ${
                    device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                  }`}
                  aria-label="Menu Catur"
                >
                  <MoreVertical className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                </button>

                {compactMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setCompactMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 z-50 w-44 rounded-2xl border border-amber-400/40 bg-[#091511]/95 backdrop-blur-md p-1.5 shadow-2xl space-y-1 text-slate-100">
                    <button
                      onClick={() => {
                        setCompactMenuOpen(false);
                        setShowHistory((v) => !v);
                      }}
                      className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/10 text-left"
                    >
                      <ListOrdered className="w-3.5 h-3.5 text-amber-400" />
                      {showHistory ? 'Tutup Notasi' : `Notasi (${state?.moveHistory.length ?? 0})`}
                    </button>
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
                    {isPlaying && viewerSeat !== null && (
                      <button
                        onClick={() => {
                          setCompactMenuOpen(false);
                          setConfirmResign(true);
                        }}
                        className="w-full min-h-[34px] flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:bg-rose-500/20 text-left text-rose-300"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Menyerah
                      </button>
                    )}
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
                  className="inline-flex items-center gap-2 rounded-xl bg-[#091511]/95 hover:bg-[#132922] backdrop-blur-md border border-emerald-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-emerald-100 shadow-lg transition"
                  title="Ganti kamera FPV / TPV (V) · Klik Kanan + Geser = Putar Kamera"
                >
                  <Camera className="w-4 h-4 text-emerald-400" />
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
                onClick={() => setShowHistory((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl backdrop-blur-md border px-3.5 py-2 text-[13px] sm:text-sm font-bold shadow-lg transition ${
                  showHistory
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-[#091511]/95 hover:bg-[#132922] border-white/20 text-slate-100'
                }`}
                title="Tampilkan / Sembunyikan Riwayat Notasi SAN"
              >
                <ListOrdered className="w-4 h-4" />
                <span>Notasi ({state?.moveHistory.length ?? 0})</span>
              </button>

              <button
                onClick={() => setShowHowToPlay(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#091511]/95 hover:bg-[#132922] backdrop-blur-md border border-amber-400/40 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-amber-200 shadow-lg transition"
              >
                <HelpCircle className="w-4 h-4 text-amber-300" />
                <span>Cara Bermain</span>
              </button>

              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-[#1e1402] shadow-lg transition"
                >
                  <Bot className="w-4 h-4" />
                  Isi CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
                </button>
              )}

              {isPlaying && viewerSeat !== null && (
                <button
                  onClick={() => setConfirmResign(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-950/90 hover:bg-rose-900/95 backdrop-blur-md border border-rose-400/45 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-rose-100 shadow-lg transition"
                  title="Menyerah pada partai ini"
                >
                  <Flag className="w-4 h-4" />
                  <span>Menyerah</span>
                </button>
              )}

              <FullscreenToggleButton variant="dark" />

              <button
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#091511]/95 hover:bg-[#132922] backdrop-blur-md border border-white/20 px-3.5 py-2 text-[13px] sm:text-sm font-bold text-slate-100 shadow-lg transition"
                title="Keluar ke Beranda / Avatar Studio"
              >
                <Home className="w-4 h-4" />
                Beranda
              </button>
            </div>
          )}
        </div>

        {/* MIDDLE RIGHT: Floating SAN Move History Drawer */}
        <div className="flex-1 flex items-center justify-end my-1 sm:my-2 pointer-events-none">
          {showHistory && (
            <aside className="pointer-events-auto w-44 sm:w-56 2xl:w-64 max-h-[44vh] flex flex-col rounded-2xl bg-[#081410]/90 backdrop-blur-md border border-amber-400/25 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-black/25">
                <div className="flex items-center gap-1.5 text-[11px] 2xl:text-xs font-bold text-amber-200">
                  <ListOrdered className="w-3.5 h-3.5 text-amber-400" />
                  Notasi SAN
                </div>
                <button
                  onClick={() => setShowHistory(false)}
                  className="rounded p-0.5 text-slate-400 hover:text-white"
                  aria-label="Tutup panel notasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1 text-xs font-mono">
                {moveRows.length === 0 ? (
                  <p className="text-[11px] font-sans text-slate-400 text-center py-4">
                    Belum ada langkah.
                  </p>
                ) : (
                  moveRows.map((row) => (
                    <div
                      key={row.num}
                      className="grid grid-cols-[26px_1fr_1fr] gap-1 items-center rounded-lg px-1.5 py-0.5 odd:bg-white/[0.03]"
                    >
                      <span className="text-[10px] text-slate-500">{row.num}.</span>
                      <span
                        className={`px-1 rounded ${
                          state &&
                          state.moveHistory[state.moveHistory.length - 1] === row.white
                            ? 'bg-amber-400/25 text-amber-200 font-bold'
                            : 'text-slate-100'
                        }`}
                      >
                        {row.white?.san ?? '…'}
                      </span>
                      <span
                        className={`px-1 rounded ${
                          state &&
                          state.moveHistory[state.moveHistory.length - 1] === row.black
                            ? 'bg-amber-400/25 text-amber-200 font-bold'
                            : 'text-slate-300'
                        }`}
                      >
                        {row.black?.san ?? ''}
                      </span>
                    </div>
                  ))
                )}
                <div ref={historyEndRef} />
              </div>
            </aside>
          )}
        </div>

        {/* BOTTOM AREA */}
        <div
          className={`flex items-end justify-between gap-1.5 sm:gap-3 ${
            device.isCompactHUD ? 'flex-row' : 'flex-col-reverse lg:flex-row lg:items-end'
          }`}
        >
          {/* Bottom-Left: Chat */}
          <div className="flex items-end shrink-0">
            <TableChat
              messages={chatMessages}
              onSend={onSendChat}
              compact={device.isCompactHUD}
            />
          </div>

          {/* Bottom-Center: Waiting / Paused / Round End */}
          <div className="pointer-events-auto flex-1 flex justify-center min-w-0">
            {isWaiting && (
              <div
                className={`rounded-xl bg-[#091511]/95 backdrop-blur-md border border-amber-400/35 shadow-2xl flex flex-wrap items-center justify-center gap-1.5 ${
                  device.isPhoneLandscape ? 'px-2.5 py-1' : 'rounded-2xl px-3 sm:px-4 py-2 sm:py-3 gap-2'
                }`}
              >
                <div className="text-[11px] sm:text-xs 2xl:text-sm text-amber-200 font-medium">
                  Menunggu lawan ({table.seatedCount}/{table.maxSeats})...
                </div>
                {canFillBots && (
                  <div className="inline-flex items-center gap-1.5">
                    <select
                      value={preferredCpuDifficulty}
                      onChange={(e) => onChangeCpuDifficulty(e.target.value as CpuDifficulty)}
                      className={`rounded-lg bg-black/50 border border-white/15 text-amber-200 focus:outline-none ${
                        device.isPhoneLandscape ? 'h-7 px-2 text-[11px]' : 'px-2 py-1 text-xs'
                      }`}
                    >
                      {CPU_DIFFICULTIES.map((diff) => (
                        <option key={diff} value={diff} className="bg-[#091511]">
                          {CPU_DIFFICULTY_META[diff].shortLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => onFillBots(table.tableId, preferredCpuDifficulty)}
                      className={`inline-flex items-center gap-1 rounded-xl bg-amber-400 hover:bg-amber-300 font-extrabold text-[#1e1402] transition ${
                        device.isPhoneLandscape ? 'h-7 px-2.5 text-[11px]' : 'min-h-[38px] px-3 py-1.5 text-xs'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Lawan CPU
                    </button>
                  </div>
                )}
              </div>
            )}

            {isPlaying && isPaused && !showHowToPlay && (
              <div className="rounded-xl bg-amber-950/95 backdrop-blur-md border border-amber-400/50 px-2.5 py-1 text-[11px] font-semibold text-amber-200 shadow-xl flex items-center gap-1.5">
                <PauseCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">
                  Timer dijeda{state?.pauseReason ? ` (${state.pauseReason})` : ''}.
                </span>
              </div>
            )}

            {isRoundEnd && state?.result && (
              <div
                className={`rounded-xl bg-[#091511]/95 backdrop-blur-md border border-amber-400/55 shadow-2xl flex flex-wrap items-center justify-center max-w-xl ${
                  device.isPhoneLandscape
                    ? 'px-2.5 py-1 gap-2'
                    : 'rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3.5 gap-3'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <div
                    className={`flex shrink-0 items-center justify-center rounded-lg bg-amber-400/20 border border-amber-300/50 text-amber-300 ${
                      device.isPhoneLandscape ? 'h-6 w-6' : 'h-8 w-8 sm:h-10 sm:w-10 rounded-xl'
                    }`}
                  >
                    <Crown className={device.isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
                  </div>
                  <div>
                    <div className="text-[11px] sm:text-sm font-extrabold text-amber-200 leading-tight">
                      {state.result.winnerColor
                        ? `Pemenang: ${CHESS_COLOR_LABELS_ID[state.result.winnerColor]}`
                        : 'Pertandingan Seri (½ – ½)'}
                    </div>
                    {!device.isPhoneLandscape && (
                      <p className="text-[11px] sm:text-xs text-slate-300">{state.result.summary}</p>
                    )}
                  </div>
                </div>
                {viewerSeat !== null && (
                  <button
                    onClick={onStartNextRound}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 font-extrabold text-[#1e1402] shadow-lg transition ${
                      device.isPhoneLandscape ? 'h-7 px-2.5 text-[11px]' : 'min-h-[42px] px-4 py-2 text-xs'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Main Lagi
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bottom-Right: Local Player Corner Card & Clock */}
          <div className="pointer-events-auto flex justify-end shrink-0">
            {localSeat &&
              (device.isCompactHUD ? (
                <div
                  className={`backdrop-blur-md border shadow-xl flex items-center gap-1.5 ${
                    device.isPhoneLandscape
                      ? 'h-8 rounded-lg px-2 text-[11px]'
                      : 'h-9 rounded-xl px-2.5 text-xs'
                  } ${
                    isLocalTurn && !isPaused
                      ? 'bg-emerald-950/95 border-emerald-400/75'
                      : 'bg-[#091511]/95 border-white/20'
                  }`}
                >
                  <span className="text-xs">{PIECE_UNICODE[localColor].k}</span>
                  <span className="font-extrabold text-white truncate max-w-[68px]">
                    {localSeat.nickname || (viewerSeat === 0 ? 'Anda' : 'Putih')}
                  </span>
                  <div
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold border leading-none ${
                      isPaused
                        ? 'bg-amber-400/15 border-amber-300/50 text-amber-200'
                        : liveTimes[localSeatIdx] <= 20000 && isPlaying
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                        : isLocalTurn
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-black/45 border-white/10 text-slate-300'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {formatClock(liveTimes[localSeatIdx])}
                  </div>
                </div>
              ) : (
                <div
                  className={`rounded-2xl backdrop-blur-md border px-4 py-2.5 2xl:px-5 2xl:py-3 shadow-2xl min-w-[235px] 2xl:min-w-[275px] transition ${
                    isLocalTurn && !isPaused
                      ? 'bg-emerald-950/95 border-emerald-400/65 shadow-emerald-950/60'
                      : 'bg-[#091511]/95 border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border text-lg font-bold shadow ${
                          localColor === 'w'
                            ? 'bg-[#f4ebd9] border-amber-300 text-slate-900'
                            : 'bg-[#1c1a22] border-slate-500 text-slate-100'
                        }`}
                      >
                        {PIECE_UNICODE[localColor].k}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="text-xs 2xl:text-sm font-extrabold text-white truncate">
                            {localSeat.nickname || (isSpectator ? 'Putih' : 'Anda')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] 2xl:text-xs text-amber-300/90">
                          <span className="font-semibold">
                            {CHESS_COLOR_LABELS_ID[localColor]}
                          </span>
                          <span>·</span>
                          <span className="font-mono">Skor {localSeat.score}</span>
                          {isLocalTurn && !isPaused && (
                            <span className="rounded bg-emerald-500/25 border border-emerald-400/50 px-1.5 py-0.2 text-[9px] font-bold text-emerald-200">
                              GILIRAN ANDA
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Local Chess Clock */}
                    <div
                      className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-base 2xl:text-lg font-extrabold border ${
                        isPaused
                          ? 'bg-amber-400/15 border-amber-300/50 text-amber-200'
                          : liveTimes[localSeatIdx] <= 20000 && isPlaying
                          ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
                          : isLocalTurn
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-black/45 border-white/10 text-slate-300'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      {formatClock(liveTimes[localSeatIdx])}
                    </div>
                  </div>

                  {/* Captured pieces & subtle control hint */}
                  <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-0.5 text-slate-200 flex-wrap">
                      {localSeat.capturedPieces.length > 0 ? (
                        localSeat.capturedPieces.slice(0, 12).map((pt, idx) => (
                          <span key={idx} className="leading-none">
                            {PIECE_UNICODE[oppColor][pt]}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          {isLocalTurn
                            ? device.isTouchDevice
                              ? 'Tap bidak + tap tujuan, atau seret dengan jari'
                              : 'Seret bidak atau klik 1x + klik tujuan'
                            : 'Menunggu langkah lawan...'}
                        </span>
                      )}
                      {localSeat.materialAdvantage > 0 && (
                        <span className="ml-1 rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
                          +{localSeat.materialAdvantage}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* PROMOTION PICKER MODAL */}
      {pendingPromotion && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm ${
            device.isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={`w-full max-w-md max-h-[92dvh] overflow-y-auto border border-amber-400/50 bg-[#0b1b15]/95 shadow-2xl text-slate-100 ${
              device.isPhoneLandscape ? 'rounded-2xl p-3.5' : 'rounded-3xl p-5 sm:p-6'
            }`}
          >
            <div className={`flex items-center justify-between ${device.isPhoneLandscape ? 'mb-2.5' : 'mb-4'}`}>
              <div>
                <h3 className={`font-extrabold text-amber-200 ${device.isPhoneLandscape ? 'text-sm' : 'text-lg'}`}>
                  Promosi Pion
                </h3>
                <p className="text-xs text-slate-300">
                  Pilih bidak promosi untuk kotak{' '}
                  <span className="font-mono font-bold text-white uppercase">
                    {pendingPromotion.to}
                  </span>
                </p>
              </div>
              <button
                onClick={() => setPendingPromotion(null)}
                className="h-8 w-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {PROMOTION_CHOICES.map((choice) => (
                <button
                  key={choice.type}
                  onClick={() => handleChoosePromotion(choice.type)}
                  className={`group flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-400/35 bg-white/5 hover:bg-amber-400/20 active:scale-95 hover:border-amber-300 transition ${
                    device.isPhoneLandscape ? 'min-h-[54px] p-2' : 'min-h-[64px] rounded-2xl p-2.5 sm:p-3.5'
                  }`}
                >
                  <span
                    className={`leading-none drop-shadow group-hover:scale-110 transition ${
                      device.isPhoneLandscape ? 'text-2xl' : 'text-3xl sm:text-4xl'
                    }`}
                  >
                    {PIECE_UNICODE[pendingPromotion.color][choice.type]}
                  </span>
                  <span className="text-[11px] font-bold text-white">
                    {CHESS_PIECE_NAMES_ID[choice.type]}
                  </span>
                  {!device.isTouchDevice && !device.isPhoneLandscape && (
                    <kbd className="rounded bg-black/40 border border-white/15 px-1.5 py-0.5 text-[10px] font-mono text-amber-200">
                      {choice.keyHint}
                    </kbd>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM RESIGN MODAL */}
      {confirmResign && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm ${
            device.isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
        >
          <div
            className={`w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl border border-rose-400/45 bg-[#120d10]/95 shadow-2xl text-slate-100 ${
              device.isPhoneLandscape ? 'p-3.5' : 'p-5'
            }`}
          >
            <h3 className="text-sm sm:text-base font-extrabold text-rose-200 mb-1.5">
              Menyerah dari pertandingan?
            </h3>
            <p className="text-xs text-slate-300 mb-3">
              Lawan akan dinyatakan menang pada partai ini. Anda tetap bisa memulai partai baru setelahnya.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmResign(false)}
                className={`rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 ${
                  device.isPhoneLandscape ? 'h-8 px-3' : 'min-h-[42px] px-4 py-2'
                }`}
              >
                Batal
              </button>
              <button
                onClick={() => {
                  setConfirmResign(false);
                  onAction({ type: 'resign' });
                }}
                className={`rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-extrabold text-white ${
                  device.isPhoneLandscape ? 'h-8 px-3' : 'min-h-[42px] px-4 py-2'
                }`}
              >
                Ya, Menyerah
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL (auto-adapts Touch vs Desktop) */}
      <HowToPlayModal
        isOpen={showHowToPlay}
        gameId={CHESS_GAME_ID}
        gameTitle="3D Catur (FIDE)"
        subtitle={
          device.isTouchDevice
            ? 'Aturan FIDE · Tap / Seret Bidak 1 Jari · Geser 2 Jari Putar Kamera'
            : 'Aturan lengkap FIDE, Drag & Drop 3D, Kamera FPV/TPV, dan 4-Tier CPU AI'
        }
        sections={howToPlaySections}
        isTimerPaused={viewerSeat !== null && isPlaying}
        pauseNotice="Timer catur (10 menit/pemain) otomatis dijeda selama jendela panduan ini terbuka. Timer akan kembali berjalan begitu Anda menutup panduan."
        onClose={() => setShowHowToPlay(false)}
      />
    </div>
  );
};
