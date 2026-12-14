import { BASE_MAINNET_USDC_ADDRESS, DEFAULT_ASSET_DECIMALS, Side } from './constants';

export function getGeckoTerminalOhlcvUrl(poolAddress: string): string {
  return `https://api.geckoterminal.com/api/v2/networks/base/pools/${poolAddress}/ohlcv/minute?aggregate=1&limit=100`;
}

export function getGeckoTerminalTradesUrl(poolAddress: string): string {
  return `https://api.geckoterminal.com/api/v2/networks/base/pools/${poolAddress}/trades`;
}

export function getGeckoTerminalTokenUrl(tokenAddress: string): string {
  return `https://api.geckoterminal.com/api/v2/networks/base/tokens/${tokenAddress}`;
}

export function getGeckoTerminalPoolDetailUrl(poolAddress: string): string {
  return `https://api.geckoterminal.com/api/v2/networks/base/pools/${poolAddress}?include=base_token,quote_token`;
}

export function getDexScreenerPairUrl(poolAddress: string): string {
  return `https://api.dexscreener.com/latest/dex/pairs/base/${poolAddress}`;
}

export function getFullChartWebUrl(poolAddress: string): string {
  return `https://dexscreener.com/base/${poolAddress}`;
}

export interface PoolMarketStats {
  marketCapUsd: number | null;
  fdvUsd: number | null;
  referencePriceUsd: number | null;
  normalizedSupply: number | null;
  externalChartUrl: string;
}

export interface PoolTokenMeta {
  usdcIsToken0: boolean;
  tokenDecimals: number;
  tokenAddress: string | null;
}

const configuredMainnetRpc =
  typeof import.meta !== 'undefined'
    ? (
        (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_BASE_MAINNET_RPC_URL ?? ''
      ).trim()
    : '';

export const BASE_MAINNET_RPC_URLS: readonly string[] = Array.from(
  new Set([
    ...(configuredMainnetRpc ? [configuredMainnetRpc] : []),
    'https://base-rpc.publicnode.com',
    'https://mainnet.base.org',
  ]),
);

export const CHART_REFRESH_INTERVAL_MS = 30_000 as const;
export const TRADES_REFRESH_INTERVAL_MS = 12_000 as const;
export const POOL_SPOT_POLL_INTERVAL_MS = 1_500 as const;
export const CURRENT_WINDOW_CANDLES = 20 as const;
export const MAX_WINDOW_CANDLES = 60 as const;

export type ChartTimeframe = '1s' | '10s' | '1m' | '15m' | '30m' | '1h';
export type ChartViewTimeframe = 'live' | '15m' | '1h';
export type ChartVisualMode = 'line' | 'candles';

export interface PoolPricePoint {
  timestamp: number;
  open?: number;
  high?: number;
  low?: number;
  close: number;
  volume?: number;
  isTrade?: boolean;
  tradeSide?: 'buy' | 'sell';
}

export interface PoolTradeTick {
  timestamp: number;
  price: number;
  side: 'buy' | 'sell';
  volumeUsd: number;
  txHash?: string;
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

export interface LiveMomentum {
  lastDeltaUsd: number;
  lastDeltaPct: number;
  tickDirection: 'up' | 'down' | 'flat';
  streakCount: number;
  streakSide: 'up' | 'down' | 'flat';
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

export interface ChartEntryMarker {
  roundId: string;
  side: number;
  stakeUsdc: number;
  estimatedPayoutUsdc: number;
  entryTimestampSec: number;
  entryPrice: number;
  lockTimeSec?: number;
  endTimeSec?: number;
}

export interface EntryMarkerRenderInfo {
  entryX: number;
  entryY: number;
  isBeforeWindow: boolean;
  lockX: number | null;
  priceDiffUsd: number;
  priceDiffPct: number;
  isWinning: boolean;
  isTied: boolean;
  projectedReturnUsdc: number;
  projectedNetProfitUsdc: number;
}

export interface RoundLockReference {
  roundId: string;
  lockTimeSec: number;
  endTimeSec: number;
  lockPrice: number;
  priceDiffUsd: number;
  priceDiffPct: number;
  leadingSide: number;
  isEstimatedFromPool: boolean;
}

export interface RoundWatchRenderInfo {
  lockX: number | null;
  lockY: number;
  endX: number | null;
  priceDiffUsd: number;
  priceDiffPct: number;
  leadingSide: number;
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

export function parseGeckoTerminalTrades(
  payload: unknown,
  assetTokenAddress?: string | null,
): PoolTradeTick[] {
  if (!payload || typeof payload !== 'object') return [];
  const list = (payload as { data?: unknown }).data;
  if (!Array.isArray(list)) return [];

  const assetLower = assetTokenAddress?.toLowerCase() ?? null;
  const usdcLower = BASE_MAINNET_USDC_ADDRESS.toLowerCase();
  const parsed: PoolTradeTick[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const attrs = (item as { attributes?: Record<string, unknown> }).attributes;
    if (!attrs) continue;

    const tsMs = Date.parse(String(attrs.block_timestamp ?? ''));
    if (!Number.isFinite(tsMs) || tsMs <= 0) continue;
    const timestamp = Math.floor(tsMs / 1000);

    const fromAddr = String(attrs.from_token_address ?? '').toLowerCase();
    const toAddr = String(attrs.to_token_address ?? '').toLowerCase();
    const kind = attrs.kind === 'sell' ? 'sell' : 'buy';

    let price = NaN;
    if (assetLower && toAddr === assetLower) {
      price = Number(attrs.price_to_in_usd);
    } else if (assetLower && fromAddr === assetLower) {
      price = Number(attrs.price_from_in_usd);
    } else if (fromAddr === usdcLower && toAddr && toAddr !== usdcLower) {
      price = Number(attrs.price_to_in_usd);
    } else if (toAddr === usdcLower && fromAddr && fromAddr !== usdcLower) {
      price = Number(attrs.price_from_in_usd);
    } else {
      price = Number(kind === 'buy' ? attrs.price_to_in_usd : attrs.price_from_in_usd);
    }

    if (!Number.isFinite(price) || price <= 0) continue;

    const volumeUsd = Number(attrs.volume_in_usd ?? 0);
    parsed.push({
      timestamp,
      price,
      side: kind,
      volumeUsd: Number.isFinite(volumeUsd) && volumeUsd >= 0 ? volumeUsd : 0,
      txHash: typeof attrs.tx_hash === 'string' ? attrs.tx_hash : undefined,
    });
  }

  return parsed.sort((a, b) => a.timestamp - b.timestamp);
}

export function decodeAbiAddressWord(hexResult: string): string | null {
  if (typeof hexResult !== 'string' || !hexResult.startsWith('0x')) return null;
  const clean = hexResult.slice(2);
  if (clean.length < 64) return null;
  return `0x${clean.slice(24, 64).toLowerCase()}`;
}

export function decodeAbiUint8(hexResult: string): number | null {
  if (typeof hexResult !== 'string' || !hexResult.startsWith('0x')) return null;
  const clean = hexResult.slice(2);
  if (clean.length < 64) return null;
  try {
    const val = Number(BigInt(`0x${clean.slice(0, 64)}`));
    return Number.isInteger(val) && val >= 0 && val <= 36 ? val : null;
  } catch {
    return null;
  }
}

/**
 * Decodes Aerodrome Slipstream CLPool slot0() result for any token/USDC pool.
 * sqrtPriceX96 = first 32 bytes (uint160).
 * rawRatio = (sqrtPriceX96 / 2^96)^2 = token1_raw / token0_raw.
 */
export function decodeAerodromeSlot0Price(
  hexResult: string,
  usdPerUsdc = 1,
  meta: PoolTokenMeta = {
    usdcIsToken0: true,
    tokenDecimals: DEFAULT_ASSET_DECIMALS,
    tokenAddress: null,
  },
): number | null {
  if (typeof hexResult !== 'string' || !hexResult.startsWith('0x')) return null;
  const clean = hexResult.slice(2);
  if (clean.length < 64) return null;

  try {
    const word0 = clean.slice(0, 64);
    const sqrtPriceX96 = BigInt(`0x${word0}`);
    if (sqrtPriceX96 <= 0n) return null;

    const q96 = 2 ** 96;
    const sqrtNum = Number(sqrtPriceX96) / q96;
    const rawRatio = sqrtNum * sqrtNum;
    if (!Number.isFinite(rawRatio) || rawRatio <= 0) return null;

    const decimalDiff = meta.tokenDecimals - 6;
    const decimalScale = 10 ** decimalDiff;
    const usdcPerToken = meta.usdcIsToken0
      ? decimalScale / rawRatio
      : rawRatio * decimalScale;

    const scale = Number.isFinite(usdPerUsdc) && usdPerUsdc > 0.8 && usdPerUsdc < 1.2 ? usdPerUsdc : 1;
    const usdPrice = usdcPerToken * scale;
    if (!Number.isFinite(usdPrice) || usdPrice <= 0) return null;
    return usdPrice;
  } catch {
    return null;
  }
}

const poolMetaCache = new Map<string, PoolTokenMeta>();

export function getCachedPoolTokenMeta(poolAddress: string): PoolTokenMeta | undefined {
  return poolMetaCache.get(poolAddress.toLowerCase());
}

export async function resolvePoolTokenMeta(
  poolAddress: string,
  rpcUrls: ReadonlyArray<string> = BASE_MAINNET_RPC_URLS,
  signal?: AbortSignal,
): Promise<PoolTokenMeta> {
  const key = poolAddress.toLowerCase();
  const cached = poolMetaCache.get(key);
  if (cached) return cached;

  const defaultMeta: PoolTokenMeta = {
    usdcIsToken0: true,
    tokenDecimals: DEFAULT_ASSET_DECIMALS,
    tokenAddress: null,
  };

  for (const rpcUrl of rpcUrls) {
    try {
      const [res0, res1] = await Promise.all([
        fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_call',
            params: [{ to: poolAddress, data: '0x0dfe1681' }, 'latest'],
          }),
          signal,
        }),
        fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'eth_call',
            params: [{ to: poolAddress, data: '0xd21220a7' }, 'latest'],
          }),
          signal,
        }),
      ]);

      if (!res0.ok || !res1.ok) continue;
      const [j0, j1] = (await Promise.all([res0.json(), res1.json()])) as [
        { result?: string },
        { result?: string },
      ];
      const token0 = j0.result ? decodeAbiAddressWord(j0.result) : null;
      const token1 = j1.result ? decodeAbiAddressWord(j1.result) : null;
      if (!token0 || !token1) continue;

      const usdcLower = BASE_MAINNET_USDC_ADDRESS.toLowerCase();
      const usdcIsToken0 = token1 === usdcLower ? false : true;
      const assetToken = usdcIsToken0 ? token1 : token0;

      let tokenDecimals: number = DEFAULT_ASSET_DECIMALS;
      try {
        const decRes = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 3,
            method: 'eth_call',
            params: [{ to: assetToken, data: '0x313ce567' }, 'latest'],
          }),
          signal,
        });
        if (decRes.ok) {
          const decJson = (await decRes.json()) as { result?: string };
          const decodedDec = decJson.result ? decodeAbiUint8(decJson.result) : null;
          if (decodedDec !== null) {
            tokenDecimals = decodedDec;
          }
        }
      } catch {
        // Keep default decimals
      }

      const resolved: PoolTokenMeta = {
        usdcIsToken0,
        tokenDecimals,
        tokenAddress: assetToken,
      };
      poolMetaCache.set(key, resolved);
      return resolved;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return defaultMeta;
      }
    }
  }

  return defaultMeta;
}

export function seedSecondTicksFromData(
  candles: PoolPricePoint[],
  trades: PoolTradeTick[],
  livePrice: number | null,
  nowSec: number,
  windowSeconds = 120,
): PoolPricePoint[] {
  const count = Math.max(10, windowSeconds);
  const startSec = nowSec - count + 1;

  const tradeBySec = new Map<number, PoolTradeTick>();
  for (const t of trades) {
    tradeBySec.set(t.timestamp, t);
  }

  const baseEvents: Array<{ timestamp: number; price: number }> = [];
  for (const c of candles) {
    const open = c.open && c.open > 0 ? c.open : c.close;
    const isBullish = c.close >= open;
    if (c.open && c.open > 0) {
      baseEvents.push({ timestamp: c.timestamp, price: c.open });
    }
    if (isBullish) {
      if (c.low && c.low > 0) {
        baseEvents.push({ timestamp: c.timestamp + 18, price: c.low });
      }
      if (c.high && c.high > 0) {
        baseEvents.push({ timestamp: c.timestamp + 38, price: c.high });
      }
    } else {
      if (c.high && c.high > 0) {
        baseEvents.push({ timestamp: c.timestamp + 18, price: c.high });
      }
      if (c.low && c.low > 0) {
        baseEvents.push({ timestamp: c.timestamp + 38, price: c.low });
      }
    }
    baseEvents.push({ timestamp: c.timestamp + 55, price: c.close });
  }
  for (const t of trades) {
    baseEvents.push({ timestamp: t.timestamp, price: t.price });
  }
  if (livePrice && livePrice > 0) {
    baseEvents.push({ timestamp: nowSec, price: livePrice });
  }
  baseEvents.sort((a, b) => a.timestamp - b.timestamp);

  // Deduplicate same-second events (keep latest price at that second)
  const events: Array<{ timestamp: number; price: number }> = [];
  for (const ev of baseEvents) {
    const prev = events[events.length - 1];
    if (prev && prev.timestamp === ev.timestamp) {
      prev.price = ev.price;
    } else {
      events.push({ ...ev });
    }
  }

  const fallbackBase =
    livePrice ??
    trades[trades.length - 1]?.price ??
    candles[candles.length - 1]?.close ??
    0;

  if (fallbackBase <= 0) return [];

  const interpolatePriceAt = (sec: number): number => {
    if (events.length === 0) return fallbackBase;
    if (sec <= events[0].timestamp) return events[0].price;
    const lastEv = events[events.length - 1];
    if (sec >= lastEv.timestamp) return lastEv.price;

    // Find bracketing events for smooth linear bridge across quiet seconds
    let lo = 0;
    let hi = events.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].timestamp <= sec) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    const left = events[lo];
    const right = events[hi];
    const dt = right.timestamp - left.timestamp;
    if (dt <= 0) return right.price;
    const ratio = (sec - left.timestamp) / dt;
    return left.price + (right.price - left.price) * ratio;
  };

  const result: PoolPricePoint[] = [];
  for (let sec = startSec; sec <= nowSec; sec += 1) {
    const trade = tradeBySec.get(sec);
    const price =
      sec === nowSec && livePrice && livePrice > 0
        ? livePrice
        : trade
          ? trade.price
          : interpolatePriceAt(sec);

    result.push({
      timestamp: sec,
      open: price,
      high: price,
      low: price,
      close: price,
      isTrade: Boolean(trade),
      tradeSide: trade?.side,
    });
  }

  return result;
}

export function aggregateTicksToSecondsBuckets(
  ticks: PoolPricePoint[],
  bucketSeconds: number,
  maxBuckets = 48,
): PoolPricePoint[] {
  if (ticks.length === 0) return [];
  const step = Math.max(1, Math.floor(bucketSeconds));
  if (step === 1) {
    return ticks.length > maxBuckets ? ticks.slice(-maxBuckets) : ticks;
  }

  const buckets = new Map<number, PoolPricePoint>();
  for (const t of ticks) {
    const bucketTs = Math.floor(t.timestamp / step) * step;
    const existing = buckets.get(bucketTs);
    if (!existing) {
      buckets.set(bucketTs, {
        timestamp: bucketTs,
        open: t.open ?? t.close,
        high: t.high ?? t.close,
        low: t.low ?? t.close,
        close: t.close,
        isTrade: Boolean(t.isTrade),
        tradeSide: t.tradeSide,
      });
    } else {
      existing.high = Math.max(existing.high ?? existing.close, t.high ?? t.close);
      existing.low = Math.min(existing.low ?? existing.close, t.low ?? t.close);
      existing.close = t.close;
      if (t.isTrade) {
        existing.isTrade = true;
        existing.tradeSide = t.tradeSide ?? existing.tradeSide;
      }
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => a.timestamp - b.timestamp);
  if (maxBuckets > 0 && sorted.length > maxBuckets) {
    return sorted.slice(-maxBuckets);
  }
  return sorted;
}

export function selectChartSeriesForTimeframe(
  timeframe: ChartViewTimeframe,
  points: PoolPricePoint[],
  secondTicks: PoolPricePoint[],
  visualMode: ChartVisualMode = 'line',
): {
  series: PoolPricePoint[];
  includeSeconds: boolean;
  label: string;
} {
  if (timeframe === '15m') {
    const base = points.length >= 2 ? points.slice(-15) : aggregateTicksToSecondsBuckets(secondTicks, 15, 40);
    return {
      series: base,
      includeSeconds: false,
      label: '15m',
    };
  }

  if (timeframe === '1h') {
    const base = points.length >= 2 ? points.slice(-60) : aggregateTicksToSecondsBuckets(secondTicks, 60, 60);
    return {
      series: base,
      includeSeconds: false,
      label: '1h',
    };
  }

  // 'live': 60-second 1s stream (or 5s candles if visualMode === 'candles')
  if (visualMode === 'candles') {
    const liveTicks = secondTicks.length > 0 ? secondTicks.slice(-90) : points.slice(-15);
    const series =
      secondTicks.length > 0
        ? aggregateTicksToSecondsBuckets(liveTicks, 5, 18)
        : liveTicks;
    return {
      series,
      includeSeconds: true,
      label: 'Live · 5s',
    };
  }

  const liveLine =
    secondTicks.length > 0
      ? secondTicks.slice(-60)
      : points.slice(-60);

  return {
    series: liveLine,
    includeSeconds: secondTicks.length > 0,
    label: secondTicks.length > 0 ? 'Live · 1s' : '1m',
  };
}

export function computeLiveMomentum(ticks: PoolPricePoint[]): LiveMomentum {
  if (ticks.length < 2) {
    return {
      lastDeltaUsd: 0,
      lastDeltaPct: 0,
      tickDirection: 'flat',
      streakCount: 0,
      streakSide: 'flat',
    };
  }

  const latest = ticks[ticks.length - 1].close;
  const prev = ticks[ticks.length - 2].close;
  const lastDeltaUsd = latest - prev;
  const lastDeltaPct = prev > 0 ? (lastDeltaUsd / prev) * 100 : 0;

  let tickDirection: 'up' | 'down' | 'flat' = 'flat';
  if (lastDeltaUsd > 1e-6) tickDirection = 'up';
  else if (lastDeltaUsd < -1e-6) tickDirection = 'down';

  let streakSide: 'up' | 'down' | 'flat' = 'flat';
  let streakCount = 0;
  for (let i = ticks.length - 1; i >= 1; i -= 1) {
    const d = ticks[i].close - ticks[i - 1].close;
    if (Math.abs(d) <= 1e-6) continue;
    const dir: 'up' | 'down' = d > 0 ? 'up' : 'down';
    if (streakSide === 'flat') {
      streakSide = dir;
      streakCount = 1;
    } else if (streakSide === dir) {
      streakCount += 1;
    } else {
      break;
    }
  }

  return {
    lastDeltaUsd,
    lastDeltaPct,
    tickDirection,
    streakCount,
    streakSide,
  };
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
  if (Math.abs(change5mPct) < 0.01 && Math.abs(windowChangePct) < 0.01) {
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

function computeVisualPriceBounds(
  rawMin: number,
  rawMax: number,
): { minPrice: number; maxPrice: number; span: number } {
  const rawSpan = rawMax - rawMin;
  if (rawSpan <= 1e-9) {
    return { minPrice: rawMin, maxPrice: rawMax, span: 0 };
  }
  const mid = (rawMin + rawMax) / 2;
  // Prevent sub-0.08% micro-jitter or USDC rounding diffs from stretching full chart height
  const minVisualSpan = mid > 0 ? mid * 0.0008 : 0;
  if (minVisualSpan > 0 && rawSpan < minVisualSpan) {
    const half = minVisualSpan / 2;
    return {
      minPrice: mid - half,
      maxPrice: mid + half,
      span: minVisualSpan,
    };
  }
  return { minPrice: rawMin, maxPrice: rawMax, span: rawSpan };
}

export function buildSparklineGeometry(
  points: PoolPricePoint[],
  width: number,
  height: number,
  padX = 4,
  padY = 8,
  anchorPrices?: number[],
  padRight = padX,
): SparklineGeometry | null {
  if (points.length === 0 || width <= padX + padRight || height <= padY * 2) {
    return null;
  }

  const prices = points.map((p) => p.close);
  const validAnchors = (anchorPrices ?? []).filter((p) => Number.isFinite(p) && p > 0);
  const allPrices = [...prices, ...validAnchors];
  const rawMin = Math.min(...allPrices);
  const rawMax = Math.max(...allPrices);
  const { minPrice, maxPrice, span } = computeVisualPriceBounds(rawMin, rawMax);
  const plotW = width - padX - padRight;
  const plotH = height - padY * 2;

  const mapY = (price: number): number => {
    if (span <= 1e-9) {
      return padY + plotH / 2;
    }
    const norm = (price - minPrice) / span;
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
    const linePath = `M ${padX} ${only.y} L ${width - padRight} ${only.y}`;
    const areaPath = `${linePath} L ${width - padRight} ${height} L ${padX} ${height} Z`;
    return {
      linePath,
      areaPath,
      smaPath: linePath,
      minPrice,
      maxPrice,
      lastX: width - padRight,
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
    minPrice,
    maxPrice,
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
  anchorPrices?: number[],
  padRight = padX,
): { bars: CandleBarGeometry[]; minPrice: number; maxPrice: number } | null {
  if (points.length === 0 || width <= padX + padRight || height <= padY * 2) {
    return null;
  }

  const lows = points.map((p) =>
    p.low !== undefined && p.low > 0 ? Math.min(p.low, p.open ?? p.close, p.close) : p.close,
  );
  const highs = points.map((p) =>
    p.high !== undefined && p.high > 0 ? Math.max(p.high, p.open ?? p.close, p.close) : p.close,
  );
  const validAnchors = (anchorPrices ?? []).filter((p) => Number.isFinite(p) && p > 0);
  const rawMin = Math.min(...lows, ...validAnchors);
  const rawMax = Math.max(...highs, ...validAnchors);
  const { minPrice, maxPrice, span } = computeVisualPriceBounds(rawMin, rawMax);
  const plotW = width - padX - padRight;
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

export function computeEntryMarkerRenderInfo(
  marker: ChartEntryMarker,
  currentPrice: number,
  points: PoolPricePoint[],
  width: number,
  height: number,
  minPrice: number,
  maxPrice: number,
  padX = 6,
  padY = 12,
  padRight = padX,
): EntryMarkerRenderInfo | null {
  if (
    points.length === 0 ||
    !Number.isFinite(marker.entryPrice) ||
    marker.entryPrice <= 0 ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0
  ) {
    return null;
  }

  const plotW = width - padX - padRight;
  const plotH = height - padY * 2;
  const span = maxPrice - minPrice;

  const mapY = (price: number): number => {
    if (span <= 1e-9) return padY + plotH / 2;
    const norm = Math.max(0, Math.min(1, (price - minPrice) / span));
    return padY + (1 - norm) * plotH;
  };

  const firstTs = points[0].timestamp;
  const lastTs = points[points.length - 1].timestamp;
  const tsSpan = Math.max(1, lastTs - firstTs);

  const isBeforeWindow = marker.entryTimestampSec < firstTs;
  const entryX = isBeforeWindow
    ? padX
    : Number(
        (
          padX +
          Math.max(0, Math.min(1, (marker.entryTimestampSec - firstTs) / tsSpan)) *
            plotW
        ).toFixed(2),
      );
  const entryY = Number(mapY(marker.entryPrice).toFixed(2));

  let lockX: number | null = null;
  const targetTs = marker.endTimeSec ?? marker.lockTimeSec;
  if (targetTs && targetTs >= firstTs && targetTs <= lastTs) {
    lockX = Number(
      (padX + ((targetTs - firstTs) / tsSpan) * plotW).toFixed(2),
    );
  }

  const priceDiffUsd = currentPrice - marker.entryPrice;
  const priceDiffPct = (priceDiffUsd / marker.entryPrice) * 100;
  const isTied = Math.abs(priceDiffUsd) < 1e-6;
  const isWinning =
    marker.side === Side.Up
      ? priceDiffUsd > 1e-6
      : marker.side === Side.Down
        ? priceDiffUsd < -1e-6
        : false;

  const projectedReturnUsdc = isWinning
    ? marker.estimatedPayoutUsdc
    : isTied
      ? marker.stakeUsdc
      : 0;
  const projectedNetProfitUsdc = isWinning
    ? Math.max(0, marker.estimatedPayoutUsdc - marker.stakeUsdc)
    : isTied
      ? 0
      : -marker.stakeUsdc;

  return {
    entryX,
    entryY,
    isBeforeWindow,
    lockX,
    priceDiffUsd,
    priceDiffPct,
    isWinning,
    isTied,
    projectedReturnUsdc,
    projectedNetProfitUsdc,
  };
}

export function computeRoundWatchRenderInfo(
  watch: RoundLockReference,
  currentPrice: number,
  points: PoolPricePoint[],
  width: number,
  height: number,
  minPrice: number,
  maxPrice: number,
  padX = 6,
  padY = 12,
  padRight = padX,
): RoundWatchRenderInfo | null {
  if (
    points.length === 0 ||
    !Number.isFinite(watch.lockPrice) ||
    watch.lockPrice <= 0
  ) {
    return null;
  }

  const plotW = width - padX - padRight;
  const plotH = height - padY * 2;
  const span = maxPrice - minPrice;

  const mapY = (price: number): number => {
    if (span <= 1e-9) return padY + plotH / 2;
    const norm = Math.max(0, Math.min(1, (price - minPrice) / span));
    return padY + (1 - norm) * plotH;
  };

  const firstTs = points[0].timestamp;
  const lastTs = points[points.length - 1].timestamp;
  const tsSpan = Math.max(1, lastTs - firstTs);

  const lockX =
    watch.lockTimeSec >= firstTs && watch.lockTimeSec <= lastTs
      ? Number((padX + ((watch.lockTimeSec - firstTs) / tsSpan) * plotW).toFixed(2))
      : null;

  const endX =
    watch.endTimeSec >= firstTs && watch.endTimeSec <= lastTs
      ? Number((padX + ((watch.endTimeSec - firstTs) / tsSpan) * plotW).toFixed(2))
      : null;

  const lockY = Number(mapY(watch.lockPrice).toFixed(2));
  const spot = Number.isFinite(currentPrice) && currentPrice > 0 ? currentPrice : watch.lockPrice;
  const priceDiffUsd = spot - watch.lockPrice;
  const priceDiffPct = (priceDiffUsd / watch.lockPrice) * 100;
  const leadingSide =
    priceDiffUsd > 1e-6
      ? Side.Up
      : priceDiffUsd < -1e-6
        ? Side.Down
        : Side.None;

  return {
    lockX,
    lockY,
    endX,
    priceDiffUsd,
    priceDiffPct,
    leadingSide,
  };
}

export function formatUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '--';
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

export function formatCandleTime(timestampSec: number, includeSeconds = false): string {
  if (!Number.isFinite(timestampSec) || timestampSec <= 0) return '';
  const d = new Date(timestampSec * 1000);
  const hh = d.getHours().toString().padStart(2, '0');
  const mm = d.getMinutes().toString().padStart(2, '0');
  if (!includeSeconds) {
    return `${hh}:${mm}`;
  }
  const ss = d.getSeconds().toString().padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function toPositiveFiniteNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function parseGeckoTerminalTokenStats(
  payload: unknown,
  fallbackPoolAddress: string,
): PoolMarketStats | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = (payload as { data?: { attributes?: Record<string, unknown> } }).data;
  const attrs = data?.attributes;
  if (!attrs) return null;

  const address = String(attrs.address ?? '').toLowerCase();
  if (address === BASE_MAINNET_USDC_ADDRESS.toLowerCase()) return null;

  const marketCapUsd = toPositiveFiniteNumber(attrs.market_cap_usd);
  const fdvUsd = toPositiveFiniteNumber(attrs.fdv_usd);
  const referencePriceUsd = toPositiveFiniteNumber(attrs.price_usd);
  const normalizedSupply = toPositiveFiniteNumber(attrs.normalized_total_supply);

  if (marketCapUsd === null && fdvUsd === null && normalizedSupply === null) {
    return null;
  }

  return {
    marketCapUsd,
    fdvUsd,
    referencePriceUsd,
    normalizedSupply,
    externalChartUrl: getFullChartWebUrl(fallbackPoolAddress),
  };
}

export function parseGeckoTerminalPoolStats(
  payload: unknown,
  poolAddress: string,
): PoolMarketStats | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as {
    data?: {
      attributes?: Record<string, unknown>;
      relationships?: {
        base_token?: { data?: { id?: string } };
        quote_token?: { data?: { id?: string } };
      };
    };
    included?: Array<{
      id?: string;
      type?: string;
      attributes?: Record<string, unknown>;
    }>;
  };

  const usdcLower = BASE_MAINNET_USDC_ADDRESS.toLowerCase();
  const included = Array.isArray(root.included) ? root.included : [];
  for (const item of included) {
    if (item?.type !== 'token' || !item.attributes) continue;
    const addr = String(item.attributes.address ?? '').toLowerCase();
    if (!addr || addr === usdcLower) continue;

    const marketCapUsd = toPositiveFiniteNumber(item.attributes.market_cap_usd);
    const fdvUsd = toPositiveFiniteNumber(item.attributes.fdv_usd);
    const referencePriceUsd = toPositiveFiniteNumber(item.attributes.price_usd);
    const normalizedSupply = toPositiveFiniteNumber(item.attributes.normalized_total_supply);

    if (marketCapUsd !== null || fdvUsd !== null || normalizedSupply !== null) {
      return {
        marketCapUsd,
        fdvUsd,
        referencePriceUsd,
        normalizedSupply,
        externalChartUrl: getFullChartWebUrl(poolAddress),
      };
    }
  }

  return null;
}

export function parseDexScreenerPairStats(
  payload: unknown,
  poolAddress: string,
): PoolMarketStats | null {
  if (!payload || typeof payload !== 'object') return null;
  const pairs = (payload as { pairs?: Array<Record<string, unknown>> }).pairs;
  if (!Array.isArray(pairs) || pairs.length === 0) return null;

  const usdcLower = BASE_MAINNET_USDC_ADDRESS.toLowerCase();
  for (const pair of pairs) {
    if (!pair || typeof pair !== 'object') continue;
    const baseToken = pair.baseToken as { address?: string } | undefined;
    const baseAddr = String(baseToken?.address ?? '').toLowerCase();
    if (baseAddr === usdcLower) continue;

    const marketCapUsd = toPositiveFiniteNumber(pair.marketCap);
    const fdvUsd = toPositiveFiniteNumber(pair.fdv);
    const referencePriceUsd = toPositiveFiniteNumber(pair.priceUsd);
    const pairUrl =
      typeof pair.url === 'string' && pair.url.startsWith('https://')
        ? pair.url
        : getFullChartWebUrl(poolAddress);

    if (marketCapUsd !== null || fdvUsd !== null) {
      return {
        marketCapUsd,
        fdvUsd,
        referencePriceUsd,
        normalizedSupply: null,
        externalChartUrl: pairUrl,
      };
    }
  }

  return null;
}

export function computeLiveMarketCapUsd(
  livePrice: number | null,
  stats: PoolMarketStats | null | undefined,
): number | null {
  if (!stats) return null;
  const baseCap = stats.marketCapUsd ?? stats.fdvUsd;
  if (livePrice && livePrice > 0) {
    if (baseCap && stats.referencePriceUsd && stats.referencePriceUsd > 0) {
      return baseCap * (livePrice / stats.referencePriceUsd);
    }
    if (!baseCap && stats.normalizedSupply && stats.normalizedSupply > 0) {
      return livePrice * stats.normalizedSupply;
    }
  }
  return baseCap;
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return '--';
  }
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

export function formatPctChange(changePct: number): string {
  if (!Number.isFinite(changePct)) return '0.00%';
  const sign = changePct > 0.000001 ? '+' : changePct < -0.000001 ? '-' : '';
  return `${sign}${Math.abs(changePct).toFixed(2)}%`;
}
