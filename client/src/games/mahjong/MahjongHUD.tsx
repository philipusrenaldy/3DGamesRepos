import React, { useEffect, useState } from 'react';
import {
  Award,
  Bot,
  Clock,
  Eye,
  Home,
  Layers,
  LogOut,
  Send,
  Sparkles,
} from 'lucide-react';
import { SEAT_WINDS, WIND_LABELS_ID } from '@3dgames/shared';
import type { MahjongClientState, SeatIndex } from '@3dgames/shared';
import type { ClientTableHUDProps } from '../../core/gameClientRegistry';
import { TableChat } from '../../core/components/TableChat';
import { ScoreboardModal } from './ScoreboardModal';
import { getTileFaceDataUrl } from './tileTextures';

export const MahjongHUD: React.FC<ClientTableHUDProps> = ({
  table,
  viewerSeat,
  isSpectator,
  gameState,
  chatMessages,
  selectedTileId,
  onSelectTile,
  onAction,
  onFillBots,
  onStartNextRound,
  onLeaveTable,
  onBackToHub,
  onSendChat,
}) => {
  const state = gameState as MahjongClientState | null;
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(0);

  useEffect(() => {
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
  }, [state?.turnDeadline]);

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isWaiting = !state || state.phase === 'waiting';

  const isMyDiscardTurn =
    viewerSeat !== null &&
    isPlaying &&
    state?.subPhase === 'discard' &&
    state.currentTurn === viewerSeat;

  const claims = state?.availableClaims ?? null;
  const currentTurnSeat = state?.currentTurn ?? 0;
  const currentTurnInfo = table.seats[currentTurnSeat];
  const progressPct = state?.turnDurationMs
    ? Math.min(100, (timeLeftMs / state.turnDurationMs) * 100)
    : 0;
  const secondsLeft = Math.ceil(timeLeftMs / 1000);

  const myHand = viewerSeat !== null ? state?.seats[viewerSeat]?.hand ?? [] : [];
  const selectedTile = myHand.find((t) => t.id === selectedTileId) || null;
  const canFillBots = table.seatedCount < table.maxSeats;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl bg-[#071611]/88 backdrop-blur-md border border-emerald-400/25 px-3.5 py-2 shadow-xl">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{table.name}</span>
              <span className="text-[11px] font-medium text-amber-300">
                {isPlaying ? `Ronde ${state.roundNumber}` : isRoundEnd ? 'Ronde Selesai' : 'Menunggu'}
              </span>
              {isSpectator && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                  <Eye className="w-3 h-3" />
                  Penonton
                </span>
              )}
            </div>
            {isPlaying && (
              <div className="flex items-center gap-3 text-[11px] text-slate-300 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Layers className="w-3 h-3 text-emerald-400" />
                  Wall: <strong className="text-white font-mono">{state.wallRemaining}</strong>
                </span>
                <span>
                  Giliran:{' '}
                  <strong className={isMyDiscardTurn ? 'text-amber-300' : 'text-emerald-200'}>
                    {isMyDiscardTurn
                      ? 'Anda'
                      : `${currentTurnInfo?.nickname || WIND_LABELS_ID[SEAT_WINDS[currentTurnSeat]]}`}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Timer Giliran */}
          {isPlaying && state.turnDeadline && (
            <div className="flex items-center gap-2 pl-3 border-l border-white/10">
              <Clock
                className={`w-4 h-4 ${secondsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-amber-300'}`}
              />
              <div className="w-20">
                <div className="flex justify-between text-[10px] font-mono mb-0.5">
                  <span className="text-slate-400">
                    {state.subPhase === 'claim' ? 'Klaim' : 'Waktu'}
                  </span>
                  <span className={secondsLeft <= 5 ? 'text-rose-300 font-bold' : 'text-amber-200'}>
                    {secondsLeft}d
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      secondsLeft <= 5 ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tombol Kontrol Kanan Atas */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {canFillBots && (
            <button
              onClick={() => onFillBots(table.tableId)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs font-bold text-[#051a12] shadow-lg transition"
            >
              <Bot className="w-3.5 h-3.5" />
              Isi dengan Bot AI
            </button>
          )}

          {state && (
            <button
              onClick={() => setShowScoreboard(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/88 hover:bg-[#112e24] backdrop-blur-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 shadow-lg transition"
            >
              <Award className="w-3.5 h-3.5 text-amber-400" />
              Skor
            </button>
          )}

          <button
            onClick={onLeaveTable}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/88 hover:bg-[#112e24] backdrop-blur-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 shadow-lg transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Ke Hall
          </button>

          <button
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#071611]/88 hover:bg-[#112e24] backdrop-blur-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 shadow-lg transition"
          >
            <Home className="w-3.5 h-3.5" />
            Hub
          </button>
        </div>
      </div>

      {/* Bottom Area: Chat (Left) & Contextual Actions (Center) */}
      <div className="flex flex-col-reverse md:flex-row md:items-end justify-between gap-3">
        <TableChat messages={chatMessages} onSend={onSendChat} />

        {/* Contextual Action Bar */}
        <div className="pointer-events-auto flex-1 flex justify-center md:justify-center">
          {/* Status Menunggu */}
          {isWaiting && (
            <div className="rounded-2xl bg-[#071611]/92 backdrop-blur-md border border-amber-400/35 px-5 py-3 shadow-2xl flex flex-wrap items-center gap-3">
              <div className="text-xs text-amber-200 font-medium">
                Menunggu pemain lain ({table.seatedCount}/{table.maxSeats})...
              </div>
              {canFillBots && (
                <button
                  onClick={() => onFillBots(table.tableId)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-1.5 text-xs font-bold text-[#1f1603] transition"
                >
                  <Bot className="w-3.5 h-3.5" />
                  Isi dengan Bot AI
                </button>
              )}
            </div>
          )}

          {/* Panel Klaim (Hu / Kong / Pong / Chow / Pass) */}
          {isPlaying && claims && claims.length > 0 && state.lastDiscard && (
            <div className="rounded-2xl bg-[#0a2219]/95 backdrop-blur-md border-2 border-amber-400/70 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
              <div className="flex items-center gap-2 pr-2 border-r border-white/15">
                <img
                  src={getTileFaceDataUrl(state.lastDiscard.tile.code)}
                  alt={state.lastDiscard.tile.code}
                  className="w-8 h-11 rounded border border-amber-300 shadow"
                />
                <div className="text-xs leading-tight">
                  <div className="font-bold text-amber-300">Opsi Klaim!</div>
                  <div className="text-slate-300 text-[10px]">
                    Sisa {secondsLeft} detik
                  </div>
                </div>
              </div>

              {claims.map((opt) => {
                if (opt.type === 'hu') {
                  return (
                    <button
                      key="hu"
                      onClick={() => onAction({ type: 'claim', claimType: 'hu' })}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 px-4 py-2 text-xs font-extrabold text-white shadow-lg animate-pulse"
                    >
                      <Sparkles className="w-4 h-4" />
                      HU! (MENANG)
                    </button>
                  );
                }
                if (opt.type === 'kong') {
                  return (
                    <button
                      key="kong"
                      onClick={() => onAction({ type: 'claim', claimType: 'kong' })}
                      className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3.5 py-2 text-xs font-bold text-white shadow"
                    >
                      KONG
                    </button>
                  );
                }
                if (opt.type === 'pong') {
                  return (
                    <button
                      key="pong"
                      onClick={() => onAction({ type: 'claim', claimType: 'pong' })}
                      className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-[#051a12] shadow"
                    >
                      PONG
                    </button>
                  );
                }
                if (opt.type === 'chow' && opt.chowCombos) {
                  return opt.chowCombos.map((combo, idx) => (
                    <button
                      key={`chow-${idx}`}
                      onClick={() =>
                        onAction({ type: 'claim', claimType: 'chow', chowTileIds: combo })
                      }
                      className="rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-bold text-white shadow"
                    >
                      CHOW{opt.chowCombos!.length > 1 ? ` #${idx + 1}` : ''}
                    </button>
                  ));
                }
                return null;
              })}

              <button
                onClick={() => onAction({ type: 'claim', claimType: 'pass' })}
                className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-semibold text-slate-200"
              >
                PASS
              </button>
            </div>
          )}

          {/* Panel Aksi Giliran Buang */}
          {isMyDiscardTurn && (!claims || claims.length === 0) && (
            <div className="rounded-2xl bg-[#071611]/92 backdrop-blur-md border border-emerald-400/40 px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-2.5">
              {selectedTile ? (
                <>
                  <img
                    src={getTileFaceDataUrl(selectedTile.code)}
                    alt={selectedTile.code}
                    className="w-7 h-10 rounded border border-emerald-300"
                  />
                  <button
                    onClick={() => {
                      onAction({ type: 'discard', tileId: selectedTile.id });
                      onSelectTile(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-bold text-[#1f1603] shadow transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Buang Ubin
                  </button>
                </>
              ) : (
                <span className="text-xs text-emerald-200">
                  Giliran Anda — Klik ubin 2x (atau pilih lalu klik Buang)
                </span>
              )}

              {state.canSelfHu && (
                <button
                  onClick={() => onAction({ type: 'self_hu' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:brightness-110 px-4 py-2 text-xs font-extrabold text-white shadow-lg animate-pulse"
                >
                  <Sparkles className="w-4 h-4" />
                  HU! (TSUMO)
                </button>
              )}

              {state.concealedKongCodes.map((code) => (
                <button
                  key={code}
                  onClick={() => onAction({ type: 'concealed_kong', tileCode: code })}
                  className="rounded-xl bg-purple-500 hover:bg-purple-400 px-3 py-2 text-xs font-bold text-white shadow"
                >
                  KONG ({code.toUpperCase()})
                </button>
              ))}
            </div>
          )}

          {/* Status menunggu saat klaim pemain lain */}
          {isPlaying && state.subPhase === 'claim' && (!claims || claims.length === 0) && (
            <div className="rounded-2xl bg-[#071611]/85 backdrop-blur-md border border-white/15 px-4 py-2 text-xs text-slate-300 shadow-lg">
              {state.hasRespondedClaim
                ? 'Menunggu respons klaim pemain lain...'
                : 'Pemain lain sedang mempertimbangkan klaim...'}
            </div>
          )}
        </div>

        {/* Spacer agar bar tengah simetris di desktop */}
        <div className="hidden md:block w-72 shrink-0" />
      </div>

      {/* Modal Skor / Akhir Ronde */}
      {state && (isRoundEnd || showScoreboard) && (
        <ScoreboardModal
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
