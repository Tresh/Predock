import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Side } from '../lib/constants';
import {
  buildSparklineGeometry,
  computeEntryMarkerRenderInfo,
  formatCandleTime,
  formatShortSignedUsd,
  formatUsdChange,
  formatUsdPrice,
  summarizePoolPriceWindow,
  type ChartEntryMarker,
  type LiveMomentum,
  type PoolPricePoint,
  type PoolPriceSummary,
} from '../lib/poolChart';
import { playPriceTickSound } from '../lib/soundEffects';

interface PoolPriceChartProps {
  points: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  summary: PoolPriceSummary | null;
  livePrice: number | null;
  lastTickDeltaUsd: number;
  lastTickAtMs: number;
  momentum: LiveMomentum;
  loading: boolean;
  error: string | null;
  entryMarker?: ChartEntryMarker | null;
  soundEnabled?: boolean;
}

const CHART_VIEW_W = 360;
const CHART_VIEW_H = 148;
const PLOT_PAD_X = 8;
const PLOT_PAD_Y = 18;
const PLOT_PAD_RIGHT = 54;

export function PoolPriceChart({
  points,
  secondTicks,
  summary: fallbackSummary,
  livePrice,
  lastTickDeltaUsd,
  lastTickAtMs,
  momentum,
  loading,
  error,
  entryMarker = null,
  soundEnabled = false,
}: PoolPriceChartProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `predock-area-${uid}`;
  const lineGradId = `predock-stroke-${uid}`;
  const winClipAboveId = `clip-above-${uid}`;
  const winClipBelowId = `clip-below-${uid}`;

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tickFlash, setTickFlash] = useState<'up' | 'down' | null>(null);

  const lastPlayedTickMsRef = useRef<number>(0);

  useEffect(() => {
    if (!lastTickAtMs || Math.abs(lastTickDeltaUsd) <= 1e-6) return;
    const dir = lastTickDeltaUsd > 0 ? 'up' : 'down';
    setTickFlash(dir);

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

    const timer = window.setTimeout(() => {
      setTickFlash(null);
    }, 520);
    return () => window.clearTimeout(timer);
  }, [lastTickAtMs, lastTickDeltaUsd, soundEnabled, entryMarker]);

  // Fixed 1-second resolution over a 60-second rolling window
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
        PLOT_PAD_RIGHT,
      ),
    [activePoints, anchorPrices],
  );

  const inspectedPoint =
    hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;

  const currentSpotPrice =
    livePrice ?? summary?.latestPrice ?? activePoints[activePoints.length - 1]?.close ?? 0;

  const minPrice = lineGeom?.minPrice ?? 0;
  const maxPrice = lineGeom?.maxPrice ?? 0;
  const midPrice = minPrice > 0 && maxPrice > 0 ? (minPrice + maxPrice) / 2 : 0;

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

  // PREDOCK signature green/red/brand styling
  const strokeColor = entryInfo
    ? entryInfo.isWinning
      ? '#22C55E'
      : entryInfo.isTied
        ? '#10B981'
        : '#EF4444'
    : isDown
      ? '#EF4444'
      : '#22C55E';

  const strokeTailColor = entryInfo
    ? entryInfo.isWinning
      ? '#0EA5E9'
      : '#F43F5E'
    : isDown
      ? '#FB7185'
      : '#34D399';

  const badgeTone = isDown
    ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30'
    : isUp
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30'
      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const firstTime = activePoints[0]
    ? formatCandleTime(activePoints[0].timestamp, true)
    : '';
  const midTime =
    activePoints.length > 2
      ? formatCandleTime(
          activePoints[Math.floor(activePoints.length / 2)].timestamp,
          true,
        )
      : '';
  const lastTime =
    activePoints.length > 0
      ? formatCandleTime(activePoints[activePoints.length - 1].timestamp, true)
      : '';

  const entryIsUpBet = entryMarker?.side === Side.Up;
  const aboveColor = entryIsUpBet ? '#22C55E' : '#EF4444';
  const belowColor = entryIsUpBet ? '#EF4444' : '#22C55E';
  const entryLineColor = entryIsUpBet ? '#22C55E' : '#EF4444';

  return (
    <section
      aria-label="NVDAc 60-second live line chart"
      data-testid="pool-price-chart"
      className="flex-1 min-h-0 w-full bg-white dark:bg-[#111822] border-b lg:border lg:rounded-2xl border-slate-200 dark:border-slate-800 px-3 lg:px-4 pt-2 pb-2 lg:py-3 flex flex-col gap-1.5"
    >
      {/* Top Row: Ticker + 1s/60s Live Indicator + Latest Price + 60s Move */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-display font-extrabold text-xs tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            NVDAc
          </span>
          {inspectedPoint ? (
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              · {formatCandleTime(inspectedPoint.timestamp, true)}
            </span>
          ) : (
            <span
              data-testid="chart-timeframe-badge"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/90 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
              />
              <span>Live · 1s</span>
            </span>
          )}
        </div>

        {summary && !error ? (
          <div className="flex items-center gap-1.5 shrink-0">
            {tickFlash && Math.abs(lastTickDeltaUsd) > 1e-6 && (
              <span
                data-testid="chart-tick-delta"
                className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] tabular-nums animate-round-swap ${
                  tickFlash === 'up'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {formatShortSignedUsd(lastTickDeltaUsd)} {tickFlash === 'up' ? '↑' : '↓'}
              </span>
            )}
            <span
              data-testid="chart-latest-price"
              className={`font-mono font-bold text-sm sm:text-base tabular-nums transition-colors duration-150 ${
                tickFlash === 'up'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : tickFlash === 'down'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatUsdPrice(inspectedPoint ? inspectedPoint.close : currentSpotPrice)}
            </span>
            <span
              data-testid="chart-price-change"
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border font-mono font-semibold text-[10px] tabular-nums ${badgeTone}`}
            >
              {isUp ? (
                <ArrowUpRight className="w-3 h-3 shrink-0" />
              ) : isDown ? (
                <ArrowDownRight className="w-3 h-3 shrink-0" />
              ) : (
                <Minus className="w-2.5 h-2.5 shrink-0" />
              )}
              <span>{formatUsdChange(summary.changeUsd, summary.changePct)}</span>
            </span>
          </div>
        ) : (
          <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
            —
          </span>
        )}
      </div>

      {/* Gamified Active Position Profit & Entry HUD */}
      {entryMarker && entryInfo && !error && (
        <div
          data-testid="active-position-hud"
          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] transition-colors ${
            entryInfo.isWinning
              ? 'bg-emerald-50/90 dark:bg-emerald-950/45 border-emerald-300 dark:border-emerald-600/50 text-emerald-950 dark:text-emerald-100'
              : entryInfo.isTied
                ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                : 'bg-rose-50/90 dark:bg-rose-950/45 border-rose-300 dark:border-rose-600/50 text-rose-950 dark:text-rose-100'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-display font-extrabold text-[10px] shrink-0 ${
                entryIsUpBet
                  ? 'bg-emerald-600 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {entryIsUpBet ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>{entryIsUpBet ? 'UP' : 'DOWN'}</span>
            </span>
            <span className="font-mono font-bold tabular-nums shrink-0">
              ${entryMarker.stakeUsdc.toFixed(0)}
            </span>
            <span className="font-mono text-[10px] opacity-80 truncate">
              @ {formatUsdPrice(entryMarker.entryPrice)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
            <span className="text-[10px] font-semibold opacity-85 hidden sm:inline">
              {formatShortSignedUsd(entryInfo.priceDiffUsd)}
            </span>
            <span
              data-testid="active-position-pnl"
              className={`font-extrabold text-xs ${
                entryInfo.isWinning
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : entryInfo.isTied
                    ? 'text-slate-700 dark:text-slate-200'
                    : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {entryInfo.isWinning
                ? `WINNING +$${entryInfo.projectedNetProfitUsdc.toFixed(2)}`
                : entryInfo.isTied
                  ? 'EVEN $0.00'
                  : `TRAILING -$${entryMarker.stakeUsdc.toFixed(2)}`}
            </span>
          </div>
        </div>
      )}

      {/* Branded 1s Moving Line Plot Area */}
      <div className="relative flex-1 min-h-[146px] sm:min-h-[170px] lg:min-h-[240px] w-full rounded-xl bg-gradient-to-b from-slate-50 to-slate-100/70 dark:from-[#0B1117] dark:to-[#0E1621] border border-slate-200/90 dark:border-slate-800 overflow-hidden flex flex-col shadow-inner">
        {loading && activePoints.length === 0 ? (
          <div
            data-testid="chart-loading"
            className="flex-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Loading live NVDAc stream...</span>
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
            <div className="relative flex-1 min-h-0 w-full">
              <svg
                viewBox={`0 0 ${CHART_VIEW_W} ${CHART_VIEW_H}`}
                preserveAspectRatio="none"
                onPointerMove={handlePointerMove}
                onPointerLeave={() => setHoverIdx(null)}
                className="w-full h-full block touch-none select-none"
                role="img"
                aria-label={`NVDAc 1-second live line chart currently ${formatUsdPrice(currentSpotPrice)}`}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
                    <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                  </linearGradient>

                  <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity="0.6" />
                    <stop offset="55%" stopColor={strokeColor} stopOpacity="0.95" />
                    <stop offset="100%" stopColor={strokeTailColor} stopOpacity="1" />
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

                {/* Subtle horizontal price grid */}
                {[0.2, 0.5, 0.8].map((ratio) => (
                  <line
                    key={ratio}
                    x1={PLOT_PAD_X}
                    y1={CHART_VIEW_H * ratio}
                    x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                    y2={CHART_VIEW_H * ratio}
                    stroke="currentColor"
                    className="text-slate-200/75 dark:text-slate-800/80"
                    strokeWidth="1"
                    strokeDasharray="2 4"
                  />
                ))}

                {/* Area gradient fill (splits cleanly around horizontal entry target when active) */}
                {entryInfo ? (
                  <>
                    <path
                      d={lineGeom.areaPath}
                      fill={aboveColor}
                      fillOpacity="0.18"
                      clipPath={`url(#${winClipAboveId})`}
                    />
                    <path
                      d={lineGeom.areaPath}
                      fill={belowColor}
                      fillOpacity="0.16"
                      clipPath={`url(#${winClipBelowId})`}
                    />
                  </>
                ) : (
                  <>
                    <line
                      x1={PLOT_PAD_X}
                      y1={lineGeom.baselineY}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={lineGeom.baselineY}
                      stroke="currentColor"
                      className="text-slate-300/80 dark:text-slate-700/80"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <path d={lineGeom.areaPath} fill={`url(#${gradientId})`} />
                  </>
                )}

                {/* Branded soft under-glow ribbon behind moving line */}
                <path
                  d={lineGeom.linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeOpacity="0.22"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />

                {/* PREDOCK branded crisp moving line */}
                <path
                  d={lineGeom.linePath}
                  fill="none"
                  stroke={`url(#${lineGradId})`}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />

                {/* Horizontal Entry Mark Line spanning the chart */}
                {entryInfo && (
                  <g data-testid="chart-entry-marker">
                    {/* Soft glow along horizontal entry line */}
                    <line
                      x1={PLOT_PAD_X}
                      y1={entryInfo.entryY}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={entryInfo.entryY}
                      stroke={entryLineColor}
                      strokeOpacity="0.22"
                      strokeWidth="5"
                    />
                    {/* Crisp horizontal target line */}
                    <line
                      data-testid="chart-entry-horizontal-line"
                      x1={PLOT_PAD_X}
                      y1={entryInfo.entryY}
                      x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                      y2={entryInfo.entryY}
                      stroke={entryLineColor}
                      strokeWidth="1.8"
                      strokeDasharray="6 3"
                    />
                    {/* Subtle bullseye on the horizontal line */}
                    <circle
                      cx={entryInfo.entryX}
                      cy={entryInfo.entryY}
                      r="6"
                      fill={entryLineColor}
                      fillOpacity="0.22"
                    />
                    <circle
                      cx={entryInfo.entryX}
                      cy={entryInfo.entryY}
                      r="3.2"
                      fill={entryLineColor}
                      stroke="#FFFFFF"
                      strokeWidth="1.3"
                    />
                  </g>
                )}

                {/* Live horizontal spot guide */}
                <line
                  x1={PLOT_PAD_X}
                  y1={lineGeom.lastY}
                  x2={CHART_VIEW_W - PLOT_PAD_RIGHT}
                  y2={lineGeom.lastY}
                  stroke={strokeColor}
                  strokeOpacity="0.35"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />

                {/* Second-by-second moving dots ("lit by lit") */}
                {lineGeom.coords.map((pt, idx) => {
                  if (idx === lineGeom.coords.length - 1) return null;
                  const src = activePoints[idx];
                  const isTrade = Boolean(src?.isTrade);
                  const isRecent = idx >= lineGeom.coords.length - 7;
                  if (!isTrade && !isRecent && idx % 3 !== 0) return null;
                  const dotColor = isTrade
                    ? src?.tradeSide === 'sell'
                      ? '#EF4444'
                      : '#22C55E'
                    : strokeColor;
                  return (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={isTrade ? 2.6 : isRecent ? 1.8 : 1.3}
                      fill={dotColor}
                      fillOpacity={isTrade ? 0.95 : isRecent ? 0.78 : 0.4}
                    />
                  );
                })}

                {/* Pulsing radar beacon + white-rimmed live tip */}
                <circle
                  cx={lineGeom.lastX}
                  cy={lineGeom.lastY}
                  r="8"
                  fill={strokeColor}
                  fillOpacity="0.22"
                  className="animate-pulse"
                />
                <circle
                  cx={lineGeom.lastX}
                  cy={lineGeom.lastY}
                  r="3.8"
                  fill={strokeColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                />

                {/* Crosshair inspection marker */}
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
                  />
                )}
              </svg>

              {/* Entry Horizontal Tag sitting cleanly on the horizontal entry line */}
              {entryMarker && entryInfo && (
                <div
                  style={{
                    top: `${Math.max(12, Math.min(84, (entryInfo.entryY / CHART_VIEW_H) * 100))}%`,
                  }}
                  className="pointer-events-none absolute left-2 -translate-y-1/2 flex items-center gap-1"
                >
                  <span
                    data-testid="chart-entry-badge"
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-extrabold text-white shadow-sm ${
                      entryIsUpBet ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    ENTRY {formatUsdPrice(entryMarker.entryPrice)}
                  </span>
                </div>
              )}

              {/* Right price scale */}
              <div className="pointer-events-none absolute right-1.5 top-1 bottom-1 flex flex-col justify-between items-end text-[9px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="bg-slate-50/90 dark:bg-[#0B1117]/90 px-1 rounded">
                  {formatUsdPrice(maxPrice)}
                </span>
                <span className="bg-slate-50/90 dark:bg-[#0B1117]/90 px-1 rounded opacity-80">
                  {formatUsdPrice(midPrice)}
                </span>
                <span className="bg-slate-50/90 dark:bg-[#0B1117]/90 px-1 rounded">
                  {formatUsdPrice(minPrice)}
                </span>
              </div>
            </div>

            {/* Dedicated Bottom Time Axis Strip */}
            <div className="shrink-0 h-4 px-2 pr-14 border-t border-slate-200/60 dark:border-slate-800/70 bg-slate-100/70 dark:bg-[#0E151D] flex items-center justify-between text-[9px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{firstTime}</span>
              <span>{midTime}</span>
              <span>{lastTime}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
