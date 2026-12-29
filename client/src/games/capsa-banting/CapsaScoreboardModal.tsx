import React from 'react';
import { Award, Crown, LogOut, RotateCcw, Sparkles, X } from 'lucide-react';
import { CARD_SUIT_SYMBOLS, CPU_DIFFICULTY_META } from '@3dgames/shared';
import type { CapsaClientState, SeatIndex, TableSummary } from '@3dgames/shared';

interface CapsaScoreboardModalProps {
  table: TableSummary;
  state: CapsaClientState;
  viewerSeat: SeatIndex | null;
  isRoundEnd: boolean;
  onClose: () => void;
  onStartNextRound: () => void;
  onLeaveTable: () => void;
}

export const CapsaScoreboardModal: React.FC<CapsaScoreboardModalProps> = ({
  table,
  state,
  viewerSeat,
  isRoundEnd,
  onClose,
  onStartNextRound,
  onLeaveTable,
}) => {
  const summary = state.roundSummary;

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl sm:rounded-3xl border border-cyan-400/40 bg-[#07181e]/95 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-2.5 sm:py-4 border-b border-white/10 bg-gradient-to-r from-cyan-950/90 via-[#0a232b] to-amber-950/50">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-amber-400/20 border border-amber-400/45 text-amber-300">
              {isRoundEnd ? <Crown className="w-4 h-4 sm:w-5 sm:h-5" /> : <Award className="w-4 h-4 sm:w-5 sm:h-5" />}
            </div>
            <div>
              <h3 className="text-sm sm:text-lg font-extrabold text-white">
                {isRoundEnd && summary
                  ? `Ronde ${summary.roundNumber} Selesai — ${summary.winnerNickname} Menang!`
                  : `Papan Skor — ${table.name}`}
              </h3>
              <p className="text-[11px] sm:text-xs text-cyan-200/80">
                {isRoundEnd && summary
                  ? `Kartu penutup: ${summary.winningCombo.label} · Penalti 2× jika sisa ≥ 10 kartu atau masih memegang angka 2`
                  : `Ronde ${state.roundNumber} sedang berlangsung`}
              </p>
            </div>
          </div>

          {!isRoundEnd && (
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
              aria-label="Tutup skor"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-6 space-y-2.5 sm:space-y-3 overflow-y-auto">
          {summary ? (
            summary.rows.map((row) => {
              const seatMeta = state.seats[row.seatIndex];
              const isMe = viewerSeat === row.seatIndex;
              return (
                <div
                  key={row.seatIndex}
                  className={`rounded-2xl border p-4 transition ${
                    row.isWinner
                      ? 'border-amber-400/65 bg-amber-500/10'
                      : isMe
                      ? 'border-cyan-400/45 bg-cyan-500/10'
                      : 'border-white/10 bg-black/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {row.isWinner && <Sparkles className="w-4 h-4 text-amber-300" />}
                      <span className="font-bold text-sm sm:text-base text-white">
                        {row.nickname}
                      </span>
                      {isMe && (
                        <span className="rounded bg-cyan-500/25 border border-cyan-400/40 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                          Anda
                        </span>
                      )}
                      {seatMeta?.isBot && seatMeta.botDifficulty && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                          CPU {CPU_DIFFICULTY_META[seatMeta.botDifficulty].shortLabel}
                        </span>
                      )}
                      {row.isWinner ? (
                        <span className="rounded-full bg-amber-400/25 border border-amber-300/60 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                          JUARA RONDE
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">
                          Sisa {row.remainingCount} kartu
                          {row.multiplier === 2 && (
                            <span className="ml-1.5 rounded bg-rose-500/25 border border-rose-400/50 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                              2× ({row.penaltyReasons.join(' & ')})
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 font-mono">
                      <span
                        className={`text-sm font-extrabold ${
                          row.roundDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {row.roundDelta >= 0 ? `+${row.roundDelta}` : row.roundDelta}
                      </span>
                      <div className="text-right pl-3 border-l border-white/10">
                        <div className="text-[9px] uppercase text-slate-400">Total</div>
                        <div className="text-sm font-extrabold text-white">
                          {row.totalScore >= 0 ? `+${row.totalScore}` : row.totalScore}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sisa kartu lawan di akhir ronde */}
                  {!row.isWinner && row.remainingCards.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {row.remainingCards.map((card) => {
                        const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
                        const isTwo = card.rank === '2';
                        return (
                          <span
                            key={card.id}
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold border ${
                              isTwo
                                ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                                : 'bg-[#f8f5ec] border-slate-300'
                            } ${!isTwo ? (isRed ? 'text-red-600' : 'text-slate-900') : ''}`}
                          >
                            {card.rank}
                            {CARD_SUIT_SYMBOLS[card.suit]}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {state.seats.map((seat) => (
                <div
                  key={seat.seatIndex}
                  className={`rounded-2xl border p-4 flex items-center justify-between ${
                    viewerSeat === seat.seatIndex
                      ? 'border-cyan-400/50 bg-cyan-500/10'
                      : 'border-white/10 bg-black/25'
                  }`}
                >
                  <div>
                    <div className="font-bold text-sm text-white">
                      {seat.nickname || `Kursi ${seat.seatIndex + 1}`}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Menang: {seat.roundsWon} ronde · Sisa: {seat.handCount} kartu
                    </div>
                  </div>
                  <div className="font-mono text-lg font-extrabold text-emerald-300">
                    {seat.score >= 0 ? `+${seat.score}` : seat.score}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 py-2.5 sm:py-4 border-t border-white/10 bg-black/30">
          <button
            onClick={onLeaveTable}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 transition"
          >
            <LogOut className="w-4 h-4" />
            Kembali ke Hall
          </button>

          <div className="flex items-center gap-2">
            {isRoundEnd && viewerSeat !== null ? (
              <button
                onClick={onStartNextRound}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-[#041d22] shadow-lg transition"
              >
                <RotateCcw className="w-4 h-4" />
                Mulai Ronde Berikutnya
              </button>
            ) : (
              <button
                onClick={onClose}
                className="rounded-xl bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-xs font-bold text-[#041c21] transition"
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
