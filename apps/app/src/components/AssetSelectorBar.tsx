import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import type { MarketAsset } from '../lib/assets';
import type { RoundData } from '../lib/constants';
import { assetHasOpenRound } from '../lib/predictionMath';
import { playTapSound } from '../lib/soundEffects';

interface AssetSelectorBarProps {
  assets: ReadonlyArray<MarketAsset>;
  selectedAssetId: number | null;
  rounds: ReadonlyArray<
    Pick<RoundData, 'assetId' | 'status' | 'phase' | 'upPool' | 'downPool'>
  >;
  onSelectAsset: (assetId: number) => void;
}

export function AssetSelectorBar({
  assets,
  selectedAssetId,
  rounds,
  onSelectAsset,
}: AssetSelectorBarProps) {
  const [allOpen, setAllOpen] = useState(false);

  useEffect(() => {
    if (!allOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAllOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allOpen]);

  const liveAssets = useMemo(
    () => assets.filter((asset) => assetHasOpenRound(rounds, asset.id)),
    [assets, rounds],
  );

  const selectedAsset = useMemo(
    () =>
      assets.find((asset) => asset.id === selectedAssetId) ??
      liveAssets[0] ??
      assets[0] ??
      null,
    [assets, selectedAssetId, liveAssets],
  );

  useEffect(() => {
    if (assets.length <= 2 && allOpen) {
      setAllOpen(false);
    }
  }, [assets.length, allOpen]);

  const visibleBarAssets = useMemo(() => {
    if (assets.length === 0) return [];
    if (assets.length <= 2) return [...assets];
    if (liveAssets.length > 0) {
      if (selectedAsset && !liveAssets.some((a) => a.id === selectedAsset.id)) {
        return [...liveAssets, selectedAsset];
      }
      return liveAssets;
    }
    return selectedAsset ? [selectedAsset] : [];
  }, [assets, liveAssets, selectedAsset]);

  const showAllToggle = assets.length > 2;

  const sortedAllAssets = useMemo(() => {
    const liveIds = new Set(liveAssets.map((a) => a.id));
    return [...assets].sort((a, b) => {
      const aLive = liveIds.has(a.id) ? 0 : 1;
      const bLive = liveIds.has(b.id) ? 0 : 1;
      return aLive - bLive;
    });
  }, [assets, liveAssets]);

  const handleSelect = (assetId: number, closePanel: boolean) => {
    if (assetId !== selectedAssetId) {
      playTapSound();
    }
    onSelectAsset(assetId);
    if (closePanel) {
      setAllOpen(false);
    }
  };

  return (
    <section
      aria-label="Markets"
      data-testid="asset-selector-bar"
      className="relative z-30 shrink-0 w-full bg-[#F4F6F8] dark:bg-[#08090A] px-3 sm:px-4 md:px-5 py-1"
    >
      <div className="max-w-[1440px] mx-auto">
        {assets.length === 0 ? (
          <div
            data-testid="assets-empty-state"
            className="rounded-xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] px-3 py-2 text-xs text-slate-500 dark:text-slate-400 text-center"
          >
            No markets configured. Set VITE_ASSETS to load markets.
          </div>
        ) : (
          <div className="flex items-stretch gap-2">
            <div className="flex-1 min-w-0 flex items-stretch gap-2 overflow-x-auto no-scrollbar">
              {visibleBarAssets.map((asset) => {
                const isSelected = asset.id === selectedAsset?.id;
                const isOpen = assetHasOpenRound(rounds, asset.id);

                return (
                  <button
                    key={asset.id}
                    type="button"
                    data-testid={`asset-card-${asset.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelect(asset.id, true)}
                    className={`shrink-0 flex-1 min-w-[92px] sm:min-w-[110px] min-h-[44px] ${showAllToggle ? 'max-w-[210px]' : 'max-w-none md:max-w-[230px]'} rounded-xl border px-2.5 sm:px-3 py-2 text-left flex items-center justify-between gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-green-500/10 border-green-500/50 text-slate-950 dark:text-white'
                        : 'bg-white/90 hover:bg-white border-slate-200/80 text-slate-700 dark:bg-[#141517] dark:hover:bg-[#1B1D20] dark:border-white/[0.06] dark:text-slate-300'
                    }`}
                  >
                    <span className="font-display font-bold text-xs sm:text-sm tracking-tight truncate">
                      {asset.ticker}
                    </span>

                    <span
                      data-testid={`asset-card-status-${asset.id}`}
                      className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                        isOpen
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isOpen ? 'Live' : 'Next round'}
                    </span>
                  </button>
                );
              })}
            </div>

            {showAllToggle && (
              <button
                type="button"
                data-testid="assets-accordion-toggle"
                aria-expanded={allOpen}
                aria-controls="all-markets-accordion"
                onClick={() => {
                  playTapSound();
                  setAllOpen((prev) => !prev);
                }}
                className={`shrink-0 min-h-[44px] px-2.5 sm:px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  allOpen
                    ? 'bg-green-500/15 border-green-500/50 text-green-700 dark:text-green-300'
                    : 'bg-white/90 hover:bg-white border-slate-200/80 text-slate-700 dark:bg-[#141517] dark:hover:bg-[#1B1D20] dark:border-white/[0.06] dark:text-slate-200'
                }`}
              >
                <span>All</span>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {assets.length}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    allOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        )}
      </div>

      {showAllToggle && allOpen && assets.length > 0 && (
        <>
          <button
            type="button"
            aria-label="Close all markets"
            onClick={() => setAllOpen(false)}
            className="fixed inset-0 z-30 bg-black/50 cursor-default"
          />
          <div
            id="all-markets-accordion"
            role="region"
            aria-label="All configured markets"
            data-testid="assets-accordion-panel"
            className="absolute inset-x-0 top-full z-40 px-3 sm:px-4 md:px-5 pt-1.5"
          >
            <div className="max-w-[1440px] mx-auto rounded-2xl bg-white dark:bg-[#141517] border border-slate-200 dark:border-white/[0.08] overflow-hidden animate-chat-in">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <span className="font-display font-bold text-slate-900 dark:text-white">
                    All Markets
                  </span>
                  <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                    {liveAssets.length} live · {assets.length} total
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="assets-accordion-close"
                  aria-label="Close markets drawer"
                  onClick={() => {
                    playTapSound();
                    setAllOpen(false);
                  }}
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="px-3 pb-3 max-h-[55dvh] overflow-y-auto overscroll-contain chat-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {sortedAllAssets.map((asset) => {
                  const isSelected = asset.id === selectedAsset?.id;
                  const isOpen = assetHasOpenRound(rounds, asset.id);

                  return (
                    <button
                      key={asset.id}
                      type="button"
                      data-testid={`asset-all-card-${asset.id}`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelect(asset.id, true)}
                      className={`rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-green-500/10 border-green-500/50 text-slate-950 dark:text-white'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-700 dark:bg-[#0D0E10] dark:hover:bg-white/[0.06] dark:border-white/[0.07] dark:text-slate-200'
                      }`}
                    >
                      <span className="font-display font-bold text-xs sm:text-sm tracking-tight truncate">
                        {asset.ticker}
                      </span>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          isOpen
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isOpen ? 'Live' : 'Next round'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
