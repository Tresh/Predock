import { useEffect } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { findAssetById, type MarketAsset } from '../lib/assets';
import { Side, type PositionData, type RoundData } from '../lib/constants';
import {
  formatDollarUsdc,
  formatRoundPriceCell,
  sideLabel,
} from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';
import { computePositionPayoutUsdc } from '../lib/walletHistory';
import type { SettlementResultKind } from '../lib/winCelebration';

interface WinCelebrationModalProps {
  assets: ReadonlyArray<MarketAsset>;
  round: RoundData | null;
  resultKind: SettlementResultKind | null;
  position: PositionData | undefined;
  onClaim: (roundId: bigint) => Promise<void>;
  onClose: () => void;
  onDisablePopup: () => void;
}

export function WinCelebrationModal({
  assets,
  round,
  resultKind,
  position,
  onClaim,
  onClose,
  onDisablePopup,
}: WinCelebrationModalProps) {
  useEffect(() => {
    if (!round || !resultKind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [round, resultKind, onClose]);

  if (!round || !resultKind || !position || position.amount <= 0n) return null;

  const isWin = resultKind === 'won';
  const isLoss = resultKind === 'lost';
  const isRefund = resultKind === 'refund';

  const ticker = findAssetById(assets, round.assetId)?.ticker ?? `#${round.assetId}`;
  const isUp = position.side === Side.Up;
  const sideText = sideLabel(position.side);
  const stakeText = formatDollarUsdc(position.amount);
  const payout = computePositionPayoutUsdc(round, position);
  const payoutAmount = payout ?? position.amount;
  const payoutText = formatDollarUsdc(payoutAmount);

  const openPriceText = formatRoundPriceCell(round.openPrice, round);
  const closePriceText = formatRoundPriceCell(round.closePrice, round);
  const hasPrices = round.openPrice > 0n && round.closePrice > 0n;

  const refundReason =
    round.upPool === 0n || round.downPool === 0n
      ? 'Only one side entered'
      : round.openPrice === 0n || round.closePrice === 0n
        ? 'Settled without prices'
        : 'Tie round';

  const heading = isWin ? 'You won' : isLoss ? 'Round lost' : 'Refunded';
  const heroAmount = isWin ? payoutText : isLoss ? `-${stakeText}` : payoutText;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <button
        type="button"
        aria-label="Close round result"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div className="relative z-10 w-full sm:max-w-sm bg-white dark:bg-[#111822] rounded-t-3xl sm:rounded-2xl px-5 pt-4 pb-5 flex flex-col gap-4 animate-round-swap">
        {/* Top row: market & round context + close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-display font-bold text-slate-900 dark:text-white">
              {ticker}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">#{round.id.toString()}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            aria-label="Close round result popup"
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/[0.06] text-slate-500 dark:text-slate-400 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main outcome & amount */}
        <div className="flex items-baseline justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white tracking-tight">
              {heading}
            </h2>
            <div className="flex items-center gap-1.5 text-xs">
              <span
                className={`inline-flex items-center gap-0.5 font-display font-bold ${
                  isUp
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isUp ? (
                  <ArrowUp className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <ArrowDown className="w-3 h-3" aria-hidden="true" />
                )}
                {sideText}
              </span>
              <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                {isRefund ? refundReason : `Stake ${stakeText}`}
              </span>
            </div>
          </div>

          <div
            className={`font-display font-bold text-2xl tabular-nums text-right whitespace-nowrap ${
              isWin
                ? 'text-emerald-600 dark:text-emerald-400'
                : isLoss
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {heroAmount}
          </div>
        </div>

        {/* Price summary */}
        {hasPrices && (
          <div className="rounded-xl bg-[#F4F6F8] dark:bg-[#0B1117] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Price</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums text-right whitespace-nowrap">
              {openPriceText} → {closePriceText}
            </span>
          </div>
        )}

        {/* Primary action */}
        <div className="flex flex-col gap-1">
          {isWin ? (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
                void onClaim(round.id);
              }}
              className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
            >
              Claim {payoutText}
            </button>
          ) : isRefund ? (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
                void onClaim(round.id);
              }}
              className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
            >
              Claim {payoutText} refund
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onClose();
              }}
              className="w-full min-h-[48px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.12] text-slate-900 dark:text-white font-display font-bold text-sm cursor-pointer transition-colors"
            >
              Done
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onDisablePopup();
            }}
            className="w-full min-h-[44px] text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
          >
            Mute popups
          </button>
        </div>
      </div>
    </div>
  );
}
