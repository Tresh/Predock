import { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Loader2, Minus } from 'lucide-react';
import {
  analyzePoolPriceWindow,
  buildCandlesGeometry,
  buildSparklineGeometry,
  formatCandleTime,
  formatShortSignedUsd,
  formatUsdChange,
  formatUsdPrice,
  summarizePoolPriceWindow,
  type PoolAnalysisSignal,
  type PoolPricePoint,
  type PoolPriceSummary,
} from '../lib/poolChart';
import { playTapSound } from '../lib/soundEffects';

interface PoolPriceChartProps {
  points: PoolPricePoint[];
  summary: PoolPriceSummary | null;
  loading: boolean;
  error: string | null;
}

type TimeframeMinutes = 15 | 30 | 60;
type ChartMode = 'line' | 'candles';

const CHART_VIEW_W = 360;
const CHART_VIEW_H = 136;

function signalBadgeClass(signal: PoolAnalysisSignal): string {
  switch (signal) {
    case 'Bullish':
    case 'Rebound':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30';
    case 'Bearish':
    case 'Cooling':
      return 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30';
    default:
      return 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
  }
}

export function PoolPriceChart({
  points,
  summary: fallbackSummary,
  loading,
  error,
}: PoolPriceChartProps) {
  const gradientId = useId();
  const [timeframe, setTimeframe] = useState<TimeframeMinutes>(30);
  const [mode, setMode] = useState<ChartMode>('line');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activePoints = points.length > timeframe ? points.slice(-timeframe) : points;
  const summary = summarizePoolPriceWindow(activePoints) ?? fallbackSummary;
  const analysis = analyzePoolPriceWindow(activePoints);
  const lineGeom = buildSparklineGeometry(activePoints, CHART_VIEW_W, CHART_VIEW_H, 6, 12);
  const candlesGeom = buildCandlesGeometry(activePoints, CHART_VIEW_W, CHART_VIEW_H, 6, 12);

  const inspectedPoint =
    hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;

  const isUp = summary?.direction === 'up';
  const isDown = summary?.direction === 'down';

  const strokeColor = isDown
    ? '#E11D48'
    : isUp
      ? '#16A34A'
      : '#64748B';

  const badgeTone = isDown
    ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30'
    : isUp
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30'
      : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';

  const minPrice =
    mode === 'candles' && candlesGeom
      ? candlesGeom.minPrice
      : lineGeom?.minPrice ?? 0;
  const maxPrice =
    mode === 'candles' && candlesGeom
      ? candlesGeom.maxPrice
      : lineGeom?.maxPrice ?? 0;
  const midPrice = minPrice > 0 && maxPrice > 0 ? (minPrice + maxPrice) / 2 : 0;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePoints.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (activePoints.length - 1));
    setHoverIdx(idx);
  };

  const firstTime = activePoints[0] ? formatCandleTime(activePoints[0].timestamp) : '';
  const midTime =
    activePoints.length > 2
      ? formatCandleTime(activePoints[Math.floor(activePoints.length / 2)].timestamp)
      : '';
  const lastTime = activePoints.length > 0 ? 'Now' : '';

  return (
    <section
      aria-label="NVDAc pool price chart and analysis"
      data-testid="pool-price-chart"
      className="shrink-0 w-full max-w-2xl mx-auto bg-white dark:bg-[#111822] border-b md:border-x border-slate-200 dark:border-slate-800 px-3 pt-2 pb-2 flex flex-col gap-1.5"
    >
      {/* Top Row: Ticker + Latest/Inspected Price + Change */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white whitespace-nowrap">
            NVDAc / USDC
          </span>
          {inspectedPoint ? (
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
              · {formatCandleTime(inspectedPoint.timestamp)}
            </span>
          ) : (
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              · {timeframe}m
            </span>
          )}
        </div>

        {summary && !error ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="chart-latest-price"
              className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums"
            >
              {formatUsdPrice(inspectedPoint ? inspectedPoint.close : summary.latestPrice)}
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

      {/* Controls Row: Timeframe selector + Line/Candle toggle + Trend Signal */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
            {([15, 30, 60] as const).map((tf) => {
              const active = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setTimeframe(tf);
                    setHoverIdx(null);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#111822] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tf === 60 ? '1h' : `${tf}m`}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80">
            {(['line', 'candles'] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setMode(m);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#111822] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {m === 'line' ? 'Line' : 'Candles'}
                </button>
              );
            })}
          </div>
        </div>

        {analysis && !error && (
          <span
            data-testid="chart-signal"
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-tight ${signalBadgeClass(analysis.signal)}`}
          >
            {analysis.signal}
          </span>
        )}
      </div>

      {/* Plot Area (taller for visual analysis while preserving zero page scroll) */}
      <div className="relative w-full h-[132px] sm:h-[164px] rounded-xl bg-slate-50/80 dark:bg-[#0B1117] border border-slate-200/80 dark:border-slate-800/80 overflow-hidden flex items-center justify-center">
        {loading && points.length === 0 ? (
          <div
            data-testid="chart-loading"
            className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Loading pool chart...</span>
          </div>
        ) : error || !lineGeom || !candlesGeom ? (
          <p
            data-testid="chart-unavailable"
            className="text-xs font-medium text-slate-500 dark:text-slate-400 px-3 text-center"
          >
            Chart unavailable right now
          </p>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${CHART_VIEW_W} ${CHART_VIEW_H}`}
              preserveAspectRatio="none"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverIdx(null)}
              className="w-full h-full block touch-none select-none"
              role="img"
              aria-label={`NVDAc pool price chart currently ${formatUsdPrice(summary!.latestPrice)}`}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Subtle horizontal reference grid */}
              {[0.2, 0.5, 0.8].map((ratio) => (
                <line
                  key={ratio}
                  x1="6"
                  y1={CHART_VIEW_H * ratio}
                  x2={CHART_VIEW_W - 6}
                  y2={CHART_VIEW_H * ratio}
                  stroke="currentColor"
                  className="text-slate-200/80 dark:text-slate-800/90"
                  strokeWidth="1"
                />
              ))}

              {mode === 'line' ? (
                <>
                  <line
                    x1="6"
                    y1={lineGeom.baselineY}
                    x2={CHART_VIEW_W - 6}
                    y2={lineGeom.baselineY}
                    stroke="currentColor"
                    className="text-slate-300 dark:text-slate-700"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />

                  <path d={lineGeom.areaPath} fill={`url(#${gradientId})`} />

                  {/* 5m moving average overlay */}
                  <path
                    d={lineGeom.smaPath}
                    fill="none"
                    stroke="currentColor"
                    className="text-amber-500/80 dark:text-amber-400/75"
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                    vectorEffect="non-scaling-stroke"
                  />

                  <path
                    d={lineGeom.linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />

                  <circle
                    cx={lineGeom.lastX}
                    cy={lineGeom.lastY}
                    r="3.2"
                    fill={strokeColor}
                  />
                </>
              ) : (
                candlesGeom.bars.map((bar, i) => {
                  const color = bar.isUp ? '#16A34A' : '#E11D48';
                  return (
                    <g key={i}>
                      <line
                        x1={bar.x}
                        y1={bar.wickTopY}
                        x2={bar.x}
                        y2={bar.wickBottomY}
                        stroke={color}
                        strokeWidth="1.2"
                      />
                      <rect
                        x={bar.x - bar.barWidth / 2}
                        y={bar.bodyTopY}
                        width={bar.barWidth}
                        height={bar.bodyHeight}
                        rx="0.8"
                        fill={color}
                      />
                    </g>
                  );
                })
              )}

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

            {/* Right price scale */}
            <div className="pointer-events-none absolute right-1.5 top-1 bottom-4 flex flex-col justify-between items-end text-[9px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="bg-slate-50/85 dark:bg-[#0B1117]/85 px-1 rounded">
                {formatUsdPrice(maxPrice)}
              </span>
              <span className="bg-slate-50/85 dark:bg-[#0B1117]/85 px-1 rounded opacity-80">
                {formatUsdPrice(midPrice)}
              </span>
              <span className="bg-slate-50/85 dark:bg-[#0B1117]/85 px-1 rounded">
                {formatUsdPrice(minPrice)}
              </span>
            </div>

            {/* Bottom time axis */}
            <div className="pointer-events-none absolute left-2 right-14 bottom-0.5 flex items-center justify-between text-[9px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
              <span>{firstTime}</span>
              <span>{midTime}</span>
              <span>{lastTime}</span>
            </div>
          </>
        )}
      </div>

      {/* Compact Analysis Strip */}
      {analysis && !error && (
        <div
          data-testid="chart-analysis-strip"
          className="grid grid-cols-4 gap-1.5 text-[10px]"
        >
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2 py-1">
            <div className="text-[9px] text-slate-500 dark:text-slate-400">5m Move</div>
            <div
              className={`font-mono font-bold tabular-nums truncate ${
                analysis.change5mUsd > 0.000001
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : analysis.change5mUsd < -0.000001
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {formatShortSignedUsd(analysis.change5mUsd)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2 py-1">
            <div className="text-[9px] text-slate-500 dark:text-slate-400">5m Avg</div>
            <div className="font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums truncate">
              {formatUsdPrice(analysis.sma5)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2 py-1">
            <div className="text-[9px] text-slate-500 dark:text-slate-400">Low</div>
            <div className="font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums truncate">
              {formatUsdPrice(analysis.low)}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 px-2 py-1">
            <div className="text-[9px] text-slate-500 dark:text-slate-400">High</div>
            <div className="font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums truncate">
              {formatUsdPrice(analysis.high)}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
