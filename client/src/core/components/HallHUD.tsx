import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Coins,
  Compass,
  Cpu,
  DoorOpen,
  Eye,
  Gamepad2,
  HelpCircle,
  Lock,
  MapPin,
  Menu,
  MoreVertical,
  MousePointerClick,
  PlusCircle,
  Sparkles,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS,
  BLACKJACK_GAME_ID,
  BLACKJACK_SEAT_LABELS_ID,
  CAPSA_BANTING_GAME_ID,
  CAPSA_CPU_DIFFICULTY_DESCRIPTIONS,
  CAPSA_SEAT_LABELS_ID,
  CHESS_CPU_DIFFICULTY_DESCRIPTIONS,
  CHESS_GAME_ID,
  COLOR_CARDS_CPU_DIFFICULTY_DESCRIPTIONS,
  COLOR_CARDS_GAME_ID,
  COLOR_CARDS_SEAT_LABELS_ID,
  CONNECT_FOUR_CPU_DIFFICULTY_DESCRIPTIONS,
  CONNECT_FOUR_GAME_ID,
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  DOMINO_CPU_DIFFICULTY_DESCRIPTIONS,
  DOMINO_GAME_ID,
  DOMINO_SEAT_LABELS_ID,
  getRoomMeta,
  LUDO_CPU_DIFFICULTY_DESCRIPTIONS,
  LUDO_GAME_ID,
  LUDO_SEAT_LABELS_ID,
  OTHELLO_CPU_DIFFICULTY_DESCRIPTIONS,
  OTHELLO_GAME_ID,
  POKER_CPU_DIFFICULTY_DESCRIPTIONS,
  POKER_GAME_ID,
  POKER_SEAT_LABELS_ID,
  RESORT_ROOMS,
  SEAT_WINDS,
  SNAKES_CPU_DIFFICULTY_DESCRIPTIONS,
  SNAKES_LADDERS_GAME_ID,
  SNAKES_SEAT_LABELS_ID,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, SeatIndex, TableSummary } from '@3dgames/shared';
import { GAME_LABELS_ID, NearbyInteractable } from '../scene/loungeLayout';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';
import { FloatingMobileControls } from './FloatingMobileControls';
import { FullscreenToggleButton } from './FullscreenToggleButton';
import { HowToPlayModal, HowToPlaySection } from './HowToPlayModal';

const RESORT_GUIDE_SECTIONS_DESKTOP: HowToPlaySection[] = [
  {
    title: 'Navigasi Grand Open-Plan Hall (Desktop)',
    accent: 'emerald',
    items: [
      'Semua 11 arena game kini berada dalam satu Grand Open-Plan Hall terbuka tanpa pintu tertutup — gunakan W, A, S, D atau Panah untuk berjalan bebas antar zona.',
      'Klik Kanan + Geser untuk memutar kamera TPV di sekeliling avatar Anda, dan Scroll Wheel untuk Zoom.',
      'Gunakan tombol cepat "Teleport Zona" di pojok kanan atas untuk langsung melompat ke Atrium, Classic Lounge, Board Games, Card Club, atau VIP Casino.',
    ],
  },
  {
    title: 'Zona Gratis vs VIP Casino Wing & Counter Top Up',
    accent: 'amber',
    items: [
      'Classic Lounge (Catur, Mahjong & Domino Gaple), Board Games Area (Ludo, Ular Tangga, Othello & Connect Four), dan Card Club (Capsa Banting & 3D Kartu Warna) 100% gratis tanpa chip.',
      'VIP Casino Wing (Blackjack & Poker) dibatasi pagar Velvet Rope terbuka dengan 2 Security Bodyguard (chip simulasi default $40).',
      'Jika saldo habis ($0), Bodyguard menghadang gerbang VIP atau mengawal Anda kembali ke Atrium Tengah. Kunjungi Counter Top Up untuk menambah chip simulasi gratis ($1–$100).',
    ],
  },
];

const RESORT_GUIDE_SECTIONS_MOBILE: HowToPlaySection[] = [
  {
    title: 'Navigasi Sentuh di Grand Open-Plan Hall',
    accent: 'emerald',
    items: [
      'Gunakan Floating WASD Pad di pojok kiri bawah (mendukung multi-touch & gerak diagonal) untuk menjelajahi seluruh Grand Hall tanpa pintu tertutup.',
      'Geser 1 jari di area kanan layar untuk memutar kamera, dan Pinch 2 jari untuk Zoom.',
      'Tekan tombol "Zona" di pojok kanan atas untuk teleport cepat antar Atrium Tengah, Classic Lounge, Board Games, Card Club, dan VIP Casino Wing.',
    ],
  },
  {
    title: 'Interaksi Kasir & 11 Arena Game',
    accent: 'amber',
    items: [
      'Dekati Counter Top Up atau meja permainan hingga tombol besar "E / Interaksi" menyala, atau Tap langsung objek 3D.',
      'Gunakan tombol cepat "FPV / TPV" di pojok kanan bawah untuk mengubah sudut pandang kamera.',
    ],
  },
];

const STATUS_BADGE: Record<TableSummary['status'], { label: string; className: string }> = {
  empty: {
    label: 'Kosong',
    className: 'bg-stone-100 text-stone-800 border-stone-300',
  },
  waiting: {
    label: 'Menunggu',
    className: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  playing: {
    label: 'Bermain',
    className: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  },
  round_end: {
    label: 'Selesai Ronde',
    className: 'bg-sky-50 text-sky-900 border-sky-300',
  },
};

export const HallHUD: React.FC = () => {
  const device = useDeviceMode();
  const player = usePlatformStore((s) => s.player);
  const casinoChips = usePlatformStore((s) => s.casinoChips);
  const currentRoom = usePlatformStore((s) => s.currentRoom);
  const overview = usePlatformStore((s) => s.overview);
  const nearbyInteractable = usePlatformStore((s) => s.nearbyInteractable);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const setSelectedLobbyTableId = usePlatformStore((s) => s.setSelectedLobbyTableId);
  const isTopUpModalOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const setTopUpModalOpen = usePlatformStore((s) => s.setTopUpModalOpen);
  const securityBlockMessage = usePlatformStore((s) => s.securityBlockMessage);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const setIsEditingAvatar = usePlatformStore((s) => s.setIsEditingAvatar);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const isLoungeGuideOpen = usePlatformStore((s) => s.isLoungeGuideOpen);
  const setLoungeGuideOpen = usePlatformStore((s) => s.setLoungeGuideOpen);
  const loungeCameraMode = usePlatformStore((s) => s.loungeCameraMode);
  const toggleLoungeCameraMode = usePlatformStore((s) => s.toggleLoungeCameraMode);
  const changeRoom = usePlatformStore((s) => s.changeRoom);
  const backToHub = usePlatformStore((s) => s.backToHub);

  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const preferredChessColor = usePlatformStore((s) => s.preferredChessColor);
  const setPreferredChessColor = usePlatformStore((s) => s.setPreferredChessColor);
  const preferredOthelloColor = usePlatformStore((s) => s.preferredOthelloColor);
  const setPreferredOthelloColor = usePlatformStore((s) => s.setPreferredOthelloColor);
  const preferredConnectFourColor = usePlatformStore((s) => s.preferredConnectFourColor);
  const setPreferredConnectFourColor = usePlatformStore((s) => s.setPreferredConnectFourColor);
  const preferredBlackjackCpuCount = usePlatformStore((s) => s.preferredBlackjackCpuCount);
  const setPreferredBlackjackCpuCount = usePlatformStore((s) => s.setPreferredBlackjackCpuCount);

  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);
  const spectateTable = usePlatformStore((s) => s.spectateTable);

  const [roomMapOpen, setRoomMapOpen] = useState(false);
  const [compactDrawerOpen, setCompactDrawerOpen] = useState(false);

  const roomMeta = getRoomMeta(currentRoom);
  const showChipHud = currentRoom === 'grand_atrium' || currentRoom === 'vip_casino_room';

  const loungeGuideSections = useMemo(
    () => (device.isTouchDevice ? RESORT_GUIDE_SECTIONS_MOBILE : RESORT_GUIDE_SECTIONS_DESKTOP),
    [device.isTouchDevice]
  );

  const tables = overview?.tables ?? [];
  const selectedTable = selectedLobbyTableId
    ? tables.find((t) => t.tableId === selectedLobbyTableId) ?? null
    : null;

  const triggerInteractable = useCallback(
    (target: NearbyInteractable) => {
      setRoomMapOpen(false);
      setCompactDrawerOpen(false);
      if (target.kind === 'table') {
        setSelectedLobbyTableId(target.tableId);
      } else if (target.kind === 'cashier') {
        setTopUpModalOpen(true);
      } else if (target.kind === 'portal') {
        void changeRoom(target.targetRoomId, target.arrivalSpawn);
      }
    },
    [setSelectedLobbyTableId, setTopUpModalOpen, changeRoom]
  );

  // Keyboard shortcut [E] untuk berinteraksi dengan Meja / Portal Ruangan / Counter Top Up
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape' && roomMapOpen) {
        setRoomMapOpen(false);
        return;
      }

      if (
        (e.key === 'e' || e.key === 'E') &&
        !isEditingAvatar &&
        !selectedLobbyTableId &&
        !isTopUpModalOpen &&
        !securityBlockMessage &&
        !isPauseMenuOpen &&
        !isLoungeGuideOpen
      ) {
        if (nearbyInteractable) {
          e.preventDefault();
          triggerInteractable(nearbyInteractable);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    nearbyInteractable,
    selectedLobbyTableId,
    isTopUpModalOpen,
    securityBlockMessage,
    isEditingAvatar,
    isPauseMenuOpen,
    isLoungeGuideOpen,
    roomMapOpen,
    triggerInteractable,
  ]);

  const renderTableModal = (table: TableSummary) => {
    const badge = STATUS_BADGE[table.status];
    const gameLabel = GAME_LABELS_ID[table.gameId] ?? table.gameId;
    const isChess = table.gameId === CHESS_GAME_ID;
    const isBlackjack = table.gameId === BLACKJACK_GAME_ID;
    const isPoker = table.gameId === POKER_GAME_ID;
    const isCapsa = table.gameId === CAPSA_BANTING_GAME_ID;
    const isColorCards = table.gameId === COLOR_CARDS_GAME_ID;
    const isLudo = table.gameId === LUDO_GAME_ID;
    const isSnakesLadders = table.gameId === SNAKES_LADDERS_GAME_ID;
    const isOthello = table.gameId === OTHELLO_GAME_ID;
    const isConnectFour = table.gameId === CONNECT_FOUR_GAME_ID;
    const isDomino = table.gameId === DOMINO_GAME_ID;
    const firstEmptySeat = table.seats.find((s) => s.playerId === null);

    return (
      <div
        className={`pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#1F1912]/50 backdrop-blur-sm ${
          device.isShortLandscape ? 'p-2' : 'p-4'
        }`}
        role="dialog"
        aria-modal="true"
        onClick={() => setSelectedLobbyTableId(null)}
      >
        <div
          className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-3xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Modal */}
          <div
            className={`shrink-0 flex items-start justify-between gap-3 border-b border-[#E7DAC4] bg-gradient-to-r from-[#FFFDF9] to-[#F5ECDC] ${
              device.isShortLandscape ? 'px-4 py-2.5' : 'px-6 py-4'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#B08322] text-white shadow ${
                  device.isShortLandscape ? 'h-9 w-9' : 'h-12 w-12'
                }`}
              >
                <Gamepad2 className={device.isShortLandscape ? 'w-5 h-5' : 'w-6 h-6'} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h3
                    className={`font-display font-extrabold text-[#1E1710] ${
                      device.isShortLandscape ? 'text-base' : 'text-xl'
                    }`}
                  >
                    {table.name}
                  </h3>
                  <span className="rounded-full bg-[#EFE5D4] border border-[#D4C3A8] px-2.5 py-0.5 text-xs font-bold text-[#5C462C]">
                    {gameLabel}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${badge.className}`}
                  >
                    {table.seatedCount}/{table.maxSeats} · {badge.label}
                  </span>
                </div>
                {!device.isShortLandscape && (
                  <p className="text-[13px] sm:text-sm text-[#5C4B38] mt-1 leading-snug">
                    {isBlackjack || isPoker
                      ? `Memakai saldo chip hiburan Anda ($${casinoChips.toLocaleString('id-ID')})${isPoker ? ' · Blinds $1/$2' : ''}.`
                      : 'Permainan gratis (non-judi). Pilih kursi Multiplayer, Solo VS CPU, atau Tonton.'}
                  </p>
                )}
              </div>
            </div>
            <button
              onClick={() => setSelectedLobbyTableId(null)}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl p-1.5 text-[#5C4B38] hover:bg-[#EFE5D4] transition"
              aria-label="Tutup panel meja"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Modal */}
          <div
            className={`flex-1 min-h-0 overflow-y-auto ${
              device.isPhoneLandscape ? 'p-2.5 space-y-2' : 'p-5 sm:p-6 space-y-5'
            }`}
          >
            {/* Bagian 1: Duduk (Multiplayer) */}
            <div
              className={`rounded-2xl border border-[#E5D7BF] bg-[#FAF6EE] ${
                device.isPhoneLandscape ? 'p-2.5 space-y-2' : 'p-4 space-y-3'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`font-extrabold uppercase tracking-wider text-[#165C43] ${
                    device.isPhoneLandscape ? 'text-[11px]' : 'text-[13px]'
                  }`}
                >
                  1. Duduk (Multiplayer)
                </div>
                {firstEmptySeat && (
                  <button
                    onClick={() =>
                      void sitAtTable(table.tableId, firstEmptySeat.seatIndex as SeatIndex)
                    }
                    className={`rounded-xl bg-[#1C6E52] hover:bg-[#155941] font-extrabold text-white shadow transition ${
                      device.isPhoneLandscape ? 'h-7 px-3 text-[11px]' : 'px-4 py-2 text-[13px]'
                    }`}
                  >
                    Duduk Cepat (
                    {isOthello
                      ? firstEmptySeat.seatIndex === 0
                        ? '● Hitam'
                        : '○ Putih'
                      : isConnectFour
                      ? firstEmptySeat.seatIndex === 0
                        ? '🔴 Merah'
                        : '🟡 Kuning'
                      : isLudo
                      ? LUDO_SEAT_LABELS_ID[firstEmptySeat.seatIndex]
                      : isSnakesLadders
                      ? SNAKES_SEAT_LABELS_ID[firstEmptySeat.seatIndex]
                      : `Kursi ${firstEmptySeat.seatIndex + 1}`}
                    )
                  </button>
                )}
              </div>

              <div
                className={`grid ${device.isPhoneLandscape ? 'gap-1.5' : 'gap-2.5'} ${
                  isChess || isOthello || isConnectFour ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {table.seats.map((seat) => {
                  const occupied = seat.playerId !== null;
                  const colorDot = ['🔴', '🟢', '🟡', '🔵'][seat.seatIndex] ?? '';
                  const seatLabel = isChess
                    ? seat.seatIndex === 0
                      ? '♔ Putih'
                      : '♚ Hitam'
                    : isOthello
                    ? seat.seatIndex === 0
                      ? '● Hitam (Jalan 1)'
                      : '○ Putih'
                    : isConnectFour
                    ? seat.seatIndex === 0
                      ? '🔴 Merah (Jalan 1)'
                      : '🟡 Kuning Emas'
                    : isBlackjack
                    ? BLACKJACK_SEAT_LABELS_ID[seat.seatIndex]
                    : isPoker
                    ? POKER_SEAT_LABELS_ID[seat.seatIndex]
                    : isCapsa
                    ? CAPSA_SEAT_LABELS_ID[seat.seatIndex]
                    : isColorCards
                    ? COLOR_CARDS_SEAT_LABELS_ID[seat.seatIndex]
                    : isLudo
                    ? `${colorDot} ${LUDO_SEAT_LABELS_ID[seat.seatIndex]}`
                    : isSnakesLadders
                    ? `${colorDot} ${SNAKES_SEAT_LABELS_ID[seat.seatIndex]}`
                    : isDomino
                    ? DOMINO_SEAT_LABELS_ID[seat.seatIndex]
                    : WIND_LABELS_ID[SEAT_WINDS[seat.seatIndex]];

                  return (
                    <button
                      key={seat.seatIndex}
                      disabled={occupied}
                      onClick={() => void sitAtTable(table.tableId, seat.seatIndex as SeatIndex)}
                      className={`rounded-xl border text-left transition ${
                        device.isPhoneLandscape ? 'px-2 py-1.5' : 'px-3 py-2'
                      } ${
                        occupied
                          ? 'bg-[#EFE8DC] border-[#DDD0BC] text-[#5C4B38] cursor-default'
                          : 'bg-white hover:bg-emerald-50 border-emerald-400/80 text-[#144B37] shadow-sm cursor-pointer'
                      }`}
                    >
                      <div className="text-[10px] sm:text-xs font-bold text-[#8E661F] uppercase leading-tight">
                        {seatLabel}
                      </div>
                      <div className="text-xs sm:text-[13px] font-extrabold truncate mt-0.5 leading-tight">
                        {occupied
                          ? seat.nickname
                          : device.isPhoneLandscape
                          ? '+ Duduk'
                          : '+ Duduk Di Sini'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bagian 2: Main Solo VS CPU */}
            <div
              className={`rounded-2xl border border-[#DFC793] bg-[#FFF9ED] ${
                device.isPhoneLandscape ? 'p-2.5 space-y-2' : 'p-4 space-y-3.5'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#8C5E0C] ${
                    device.isPhoneLandscape ? 'text-[11px]' : 'text-[13px]'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#B88014]" />
                  2. Main Solo VS CPU {isPoker ? '(1 vs 3 CPU)' : ''}
                </div>

                {isChess && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-0.5 sm:p-1 border border-[#D8C5A3]">
                    <button
                      type="button"
                      onClick={() => setPreferredChessColor('w')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredChessColor === 'w'
                          ? 'bg-white text-[#1E1710] shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      ♔ Putih
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredChessColor('b')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredChessColor === 'b'
                          ? 'bg-[#241D15] text-white shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      ♚ Hitam
                    </button>
                  </div>
                )}

                {isOthello && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-0.5 sm:p-1 border border-[#D8C5A3]">
                    <button
                      type="button"
                      onClick={() => setPreferredOthelloColor('B')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredOthelloColor === 'B'
                          ? 'bg-[#181B22] text-white shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      ● Hitam
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredOthelloColor('W')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredOthelloColor === 'W'
                          ? 'bg-white text-[#1E1710] shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      ○ Putih
                    </button>
                  </div>
                )}

                {isConnectFour && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-0.5 sm:p-1 border border-[#D8C5A3]">
                    <button
                      type="button"
                      onClick={() => setPreferredConnectFourColor('R')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredConnectFourColor === 'R'
                          ? 'bg-[#DC2626] text-white shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      🔴 Merah
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredConnectFourColor('Y')}
                      className={`rounded-lg font-bold transition ${
                        device.isPhoneLandscape ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                      } ${
                        preferredConnectFourColor === 'Y'
                          ? 'bg-[#EAB308] text-[#1E1710] shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      🟡 Kuning
                    </button>
                  </div>
                )}

                {(isBlackjack || isLudo || isSnakesLadders || isDomino || isColorCards) && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-0.5 sm:p-1 border border-[#D8C5A3]">
                    {([1, 2, 3] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setPreferredBlackjackCpuCount(cnt)}
                        className={`rounded-lg font-bold transition ${
                          device.isPhoneLandscape ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-[13px]'
                        } ${
                          preferredBlackjackCpuCount === cnt
                            ? isColorCards
                              ? 'bg-[#DC2626] text-white shadow'
                              : isDomino
                              ? 'bg-[#92400E] text-white shadow'
                              : isSnakesLadders
                              ? 'bg-[#B45309] text-white shadow'
                              : isLudo
                              ? 'bg-[#0F766E] text-white shadow'
                              : 'bg-[#1D4E89] text-white shadow'
                            : 'text-[#5C4B38]'
                        }`}
                      >
                        {isLudo || isSnakesLadders || isDomino || isColorCards ? `1v${cnt}` : `+${cnt} CPU`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {CPU_DIFFICULTIES.map((diff: CpuDifficulty) => {
                  const meta = CPU_DIFFICULTY_META[diff];
                  const active = preferredCpuDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setPreferredCpuDifficulty(diff)}
                      className={`rounded-xl border font-extrabold transition text-center ${
                        device.isPhoneLandscape ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-[13px]'
                      } ${
                        active
                          ? 'bg-[#241D15] border-[#241D15] text-white shadow'
                          : 'bg-white border-[#DFD2BC] text-[#4A3B2B] hover:bg-[#F5ECDC]'
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full mr-1"
                        style={{ backgroundColor: meta.accentColor }}
                      />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>

              {!device.isPhoneLandscape && (
                <p className="text-[13px] sm:text-sm text-[#5A4835] leading-relaxed">
                  {isChess
                    ? CHESS_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isOthello
                    ? OTHELLO_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isConnectFour
                    ? CONNECT_FOUR_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isDomino
                    ? DOMINO_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isColorCards
                    ? COLOR_CARDS_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isBlackjack
                    ? BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isPoker
                    ? POKER_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isCapsa
                    ? CAPSA_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isLudo
                    ? LUDO_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : isSnakesLadders
                    ? SNAKES_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                    : CPU_DIFFICULTY_META[preferredCpuDifficulty].description}
                </p>
              )}

              <button
                onClick={() =>
                  void startSoloGame(
                    preferredCpuDifficulty,
                    player?.nickname,
                    table.gameId,
                    isChess
                      ? preferredChessColor === 'w'
                        ? 0
                        : 1
                      : isOthello
                      ? preferredOthelloColor === 'B'
                        ? 0
                        : 1
                      : isConnectFour
                      ? preferredConnectFourColor === 'R'
                        ? 0
                        : 1
                      : isBlackjack
                      ? 1
                      : 0,
                    isBlackjack || isLudo || isSnakesLadders || isDomino || isColorCards
                      ? preferredBlackjackCpuCount
                      : undefined
                  )
                }
                className={`w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B5861D] hover:brightness-105 font-extrabold text-white shadow-md transition ${
                  device.isPhoneLandscape ? 'h-9 px-3 text-xs' : 'px-4 py-3 text-[15px]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                Main Solo VS CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
              </button>
            </div>

            {/* Bagian 3: Tonton (Spectate) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="text-xs sm:text-sm text-[#5C4B38]">
                Ingin melihat jalannya pertandingan terlebih dahulu?
              </span>
              <button
                onClick={() => void spectateTable(table.tableId)}
                className={`inline-flex items-center gap-1.5 rounded-xl bg-[#EFE6D6] hover:bg-[#E5D7BE] border border-[#D4C3A8] font-extrabold text-[#2E2318] transition ${
                  device.isPhoneLandscape ? 'h-8 px-3 text-xs' : 'px-4 py-2.5 text-sm'
                }`}
              >
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                Tonton Meja
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderRoomMapMenu = (compact: boolean) => (
    <div
      className={`absolute right-0 mt-1 rounded-2xl border border-[#D4AF37]/65 bg-[#FFFDF9]/95 backdrop-blur-md shadow-2xl space-y-1 text-[#241D15] ${
        device.isPhoneLandscape
          ? 'w-64 max-h-[calc(100dvh-3.5rem)] overflow-y-auto p-1.5'
          : compact
          ? 'w-64 max-h-[75dvh] overflow-y-auto p-2'
          : 'w-72 p-2.5 border-2'
      }`}
    >
      <div className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A6244]">
        Teleport Cepat Zona (Open-Plan)
      </div>
      {RESORT_ROOMS.map((room) => {
        const isCurrent = room.id === currentRoom;
        const isLockedByChips = room.isCasino && casinoChips <= 0;
        return (
          <button
            key={room.id}
            type="button"
            onClick={() => {
              setRoomMapOpen(false);
              if (!isCurrent) {
                void changeRoom(room.id);
              }
            }}
            className={`w-full flex items-center justify-between gap-2 rounded-xl text-left transition ${
              device.isPhoneLandscape ? 'min-h-[32px] px-2.5 py-1' : 'min-h-[42px] px-3 py-2'
            } ${
              isCurrent
                ? 'bg-[#241D15] text-[#FFFDF8]'
                : 'hover:bg-[#F3E9D6] text-[#241D15]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: room.accentColor }}
              />
              <div className="min-w-0">
                <div
                  className={`font-extrabold truncate flex items-center gap-1 ${
                    device.isPhoneLandscape ? 'text-[11px]' : 'text-xs sm:text-[13px]'
                  }`}
                >
                  <span>{room.name}</span>
                  {isLockedByChips && <Lock className="w-3 h-3 text-rose-500 shrink-0" />}
                </div>
                {!device.isPhoneLandscape && (
                  <div
                    className={`text-[10px] truncate ${
                      isCurrent ? 'text-amber-200/85' : 'text-[#6E5C49]'
                    }`}
                  >
                    {room.subtitle}
                  </div>
                )}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                isCurrent
                  ? 'bg-[#D4AF37]/25 text-[#FDE68A]'
                  : room.isCasino
                  ? isLockedByChips
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {isCurrent ? 'Di Sini' : room.isCasino ? 'Chip' : 'Gratis'}
            </span>
          </button>
        );
      })}
    </div>
  );

  const showMobileControls = Boolean(
    device.isTouchDevice &&
      !selectedTable &&
      !isTopUpModalOpen &&
      !securityBlockMessage &&
      !isEditingAvatar &&
      !isPauseMenuOpen &&
      !isLoungeGuideOpen &&
      !device.needsLandscapeLock
  );

  return (
    <div
      className={`pointer-events-none fixed inset-0 ${
        selectedTable || isLoungeGuideOpen ? 'z-50' : 'z-[25]'
      } flex flex-col justify-between ${
        device.isCompactHUD ? 'safe-area-hud' : 'p-4 sm:p-5'
      }`}
    >
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-3.5">
        {/* Top-Left: Identitas Ruangan Aktif + Saldo Chip Kasino ($40) */}
        {device.isCompactHUD ? (
          <div className="pointer-events-auto flex flex-wrap items-center gap-1">
            <div
              className={`inline-flex items-center bg-[#FFFDF9]/95 backdrop-blur-md border border-[#D4AF37]/60 shadow-md text-[#241D15] ${
                device.isPhoneLandscape
                  ? 'h-7 rounded-lg px-2 gap-1.5 text-[11px]'
                  : 'h-8 rounded-xl px-2.5 gap-2 text-xs'
              }`}
            >
              <MapPin
                className={
                  device.isPhoneLandscape
                    ? 'w-3 h-3 text-[#B8860B] shrink-0'
                    : 'w-3.5 h-3.5 text-[#B8860B] shrink-0'
                }
              />
              <span className="font-display font-extrabold tracking-tight text-[#1E1710] whitespace-nowrap">
                {roomMeta.shortName}
              </span>
              <span
                className={`rounded-full bg-[#1C6E52]/15 border border-[#1C6E52]/35 font-bold text-[#124B37] truncate ${
                  device.isPhoneLandscape
                    ? 'px-1.5 py-0 text-[10px] max-w-[74px]'
                    : 'px-2 py-0.5 text-[11px] max-w-[84px]'
                }`}
              >
                {player?.nickname || 'Tamu'}
              </span>
            </div>

            {showChipHud && (
              <button
                type="button"
                onClick={() => {
                  if (currentRoom === 'grand_atrium') setTopUpModalOpen(true);
                }}
                className={`backdrop-blur-md border shadow-md inline-flex items-center font-mono font-extrabold transition active:scale-95 ${
                  device.isPhoneLandscape
                    ? 'h-7 rounded-lg px-2 gap-1 text-[11px]'
                    : 'h-8 rounded-xl px-2.5 gap-1.5 text-xs'
                } ${
                  casinoChips <= 0
                    ? 'bg-rose-50/95 border-rose-400 text-rose-800'
                    : 'bg-[#241D15]/95 border-[#D4AF37]/75 text-[#FDE68A]'
                }`}
                title="Saldo Chip Kasino Simulasi (For Fun)"
              >
                <Coins className={device.isPhoneLandscape ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                <span>${casinoChips.toLocaleString('id-ID')}</span>
                {currentRoom === 'grand_atrium' && (
                  <PlusCircle
                    className={
                      device.isPhoneLandscape
                        ? 'w-3 h-3 text-emerald-400'
                        : 'w-3.5 h-3.5 text-emerald-400'
                    }
                  />
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col gap-2 min-w-0">
            <div className="rounded-2xl bg-[#FFFDF9]/95 backdrop-blur-md border-2 border-[#D4AF37]/55 px-4 py-2.5 shadow-xl text-[#241D15]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-base sm:text-lg font-extrabold tracking-tight text-[#1E1710]">
                  <MapPin className="w-4 h-4 text-[#B8860B]" />
                  {roomMeta.name}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                    roomMeta.isCasino
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  }`}
                >
                  {roomMeta.badgeText}
                </span>
                <span className="rounded-full bg-[#1C6E52]/15 border border-[#1C6E52]/35 px-3 py-0.5 text-[13px] font-extrabold text-[#124B37]">
                  {player?.nickname || 'Tamu'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#4F3F2E]">
                  <Users className="w-4 h-4 text-[#B8860B]" />
                  {overview ? `${overview.totalPlayers} Online` : 'Memuat...'}
                </span>

                {/* Saldo Chip Kasino tampil jelas di Grand Atrium & VIP Casino Room */}
                {showChipHud && (
                  <div
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1 font-mono text-sm font-black shadow-sm ${
                      casinoChips <= 0
                        ? 'bg-rose-50 border-rose-400 text-rose-700'
                        : 'bg-[#241D15] border-[#D4AF37]/80 text-[#FDE68A]'
                    }`}
                  >
                    <Coins className="w-4 h-4 text-[#FACC15]" />
                    <span>Chip: ${casinoChips.toLocaleString('id-ID')}</span>
                    {currentRoom === 'grand_atrium' && (
                      <button
                        type="button"
                        onClick={() => setTopUpModalOpen(true)}
                        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-2 py-0.5 font-sans text-[11px] font-extrabold text-[#041d14] transition"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Top Up
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!device.isTouchDevice && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#4F3F2E]">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#1E1710]">
                      WASD
                    </kbd>
                    Jalan
                  </span>
                  <span className="text-[#C4B297]">·</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#1E1710]">
                      Klik Kanan + Geser
                    </kbd>
                    Putar Kamera
                  </span>
                  <span className="text-[#C4B297]">·</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#1E1710]">
                      E / Klik
                    </kbd>
                    Kasir &amp; Meja Game
                  </span>
                  <span className="text-[#C4B297]">·</span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <kbd className="rounded-md bg-[#241D15] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#FACC15]">
                      ESC
                    </kbd>
                    Menu
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Top-Right: Peta/Teleport Ruangan, Fullscreen [⛶], & Menu */}
        {device.isCompactHUD ? (
          <div className="pointer-events-auto relative flex items-center gap-1">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCompactDrawerOpen(false);
                  setRoomMapOpen((v) => !v);
                }}
                className={`inline-flex items-center bg-[#241D15]/95 backdrop-blur-md border border-[#D4AF37]/65 font-extrabold text-[#FFFDF8] shadow-md transition active:scale-95 ${
                  device.isPhoneLandscape
                    ? 'h-7 rounded-lg px-2 gap-1 text-[11px]'
                    : 'h-8 rounded-xl px-2.5 gap-1.5 text-xs'
                }`}
                aria-label="Peta dan Teleport Ruangan"
              >
                <Compass
                  className={
                    device.isPhoneLandscape ? 'w-3.5 h-3.5 text-[#FACC15]' : 'w-4 h-4 text-[#FACC15]'
                  }
                />
                <span>Zona</span>
              </button>

              {roomMapOpen && renderRoomMapMenu(true)}
            </div>

            <FullscreenToggleButton variant="light" compact />

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setRoomMapOpen(false);
                  setCompactDrawerOpen((v) => !v);
                }}
                className={`inline-flex items-center justify-center bg-[#FFFDF9]/95 backdrop-blur-md border border-[#D4AF37]/60 text-[#241D15] shadow-md transition active:scale-95 ${
                  device.isPhoneLandscape ? 'h-7 w-7 rounded-lg' : 'h-8 w-8 rounded-xl'
                }`}
                aria-label="Menu Resort"
              >
                <MoreVertical
                  className={
                    device.isPhoneLandscape ? 'w-3.5 h-3.5 text-[#5C4B38]' : 'w-4 h-4 text-[#5C4B38]'
                  }
                />
              </button>

              {compactDrawerOpen && (
                <div
                  className={`absolute right-0 mt-1 rounded-2xl border border-[#D4AF37]/65 bg-[#FFFDF9]/95 backdrop-blur-md shadow-2xl space-y-1 text-[#241D15] overflow-y-auto ${
                    device.isPhoneLandscape
                      ? 'w-48 max-h-[calc(100dvh-3.5rem)] p-1.5'
                      : 'w-52 p-2 border-2'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCompactDrawerOpen(false);
                      setIsEditingAvatar(true);
                    }}
                    className={`w-full flex items-center gap-2 rounded-xl font-extrabold hover:bg-[#F3E9D6] text-left transition ${
                      device.isPhoneLandscape
                        ? 'min-h-[32px] px-2.5 py-1 text-[11px]'
                        : 'min-h-[40px] px-3 py-2 text-xs'
                    }`}
                  >
                    <UserCog className="w-3.5 h-3.5 text-[#B8860B]" />
                    Edit Avatar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompactDrawerOpen(false);
                      setLoungeGuideOpen(true);
                    }}
                    className={`w-full flex items-center gap-2 rounded-xl font-extrabold hover:bg-[#F3E9D6] text-left transition ${
                      device.isPhoneLandscape
                        ? 'min-h-[32px] px-2.5 py-1 text-[11px]'
                        : 'min-h-[40px] px-3 py-2 text-xs'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#1C6E52]" />
                    Cara Bermain
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompactDrawerOpen(false);
                      setPauseMenuOpen(true);
                    }}
                    className={`w-full flex items-center gap-2 rounded-xl font-extrabold hover:bg-[#F3E9D6] text-left transition ${
                      device.isPhoneLandscape
                        ? 'min-h-[32px] px-2.5 py-1 text-[11px]'
                        : 'min-h-[40px] px-3 py-2 text-xs'
                    }`}
                  >
                    <Menu className="w-3.5 h-3.5 text-[#5C4B38]" />
                    Menu Pause
                  </button>
                  <div className="my-1 border-t border-[#ECE1CE]" />
                  <button
                    type="button"
                    onClick={() => {
                      setCompactDrawerOpen(false);
                      backToHub();
                    }}
                    className={`w-full flex items-center gap-2 rounded-xl bg-rose-50 hover:bg-rose-100 font-extrabold text-rose-700 text-left transition ${
                      device.isPhoneLandscape
                        ? 'min-h-[32px] px-2.5 py-1 text-[11px]'
                        : 'min-h-[40px] px-3 py-2 text-xs'
                    }`}
                  >
                    <DoorOpen className="w-3.5 h-3.5 text-rose-600" />
                    Keluar / Avatar Studio
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto relative flex flex-nowrap shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRoomMapOpen(false);
                setIsEditingAvatar(true);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FFFDF9]/95 hover:bg-white backdrop-blur-md border-2 border-[#D4AF37]/55 px-3 py-2 text-xs xl:text-sm font-extrabold text-[#241D15] shadow-lg transition"
            >
              <UserCog className="w-4 h-4 text-[#B8860B] shrink-0" />
              Edit Avatar
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setRoomMapOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#241D15]/95 hover:bg-[#382D21] backdrop-blur-md border-2 border-[#D4AF37]/65 px-3 py-2 text-xs xl:text-sm font-extrabold text-[#FFFDF8] shadow-lg transition"
              >
                <Compass className="w-4 h-4 text-[#FACC15] shrink-0" />
                Teleport Zona
              </button>

              {roomMapOpen && renderRoomMapMenu(false)}
            </div>

            <button
              type="button"
              onClick={() => {
                setRoomMapOpen(false);
                setPauseMenuOpen(true);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FFFDF9]/95 hover:bg-white backdrop-blur-md border-2 border-[#D4C3A8] px-3 py-2 text-xs xl:text-sm font-extrabold text-[#241D15] shadow-lg transition"
              title="Buka Menu Pause (ESC)"
            >
              <Menu className="w-4 h-4 text-[#5C4B38] shrink-0" />
              <span>Menu</span>
            </button>

            <FullscreenToggleButton variant="light" />

            <button
              type="button"
              onClick={() => {
                setRoomMapOpen(false);
                backToHub();
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-600 hover:bg-rose-700 border-2 border-rose-400/70 px-3 py-2 text-xs xl:text-sm font-extrabold text-white shadow-lg transition"
              title="Keluar ke layar Avatar Studio / Menu Awal"
            >
              <DoorOpen className="w-4 h-4 shrink-0" />
              <span>Keluar</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Center: Floating Prompt Desktop saat Mendekati Meja, Portal Ruangan, atau Counter Top Up */}
      {!device.isTouchDevice && (
        <div className={`flex justify-center ${device.isPhoneLandscape ? 'pb-1' : 'pb-3'}`}>
          {nearbyInteractable &&
            !selectedTable &&
            !isTopUpModalOpen &&
            !securityBlockMessage &&
            !isEditingAvatar &&
            !isPauseMenuOpen && (
              <button
                type="button"
                onClick={() => triggerInteractable(nearbyInteractable)}
                className={`pointer-events-auto inline-flex items-center rounded-2xl bg-[#FFFDF9]/95 hover:bg-white border-2 border-[#D4AF37] font-extrabold text-[#1E1710] shadow-2xl backdrop-blur-md transition transform hover:scale-[1.02] ${
                  device.isPhoneLandscape
                    ? 'h-9 gap-2 px-3 text-xs'
                    : 'gap-3 px-5 py-3 text-sm sm:text-[15px]'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center rounded-lg bg-[#241D15] text-[#FACC15] font-mono font-black ${
                    device.isPhoneLandscape ? 'h-5 w-5 text-xs' : 'h-7 w-7 text-sm'
                  }`}
                >
                  E
                </span>
                <span>
                  [E] atau Klik — {nearbyInteractable.label} ({nearbyInteractable.sublabel})
                </span>
                <MousePointerClick
                  className={
                    device.isPhoneLandscape ? 'w-4 h-4 text-[#B8860B]' : 'w-5 h-5 text-[#B8860B]'
                  }
                />
              </button>
            )}
        </div>
      )}

      {/* Kontrol Sentuh Mengambang Khusus HP & Tablet (Floating WASD + E/Interaksi + FPV/TPV) */}
      <FloatingMobileControls
        visible={showMobileControls}
        nearbyInteractable={nearbyInteractable}
        loungeCameraMode={loungeCameraMode}
        isCompact={device.isCompactHUD}
        isPhoneLandscape={device.isPhoneLandscape}
        onInteractNearby={triggerInteractable}
        onToggleLoungeCamera={toggleLoungeCameraMode}
      />

      {/* Modal Aksi Meja */}
      {selectedTable && renderTableModal(selectedTable)}

      {/* Panduan Kontrol Grand Resort Hub */}
      <HowToPlayModal
        isOpen={isLoungeGuideOpen}
        gameId="casino-lounge"
        gameTitle="Grand Bright Resort Hub"
        subtitle={
          device.isTouchDevice
            ? 'Floating WASD · Pintu Portal Ruangan · Counter Top Up Simulasi'
            : 'WASD · Pintu Portal Ruangan · Peta Teleport · Counter Top Up Simulasi'
        }
        sections={loungeGuideSections}
        onClose={() => setLoungeGuideOpen(false)}
      />
    </div>
  );
};
