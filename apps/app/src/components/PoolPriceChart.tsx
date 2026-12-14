import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  Maximize2,
} from 'lucide-react';
import type { ChartDisplayMetric } from '../lib/chartPreferences';
import { Side } from '../lib/constants';
import {
  buildSparklineGeometry,
  computeEntryMarkerRenderInfo,
  computeLiveMarketCapUsd,
  computeRoundWatchRenderInfo,
  formatCompactUsd,
  formatPctChange,
  formatUsdPrice,
  selectChartSeriesForTimeframe,
  summarizePoolPriceWindow,
  type ChartEntryMarker,
  type PoolMarketStats,
  type PoolPricePoint,
  type PoolPriceSummary,
  type RoundLockReference,
} from '../lib/poolChart';
import { playPriceTickSound, playTapSound } from '../lib/soundEffects';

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
  roundWatch?: RoundLockReference | null;
  soundEnabled?: boolean;
  onOpenFullscreen?: () => void;
}

const CHART_VIEW_W = 360;
const CHART_VIEW_H = 120;
const PLOT_PAD_X = 6;
const PLOT_PAD_RIGHT = 6;
const PLOT_PAD_Y = 16;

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
  roundWatch = null,
  soundEnabled = false,
  onOpenFullscreen,
}: PoolPriceChartProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `predock-area-${uid}`;
  const winClipAboveId = `clip-above-${uid}`;
  const winClipBelowId = `clip-below-${uid}`;

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const lastPlayedTickMsRef = useRef<number>(0);

  // Clear pointer inspection state whenever switching assets
  useEffect(() => {
    setHoverIdx(null);
  }, [poolAddress]);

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

  const { series: activePoints } = useMemo(
    () => selectChartSeriesForTimeframe('live', points, secondTicks, 'line'),
    [points, secondTicks],
  );

  const anchorPrices = useMemo(() => {
    const anchors: number[] = [];
    if (entryMarker && entryMarker.entryPrice > 0) {
      anchors.push(entryMarker.entryPrice);
    } else if (roundWatch && roundWatch.lockPrice > 0) {
      anchors.push(roundWatch.lockPrice);
    }
    return anchors.length > 0 ? anchors : undefined;
  }, [entryMarker, roundWatch]);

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
        PLOT_PAD_RIGHT,
      ),
    [activePoints, anchorPrices],
  );

  const minPrice = lineGeom?.minPrice ?? 0;
  const maxPrice = lineGeom?.maxPrice ?? 0;

  const inspectedPoint =
    hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;

  const currentSpotPrice =
    livePrice ?? summary?.latestPrice ?? activePoints[activePoints.length - 1]?.close ?? 0;

  const shownPrice = inspectedPoint ? inspectedPoint.close : currentSpotPrice;
  const shownMarketCapUsd = useMemo(
    () => computeLiveMarketCapUsd(shownPrice > 0 ? shownPrice : null, marketStats),
    [shownPrice, marketStats],
  );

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
      PLOT_PAD_RIGHT,
    );
  }, [entryMarker, currentSpotPrice, activePoints, minPrice, maxPrice]);

  const watchInfo = useMemo(() => {
    if (entryInfo || !roundWatch || minPrice <= 0 || maxPrice <= 0) return null;
    return computeRoundWatchRenderInfo(
      roundWatch,
      currentSpotPrice,
      activePoints,
      CHART_VIEW_W,
      CHART_VIEW_H,
      minPrice,
      maxPrice,
      PLOT_PAD_X,
      PLOT_PAD_Y,
      PLOT_PAD_RIGHT,
    );
  }, [entryInfo, roundWatch, currentSpotPrice, activePoints, minPrice, maxPrice]);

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
    : watchInfo
      ? watchInfo.leadingSide === Side.Up
        ? '#22C55E'
        : watchInfo.leadingSide === Side.Down
          ? '#EF4444'
          : '#64748B'
      : isDown
        ? '#EF4444'
        : isUp && hasPriceMoved
          ? '#22C55E'
          : '#64748B';

  const changeTone = isDown
    ? 'text-red-600 dark:text-red-400 bg-red-500/10'
    : isUp && hasPriceMoved
      ? 'text-green-700 dark:text-green-400 bg-green-500/10'
      : 'text-slate-600 dark:text-slate-300 bg-slate-500/10';

  const currentLiveY = lineGeom?.lastY ?? CHART_VIEW_H / 2;

  const hoverPointCoords = useMemo(() => {
    if (hoverIdx === null || !inspectedPoint || !lineGeom?.coords[hoverIdx]) {
      return null;
    }
    return lineGeom.coords[hoverIdx];
  }, [hoverIdx, inspectedPoint, lineGeom]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_VIEW_W;
    const plotSpan = Math.max(1, CHART_VIEW_W - PLOT_PAD_X - PLOT_PAD_RIGHT);
    const relPlotX = Math.max(0, Math.min(1, (svgX - PLOT_PAD_X) / plotSpan));
    const idx = Math.round(relPlotX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const entryIsUpBet = entryMarker?.side === Side.Up;
  const aboveColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const belowColor = entryIsUpBet ? '#EF4444' : '#22C55E';
  const entryLineColor = entryIsUpBet ? '#22C55E' : '#EF4444';

  const displayTicker = assetTicker || 'Market';

  const liveBadgeTopPct = Math.max(12, Math.min(88, (currentLiveY / CHART_VIEW_H) * 100));
  const entryBadgeTopPct = entryInfo
    ? Math.max(12, Math.min(88, (entryInfo.entryY / CHART_VIEW_H) * 100))
    : 50;
  const watchBadgeTopPct = watchInfo
    ? Math.max(12, Math.min(88, (watchInfo.lockY / CHART_VIEW_H) * 100))
    : 50;
  const watchLineColor =
    watchInfo?.leadingSide === Side.Up
      ? '#22C55E'
      : watchInfo?.leadingSide === Side.Down
        ? '#EF4444'
        : '#94A3B8';

  return (
    <section
      aria-label={`${displayTicker} live price chart`}
      data-testid="pool-price-chart"
      className="shrink-0 w-full rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] px-3 sm:px-4 py-2.5 flex flex-col gap-2"
    >
      {/* Single clean header row: Ticker + Live label on left; Price/Change + Fullscreen button on right */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            data-testid="chart-asset-ticker"
            className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {displayTicker}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="chart-timeframe-badge"
            className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
          >
            Live
          </span>
          {watchInfo && roundWatch && (
            <>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span
                data-testid="chart-watch-leader"
                className={`text-xs font-mono font-semibold whitespace-nowrap truncate ${
                  watchInfo.leadingSide === Side.Up
                    ? 'text-green-600 dark:text-green-400'
                    : watchInfo.leadingSide === Side.Down
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {watchInfo.leadingSide === Side.Up
                  ? 'UP ahead'
                  : watchInfo.leadingSide === Side.Down
                    ? 'DOWN ahead'
                    : 'Even at lock'}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {summary && !error ? (
            <div className="flex items-center gap-1.5">
              {hasPriceMoved && (
                <span
                  data-testid="chart-price-change"
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono font-semibold text-[11px] tabular-nums whitespace-nowrap ${changeTone}`}
                >
                  {isUp ? (
                    <ArrowUpRight className="w-3 h-3 shrink-0" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3 shrink-0" />
                  )}
                  <span>{formatPctChange(summary.changePct)}</span>
                </span>
              )}

              {displayMetric === 'mcap' ? (
                <span
                  data-testid="chart-market-cap"
                  className="font-mono font-bold text-sm sm:text-base text-slate-900 dark:text-white tabular-nums whitespace-nowrap"
                >
                  {formatCompactUsd(shownMarketCapUsd)}
                </span>
              ) : (
                <span
                  data-testid="chart-latest-price"
                  className="font-mono font-bold text-sm sm:text-base text-slate-900 dark:text-white tabular-nums whitespace-nowrap"
                >
                  {formatUsdPrice(shownPrice)}
                </span>
              )}
            </div>
          ) : (
            <span
              data-testid={
                displayMetric === 'mcap' ? 'chart-market-cap' : 'chart-latest-price'
              }
              className="font-mono text-sm text-slate-400 dark:text-slate-500 tabular-nums"
            >
              --
            </span>
          )}

          {onOpenFullscreen && (
            <button
              type="button"
              data-testid="chart-fullscreen-button"
              aria-label={`Open full screen ${displayTicker} chart`}
              title="Full screen interactive chart"
              onClick={() => {
                playTapSound();
                onOpenFullscreen();
              }}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200/70 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Simple Live Plot Container (clean margins, zero time clutter, unclipped curve + separated right Y-axis) */}
      <div className="relative h-[108px] sm:h-[132px] md:h-[152px] w-full rounded-xl bg-slate-50/85 dark:bg-[#0D0E10] border border-slate-200/50 dark:border-white/[0.04] overflow-hidden flex items-stretch">
        {loading && activePoints.length === 0 ? (
          <div
            data-testid="chart-loading"
            className="flex-1 flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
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
          <>
            {/* Dedicated SVG curve area — never overlapped by Y-axis labels */}
            <div className="relative flex-1 min-w-0 h-full">
              <svg
                viewBox={`0 0 ${CHART_VIEW_W} ${CHART_VIEW_H}`}
                preserveAspectRatio="none"
                onPointerMove={handlePointerMove}
                onPointerLeave={() => setHoverIdx(null)}
                className="w-full h-full block touch-none select-none cursor-crosshair"
                role="img"
                aria-label={`${displayTicker} live price chart currently ${formatUsdPrice(currentSpotPrice)}`}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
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

                {/* Subtle top/bottom/mid price gridlines */}
                {[PLOT_PAD_Y, CHART_VIEW_H / 2, CHART_VIEW_H - PLOT_PAD_Y].map((gy) => (
                  <line
                    key={gy}
                    x1={PLOT_PAD_X}
                    y1={gy}
                    x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                    y2={gy}
                    stroke="currentColor"
                    className="text-slate-300/60 dark:text-white/[0.06]"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

                {/* Live spot guide */}
                {currentSpotPrice > 0 && (
                  <line
                    x1={PLOT_PAD_X}
                    y1={currentLiveY}
                    x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                    y2={currentLiveY}
                    stroke={strokeColor}
                    strokeOpacity="0.32"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {/* Soft area fill */}
                {entryInfo ? (
                  <>
                    <path
                      d={lineGeom.areaPath}
                      fill={aboveColor}
                      fillOpacity="0.16"
                      clipPath={`url(#${winClipAboveId})`}
                    />
                    <path
                      d={lineGeom.areaPath}
                      fill={belowColor}
                      fillOpacity="0.14"
                      clipPath={`url(#${winClipBelowId})`}
                    />
                  </>
                ) : (
                  <path d={lineGeom.areaPath} fill={`url(#${gradientId})`} />
                )}

                {/* Crisp price curve */}
                <path
                  d={lineGeom.linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Dashed horizontal entry line when user has an active bet */}
                {entryInfo && (
                  <g data-testid="chart-entry-marker">
                    <line
                      data-testid="chart-entry-horizontal-line"
                      x1={PLOT_PAD_X}
                      y1={entryInfo.entryY}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={entryInfo.entryY}
                      stroke={entryLineColor}
                      strokeWidth="1.5"
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )}

                {/* Dashed horizontal lock-price guide for spectators watching a running round */}
                {watchInfo && (
                  <g data-testid="chart-watch-marker">
                    <line
                      data-testid="chart-watch-horizontal-line"
                      x1={PLOT_PAD_X}
                      y1={watchInfo.lockY}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={watchInfo.lockY}
                      stroke={watchLineColor}
                      strokeOpacity="0.75"
                      strokeWidth="1.4"
                      strokeDasharray="5 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                )}

                {/* Subtle crosshair vertical + horizontal lines on pointer scrub */}
                {hoverPointCoords && (
                  <>
                    <line
                      x1={hoverPointCoords.x}
                      y1={4}
                      x2={hoverPointCoords.x}
                      y2={CHART_VIEW_H - 4}
                      stroke="currentColor"
                      className="text-slate-400 dark:text-slate-500"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                      vectorEffect="non-scaling-stroke"
                    />
                    <line
                      x1={PLOT_PAD_X}
                      y1={hoverPointCoords.y}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={hoverPointCoords.y}
                      stroke="currentColor"
                      className="text-slate-400/70 dark:text-slate-500/70"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                      vectorEffect="non-scaling-stroke"
                    />
                  </>
                )}
              </svg>

              {/* Circular live endpoint halo & dot (HTML overlay prevents aspect distortion) */}
              <span
                aria-hidden="true"
                style={{
                  left: `${(lineGeom.lastX / CHART_VIEW_W) * 100}%`,
                  top: `${(lineGeom.lastY / CHART_VIEW_H) * 100}%`,
                  backgroundColor: strokeColor,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full opacity-25"
              />
              <span
                aria-hidden="true"
                style={{
                  left: `${(lineGeom.lastX / CHART_VIEW_W) * 100}%`,
                  top: `${(lineGeom.lastY / CHART_VIEW_H) * 100}%`,
                  backgroundColor: strokeColor,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
              />

              {/* Circular entry bet dot */}
              {entryInfo && (
                <span
                  data-testid="chart-bet-dot"
                  aria-hidden="true"
                  style={{
                    left: `${(entryInfo.entryX / CHART_VIEW_W) * 100}%`,
                    top: `${(entryInfo.entryY / CHART_VIEW_H) * 100}%`,
                    backgroundColor: entryLineColor,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-white dark:border-[#08090A]"
                />
              )}

              {/* Circular lock-start dot for spectators watching running round */}
              {watchInfo && watchInfo.lockX !== null && (
                <span
                  data-testid="chart-watch-dot"
                  aria-hidden="true"
                  style={{
                    left: `${(watchInfo.lockX / CHART_VIEW_W) * 100}%`,
                    top: `${(watchInfo.lockY / CHART_VIEW_H) * 100}%`,
                    backgroundColor: watchLineColor,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-white dark:border-[#08090A]"
                />
              )}

              {/* Circular scrub point indicator */}
              {hoverPointCoords && (
                <span
                  aria-hidden="true"
                  style={{
                    left: `${(hoverPointCoords.x / CHART_VIEW_W) * 100}%`,
                    top: `${(hoverPointCoords.y / CHART_VIEW_H) * 100}%`,
                    backgroundColor: strokeColor,
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#0D0E10]"
                />
              )}
            </div>

            {/* Dedicated right Y-axis gutter */}
            <div
              aria-hidden="true"
              className="relative w-[62px] sm:w-[68px] shrink-0 h-full border-l border-slate-200/45 dark:border-white/[0.04]"
            >
              {minPrice > 0 && maxPrice > 0 && (
                <div className="absolute inset-0 flex flex-col justify-between py-2 px-1.5 text-right font-mono text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                  <span className={liveBadgeTopPct < 22 ? 'opacity-0' : ''}>
                    {formatUsdPrice(maxPrice)}
                  </span>
                  <span className={liveBadgeTopPct > 78 ? 'opacity-0' : ''}>
                    {formatUsdPrice(minPrice)}
                  </span>
                </div>
              )}

              {currentSpotPrice > 0 && (
                <div
                  style={{ top: `${liveBadgeTopPct.toFixed(2)}%` }}
                  className={`pointer-events-none absolute right-1 -translate-y-1/2 px-1 py-0.5 rounded font-mono font-bold text-[9px] sm:text-[10px] tabular-nums whitespace-nowrap ${
                    entryInfo
                      ? entryInfo.isWinning || entryInfo.isTied
                        ? 'bg-[#22C55E] text-[#04150B]'
                        : 'bg-[#EF4444] text-white'
                      : watchInfo
                        ? watchInfo.leadingSide === Side.Up
                          ? 'bg-[#22C55E] text-[#04150B]'
                          : watchInfo.leadingSide === Side.Down
                            ? 'bg-[#EF4444] text-white'
                            : 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                        : isDown
                          ? 'bg-[#EF4444] text-white'
                          : isUp && hasPriceMoved
                            ? 'bg-[#22C55E] text-[#04150B]'
                            : 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                  }`}
                >
                  {formatUsdPrice(currentSpotPrice)}
                </div>
              )}

              {entryInfo &&
                entryMarker &&
                Math.abs(liveBadgeTopPct - entryBadgeTopPct) >= 18 && (
                <div
                  style={{ top: `${entryBadgeTopPct.toFixed(2)}%` }}
                  className={`pointer-events-none absolute right-1 -translate-y-1/2 px-1 py-0.5 rounded border font-mono font-semibold text-[9px] tabular-nums whitespace-nowrap bg-white/95 dark:bg-[#141517]/95 ${
                    entryIsUpBet
                      ? 'border-green-500/60 text-green-700 dark:text-green-400'
                      : 'border-red-500/60 text-red-600 dark:text-red-400'
                  }`}
                >
                  In {formatUsdPrice(entryMarker.entryPrice)}
                </div>
              )}

              {watchInfo &&
                roundWatch &&
                Math.abs(liveBadgeTopPct - watchBadgeTopPct) >= 18 && (
                <div
                  style={{ top: `${watchBadgeTopPct.toFixed(2)}%` }}
                  className="pointer-events-none absolute right-1 -translate-y-1/2 px-1 py-0.5 rounded border border-slate-300/80 dark:border-white/20 font-mono font-semibold text-[9px] tabular-nums whitespace-nowrap bg-white/95 dark:bg-[#141517]/95 text-slate-700 dark:text-slate-200"
                >
                  Lock {formatUsdPrice(roundWatch.lockPrice)}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
