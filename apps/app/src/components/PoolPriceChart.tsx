import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CandlestickChart,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import {
  getInitialChartTimeframe,
  getInitialChartVisualMode,
  saveChartTimeframe,
  saveChartVisualMode,
  type ChartDisplayMetric,
} from '../lib/chartPreferences';
import { Side } from '../lib/constants';
import {
  analyzePoolPriceWindow,
  buildCandlesGeometry,
  buildSparklineGeometry,
  computeEntryMarkerRenderInfo,
  computeLiveMarketCapUsd,
  formatCandleTime,
  formatCompactUsd,
  formatPctChange,
  formatUsdChange,
  formatUsdPrice,
  getFullChartWebUrl,
  selectChartSeriesForTimeframe,
  summarizePoolPriceWindow,
  type ChartEntryMarker,
  type ChartViewTimeframe,
  type ChartVisualMode,
  type PoolMarketStats,
  type PoolPricePoint,
  type PoolPriceSummary,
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
  soundEnabled?: boolean;
}

const CHART_VIEW_W = 380;
const CHART_VIEW_H = 148;
const PLOT_PAD_X = 8;
const PLOT_PAD_RIGHT = 58;
const PLOT_PAD_Y = 14;

const TIMEFRAME_OPTIONS: Array<{ id: ChartViewTimeframe; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1h' },
];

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

  const [timeframe, setTimeframe] = useState<ChartViewTimeframe>(() =>
    getInitialChartTimeframe(),
  );
  const [visualMode, setVisualMode] = useState<ChartVisualMode>(() =>
    getInitialChartVisualMode(),
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const lastPlayedTickMsRef = useRef<number>(0);

  // Clear pointer inspection state whenever switching assets or chart mode
  useEffect(() => {
    setHoverIdx(null);
  }, [poolAddress, timeframe, visualMode]);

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

  const {
    series: activePoints,
    includeSeconds,
    label: timeframeLabel,
  } = useMemo(
    () => selectChartSeriesForTimeframe(timeframe, points, secondTicks, visualMode),
    [timeframe, points, secondTicks, visualMode],
  );

  const anchorPrices = useMemo(
    () => (entryMarker && entryMarker.entryPrice > 0 ? [entryMarker.entryPrice] : undefined),
    [entryMarker],
  );

  const summary = useMemo(
    () => summarizePoolPriceWindow(activePoints) ?? fallbackSummary,
    [activePoints, fallbackSummary],
  );

  const analysis = useMemo(
    () => analyzePoolPriceWindow(activePoints),
    [activePoints],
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

  const candlesGeom = useMemo(
    () =>
      visualMode === 'candles'
        ? buildCandlesGeometry(
            activePoints,
            CHART_VIEW_W,
            CHART_VIEW_H,
            PLOT_PAD_X,
            PLOT_PAD_Y,
            anchorPrices,
            PLOT_PAD_RIGHT,
          )
        : null,
    [visualMode, activePoints, anchorPrices],
  );

  const activeGeomBounds =
    visualMode === 'candles' && candlesGeom ? candlesGeom : lineGeom;
  const minPrice = activeGeomBounds?.minPrice ?? 0;
  const maxPrice = activeGeomBounds?.maxPrice ?? 0;
  const midPrice = minPrice > 0 && maxPrice > 0 ? (minPrice + maxPrice) / 2 : 0;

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
      : isUp && hasPriceMoved
        ? '#22C55E'
        : '#64748B';

  const changeTone = isDown
    ? 'text-red-600 dark:text-red-400 bg-red-500/10'
    : isUp && hasPriceMoved
      ? 'text-green-700 dark:text-green-400 bg-green-500/10'
      : 'text-slate-600 dark:text-slate-300 bg-slate-500/10';

  const mapPriceToSvgY = (price: number): number => {
    const plotH = CHART_VIEW_H - PLOT_PAD_Y * 2;
    const span = maxPrice - minPrice;
    if (span <= 1e-9 || price <= 0) {
      return PLOT_PAD_Y + plotH / 2;
    }
    const norm = Math.max(0, Math.min(1, (price - minPrice) / span));
    return Number((PLOT_PAD_Y + (1 - norm) * plotH).toFixed(2));
  };

  const currentLiveY =
    visualMode === 'candles'
      ? mapPriceToSvgY(currentSpotPrice)
      : (lineGeom?.lastY ?? mapPriceToSvgY(currentSpotPrice));

  const hoverPointCoords = useMemo(() => {
    if (hoverIdx === null || !inspectedPoint) return null;
    if (visualMode === 'candles' && candlesGeom?.bars[hoverIdx]) {
      const bar = candlesGeom.bars[hoverIdx];
      return {
        x: bar.x,
        y: mapPriceToSvgY(inspectedPoint.close),
        barWidth: bar.barWidth,
      };
    }
    if (lineGeom?.coords[hoverIdx]) {
      return {
        x: lineGeom.coords[hoverIdx].x,
        y: lineGeom.coords[hoverIdx].y,
        barWidth: 0,
      };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverIdx, inspectedPoint, visualMode, candlesGeom, lineGeom, minPrice, maxPrice]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * CHART_VIEW_W;
    const plotSpan = Math.max(1, CHART_VIEW_W - PLOT_PAD_X - PLOT_PAD_RIGHT);
    const relPlotX = Math.max(0, Math.min(1, (svgX - PLOT_PAD_X) / plotSpan));
    const idx =
      visualMode === 'candles'
        ? Math.min(activePoints.length - 1, Math.floor(relPlotX * activePoints.length))
        : Math.round(relPlotX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const timeLabels = useMemo(() => {
    if (activePoints.length < 2) return null;
    const startTs = activePoints[0].timestamp;
    const midTs = activePoints[Math.floor((activePoints.length - 1) / 2)].timestamp;
    const endTs = activePoints[activePoints.length - 1].timestamp;
    return {
      start: formatCandleTime(startTs, includeSeconds),
      mid: formatCandleTime(midTs, includeSeconds),
      end: timeframe === 'live' ? 'Now' : formatCandleTime(endTs, includeSeconds),
    };
  }, [activePoints, includeSeconds, timeframe]);

  const entryIsUpBet = entryMarker?.side === Side.Up;
  const aboveColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const belowColor = entryIsUpBet ? '#EF4444' : '#22C55E';
  const entryLineColor = entryIsUpBet ? '#22C55E' : '#EF4444';

  const displayTicker = assetTicker || 'Market';
  const fullChartUrl = poolAddress
    ? marketStats?.externalChartUrl ?? getFullChartWebUrl(poolAddress)
    : null;

  const liveBadgeTopPct = Math.max(10, Math.min(90, (currentLiveY / CHART_VIEW_H) * 100));
  const entryBadgeTopPct = entryInfo
    ? Math.max(10, Math.min(90, (entryInfo.entryY / CHART_VIEW_H) * 100))
    : 50;

  return (
    <section
      aria-label={`${displayTicker} interactive price chart`}
      data-testid="pool-price-chart"
      className="flex-1 min-h-[172px] max-h-[260px] sm:min-h-[210px] sm:max-h-[305px] md:min-h-[240px] md:max-h-[360px] w-full overflow-hidden rounded-2xl bg-white dark:bg-[#141517] border border-slate-200/75 dark:border-white/[0.06] px-3 sm:px-4 pt-2.5 pb-2 flex flex-col gap-1.5"
    >
      {/* Header Row 1: ticker + timeframe label + full chart link on left; Price / MCap metric on right */}
      <div className="flex items-start sm:items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex-1 flex items-center flex-wrap gap-x-1.5 gap-y-1 sm:gap-2 min-w-0">
          <span
            data-testid="chart-asset-ticker"
            className="font-display font-bold text-xs sm:text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {displayTicker}
          </span>
          <span
            data-testid="chart-timeframe-badge"
            className="text-[10px] sm:text-[11px] font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 tabular-nums"
          >
            {inspectedPoint
              ? formatCandleTime(inspectedPoint.timestamp, true)
              : timeframeLabel}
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

      {/* Header Row 2: Timeframe & Line/Candles controls + window High/Low */}
      <div className="flex items-center justify-between gap-2 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            role="group"
            aria-label="Chart timeframe"
            className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-[#0D0E10] border border-slate-200/70 dark:border-white/[0.06] p-0.5"
          >
            {TIMEFRAME_OPTIONS.map((opt) => {
              const active = timeframe === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`chart-tf-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    if (timeframe !== opt.id) playTapSound();
                    setTimeframe(opt.id);
                    saveChartTimeframe(opt.id);
                  }}
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] sm:text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1B1D20] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Chart style"
            className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-[#0D0E10] border border-slate-200/70 dark:border-white/[0.06] p-0.5"
          >
            <button
              type="button"
              data-testid="chart-mode-line"
              aria-label="Line chart"
              aria-pressed={visualMode === 'line'}
              onClick={() => {
                if (visualMode !== 'line') playTapSound();
                setVisualMode('line');
                saveChartVisualMode('line');
              }}
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                visualMode === 'line'
                  ? 'bg-white dark:bg-[#1B1D20] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Activity className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid="chart-mode-candles"
              aria-label="Candlestick chart"
              aria-pressed={visualMode === 'candles'}
              onClick={() => {
                if (visualMode !== 'candles') playTapSound();
                setVisualMode('candles');
                saveChartVisualMode('candles');
              }}
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                visualMode === 'candles'
                  ? 'bg-white dark:bg-[#1B1D20] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <CandlestickChart className="w-3 h-3" />
            </button>
          </div>
        </div>

        {analysis && !error && (
          <div className="hidden min-[360px]:flex items-center gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            <span>H {formatUsdPrice(analysis.high)}</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>L {formatUsdPrice(analysis.low)}</span>
          </div>
        )}
      </div>

      {/* Interactive Plot Container */}
      <div className="relative flex-1 min-h-[100px] w-full rounded-xl bg-slate-50/85 dark:bg-[#0D0E10] border border-slate-200/50 dark:border-white/[0.04] overflow-hidden flex flex-col">
        {loading && activePoints.length === 0 ? (
          <div
            data-testid="chart-loading"
            className="flex-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22C55E]" />
            <span>Loading {displayTicker}...</span>
          </div>
        ) : error || !activeGeomBounds ? (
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
            <div className="relative flex-1 min-h-0 w-full">
              <svg
                viewBox={`0 0 ${CHART_VIEW_W} ${CHART_VIEW_H}`}
                preserveAspectRatio="none"
                onPointerMove={handlePointerMove}
                onPointerLeave={() => setHoverIdx(null)}
                className="w-full h-full block touch-none select-none cursor-crosshair"
                role="img"
                aria-label={`${displayTicker} ${timeframeLabel} ${visualMode} chart currently ${formatUsdPrice(currentSpotPrice)}`}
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

                {/* Subtle horizontal price reference gridlines */}
                {[PLOT_PAD_Y, CHART_VIEW_H / 2, CHART_VIEW_H - PLOT_PAD_Y].map((gy) => (
                  <line
                    key={gy}
                    x1={PLOT_PAD_X}
                    y1={gy}
                    x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                    y2={gy}
                    stroke="currentColor"
                    className="text-slate-300/70 dark:text-white/[0.06]"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}

                {/* Live spot horizontal guide line */}
                {currentSpotPrice > 0 && (
                  <line
                    x1={PLOT_PAD_X}
                    y1={currentLiveY}
                    x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                    y2={currentLiveY}
                    stroke={strokeColor}
                    strokeOpacity="0.35"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {visualMode === 'candles' && candlesGeom ? (
                  <g data-testid="chart-candles-layer">
                    {hoverPointCoords && (
                      <rect
                        x={hoverPointCoords.x - Math.max(4, hoverPointCoords.barWidth * 0.75)}
                        y={PLOT_PAD_Y - 4}
                        width={Math.max(8, hoverPointCoords.barWidth * 1.5)}
                        height={CHART_VIEW_H - PLOT_PAD_Y * 2 + 8}
                        fill="currentColor"
                        className="text-slate-900/[0.04] dark:text-white/[0.06]"
                        rx="2"
                      />
                    )}
                    {candlesGeom.bars.map((bar, idx) => {
                      const barColor = bar.isUp ? '#22C55E' : '#EF4444';
                      const isHovered = hoverIdx === idx;
                      return (
                        <g key={activePoints[idx]?.timestamp ?? idx}>
                          <line
                            x1={bar.x}
                            y1={bar.wickTopY}
                            x2={bar.x}
                            y2={bar.wickBottomY}
                            stroke={barColor}
                            strokeWidth={isHovered ? '1.8' : '1.2'}
                            vectorEffect="non-scaling-stroke"
                          />
                          <rect
                            x={bar.x - bar.barWidth / 2}
                            y={bar.bodyTopY}
                            width={bar.barWidth}
                            height={bar.bodyHeight}
                            fill={barColor}
                            fillOpacity={isHovered ? 1 : 0.88}
                            rx="1"
                          />
                        </g>
                      );
                    })}
                  </g>
                ) : (
                  lineGeom && (
                    <>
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

                      {/* Subtle SMA(5) trend guide on 15m/1h views */}
                      {timeframe !== 'live' && activePoints.length >= 5 && (
                        <path
                          d={lineGeom.smaPath}
                          fill="none"
                          stroke="#94A3B8"
                          strokeOpacity="0.55"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                        />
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

                      {/* Live endpoint halo & dot */}
                      <circle
                        cx={lineGeom.lastX}
                        cy={lineGeom.lastY}
                        r="5"
                        fill={strokeColor}
                        fillOpacity="0.22"
                      />
                      <circle
                        cx={lineGeom.lastX}
                        cy={lineGeom.lastY}
                        r="2.5"
                        fill={strokeColor}
                      />
                    </>
                  )
                )}

                {/* Dashed horizontal entry line + bet dot ONLY when user has an active bet */}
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
                    <circle
                      data-testid="chart-bet-dot"
                      cx={entryInfo.entryX}
                      cy={entryInfo.entryY}
                      r="3"
                      fill={entryLineColor}
                      stroke="#08090A"
                      strokeWidth="1"
                    />
                  </g>
                )}

                {/* Interactive hover crosshair (vertical + horizontal + point ring) */}
                {hoverPointCoords && (
                  <g>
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
                    <circle
                      cx={hoverPointCoords.x}
                      cy={hoverPointCoords.y}
                      r="3.2"
                      fill={strokeColor}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                  </g>
                )}
              </svg>

              {/* Crisp unstretched right-gutter Y-axis price labels */}
              {minPrice > 0 && maxPrice > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-1.5 w-[52px] flex flex-col justify-between py-1 text-right font-mono text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 tabular-nums"
                >
                  <span className={liveBadgeTopPct < 16 ? 'opacity-0' : ''}>
                    {formatUsdPrice(maxPrice)}
                  </span>
                  {maxPrice - minPrice > 1e-6 && (
                    <span className={Math.abs(liveBadgeTopPct - 50) < 16 ? 'opacity-0' : ''}>
                      {formatUsdPrice(midPrice)}
                    </span>
                  )}
                  <span className={liveBadgeTopPct > 84 ? 'opacity-0' : ''}>
                    {formatUsdPrice(minPrice)}
                  </span>
                </div>
              )}

              {/* Live spot tag on right Y-axis */}
              {currentSpotPrice > 0 && (
                <div
                  aria-hidden="true"
                  style={{ top: `${liveBadgeTopPct.toFixed(2)}%` }}
                  className={`pointer-events-none absolute right-1 -translate-y-1/2 px-1 py-0.5 rounded font-mono font-bold text-[9px] sm:text-[10px] tabular-nums whitespace-nowrap ${
                    entryInfo
                      ? entryInfo.isWinning || entryInfo.isTied
                        ? 'bg-[#22C55E] text-[#04150B]'
                        : 'bg-[#EF4444] text-white'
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

              {/* Entry price tag on right Y-axis when bet is active and visually distinct from live tag */}
              {entryInfo &&
                entryMarker &&
                Math.abs(liveBadgeTopPct - entryBadgeTopPct) >= 14 && (
                <div
                  aria-hidden="true"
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

              {/* Floating OHLC / point readout while inspecting */}
              {inspectedPoint && (
                <div className="pointer-events-none absolute top-1.5 left-2 px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#141517]/90 border border-slate-200/80 dark:border-white/[0.08] font-mono text-[10px] text-slate-700 dark:text-slate-200 tabular-nums flex items-center gap-2 whitespace-nowrap">
                  <span className="text-slate-400 dark:text-slate-500">
                    {formatCandleTime(inspectedPoint.timestamp, includeSeconds)}
                  </span>
                  {visualMode === 'candles' ? (
                    <span>
                      O {formatUsdPrice(inspectedPoint.open ?? inspectedPoint.close)} · H{' '}
                      {formatUsdPrice(inspectedPoint.high ?? inspectedPoint.close)} · L{' '}
                      {formatUsdPrice(inspectedPoint.low ?? inspectedPoint.close)} · C{' '}
                      {formatUsdPrice(inspectedPoint.close)}
                    </span>
                  ) : (
                    <span className="font-semibold">
                      {formatUsdPrice(inspectedPoint.close)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Slim X-axis time footer */}
            {timeLabels && (
              <div
                aria-hidden="true"
                className="shrink-0 px-2.5 pr-[58px] py-1 border-t border-slate-200/50 dark:border-white/[0.04] flex items-center justify-between font-mono text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap"
              >
                <span>{timeLabels.start}</span>
                <span>{timeLabels.mid}</span>
                <span>{timeLabels.end}</span>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
