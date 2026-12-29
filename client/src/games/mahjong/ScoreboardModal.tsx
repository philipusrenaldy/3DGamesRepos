import React from 'react';
import { Award, Play, Trophy, X } from 'lucide-react';
import { SEAT_WINDS, WIND_LABELS_ID } from '@3dgames/shared';
import type { MahjongClientState, SeatIndex, TableSummary } from '@3dgames/shared';
import { getTileFaceDataUrl } from './tileTextures';

interface ScoreboardModalProps {
  table: TableSummary;
  state: MahjongClientState;
  viewerSeat: SeatIndex | null;
  isRoundEnd: boolean;
  onClose?: () => void;
  onStartNextRound?: () => void;
  onLeaveTable: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  table,
  state,
  viewerSeat,
  isRoundEnd,
  onClose,
  onStartNextRound,
  onLeaveTable,
}) => {
  const result = state.roundResult;
  const winnerSeat = result?.winnerSeat ?? null;
  const winnerInfo = winnerSeat !== null ? table.seats[winnerSeat] : null;
  const loserInfo =
    result?.loserSeat !== null && result?.loserSeat !== undefined
      ? table.seats[result.loserSeat]
      : null;
  const winnerHand = winnerSeat !== null ? state.seats[winnerSeat]?.hand ?? [] : [];
  const winnerMelds = winnerSeat !== null ? state.seats[winnerSeat]?.melds ?? [] : [];

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-2xl sm:rounded-3xl border border-amber-400/40 bg-[#0b1f18]/95 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-2.5 sm:py-4 border-b border-white/10 bg-gradient-to-r from-emerald-900/60 to-amber-900/30">
          <div className="flex items-center gap-2.5">
            {isRoundEnd ? (
              <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0" />
            ) : (
              <Award className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-400 shrink-0" />
            )}
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                {isRoundEnd
                  ? result?.reason === 'wall_draw'
                    ? `Ronde ${state.roundNumber} Berakhir Seri`
                    : `${winnerInfo?.nickname || 'Pemain'} Menang (HU)!`
                  : `Papan Skor — ${table.name}`}
              </h3>
              <p className="text-[11px] sm:text-xs text-emerald-200/75">
                {isRoundEnd
                  ? result?.reason === 'hu_self'
                    ? 'Menang Ambil Sendiri (Tsumo)'
                    : result?.reason === 'hu_discard'
                    ? `Menang Klaim Buangan (Ron) dari ${loserInfo?.nickname || 'pemain'}`
                    : 'Ubin wall telah habis.'
                  : `Ronde ${state.roundNumber || 1} sedang berlangsung`}
              </p>
            </div>
          </div>

          {!isRoundEnd && onClose && (
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-6 space-y-3 sm:space-y-5 overflow-y-auto">
          {/* Winning Hand Preview */}
          {isRoundEnd && winnerSeat !== null && (
            <div className="rounded-2xl border border-emerald-400/25 bg-black/30 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 mb-2">
                Susunan Tangan Pemenang
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {winnerHand.map((tile) => (
                  <img
                    key={tile.id}
                    src={getTileFaceDataUrl(tile.code)}
                    alt={tile.code}
                    className={`w-7 h-9 rounded-sm shadow border ${
                      result?.winningTile?.id === tile.id
                        ? 'border-amber-400 ring-1 ring-amber-400'
                        : 'border-slate-300/60'
                    }`}
                  />
                ))}
                {winnerMelds.map((meld, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-0.5 ml-2 pl-2 border-l border-white/15"
                  >
                    {meld.tiles.map((tile) => (
                      <img
                        key={tile.id}
                        src={getTileFaceDataUrl(tile.code)}
                        alt={tile.code}
                        className="w-6 h-8 rounded-sm shadow border border-emerald-300/60"
                      />
                    ))}
                  </div>
                ))}
              </div>
              {result?.bonuses && result.bonuses.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {result.bonuses.map((b, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-amber-400/15 border border-amber-400/35 px-2.5 py-0.5 text-[11px] font-medium text-amber-200"
                    >
                      {b.label} (+{b.points})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Standings */}
          <div className="space-y-2">
            {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
              const seat = table.seats[seatIdx];
              const delta = isRoundEnd ? result?.scoreDeltas?.[seatIdx] ?? 0 : 0;
              const score = state.seats[seatIdx]?.score ?? seat.score;
              const isWinner = isRoundEnd && winnerSeat === seatIdx;
              const isMe = viewerSeat === seatIdx;

              return (
                <div
                  key={seatIdx}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                    isWinner
                      ? 'bg-amber-500/15 border-amber-400/50'
                      : isMe
                      ? 'bg-emerald-500/10 border-emerald-400/35'
                      : 'bg-black/25 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-16 text-xs font-semibold text-amber-300">
                      {WIND_LABELS_ID[SEAT_WINDS[seatIdx]]}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {seat.nickname || 'Kosong'}
                      {isMe && (
                        <span className="ml-1.5 text-[10px] font-medium text-emerald-300">
                          (Anda)
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-sm">
                    {isRoundEnd && (
                      <span
                        className={`text-xs font-bold ${
                          delta > 0
                            ? 'text-emerald-300'
                            : delta < 0
                            ? 'text-rose-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                    <span className="font-bold text-white w-12 text-right">{score}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              onClick={onLeaveTable}
              className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 transition"
            >
              Kembali ke 3D Hall
            </button>

            {isRoundEnd && viewerSeat !== null && onStartNextRound && (
              <button
                onClick={onStartNextRound}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-2 text-xs font-bold text-[#051a12] shadow-lg transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Ronde Berikutnya
              </button>
            )}

            {!isRoundEnd && onClose && (
              <button
                onClick={onClose}
                className="rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-[#051a12] transition"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
