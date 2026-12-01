import type { MarketAsset } from '../lib/assets';
import type { RoundData } from '../lib/constants';
import { formatUsdPrice } from '../lib/poolChart';
import { assetHasOpenRound } from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';

interface AssetSelectorBarProps {
  assets: ReadonlyArray<MarketAsset>;
  selectedAssetId: number | null;
  pricesByAssetId: Record<number, number>;
  rounds: ReadonlyArray<Pick<RoundData, 'assetId' | 'status' | 'phase'>>;
  onSelectAsset: (assetId: number) => void;
}

export function AssetSelectorBar({
  assets,
  selectedAssetId,
  pricesByAssetId,
  rounds,
  onSelectAsset,
}: AssetSelectorBarProps) {
  return (
    <section
      aria-label="Markets"
      data-testid="asset-selector-bar"
      className="shrink-0 w-full bg-[#F4F6F8] dark:bg-[#0B1117] border-b border-slate-200 dark:border-slate-800 px-3 lg:px-5 py-1.5"
    >
      <div className="max-w-[1440px] mx-auto">
        {assets.length === 0 ? (
          <div
            data-testid="assets-empty-state"
            className="rounded-xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-500 dark:text-slate-400 text-center"
          >
            No markets configured. Set VITE_ASSETS to load markets.
          </div>
        ) : (
          <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar">
            {assets.map((asset) => {
              const isSelected = asset.id === selectedAssetId;
              const isOpen = assetHasOpenRound(rounds, asset.id);
              const price = pricesByAssetId[asset.id];

              return (
                <button
                  key={asset.id}
                  type="button"
                  data-testid={`asset-card-${asset.id}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    if (!isSelected) {
                      playTapSound();
                    }
                    onSelectAsset(asset.id);
                  }}
                  className={`shrink-0 flex-1 min-w-[132px] max-w-[230px] rounded-xl border px-2.5 py-1.5 text-left flex flex-col justify-between gap-0.5 transition-all cursor-pointer active:scale-[0.98] ${
                    isSelected
                      ? 'bg-slate-900 border-slate-900 text-white dark:bg-emerald-500/15 dark:border-emerald-400 dark:text-white shadow-2xs'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#111822] dark:hover:bg-slate-800/80 dark:border-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="font-display font-black text-xs sm:text-sm tracking-tight truncate">
                      {asset.ticker}
                    </span>

                    <span
                      data-testid={`asset-card-status-${asset.id}`}
                      className={`inline-flex items-center gap-1 text-[10px] font-bold whitespace-nowrap shrink-0 ${
                        isOpen
                          ? isSelected
                            ? 'text-emerald-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                          : isSelected
                            ? 'text-amber-300'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          isOpen ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      <span>{isOpen ? 'Live' : 'Next batch'}</span>
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2 min-w-0">
                    <span
                      data-testid={`asset-card-price-${asset.id}`}
                      className="font-mono font-bold text-xs tabular-nums whitespace-nowrap"
                    >
                      {price && price > 0 ? formatUsdPrice(price) : '--'}
                    </span>
                    <span
                      className={`text-[10px] truncate ${
                        isSelected
                          ? 'text-slate-300 dark:text-slate-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {asset.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
