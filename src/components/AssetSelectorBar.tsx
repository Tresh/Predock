import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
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

  // Show all markets directly when <= 2 assets exist; otherwise show live markets (+ selected) alongside the All toggle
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

  // Inside expanded accordion, show Live markets first while preserving relative order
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
      className="relative z-30 shrink-0 w-full bg-[#F4F6F8] dark:bg-[#0B1117] border-b border-slate-200 dark:border-slate-800 px-3 md:px-5 py-1.5"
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
          <div className="flex items-stretch gap-2">
            {/* Live markets strip */}
            <div className="flex-1 min-w-0 flex items-stretch gap-2 overflow-x-auto no-scrollbar">
              {visibleBarAssets.map((asset) => {
                const isSelected = asset.id === selectedAsset?.id;
                const isOpen = assetHasOpenRound(rounds, asset.id);
                const price = pricesByAssetId[asset.id];

                return (
                  <button
                    key={asset.id}
                    type="button"
                    data-testid={`asset-card-${asset.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelect(asset.id, true)}
                    className={`shrink-0 flex-1 min-w-[120px] ${showAllToggle ? 'max-w-[230px]' : 'max-w-none md:max-w-[250px]'} rounded-xl border px-2.5 py-1.5 text-left flex flex-col justify-between gap-0.5 transition-all cursor-pointer active:scale-[0.98] ${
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
                        <span>{isOpen ? 'Live' : 'Waiting'}</span>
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

            {/* Accordion toggle when more than 2 markets are configured */}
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
                className={`shrink-0 min-h-[44px] px-2.5 sm:px-3 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  allOpen
                    ? 'bg-slate-900 border-slate-900 text-white dark:bg-emerald-500 dark:border-emerald-400 dark:text-slate-950'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 dark:bg-[#111822] dark:hover:bg-slate-800 dark:border-slate-700 dark:text-slate-100'
                }`}
              >
                <span>All</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    allOpen
                      ? 'text-emerald-300 dark:text-slate-900'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {assets.length}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    allOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expanded Accordion Panel with All Configured Markets */}
      {showAllToggle && allOpen && assets.length > 0 && (
        <>
          <button
            type="button"
            aria-label="Close all markets"
            onClick={() => setAllOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/30 cursor-default"
          />
          <div
            id="all-markets-accordion"
            role="region"
            aria-label="All configured markets"
            data-testid="assets-accordion-panel"
            className="absolute inset-x-0 top-full z-40 px-3 md:px-5 pt-1.5"
          >
            <div className="max-w-[1440px] mx-auto rounded-2xl bg-white dark:bg-[#111822] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-chat-in">
              <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-900/60">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <span className="font-display font-extrabold text-slate-900 dark:text-white">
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
                  className="w-7 h-7 rounded-lg bg-slate-200/70 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-3 max-h-[55dvh] overflow-y-auto overscroll-contain chat-scroll grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {sortedAllAssets.map((asset) => {
                  const isSelected = asset.id === selectedAsset?.id;
                  const isOpen = assetHasOpenRound(rounds, asset.id);
                  const price = pricesByAssetId[asset.id];

                  return (
                    <button
                      key={asset.id}
                      type="button"
                      data-testid={`asset-all-card-${asset.id}`}
                      aria-pressed={isSelected}
                      onClick={() => handleSelect(asset.id, true)}
                      className={`rounded-xl border px-2.5 py-2 text-left flex flex-col justify-between gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                        isSelected
                          ? 'bg-slate-900 border-slate-900 text-white dark:bg-emerald-500/15 dark:border-emerald-400 dark:text-white shadow-2xs'
                          : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-900 dark:bg-slate-900/70 dark:hover:bg-slate-800 dark:border-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="font-display font-black text-xs sm:text-sm tracking-tight truncate">
                          {asset.ticker}
                        </span>
                        <span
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
                          <span>{isOpen ? 'Live' : 'Waiting'}</span>
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2 min-w-0">
                        <span className="font-mono font-bold text-xs tabular-nums whitespace-nowrap">
                          {price && price > 0 ? formatUsdPrice(price) : '--'}
                        </span>
                        <span
                          className={`text-[10px] truncate ${
                            isSelected
                              ? 'text-slate-300'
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
            </div>
          </div>
        </>
      )}
    </section>
  );
}
