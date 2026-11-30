import { useEffect } from 'react';
import { X } from 'lucide-react';
import { PREDICTION_MARKET_ADDRESS, type RoundData } from '../lib/constants';
import {
  describeOutcome,
  formatContractPrice,
  formatFeePercent,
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

  const recent10 = rounds.slice(0, 10);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin panel"
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs flex items-center justify-center p-3"
    >
      <div className="w-full max-w-lg max-h-[85dvh] bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
            Admin Overview
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin panel"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-4 text-xs">
          <div className="flex flex-col gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            <div>
              <div className="text-slate-500 dark:text-slate-400">PredictionMarket</div>
              <div className="font-mono text-slate-900 dark:text-white break-all">
                {PREDICTION_MARKET_ADDRESS}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">
                Price Adapter (priceAdapter())
              </div>
              <div className="font-mono text-slate-900 dark:text-white break-all">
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
              <div className="flex flex-col gap-1.5">
                {recent10.map((r) => (
                  <div
                    key={r.id.toString()}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        #{r.id.toString()} · {r.duration}s · {formatFeePercent(r.feeBps)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Open {formatContractPrice(r.openPrice)} / Close{' '}
                        {formatContractPrice(r.closePrice)}
                      </span>
                    </div>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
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
