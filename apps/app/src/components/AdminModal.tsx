import { useEffect } from 'react';
import { X } from 'lucide-react';
import { PREDICTION_MARKET_ADDRESS, type RoundData } from '../lib/constants';
import {
  describeOutcome,
  formatContractPrice,
  formatFeePercent,
  isHiddenEmptyRound,
} from '../lib/predictionMath';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  priceAdapterAddress: string;
  rounds: RoundData[];
  onLoadAdapter: () => Promise<void>;
}

export function AdminModal({
  open,
  onClose,
  priceAdapterAddress,
  rounds,
  onLoadAdapter,
}: AdminModalProps) {
  useEffect(() => {
    if (open) {
      void onLoadAdapter();
    }
  }, [open, onLoadAdapter]);

  if (!open) return null;

  const recent10 = rounds.filter((r) => !isHiddenEmptyRound(r)).slice(0, 10);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin panel"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3"
    >
      <div className="w-full max-w-lg max-h-[85dvh] bg-white dark:bg-[#141517] border border-slate-200/80 dark:border-white/[0.06] rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            Admin Overview
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin panel"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5 overflow-y-auto flex flex-col gap-4 text-xs">
          <div className="flex flex-col gap-2.5 bg-[#F4F6F8] dark:bg-[#0D0E10] rounded-xl p-3.5">
            <div>
              <div className="text-slate-500 dark:text-slate-400">PredictionMarket</div>
              <div className="font-mono text-slate-900 dark:text-white break-all mt-0.5">
                {PREDICTION_MARKET_ADDRESS}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                Price Adapter
              </div>
              <div className="font-mono text-slate-900 dark:text-white break-all mt-0.5">
                {priceAdapterAddress || 'Loading...'}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
              Recent 10 Rounds
            </h3>
            {recent10.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                No rounds recorded yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {recent10.map((r) => (
                  <div
                    key={r.id.toString()}
                    className="p-3 rounded-xl bg-[#F4F6F8] dark:bg-[#0D0E10] flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        #{r.id.toString()} · {r.duration}s · {formatFeePercent(r.feeBps)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Open {formatContractPrice(r.openPrice)} / Close{' '}
                        {formatContractPrice(r.closePrice)}
                      </span>
                    </div>
                    <span className="font-semibold text-green-600 dark:text-green-400 shrink-0">
                      {describeOutcome(r.outcome)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
