import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink, Loader2 } from 'lucide-react';
import type { ChartDisplayMetric } from '../lib/chartPreferences';
import { Side } from '../lib/constants';
import {
  buildSparklineGeometry,
  computeEntryMarkerRenderInfo,
  computeLiveMarketCapUsd,
  formatCandleTime,
  formatCompactUsd,
  formatPctChange,
  formatUsdChange,
  formatUsdPrice,
  getFullChartWebUrl,
  summarizePoolPriceWindow,
  type ChartEntryMarker,
  type PoolMarketStats,
  type PoolPricePoint,
  type PoolPriceSummary,
} from '../lib/poolChart';
import { playPriceTickSound } from '../lib/soundEffects';

interface PoolPriceChartProps {
  assetTicker: string;
  poolAddress?: string | null;
  points: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  summary: PoolPriceSummary | null;
  livePrice: number | null;
  marketStats?: PoolMarketStats | null;
  displayMetric?: ChartDisplayMetric;
  lastTickDeltaUsd: number;
  lastTickAtMs: number;
  loading: boolean;
  error: string | null;
  entryMarker?: ChartEntryMarker | null;
  soundEnabled?: boolean;
}

const CHART_VIEW_W = 360;
const CHART_VIEW_H = 140;
const PLOT_PAD_X = 6;
const PLOT_PAD_Y = 14;

export function PoolPriceChart({
  assetTicker,
  poolAddress = null,
  points,
  secondTicks,
  summary: fallbackSummary,
  livePrice,
  marketStats = null,
  displayMetric = 'both',
  lastTickDeltaUsd,
  lastTickAtMs,
  loading,
  error,
  entryMarker = null,
  soundEnabled = false,
}: PoolPriceChartProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `predock-area-${uid}`;
  const winClipAboveId = `clip-above-${uid}`;
  const winClipBelowId = `clip-below-${uid}`;

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const lastPlayedTickMsRef = useRef<number>(0);

  useEffect(() => {
    if (!lastTickAtMs || Math.abs(lastTickDeltaUsd) <= 1e-6) return;
    const dir = lastTickDeltaUsd > 0 ? 'up' : 'down';

    if (
      soundEnabled &&
      entryMarker &&
      lastTickAtMs - lastPlayedTickMsRef.current >= 1400
    ) {
      lastPlayedTickMsRef.current = lastTickAtMs;
      const isFavorable =
        entryMarker.side === Side.Up ? dir === 'up' : dir === 'down';
      playPriceTickSound(isFavorable);
    }
  }, [lastTickAtMs, lastTickDeltaUsd, soundEnabled, entryMarker]);

  const activePoints = useMemo(() => {
    if (secondTicks.length > 0) {
      return secondTicks.length > 60 ? secondTicks.slice(-60) : secondTicks;
    }
    return points.length > 60 ? points.slice(-60) : points;
  }, [secondTicks, points]);

  const anchorPrices = useMemo(
    () => (entryMarker && entryMarker.entryPrice > 0 ? [entryMarker.entryPrice] : undefined),
    [entryMarker],
  );

  const summary = useMemo(
    () => summarizePoolPriceWindow(activePoints) ?? fallbackSummary,
    [activePoints, fallbackSummary],
  );

  const lineGeom = useMemo(
    () =>
      buildSparklineGeometry(
        activePoints,
        CHART_VIEW_W,
        CHART_VIEW_H,
        PLOT_PAD_X,
        PLOT_PAD_Y,
        anchorPrices,
        PLOT_PAD_X,
      ),
    [activePoints, anchorPrices],
  );

  const inspectedPoint =
    hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;

  const currentSpotPrice =
    livePrice ?? summary?.latestPrice ?? activePoints[activePoints.length - 1]?.close ?? 0;

  const shownPrice = inspectedPoint ? inspectedPoint.close : currentSpotPrice;
  const shownMarketCapUsd = useMemo(
    () => computeLiveMarketCapUsd(shownPrice > 0 ? shownPrice : null, marketStats),
    [shownPrice, marketStats],
  );

  const minPrice = lineGeom?.minPrice ?? 0;
  const maxPrice = lineGeom?.maxPrice ?? 0;

  const entryInfo = useMemo(() => {
    if (!entryMarker || minPrice <= 0 || maxPrice <= 0) return null;
    return computeEntryMarkerRenderInfo(
      entryMarker,
      currentSpotPrice,
      activePoints,
      CHART_VIEW_W,
      CHART_VIEW_H,
      minPrice,
      maxPrice,
      PLOT_PAD_X,
      PLOT_PAD_Y,
      PLOT_PAD_X,
    );
  }, [entryMarker, currentSpotPrice, activePoints, minPrice, maxPrice]);

  const isUp = summary?.direction === 'up';
  const isDown = summary?.direction === 'down';
  const hasPriceMoved = Boolean(
    summary &&
      (Math.abs(summary.changeUsd) >= 0.005 || Math.abs(summary.changePct) >= 0.005),
  );

  const strokeColor = entryInfo
    ? entryInfo.isWinning || entryInfo.isTied
      ? '#22C55E'
      : '#EF4444'
    : isDown
      ? '#EF4444'
      : '#22C55E';

  const changeTone = isDown
    ? 'text-red-600 dark:text-red-400 bg-red-500/10'
    : 'text-green-700 dark:text-green-400 bg-green-500/10';

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const entryIsUpBet = entryMarker?.side === Side.Up;
  const aboveColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const belowColor = entryIsUpBet ? '#EF4444' : '#22C55E';
  const entryLineColor = entryIsUpBet ? '#22C55E' : '#EF4444';

  const displayTicker = assetTicker || 'Market';
  const fullChartUrl = poolAddress
    ? marketStats?.externalChartUrl ?? getFullChartWebUrl(poolAddress)
    : null;

  return (
    <section
      aria-label={`${displayTicker} 60-second live line chart`}
      data-testid="pool-price-chart"
      className="flex-1 min-h-[156px] max-h-[240px] sm:min-h-[190px] sm:max-h-[280px] md:min-h-[220px] md:max-h-[340px] w-full overflow-hidden rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] px-3 sm:px-4 pt-2.5 pb-2.5 flex flex-col gap-1.5"
    >
      {/* Header: ticker + live label + full chart link on left; Price / Mcap metric on right */}
      <div className="flex items-start sm:items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex-1 flex items-center flex-wrap gap-x-1.5 gap-y-1 sm:gap-2 min-w-0">
          <span
            data-testid="chart-asset-ticker"
            className="font-display font-bold text-xs tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {displayTicker}
          </span>
          <span
            data-testid="chart-timeframe-badge"
            className="text-[10px] sm:text-[11px] font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0"
          >
            {inspectedPoint
              ? formatCandleTime(inspectedPoint.timestamp, true)
              : 'Live · 1s'}
          </span>

          {fullChartUrl && (
            <a
              href={fullChartUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="full-chart-link"
              aria-label={`Open full ${displayTicker} chart`}
              className="px-1.5 sm:px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] text-[10px] sm:text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="min-[390px]:hidden">Chart</span>
              <span className="hidden min-[390px]:inline">Full chart</span>
              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
            </a>
          )}
        </div>

        <div className="flex flex-col items-end justify-center shrink-0">
          {summary && !error ? (
            <>
              <div className="flex items-center justify-end gap-1 sm:gap-1.5">
                {hasPriceMoved && (
                  <span
                    data-testid="chart-price-change"
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono font-semibold text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap ${changeTone}`}
                  >
                    {isUp ? (
                      <ArrowUpRight className="w-3 h-3 shrink-0" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3 shrink-0" />
                    )}
                    <span className="sm:hidden">{formatPctChange(summary.changePct)}</span>
                    <span className="hidden sm:inline">
                      {formatUsdChange(summary.changeUsd, summary.changePct)}
                    </span>
                  </span>
                )}

                {displayMetric === 'mcap' ? (
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-[10px] font-semibold uppercase text-slate-400 dark:text-slate-500">
                      MCap
                    </span>
                    <span
                      data-testid="chart-market-cap"
                      className="font-mono font-bold text-sm min-[390px]:text-base sm:text-lg text-slate-900 dark:text-white tabular-nums text-right leading-none whitespace-nowrap"
                    >
                      {formatCompactUsd(shownMarketCapUsd)}
                    </span>
                  </div>
                ) : (
                  <span
                    data-testid="chart-latest-price"
                    className="font-mono font-bold text-sm min-[390px]:text-base sm:text-lg text-slate-900 dark:text-white tabular-nums text-right leading-none whitespace-nowrap"
                  >
                    {formatUsdPrice(shownPrice)}
                  </span>
                )}
              </div>

              {displayMetric === 'both' && (
                <div
                  data-testid="chart-market-cap"
                  className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums text-right leading-tight mt-0.5 whitespace-nowrap"
                >
                  MCap {formatCompactUsd(shownMarketCapUsd)}
                </div>
              )}
            </>
          ) : (
            <span
              data-testid={
                displayMetric === 'mcap' ? 'chart-market-cap' : 'chart-latest-price'
              }
              className="font-mono text-sm text-slate-400 dark:text-slate-500 tabular-nums text-right"
            >
              --
            </span>
          )}
        </div>
      </div>

      {/* Minimal SVG area plot without gridlines, glows, or duplicate axis labels */}
      <div className="relative flex-1 min-h-[96px] w-full rounded-xl bg-slate-50/80 dark:bg-[#0D0E10] overflow-hidden flex flex-col">
        {loading && activePoints.length === 0 ? (
          <div
            data-testid="chart-loading"
            className="flex-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22C55E]" />
            <span>Loading {displayTicker}...</span>
          </div>
        ) : error || !lineGeom ? (
          <div className="flex-1 flex items-center justify-center">
            <p
              data-testid="chart-unavailable"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 px-3 text-center"
            >
              Chart unavailable right now
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${CHART_VIEW_W} ${CHART_VIEW_H}`}
            preserveAspectRatio="none"
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverIdx(null)}
            className="w-full h-full block touch-none select-none"
            role="img"
            aria-label={`${displayTicker} 1-second live line chart currently ${formatUsdPrice(currentSpotPrice)}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
              </linearGradient>

              {entryInfo && (
                <>
                  <clipPath id={winClipAboveId}>
                    <rect x="0" y="0" width={CHART_VIEW_W} height={entryInfo.entryY} />
                  </clipPath>
                  <clipPath id={winClipBelowId}>
                    <rect
                      x="0"
                      y={entryInfo.entryY}
                      width={CHART_VIEW_W}
                      height={Math.max(0, CHART_VIEW_H - entryInfo.entryY)}
                    />
                  </clipPath>
                </>
              )}
            </defs>

            {/* Soft area fill */}
            {entryInfo ? (
              <>
                <path
                  d={lineGeom.areaPath}
                  fill={aboveColor}
                  fillOpacity="0.14"
                  clipPath={`url(#${winClipAboveId})`}
                />
                <path
                  d={lineGeom.areaPath}
                  fill={belowColor}
                  fillOpacity="0.12"
                  clipPath={`url(#${winClipBelowId})`}
                />
              </>
            ) : (
              <path d={lineGeom.areaPath} fill={`url(#${gradientId})`} />
            )}

            {/* Clean price line */}
            <path
              d={lineGeom.linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />

            {/* Dashed horizontal entry line + small bet dot ONLY when the user has a bet */}
            {entryInfo && (
              <g data-testid="chart-entry-marker">
                <line
                  data-testid="chart-entry-horizontal-line"
                  x1={PLOT_PAD_X}
                  y1={entryInfo.entryY}
                  x2={CHART_VIEW_W - PLOT_PAD_X}
                  y2={entryInfo.entryY}
                  stroke={entryLineColor}
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  data-testid="chart-bet-dot"
                  cx={entryInfo.entryX}
                  cy={entryInfo.entryY}
                  r="2.8"
                  fill={entryLineColor}
                  stroke="#08090A"
                  strokeWidth="1"
                />
              </g>
            )}

            {/* Subtle current-point tip dot */}
            <circle
              cx={lineGeom.lastX}
              cy={lineGeom.lastY}
              r="2.4"
              fill={strokeColor}
            />

            {/* Hover inspection hairline */}
            {hoverIdx !== null && lineGeom.coords[hoverIdx] && (
              <line
                x1={lineGeom.coords[hoverIdx].x}
                y1={4}
                x2={lineGeom.coords[hoverIdx].x}
                y2={CHART_VIEW_H - 4}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeWidth="1"
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        )}
      </div>
    </section>
  );
}
