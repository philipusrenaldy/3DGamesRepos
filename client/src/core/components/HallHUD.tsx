import React, { useEffect, useState } from 'react';
import {
  Compass,
  Cpu,
  DoorOpen,
  Eye,
  Gamepad2,
  MapPin,
  Menu,
  MousePointerClick,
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
  CPU_DIFFICULTIES,
  CPU_DIFFICULTY_META,
  SEAT_WINDS,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import type { CpuDifficulty, SeatIndex, TableSummary } from '@3dgames/shared';
import { GAME_LABELS_ID, LOUNGE_ZONES } from '../scene/loungeLayout';
import { usePlatformStore } from '../usePlatformStore';
import { HowToPlayModal, HowToPlaySection } from './HowToPlayModal';

const LOUNGE_GUIDE_SECTIONS: HowToPlaySection[] = [
  {
    title: 'Navigasi di 3D Casino Lounge',
    accent: 'emerald',
    items: [
      'Gunakan tombol W, A, S, D atau tombol Panah untuk berjalan bebas menjelajahi 4 zona permainan.',
      'Klik Kanan + Geser untuk memutar sudut kamera di sekeliling avatar Anda, dan Scroll Wheel untuk Zoom.',
      'Gunakan tombol "Teleport Zona" di pojok kanan atas untuk berpindah cepat ke Mahjong, Blackjack, Capsa Banting, atau Catur.',
    ],
  },
  {
    title: 'Interaksi Meja & Menu ESC',
    accent: 'amber',
    items: [
      'Dekati meja mana pun lalu tekan [E] atau Klik Kiri langsung pada meja untuk memilih kursi Multiplayer, Solo VS CPU, atau Tonton.',
      'Klik "Edit Avatar" kapan saja untuk mengganti pakaian, rambut, atau kombinasi kacamata + topi secara real-time.',
      'Tekan [ESC] kapan saja untuk membuka Menu Pause / Keluar agar Anda tidak pernah terjebak di layar mana pun.',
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
  const player = usePlatformStore((s) => s.player);
  const overview = usePlatformStore((s) => s.overview);
  const nearbyTableId = usePlatformStore((s) => s.nearbyTableId);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const setSelectedLobbyTableId = usePlatformStore((s) => s.setSelectedLobbyTableId);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const setIsEditingAvatar = usePlatformStore((s) => s.setIsEditingAvatar);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const isLoungeGuideOpen = usePlatformStore((s) => s.isLoungeGuideOpen);
  const setLoungeGuideOpen = usePlatformStore((s) => s.setLoungeGuideOpen);
  const requestTeleport = usePlatformStore((s) => s.requestTeleport);
  const backToHub = usePlatformStore((s) => s.backToHub);

  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const preferredChessColor = usePlatformStore((s) => s.preferredChessColor);
  const setPreferredChessColor = usePlatformStore((s) => s.setPreferredChessColor);
  const preferredBlackjackCpuCount = usePlatformStore((s) => s.preferredBlackjackCpuCount);
  const setPreferredBlackjackCpuCount = usePlatformStore((s) => s.setPreferredBlackjackCpuCount);

  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const startSoloGame = usePlatformStore((s) => s.startSoloGame);
  const spectateTable = usePlatformStore((s) => s.spectateTable);

  const [teleportOpen, setTeleportOpen] = useState(false);

  const tables = overview?.tables ?? [];
  const nearbyTable = nearbyTableId
    ? tables.find((t) => t.tableId === nearbyTableId) ?? null
    : null;
  const selectedTable = selectedLobbyTableId
    ? tables.find((t) => t.tableId === selectedLobbyTableId) ?? null
    : null;

  // Keyboard shortcut [E] untuk berinteraksi dengan meja terdekat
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

      if (e.key === 'Escape' && teleportOpen) {
        setTeleportOpen(false);
        return;
      }

      if (
        (e.key === 'e' || e.key === 'E') &&
        !isEditingAvatar &&
        !selectedLobbyTableId &&
        !isPauseMenuOpen &&
        !isLoungeGuideOpen
      ) {
        if (nearbyTableId) {
          e.preventDefault();
          setSelectedLobbyTableId(nearbyTableId);
          setTeleportOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    nearbyTableId,
    selectedLobbyTableId,
    isEditingAvatar,
    isPauseMenuOpen,
    isLoungeGuideOpen,
    teleportOpen,
    setSelectedLobbyTableId,
  ]);

  const renderTableModal = (table: TableSummary) => {
    const badge = STATUS_BADGE[table.status];
    const gameLabel = GAME_LABELS_ID[table.gameId] ?? table.gameId;
    const isChess = table.gameId === CHESS_GAME_ID;
    const isBlackjack = table.gameId === BLACKJACK_GAME_ID;
    const isCapsa = table.gameId === CAPSA_BANTING_GAME_ID;
    const firstEmptySeat = table.seats.find((s) => s.playerId === null);

    return (
      <div
        className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#1F1912]/50 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        onClick={() => setSelectedLobbyTableId(null)}
      >
        <div
          className="w-full max-w-xl rounded-3xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Modal */}
          <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[#E7DAC4] bg-gradient-to-r from-[#FFFDF9] to-[#F5ECDC]">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#B08322] text-white shadow">
                <Gamepad2 className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-xl font-extrabold text-[#1E1710]">
                    {table.name}
                  </h3>
                  <span className="rounded-full bg-[#EFE5D4] border border-[#D4C3A8] px-3 py-0.5 text-[13px] font-bold text-[#5C462C]">
                    {gameLabel}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${badge.className}`}
                  >
                    {table.seatedCount}/{table.maxSeats} · {badge.label}
                  </span>
                </div>
                <p className="text-[13px] sm:text-sm text-[#5C4B38] mt-1 leading-snug">
                  Pilih kursi Multiplayer, main Solo VS CPU, atau tonton permainan meja ini.
                </p>
              </div>
            </div>
            <button
              onClick={() => setSelectedLobbyTableId(null)}
              className="rounded-xl p-2 text-[#5C4B38] hover:bg-[#EFE5D4] transition"
              aria-label="Tutup panel meja"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Modal */}
          <div className="p-5 sm:p-6 space-y-5 max-h-[76vh] overflow-y-auto">
            {/* Bagian 1: Duduk (Multiplayer) */}
            <div className="rounded-2xl border border-[#E5D7BF] bg-[#FAF6EE] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-extrabold uppercase tracking-wider text-[#165C43]">
                  1. Duduk (Multiplayer)
                </div>
                {firstEmptySeat && (
                  <button
                    onClick={() =>
                      void sitAtTable(table.tableId, firstEmptySeat.seatIndex as SeatIndex)
                    }
                    className="rounded-xl bg-[#1C6E52] hover:bg-[#155941] px-4 py-2 text-[13px] font-extrabold text-white shadow transition"
                  >
                    Duduk Cepat (Kursi {firstEmptySeat.seatIndex + 1})
                  </button>
                )}
              </div>

              <div className={`grid gap-2.5 ${isChess ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                {table.seats.map((seat) => {
                  const occupied = seat.playerId !== null;
                  const seatLabel = isChess
                    ? seat.seatIndex === 0
                      ? '♔ Putih'
                      : '♚ Hitam'
                    : isBlackjack
                    ? BLACKJACK_SEAT_LABELS_ID[seat.seatIndex]
                    : isCapsa
                    ? CAPSA_SEAT_LABELS_ID[seat.seatIndex]
                    : WIND_LABELS_ID[SEAT_WINDS[seat.seatIndex]];

                  return (
                    <button
                      key={seat.seatIndex}
                      disabled={occupied}
                      onClick={() => void sitAtTable(table.tableId, seat.seatIndex as SeatIndex)}
                      className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                        occupied
                          ? 'bg-[#EFE8DC] border-[#DDD0BC] text-[#5C4B38] cursor-default'
                          : 'bg-white hover:bg-emerald-50 border-emerald-400/80 text-[#144B37] shadow-sm cursor-pointer'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#8E661F] uppercase">
                        {seatLabel}
                      </div>
                      <div className="text-[13px] font-extrabold truncate mt-0.5">
                        {occupied ? seat.nickname : '+ Duduk Di Sini'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bagian 2: Main Solo VS CPU */}
            <div className="rounded-2xl border border-[#DFC793] bg-[#FFF9ED] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#8C5E0C]">
                  <Cpu className="w-4 h-4 text-[#B88014]" />
                  2. Main Solo VS CPU
                </div>

                {isChess && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-1 border border-[#D8C5A3]">
                    <button
                      type="button"
                      onClick={() => setPreferredChessColor('w')}
                      className={`rounded-lg px-3 py-1 text-[13px] font-bold transition ${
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
                      className={`rounded-lg px-3 py-1 text-[13px] font-bold transition ${
                        preferredChessColor === 'b'
                          ? 'bg-[#241D15] text-white shadow'
                          : 'text-[#5C4B38]'
                      }`}
                    >
                      ♚ Hitam
                    </button>
                  </div>
                )}

                {isBlackjack && (
                  <div className="inline-flex rounded-xl bg-[#EFE5D4] p-1 border border-[#D8C5A3]">
                    {([1, 2, 3] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setPreferredBlackjackCpuCount(cnt)}
                        className={`rounded-lg px-3 py-1 text-[13px] font-bold transition ${
                          preferredBlackjackCpuCount === cnt
                            ? 'bg-[#1D4E89] text-white shadow'
                            : 'text-[#5C4B38]'
                        }`}
                      >
                        +{cnt} CPU
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CPU_DIFFICULTIES.map((diff: CpuDifficulty) => {
                  const meta = CPU_DIFFICULTY_META[diff];
                  const active = preferredCpuDifficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setPreferredCpuDifficulty(diff)}
                      className={`rounded-xl border px-3 py-2 text-[13px] font-extrabold transition text-center ${
                        active
                          ? 'bg-[#241D15] border-[#241D15] text-white shadow'
                          : 'bg-white border-[#DFD2BC] text-[#4A3B2B] hover:bg-[#F5ECDC]'
                      }`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full mr-1.5"
                        style={{ backgroundColor: meta.accentColor }}
                      />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>

              <p className="text-[13px] sm:text-sm text-[#5A4835] leading-relaxed">
                {isChess
                  ? CHESS_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                  : isBlackjack
                  ? BLACKJACK_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                  : isCapsa
                  ? CAPSA_CPU_DIFFICULTY_DESCRIPTIONS[preferredCpuDifficulty]
                  : CPU_DIFFICULTY_META[preferredCpuDifficulty].description}
              </p>

              <button
                onClick={() =>
                  void startSoloGame(
                    preferredCpuDifficulty,
                    player?.nickname,
                    table.gameId,
                    isChess ? (preferredChessColor === 'w' ? 0 : 1) : isBlackjack ? 1 : 0,
                    isBlackjack ? preferredBlackjackCpuCount : undefined
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B5861D] hover:brightness-105 px-4 py-3 text-[15px] font-extrabold text-white shadow-md transition"
              >
                <Sparkles className="w-4 h-4" />
                Main Solo VS CPU ({CPU_DIFFICULTY_META[preferredCpuDifficulty].shortLabel})
              </button>
            </div>

            {/* Bagian 3: Tonton (Spectate) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[13px] sm:text-sm text-[#5C4B38]">
                Ingin melihat jalannya pertandingan terlebih dahulu?
              </span>
              <button
                onClick={() => void spectateTable(table.tableId)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#EFE6D6] hover:bg-[#E5D7BE] border border-[#D4C3A8] px-4 py-2.5 text-sm font-extrabold text-[#2E2318] transition"
              >
                <Eye className="w-4 h-4" />
                Tonton Meja
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Bar — Bersih, terang, tipografi tajam & mudah dibaca */}
      <div className="flex flex-wrap items-start justify-between gap-3.5">
        {/* Top-Left: Identitas Lounge & Kontrol Ringkas */}
        <div className="pointer-events-auto rounded-2xl bg-[#FFFDF9]/94 backdrop-blur-md border-2 border-[#D4AF37]/55 px-5 py-3 shadow-xl text-[#241D15]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#1E1710]">
              3D Casino Lounge
            </span>
            <span className="rounded-full bg-[#1C6E52]/14 border border-[#1C6E52]/35 px-3 py-0.5 text-[13px] font-extrabold text-[#124B37]">
              {player?.nickname || 'Tamu'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#4F3F2E]">
              <Users className="w-4 h-4 text-[#B8860B]" />
              {overview
                ? `${overview.totalPlayers} Online · ${overview.totalSeated}/${overview.maxSeats} Duduk`
                : 'Memuat...'}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] font-medium text-[#4F3F2E]">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-2 py-0.5 font-mono text-xs font-extrabold text-[#1E1710]">
                WASD
              </kbd>
              Jalan
            </span>
            <span className="text-[#C4B297]">·</span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-2 py-0.5 font-mono text-xs font-extrabold text-[#1E1710]">
                Klik Kanan + Geser
              </kbd>
              Putar Kamera
            </span>
            <span className="text-[#C4B297]">·</span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded-md bg-[#EFE5D4] border border-[#CEBC9D] px-2 py-0.5 font-mono text-xs font-extrabold text-[#1E1710]">
                E / Klik Meja
              </kbd>
              Interaksi
            </span>
            <span className="text-[#C4B297]">·</span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded-md bg-[#241D15] px-2 py-0.5 font-mono text-xs font-extrabold text-[#FACC15]">
                ESC
              </kbd>
              Menu
            </span>
          </div>
        </div>

        {/* Top-Right: Edit Avatar, Teleport Zona, Menu ESC, dan Tombol Tegas Keluar / Menu Awal */}
        <div className="pointer-events-auto relative flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTeleportOpen(false);
              setIsEditingAvatar(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FFFDF9]/95 hover:bg-white backdrop-blur-md border-2 border-[#D4AF37]/55 px-4 py-2.5 text-[13px] sm:text-sm font-extrabold text-[#241D15] shadow-lg transition"
          >
            <UserCog className="w-4 h-4 text-[#B8860B]" />
            Edit Avatar
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setTeleportOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#241D15]/95 hover:bg-[#382D21] backdrop-blur-md border-2 border-[#D4AF37]/65 px-4 py-2.5 text-[13px] sm:text-sm font-extrabold text-[#FFFDF8] shadow-lg transition"
            >
              <Compass className="w-4 h-4 text-[#FACC15]" />
              Teleport Zona
            </button>

            {teleportOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9]/98 backdrop-blur-md p-2.5 shadow-2xl space-y-1 text-[#241D15]">
                <button
                  type="button"
                  onClick={() => {
                    requestTeleport(0, 0, 0);
                    setTeleportOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold hover:bg-[#F3E9D6] text-left transition"
                >
                  <MapPin className="w-4 h-4 text-[#B8860B]" />
                  Atrium Tengah
                </button>
                {LOUNGE_ZONES.map((zone) => (
                  <button
                    key={zone.gameId}
                    type="button"
                    onClick={() => {
                      requestTeleport(zone.teleport.x, zone.teleport.z, zone.teleport.rotationY);
                      setTeleportOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold hover:bg-[#F3E9D6] text-left transition"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: zone.carpetColor }}
                      />
                      Zona {zone.shortTitle}
                    </span>
                    <span className="text-xs font-semibold text-[#6E5C49]">2 Meja</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setTeleportOpen(false);
              setPauseMenuOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF9]/95 hover:bg-white backdrop-blur-md border-2 border-[#D4C3A8] px-3.5 py-2.5 text-[13px] sm:text-sm font-extrabold text-[#241D15] shadow-lg transition"
            title="Buka Menu Pause (ESC)"
          >
            <Menu className="w-4 h-4 text-[#5C4B38]" />
            <span>Menu</span>
          </button>

          {/* Tombol Keluar / Menu Awal berwarna tegas di pojok kanan atas */}
          <button
            type="button"
            onClick={() => {
              setTeleportOpen(false);
              backToHub();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 border-2 border-rose-400/70 px-4 py-2.5 text-[13px] sm:text-sm font-extrabold text-white shadow-lg transition"
            title="Keluar dari Casino Lounge ke layar Avatar Studio / Menu Awal"
          >
            <DoorOpen className="w-4 h-4" />
            <span>Keluar / Menu Awal</span>
          </button>
        </div>
      </div>

      {/* Bottom-Center: Floating Prompt saat Mendekati Meja */}
      <div className="flex justify-center pb-3">
        {nearbyTable && !selectedTable && !isEditingAvatar && !isPauseMenuOpen && (
          <button
            type="button"
            onClick={() => setSelectedLobbyTableId(nearbyTable.tableId)}
            className="pointer-events-auto inline-flex items-center gap-3 rounded-2xl bg-[#FFFDF9]/96 hover:bg-white border-2 border-[#D4AF37] px-5 py-3.5 text-sm sm:text-[15px] font-extrabold text-[#1E1710] shadow-2xl backdrop-blur-md transition transform hover:scale-[1.02]"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#241D15] text-[#FACC15] font-mono text-sm font-black">
              E
            </span>
            <span>
              [E] atau Klik untuk Interaksi — {nearbyTable.name} (
              {GAME_LABELS_ID[nearbyTable.gameId] ?? nearbyTable.gameId}) ({nearbyTable.seatedCount}
              /{nearbyTable.maxSeats})
            </span>
            <MousePointerClick className="w-5 h-5 text-[#B8860B]" />
          </button>
        )}
      </div>

      {/* Modal Aksi Meja */}
      {selectedTable && renderTableModal(selectedTable)}

      {/* Panduan Kontrol Casino Lounge (dari Menu ESC -> Cara Bermain) */}
      <HowToPlayModal
        isOpen={isLoungeGuideOpen}
        gameId="casino-lounge"
        gameTitle="3D Casino Lounge"
        subtitle="Kontrol karakter WASD · Kamera Klik Kanan · Interaksi Meja · Menu ESC"
        sections={LOUNGE_GUIDE_SECTIONS}
        onClose={() => setLoungeGuideOpen(false)}
      />
    </div>
  );
};
