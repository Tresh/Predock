import { BellOff, PartyPopper, RotateCcw, TrendingDown, Trophy, X } from 'lucide-react';
import type { PositionData, RoundData } from '../lib/constants';
import {
  describeOutcome,
  formatRoundPriceCell,
  formatUsdc,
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

  const borderClass = isWin
    ? 'border-emerald-500 dark:border-emerald-400'
    : isLoss
      ? 'border-rose-500 dark:border-rose-400'
      : 'border-amber-400 dark:border-amber-400';

  const iconBoxClass = isWin
    ? 'bg-emerald-100 dark:bg-emerald-500/20 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
    : isLoss
      ? 'bg-rose-100 dark:bg-rose-500/20 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-400'
      : 'bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400';

  const eyebrowClass = isWin
    ? 'text-emerald-700 dark:text-emerald-400'
    : isLoss
      ? 'text-rose-700 dark:text-rose-400'
      : 'text-amber-700 dark:text-amber-400';

  const heading = isWin
    ? 'You Won! Hurray!'
    : isLoss
      ? 'You Lost'
      : 'Round Refunded';

  const amountText = `${formatUsdc(position.amount)} USDC`;
  const sideText = sideLabel(position.side);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 bg-slate-900/55 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        className={`w-full max-w-sm bg-white dark:bg-[#111822] border-2 ${borderClass} rounded-3xl p-5 flex flex-col gap-3.5 shadow-2xl animate-round-swap`}
      >
        <div className="flex items-start justify-between gap-2">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}
          >
            {isWin ? (
              <Trophy className="w-6 h-6" />
            ) : isLoss ? (
              <TrendingDown className="w-6 h-6" />
            ) : (
              <RotateCcw className="w-6 h-6" />
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            aria-label="Close round result popup"
            className="min-h-[34px] min-w-[34px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <div className={`inline-flex items-center gap-1 text-xs font-bold ${eyebrowClass}`}>
            {isWin && <PartyPopper className="w-3.5 h-3.5" />}
            <span>
              Round #{round.id.toString()} · {round.duration}s · {describeOutcome(round.outcome)}
            </span>
          </div>
          <h2 className="font-display font-black text-2xl text-slate-900 dark:text-white tracking-tight">
            {heading}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isWin
              ? `Your ${sideText} prediction won.`
              : isLoss
                ? `Your ${sideText} prediction missed this round.`
                : `Your ${sideText} stake is ready to refund in full.`}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {isLoss ? 'Amount lost' : 'Amount staked'}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isLoss
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {amountText} · {sideText}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Entry price</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatRoundPriceCell(round.openPrice, round)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Exit price</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatRoundPriceCell(round.closePrice, round)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {isWin || isRefund ? (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
                void onClaim(round.id);
              }}
              className={`w-full min-h-[44px] rounded-xl font-display font-black text-sm cursor-pointer transition-colors ${
                isWin
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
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
              className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-black text-sm cursor-pointer transition-colors"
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
            className="w-full py-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BellOff className="w-3.5 h-3.5" />
            <span>Turn off result popups</span>
          </button>
        </div>
      </div>
    </div>
  );
}
