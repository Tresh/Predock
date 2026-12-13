import { BellOff, RotateCcw, TrendingDown, Trophy, X } from 'lucide-react';
import type { PositionData, RoundData } from '../lib/constants';
import {
  describeOutcome,
  formatDollarUsdc,
  formatRoundPriceCell,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';
import type { SettlementResultKind } from '../lib/winCelebration';

interface WinCelebrationModalProps {
  round: RoundData | null;
  resultKind: SettlementResultKind | null;
  position: PositionData | undefined;
  onClaim: (roundId: bigint) => Promise<void>;
  onClose: () => void;
  onDisablePopup: () => void;
}

export function WinCelebrationModal({
  round,
  resultKind,
  position,
  onClaim,
  onClose,
  onDisablePopup,
}: WinCelebrationModalProps) {
  if (!round || !resultKind || !position || position.amount <= 0n) return null;

  const isWin = resultKind === 'won';
  const isLoss = resultKind === 'lost';
  const isRefund = resultKind === 'refund';

  const iconBoxClass = isWin
    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
    : isLoss
      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
      : 'bg-slate-200/80 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300';

  const eyebrowClass = isWin
    ? 'text-emerald-600 dark:text-emerald-400'
    : isLoss
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-slate-500 dark:text-slate-400';

  const heading = isWin
    ? 'You Won'
    : isLoss
      ? 'You Lost'
      : 'Round Refunded';

  const amountText = formatDollarUsdc(position.amount);
  const sideText = sideLabel(position.side);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#111822] rounded-2xl p-5 flex flex-col gap-4 animate-round-swap">
        <div className="flex items-start justify-between gap-2">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconBoxClass}`}
          >
            {isWin ? (
              <Trophy className="w-5 h-5" />
            ) : isLoss ? (
              <TrendingDown className="w-5 h-5" />
            ) : (
              <RotateCcw className="w-5 h-5" />
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            aria-label="Close round result popup"
            className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <div className={`text-xs font-semibold ${eyebrowClass}`}>
            Round #{round.id.toString()} · {round.duration}s · {describeOutcome(round.outcome)}
          </div>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white tracking-tight">
            {heading}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isWin
              ? `Your ${sideText} call won.`
              : isLoss
                ? `Your ${sideText} call missed this round.`
                : `Your ${sideText} stake is ready to refund in full.`}
          </p>
        </div>

        <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#0B1117] p-3.5 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {isLoss ? 'Lost' : 'Stake'}
            </span>
            <span
              className={`font-mono font-semibold tabular-nums text-right ${
                isLoss
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {amountText} · {sideText}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Entry</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
              {formatRoundPriceCell(round.openPrice, round)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Settled</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right">
              {formatRoundPriceCell(round.closePrice, round)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          {isWin || isRefund ? (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
                void onClaim(round.id);
              }}
              className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
            >
              {isWin ? 'Claim Winnings' : 'Claim Refund'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
            >
              Close
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onDisablePopup();
            }}
            className="w-full min-h-[44px] text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>Turn off result popups</span>
          </button>
        </div>
      </div>
    </div>
  );
}
