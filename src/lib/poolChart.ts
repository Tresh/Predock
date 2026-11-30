import { AERODROME_NVDAC_USDC_POOL_ADDRESS } from './constants';

export const GECKOTERMINAL_NVDAC_OHLCV_URL =
  `https://api.geckoterminal.com/api/v2/networks/base/pools/${AERODROME_NVDAC_USDC_POOL_ADDRESS}/ohlcv/minute?aggregate=1&limit=100` as const;

export const CHART_REFRESH_INTERVAL_MS = 30_000 as const;
export const CURRENT_WINDOW_CANDLES = 20 as const;
export const MAX_WINDOW_CANDLES = 60 as const;

export interface PoolPricePoint {
  timestamp: number;
  open?: number;
  high?: number;
  low?: number;
  close: number;
  volume?: number;
}

export interface PoolPriceSummary {
  latestPrice: number;
  changeUsd: number;
  changePct: number;
  direction: 'up' | 'down' | 'flat';
}

export type PoolAnalysisSignal =
  | 'Bullish'
  | 'Bearish'
  | 'Rebound'
  | 'Cooling'
  | 'Flat';

export interface PoolAnalysis {
  high: number;
  low: number;
  average: number;
  sma5: number;
  change5mUsd: number;
  change5mPct: number;
  rangePositionPct: number;
  signal: PoolAnalysisSignal;
}

export interface SparklineGeometry {
  linePath: string;
  areaPath: string;
  smaPath: string;
  minPrice: number;
  maxPrice: number;
  lastX: number;
  lastY: number;
  baselineY: number;
  coords: Array<{ x: number; y: number }>;
}

export interface CandleBarGeometry {
  x: number;
  wickTopY: number;
  wickBottomY: number;
  bodyTopY: number;
  bodyHeight: number;
  barWidth: number;
  isUp: boolean;
}

export function parseGeckoTerminalOhlcv(
  payload: unknown,
  maxPoints: number = CURRENT_WINDOW_CANDLES,
): PoolPricePoint[] {
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as {
    data?: {
      attributes?: {
        ohlcv_list?: unknown;
      };
    };
  };
  const list = root.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];

  const byTimestamp = new Map<number, PoolPricePoint>();
  for (const candle of list) {
    if (!Array.isArray(candle) || candle.length < 5) continue;
    const timestamp = Number(candle[0]);
    const open = Number(candle[1]);
    const high = Number(candle[2]);
    const low = Number(candle[3]);
    const close = Number(candle[4]);
    const volume = candle.length >= 6 ? Number(candle[5]) : 0;
    if (
      !Number.isFinite(timestamp) ||
      timestamp <= 0 ||
      !Number.isFinite(close) ||
      close <= 0
    ) {
      continue;
    }
    byTimestamp.set(timestamp, {
      timestamp,
      open: Number.isFinite(open) && open > 0 ? open : close,
      high: Number.isFinite(high) && high > 0 ? high : close,
      low: Number.isFinite(low) && low > 0 ? low : close,
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    });
  }

  const sorted = Array.from(byTimestamp.values()).sort(
    (a, b) => a.timestamp - b.timestamp,
  );

  if (maxPoints > 0 && sorted.length > maxPoints) {
    return sorted.slice(-maxPoints);
  }
  return sorted;
}

export function summarizePoolPriceWindow(
  points: PoolPricePoint[],
): PoolPriceSummary | null {
  if (points.length === 0) return null;
  const firstPrice = points[0].close;
  const latestPrice = points[points.length - 1].close;
  const changeUsd = latestPrice - firstPrice;
  const changePct = firstPrice > 0 ? (changeUsd / firstPrice) * 100 : 0;

  let direction: 'up' | 'down' | 'flat' = 'flat';
  if (changeUsd > 0.000001) direction = 'up';
  else if (changeUsd < -0.000001) direction = 'down';

  return {
    latestPrice,
    changeUsd,
    changePct,
    direction,
  };
}

export function analyzePoolPriceWindow(
  points: PoolPricePoint[],
): PoolAnalysis | null {
  if (points.length === 0) return null;

  const highs = points.map((p) =>
    p.high !== undefined && p.high > 0 ? Math.max(p.high, p.close) : p.close,
  );
  const lows = points.map((p) =>
    p.low !== undefined && p.low > 0 ? Math.min(p.low, p.close) : p.close,
  );

  const high = Math.max(...highs);
  const low = Math.min(...lows);
  const closes = points.map((p) => p.close);
  const latest = closes[closes.length - 1];
  const average = closes.reduce((acc, v) => acc + v, 0) / closes.length;

  const smaSlice = closes.slice(-5);
  const sma5 = smaSlice.reduce((acc, v) => acc + v, 0) / smaSlice.length;

  const refIdx = Math.max(0, closes.length - 6);
  const ref5m = closes[refIdx];
  const change5mUsd = latest - ref5m;
  const change5mPct = ref5m > 0 ? (change5mUsd / ref5m) * 100 : 0;

  const span = high - low;
  const rangePositionPct =
    span > 1e-9 ? Math.max(0, Math.min(100, ((latest - low) / span) * 100)) : 50;

  const windowFirst = closes[0];
  const windowChangePct =
    windowFirst > 0 ? ((latest - windowFirst) / windowFirst) * 100 : 0;

  let signal: PoolAnalysisSignal = 'Flat';
  const recentUp = change5mUsd > 0.000001;
  const recentDown = change5mUsd < -0.000001;
  if (Math.abs(change5mPct) < 0.02 && Math.abs(windowChangePct) < 0.02) {
    signal = 'Flat';
  } else if (latest >= sma5 && recentUp) {
    signal = 'Bullish';
  } else if (latest <= sma5 && recentDown) {
    signal = 'Bearish';
  } else if (latest > sma5 && recentDown) {
    signal = 'Cooling';
  } else if (latest < sma5 && recentUp) {
    signal = 'Rebound';
  }

  return {
    high,
    low,
    average,
    sma5,
    change5mUsd,
    change5mPct,
    rangePositionPct,
    signal,
  };
}

export function buildSparklineGeometry(
  points: PoolPricePoint[],
  width: number,
  height: number,
  padX = 4,
  padY = 8,
): SparklineGeometry | null {
  if (points.length === 0 || width <= padX * 2 || height <= padY * 2) {
    return null;
  }

  const prices = points.map((p) => p.close);
  const rawMin = Math.min(...prices);
  const rawMax = Math.max(...prices);
  const span = rawMax - rawMin;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const mapY = (price: number): number => {
    if (span <= 1e-9) {
      return padY + plotH / 2;
    }
    const norm = (price - rawMin) / span;
    return padY + (1 - norm) * plotH;
  };

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padX + plotW / 2
        : padX + (idx / (points.length - 1)) * plotW;
    const y = mapY(p.close);
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  if (coords.length === 1) {
    const only = coords[0];
    const linePath = `M ${padX} ${only.y} L ${width - padX} ${only.y}`;
    const areaPath = `${linePath} L ${width - padX} ${height} L ${padX} ${height} Z`;
    return {
      linePath,
      areaPath,
      smaPath: linePath,
      minPrice: rawMin,
      maxPrice: rawMax,
      lastX: width - padX,
      lastY: only.y,
      baselineY: only.y,
      coords,
    };
  }

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${linePath} L ${last.x} ${height} L ${first.x} ${height} Z`;

  // 5-candle simple moving average curve using same scale
  const smaCoords = points.map((_, idx) => {
    const start = Math.max(0, idx - 4);
    const slice = points.slice(start, idx + 1);
    const avg = slice.reduce((acc, p) => acc + p.close, 0) / slice.length;
    return {
      x: coords[idx].x,
      y: Number(mapY(avg).toFixed(2)),
    };
  });
  const smaPath = smaCoords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');

  return {
    linePath,
    areaPath,
    smaPath,
    minPrice: rawMin,
    maxPrice: rawMax,
    lastX: last.x,
    lastY: last.y,
    baselineY: first.y,
    coords,
  };
}

export function buildCandlesGeometry(
  points: PoolPricePoint[],
  width: number,
  height: number,
  padX = 6,
  padY = 8,
): { bars: CandleBarGeometry[]; minPrice: number; maxPrice: number } | null {
  if (points.length === 0 || width <= padX * 2 || height <= padY * 2) {
    return null;
  }

  const lows = points.map((p) =>
    p.low !== undefined && p.low > 0 ? Math.min(p.low, p.open ?? p.close, p.close) : p.close,
  );
  const highs = points.map((p) =>
    p.high !== undefined && p.high > 0 ? Math.max(p.high, p.open ?? p.close, p.close) : p.close,
  );
  const minPrice = Math.min(...lows);
  const maxPrice = Math.max(...highs);
  const span = maxPrice - minPrice;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const mapY = (price: number): number => {
    if (span <= 1e-9) return padY + plotH / 2;
    const norm = (price - minPrice) / span;
    return padY + (1 - norm) * plotH;
  };

  const slotW = plotW / points.length;
  const barWidth = Math.max(2, Math.min(9, Number((slotW * 0.62).toFixed(2))));

  const bars: CandleBarGeometry[] = points.map((p, idx) => {
    const open = p.open ?? p.close;
    const close = p.close;
    const high = highs[idx];
    const low = lows[idx];

    const x =
      points.length === 1
        ? padX + plotW / 2
        : padX + (idx + 0.5) * slotW;
    const wickTopY = Number(mapY(high).toFixed(2));
    const wickBottomY = Number(mapY(low).toFixed(2));
    const openY = mapY(open);
    const closeY = mapY(close);
    const bodyTopY = Number(Math.min(openY, closeY).toFixed(2));
    const bodyHeight = Number(Math.max(1.6, Math.abs(closeY - openY)).toFixed(2));

    return {
      x: Number(x.toFixed(2)),
      wickTopY,
      wickBottomY,
      bodyTopY,
      bodyHeight,
      barWidth,
      isUp: close >= open,
    };
  });

  return { bars, minPrice, maxPrice };
}

export function formatUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '—';
  return `$${price.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUsdChange(changeUsd: number, changePct: number): string {
  if (!Number.isFinite(changeUsd) || !Number.isFinite(changePct)) return '$0.00 (0.00%)';
  const sign = changeUsd > 0.000001 ? '+' : changeUsd < -0.000001 ? '-' : '';
  const absUsd = Math.abs(changeUsd).toFixed(2);
  const absPct = Math.abs(changePct).toFixed(2);
  return `${sign}$${absUsd} (${sign}${absPct}%)`;
}

export function formatShortSignedUsd(deltaUsd: number): string {
  if (!Number.isFinite(deltaUsd)) return '$0.00';
  const sign = deltaUsd > 0.000001 ? '+' : deltaUsd < -0.000001 ? '-' : '';
  return `${sign}$${Math.abs(deltaUsd).toFixed(2)}`;
}

export function formatCandleTime(timestampSec: number): string {
  if (!Number.isFinite(timestampSec) || timestampSec <= 0) return '';
  const d = new Date(timestampSec * 1000);
  const hh = d.getHours().toString().padStart(2, '0');
  const mm = d.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm}`;
}
