import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MarketAsset } from '../lib/assets';
import { BASE_MAINNET_USDC_ADDRESS } from '../lib/constants';
import {
  BASE_MAINNET_RPC_URLS,
  CHART_REFRESH_INTERVAL_MS,
  computeLiveMomentum,
  decodeAerodromeSlot0Price,
  getCachedPoolTokenMeta,
  getGeckoTerminalOhlcvUrl,
  getGeckoTerminalTradesUrl,
  MAX_WINDOW_CANDLES,
  parseGeckoTerminalOhlcv,
  parseGeckoTerminalTrades,
  resolvePoolTokenMeta,
  seedSecondTicksFromData,
  summarizePoolPriceWindow,
  TRADES_REFRESH_INTERVAL_MS,
  type LiveMomentum,
  type PoolPricePoint,
  type PoolPriceSummary,
  type PoolTokenMeta,
  type PoolTradeTick,
} from '../lib/poolChart';

export interface PoolPriceChartState {
  points: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  trades: PoolTradeTick[];
  summary: PoolPriceSummary | null;
  livePrice: number | null;
  lastTickDeltaUsd: number;
  lastTickAtMs: number;
  momentum: LiveMomentum;
  loading: boolean;
  error: string | null;
}

interface CachedPoolChartEntry {
  candles: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  trades: PoolTradeTick[];
  livePrice: number | null;
  usdPerUsdc: number;
  hasRealHistory: boolean;
  updatedAtMs: number;
}

interface PoolStreamState {
  poolKey: string | null;
  candles: PoolPricePoint[];
  secondTicks: PoolPricePoint[];
  trades: PoolTradeTick[];
  livePrice: number | null;
  lastTickDeltaUsd: number;
  lastTickAtMs: number;
  loading: boolean;
  error: string | null;
}

const SLOT0_CALLDATA = '0x3850c7bd' as const;
const MAX_SECOND_TICKS = 600;
const SEED_WINDOW_SECONDS = 180;
const CACHE_FRESH_TTL_MS = 120_000;

const poolChartCache = new Map<string, CachedPoolChartEntry>();

export function clearPoolChartCache(): void {
  poolChartCache.clear();
}

function normalizeUsdPerUsdc(rawUsdcUsd: number): number {
  if (!Number.isFinite(rawUsdcUsd) || rawUsdcUsd <= 0.9 || rawUsdcUsd >= 1.1) {
    return 1;
  }
  // Ignore sub-0.2% stablecoin metadata drift so slot0 & multi-asset poller stay aligned
  return Math.abs(rawUsdcUsd - 1) > 0.002 ? rawUsdcUsd : 1;
}

function appendTickToSeries(
  prev: PoolPricePoint[],
  nowSec: number,
  price: number,
  prevPrice: number | null,
  pendingMark: { side: 'buy' | 'sell' } | null,
): PoolPricePoint[] {
  const moved = prevPrice !== null && Math.abs(price - prevPrice) > 1e-6;
  const tradeSide =
    pendingMark?.side ??
    (moved && prevPrice !== null ? (price > prevPrice ? 'buy' : 'sell') : undefined);

  const last = prev[prev.length - 1];
  if (last && last.timestamp === nowSec) {
    const updated = [...prev];
    updated[updated.length - 1] = {
      ...last,
      high: Math.max(last.high ?? last.close, price),
      low: Math.min(last.low ?? last.close, price),
      close: price,
      isTrade: Boolean(last.isTrade || pendingMark || moved),
      tradeSide: tradeSide ?? last.tradeSide,
    };
    return updated;
  }

  const nextPoint: PoolPricePoint = {
    timestamp: nowSec,
    open: prevPrice ?? price,
    high: Math.max(prevPrice ?? price, price),
    low: Math.min(prevPrice ?? price, price),
    close: price,
    isTrade: Boolean(pendingMark || moved),
    tradeSide,
  };
  return [...prev, nextPoint].slice(-MAX_SECOND_TICKS);
}

export function usePoolPriceChart(
  selectedAsset: MarketAsset | null,
  externalSpotPrice: number | null = null,
  externalTokenMeta?: PoolTokenMeta,
): PoolPriceChartState {
  const poolAddress = selectedAsset?.pool ?? null;
  const poolKey = poolAddress ? poolAddress.toLowerCase() : null;

  const [stream, setStream] = useState<PoolStreamState>(() => ({
    poolKey,
    candles: [],
    secondTicks: [],
    trades: [],
    livePrice: externalSpotPrice && externalSpotPrice > 0 ? externalSpotPrice : null,
    lastTickDeltaUsd: 0,
    lastTickAtMs: 0,
    loading: Boolean(poolAddress),
    error: null,
  }));

  const activePoolKeyRef = useRef<string | null>(poolKey);
  const livePriceRef = useRef<number | null>(
    externalSpotPrice && externalSpotPrice > 0 ? externalSpotPrice : null,
  );
  const prevTickPriceRef = useRef<number | null>(null);
  const usdPerUsdcRef = useRef<number>(1);
  const rpcIdxRef = useRef<number>(0);
  const tokenMetaRef = useRef<PoolTokenMeta | undefined>(
    poolAddress ? (getCachedPoolTokenMeta(poolAddress) ?? externalTokenMeta) : undefined,
  );
  const pendingTradeMarkRef = useRef<{ side: 'buy' | 'sell' } | null>(null);
  const hasRealHistoryRef = useRef<boolean>(false);
  const hasFlatPlaceholderRef = useRef<boolean>(false);
  const candlesRef = useRef<PoolPricePoint[]>([]);
  const tradesRef = useRef<PoolTradeTick[]>([]);
  const secondTicksRef = useRef<PoolPricePoint[]>([]);

  useEffect(() => {
    if (!poolAddress || !poolKey) {
      tokenMetaRef.current = undefined;
      return;
    }
    if (activePoolKeyRef.current === poolKey) {
      tokenMetaRef.current = getCachedPoolTokenMeta(poolAddress) ?? externalTokenMeta;
    }
  }, [poolAddress, poolKey, externalTokenMeta]);

  const syncCache = useCallback((targetKey: string) => {
    poolChartCache.set(targetKey, {
      candles: candlesRef.current,
      secondTicks: secondTicksRef.current,
      trades: tradesRef.current,
      livePrice: livePriceRef.current,
      usdPerUsdc: usdPerUsdcRef.current,
      hasRealHistory: hasRealHistoryRef.current,
      updatedAtMs: Date.now(),
    });
  }, []);

  const applyNewLivePrice = useCallback(
    (targetKey: string, nextPrice: number, tradeSide?: 'buy' | 'sell') => {
      if (activePoolKeyRef.current !== targetKey) return;
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;
      const prev = livePriceRef.current;
      livePriceRef.current = nextPrice;

      const delta = prev !== null ? nextPrice - prev : 0;
      const moved = prev !== null && Math.abs(delta) > 1e-6;
      const nowMs = Date.now();

      if (moved) {
        pendingTradeMarkRef.current = {
          side: tradeSide ?? (delta > 0 ? 'buy' : 'sell'),
        };
      }

      setStream((curr) => {
        if (curr.poolKey !== targetKey) return curr;
        return {
          ...curr,
          livePrice: nextPrice,
          lastTickDeltaUsd: moved ? delta : curr.lastTickDeltaUsd,
          lastTickAtMs: moved ? nowMs : curr.lastTickAtMs,
        };
      });
    },
    [],
  );

  // Sync spot updates from the shared multi-asset slot0 poller
  useEffect(() => {
    if (!poolKey || externalSpotPrice === null || !(externalSpotPrice > 0)) return;
    if (activePoolKeyRef.current !== poolKey) return;

    const scaledSpot = externalSpotPrice * usdPerUsdcRef.current;
    applyNewLivePrice(poolKey, scaledSpot);

    if (!hasRealHistoryRef.current && !hasFlatPlaceholderRef.current) {
      const nowSec = Math.floor(Date.now() / 1000);
      const seeded = seedSecondTicksFromData(
        candlesRef.current,
        tradesRef.current,
        scaledSpot,
        nowSec,
        SEED_WINDOW_SECONDS,
      );
      if (seeded.length > 0) {
        hasFlatPlaceholderRef.current = candlesRef.current.length === 0 && tradesRef.current.length === 0;
        hasRealHistoryRef.current = candlesRef.current.length > 0 || tradesRef.current.length > 0;
        prevTickPriceRef.current = seeded[seeded.length - 1].close;
        secondTicksRef.current = seeded;
        setStream((curr) =>
          curr.poolKey === poolKey
            ? {
                ...curr,
                secondTicks: seeded,
                livePrice: scaledSpot,
                error: null,
                loading: false,
              }
            : curr,
        );
        syncCache(poolKey);
      }
    }
  }, [poolKey, externalSpotPrice, applyNewLivePrice, syncCache]);

  const pollSlot0 = useCallback(
    async (targetPool: string, targetKey: string, signal?: AbortSignal): Promise<number | null> => {
      const meta =
        getCachedPoolTokenMeta(targetPool) ??
        (activePoolKeyRef.current === targetKey ? tokenMetaRef.current : undefined) ??
        (await resolvePoolTokenMeta(targetPool, BASE_MAINNET_RPC_URLS, signal));

      if (signal?.aborted || activePoolKeyRef.current !== targetKey) return null;
      tokenMetaRef.current = meta;

      for (let attempt = 0; attempt < BASE_MAINNET_RPC_URLS.length; attempt += 1) {
        const idx = (rpcIdxRef.current + attempt) % BASE_MAINNET_RPC_URLS.length;
        const url = BASE_MAINNET_RPC_URLS[idx];
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'eth_call',
              params: [
                {
                  to: targetPool,
                  data: SLOT0_CALLDATA,
                },
                'latest',
              ],
            }),
            signal,
          });
          if (!res.ok) continue;
          const json = (await res.json()) as { result?: string };
          if (!json.result) continue;
          const decoded = decodeAerodromeSlot0Price(
            json.result,
            usdPerUsdcRef.current,
            meta,
          );
          if (decoded !== null) {
            rpcIdxRef.current = idx;
            return decoded;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return null;
          }
        }
      }
      return null;
    },
    [],
  );

  const loadOhlcvAndTrades = useCallback(
    async (
      targetPool: string,
      targetKey: string,
      signal?: AbortSignal,
      includeOhlcv = true,
    ) => {
      try {
        const reqs: Promise<Response | null>[] = [
          includeOhlcv
            ? fetch(getGeckoTerminalOhlcvUrl(targetPool), {
                method: 'GET',
                headers: { Accept: 'application/json' },
                signal,
              }).catch(() => null)
            : Promise.resolve(null),
          fetch(getGeckoTerminalTradesUrl(targetPool), {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal,
          }).catch(() => null),
        ];

        const [ohlcvRes, tradesRes] = await Promise.all(reqs);
        if (signal?.aborted || activePoolKeyRef.current !== targetKey) return;

        let nextCandles = candlesRef.current;
        if (ohlcvRes && ohlcvRes.ok) {
          const json = (await ohlcvRes.json()) as unknown;
          if (signal?.aborted || activePoolKeyRef.current !== targetKey) return;
          const parsed = parseGeckoTerminalOhlcv(json, MAX_WINDOW_CANDLES);
          if (parsed.length > 0) {
            nextCandles = parsed;
            candlesRef.current = parsed;
          }
        }

        let nextTrades = tradesRef.current;
        if (tradesRes && tradesRes.ok) {
          const tJson = (await tradesRes.json()) as unknown;
          if (signal?.aborted || activePoolKeyRef.current !== targetKey) return;
          const rawList = (tJson as { data?: Array<{ attributes?: Record<string, unknown> }> })?.data;
          if (Array.isArray(rawList) && rawList.length > 0) {
            const firstAttrs = rawList[0]?.attributes;
            if (firstAttrs) {
              const fromAddr = String(firstAttrs.from_token_address ?? '').toLowerCase();
              const usdcLower = BASE_MAINNET_USDC_ADDRESS.toLowerCase();
              const usdcUsd =
                fromAddr === usdcLower
                  ? Number(firstAttrs.price_from_in_usd)
                  : Number(firstAttrs.price_to_in_usd);
              usdPerUsdcRef.current = normalizeUsdPerUsdc(usdcUsd);
            }
          }

          const assetTokenAddress =
            getCachedPoolTokenMeta(targetPool)?.tokenAddress ??
            tokenMetaRef.current?.tokenAddress;
          const parsedTrades = parseGeckoTerminalTrades(tJson, assetTokenAddress);
          if (parsedTrades.length > 0) {
            nextTrades = parsedTrades;
            tradesRef.current = parsedTrades;
          }
        }

        if (activePoolKeyRef.current !== targetKey) return;

        const latestTrade = nextTrades[nextTrades.length - 1];
        const latestCandle = nextCandles[nextCandles.length - 1];
        const bestInitial =
          livePriceRef.current ?? latestTrade?.price ?? latestCandle?.close ?? null;

        let nextSecondTicks = secondTicksRef.current;
        let nextLive = livePriceRef.current;

        if (bestInitial !== null && bestInitial > 0) {
          if (nextLive === null) {
            nextLive = bestInitial;
            livePriceRef.current = bestInitial;
          } else if (latestTrade && latestTrade.timestamp >= Math.floor(Date.now() / 1000) - 10) {
            nextLive = latestTrade.price;
            applyNewLivePrice(targetKey, latestTrade.price, latestTrade.side);
          }

          // Re-seed from real historical candles + trades if we previously only had a flat placeholder
          const hasHistoricalSource = nextCandles.length > 0 || nextTrades.length > 0;
          if (!hasRealHistoryRef.current && (hasHistoricalSource || nextSecondTicks.length === 0)) {
            const nowSec = Math.floor(Date.now() / 1000);
            const seeded = seedSecondTicksFromData(
              nextCandles,
              nextTrades,
              livePriceRef.current ?? nextLive,
              nowSec,
              SEED_WINDOW_SECONDS,
            );
            if (seeded.length > 0) {
              nextSecondTicks = seeded;
              secondTicksRef.current = seeded;
              prevTickPriceRef.current = seeded[seeded.length - 1].close;
              if (hasHistoricalSource) {
                hasRealHistoryRef.current = true;
                hasFlatPlaceholderRef.current = false;
              } else {
                hasFlatPlaceholderRef.current = true;
              }
            }
          }

          setStream((curr) => {
            if (curr.poolKey !== targetKey) return curr;
            return {
              ...curr,
              candles: nextCandles,
              trades: nextTrades,
              secondTicks: nextSecondTicks,
              livePrice: livePriceRef.current ?? nextLive,
              error: null,
              loading: false,
            };
          });
          syncCache(targetKey);
        } else if (nextCandles.length === 0 && livePriceRef.current === null) {
          setStream((curr) =>
            curr.poolKey === targetKey
              ? {
                  ...curr,
                  candles: nextCandles,
                  trades: nextTrades,
                  loading: false,
                  error: 'Chart unavailable right now',
                }
              : curr,
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (
          activePoolKeyRef.current === targetKey &&
          candlesRef.current.length === 0 &&
          livePriceRef.current === null
        ) {
          setStream((curr) =>
            curr.poolKey === targetKey
              ? { ...curr, loading: false, error: 'Chart unavailable right now' }
              : curr,
          );
        }
      }
    },
    [applyNewLivePrice, syncCache],
  );

  useEffect(() => {
    activePoolKeyRef.current = poolKey;
    pendingTradeMarkRef.current = null;

    if (!poolAddress || !poolKey) {
      candlesRef.current = [];
      tradesRef.current = [];
      secondTicksRef.current = [];
      livePriceRef.current = null;
      prevTickPriceRef.current = null;
      usdPerUsdcRef.current = 1;
      hasRealHistoryRef.current = false;
      hasFlatPlaceholderRef.current = false;
      tokenMetaRef.current = undefined;
      setStream({
        poolKey: null,
        candles: [],
        secondTicks: [],
        trades: [],
        livePrice: null,
        lastTickDeltaUsd: 0,
        lastTickAtMs: 0,
        loading: false,
        error: null,
      });
      return;
    }

    tokenMetaRef.current = getCachedPoolTokenMeta(poolAddress) ?? externalTokenMeta;

    const cached = poolChartCache.get(poolKey);
    const isCacheUsable = Boolean(
      cached &&
        Date.now() - cached.updatedAtMs <= CACHE_FRESH_TTL_MS &&
        (cached.candles.length > 0 || cached.secondTicks.length > 0),
    );

    if (cached && isCacheUsable) {
      candlesRef.current = cached.candles;
      tradesRef.current = cached.trades;
      usdPerUsdcRef.current = cached.usdPerUsdc;
      hasRealHistoryRef.current = cached.hasRealHistory;
      hasFlatPlaceholderRef.current = !cached.hasRealHistory && cached.secondTicks.length > 0;

      const latestSpot =
        externalSpotPrice && externalSpotPrice > 0
          ? externalSpotPrice * cached.usdPerUsdc
          : cached.livePrice;

      const nowSec = Math.floor(Date.now() / 1000);
      let restoredTicks = cached.secondTicks;
      const lastCachedSec = restoredTicks[restoredTicks.length - 1]?.timestamp ?? nowSec;
      const gapSec = nowSec - lastCachedSec;

      if (gapSec > 8 || restoredTicks.length === 0) {
        // Re-bridge gap smoothly using cached candles & trades up to now
        const bridged = seedSecondTicksFromData(
          cached.candles,
          cached.trades,
          latestSpot,
          nowSec,
          SEED_WINDOW_SECONDS,
        );
        if (bridged.length > 0) {
          restoredTicks = bridged;
        }
      } else if (gapSec > 0 && latestSpot && latestSpot > 0) {
        const lastKnown = restoredTicks[restoredTicks.length - 1].close;
        const filled = [...restoredTicks];
        for (let s = lastCachedSec + 1; s <= nowSec; s += 1) {
          const p = s === nowSec ? latestSpot : lastKnown;
          filled.push({ timestamp: s, open: p, high: p, low: p, close: p });
        }
        restoredTicks = filled.slice(-MAX_SECOND_TICKS);
      }

      secondTicksRef.current = restoredTicks;
      livePriceRef.current = latestSpot ?? null;
      prevTickPriceRef.current =
        restoredTicks[restoredTicks.length - 1]?.close ?? latestSpot ?? null;

      setStream({
        poolKey,
        candles: cached.candles,
        secondTicks: restoredTicks,
        trades: cached.trades,
        livePrice: livePriceRef.current,
        lastTickDeltaUsd: 0,
        lastTickAtMs: 0,
        loading: false,
        error: null,
      });
    } else {
      candlesRef.current = [];
      tradesRef.current = [];
      secondTicksRef.current = [];
      usdPerUsdcRef.current = 1;
      hasRealHistoryRef.current = false;
      hasFlatPlaceholderRef.current = false;
      const initialSpot = externalSpotPrice && externalSpotPrice > 0 ? externalSpotPrice : null;
      livePriceRef.current = initialSpot;
      prevTickPriceRef.current = initialSpot;

      if (initialSpot !== null) {
        const nowSec = Math.floor(Date.now() / 1000);
        const flatPlaceholder = seedSecondTicksFromData([], [], initialSpot, nowSec, 60);
        secondTicksRef.current = flatPlaceholder;
        hasFlatPlaceholderRef.current = true;
        setStream({
          poolKey,
          candles: [],
          secondTicks: flatPlaceholder,
          trades: [],
          livePrice: initialSpot,
          lastTickDeltaUsd: 0,
          lastTickAtMs: 0,
          loading: false,
          error: null,
        });
      } else {
        setStream({
          poolKey,
          candles: [],
          secondTicks: [],
          trades: [],
          livePrice: null,
          lastTickDeltaUsd: 0,
          lastTickAtMs: 0,
          loading: true,
          error: null,
        });
      }
    }

    const controller = new AbortController();

    void Promise.all([
      loadOhlcvAndTrades(poolAddress, poolKey, controller.signal, true),
      pollSlot0(poolAddress, poolKey, controller.signal).then((spotPrice) => {
        if (
          controller.signal.aborted ||
          activePoolKeyRef.current !== poolKey ||
          spotPrice === null
        ) {
          return;
        }
        applyNewLivePrice(poolKey, spotPrice);
        if (!hasRealHistoryRef.current && secondTicksRef.current.length === 0) {
          const nowSec = Math.floor(Date.now() / 1000);
          const seeded = seedSecondTicksFromData(
            candlesRef.current,
            tradesRef.current,
            spotPrice,
            nowSec,
            SEED_WINDOW_SECONDS,
          );
          if (seeded.length > 0) {
            secondTicksRef.current = seeded;
            prevTickPriceRef.current = seeded[seeded.length - 1].close;
            hasFlatPlaceholderRef.current =
              candlesRef.current.length === 0 && tradesRef.current.length === 0;
            setStream((curr) =>
              curr.poolKey === poolKey
                ? {
                    ...curr,
                    secondTicks: seeded,
                    livePrice: spotPrice,
                    error: null,
                    loading: false,
                  }
                : curr,
            );
            syncCache(poolKey);
          }
        }
      }),
    ]);

    const tradesInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(poolAddress, poolKey, controller.signal, false);
    }, TRADES_REFRESH_INTERVAL_MS);

    const ohlcvInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(poolAddress, poolKey, controller.signal, true);
    }, CHART_REFRESH_INTERVAL_MS);

    // 1-second live tick clock
    const tickInterval = window.setInterval(() => {
      if (activePoolKeyRef.current !== poolKey) return;
      const price = livePriceRef.current;
      if (price === null || price <= 0) return;

      const nowSec = Math.floor(Date.now() / 1000);
      const pendingMark = pendingTradeMarkRef.current;
      pendingTradeMarkRef.current = null;
      const prevPrice = prevTickPriceRef.current;
      prevTickPriceRef.current = price;

      setStream((curr) => {
        if (curr.poolKey !== poolKey) return curr;
        const nextTicks = appendTickToSeries(
          curr.secondTicks,
          nowSec,
          price,
          prevPrice,
          pendingMark,
        );
        secondTicksRef.current = nextTicks;
        return {
          ...curr,
          secondTicks: nextTicks,
        };
      });
      syncCache(poolKey);
    }, 1000);

    return () => {
      controller.abort();
      window.clearInterval(tradesInterval);
      window.clearInterval(ohlcvInterval);
      window.clearInterval(tickInterval);
    };
    // Only re-initialize stream when poolAddress changes; externalSpotPrice & tokenMeta sync via refs/effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolAddress, poolKey, applyNewLivePrice, loadOhlcvAndTrades, pollSlot0, syncCache]);

  // Synchronously guarantee we never leak previous asset's stream on the render frame of an asset switch
  const activeStream: PoolStreamState = useMemo(() => {
    if (stream.poolKey === poolKey) {
      return stream;
    }
    if (!poolKey) {
      return {
        poolKey: null,
        candles: [],
        secondTicks: [],
        trades: [],
        livePrice: null,
        lastTickDeltaUsd: 0,
        lastTickAtMs: 0,
        loading: false,
        error: null,
      };
    }
    const cached = poolChartCache.get(poolKey);
    const spot =
      externalSpotPrice && externalSpotPrice > 0
        ? externalSpotPrice * (cached?.usdPerUsdc ?? 1)
        : (cached?.livePrice ?? null);
    if (cached && (cached.candles.length > 0 || cached.secondTicks.length > 0)) {
      return {
        poolKey,
        candles: cached.candles,
        secondTicks: cached.secondTicks,
        trades: cached.trades,
        livePrice: spot,
        lastTickDeltaUsd: 0,
        lastTickAtMs: 0,
        loading: false,
        error: null,
      };
    }
    return {
      poolKey,
      candles: [],
      secondTicks: [],
      trades: [],
      livePrice: spot,
      lastTickDeltaUsd: 0,
      lastTickAtMs: 0,
      loading: spot === null,
      error: null,
    };
  }, [stream, poolKey, externalSpotPrice]);

  const points = useMemo(() => {
    if (activeStream.candles.length === 0) {
      return activeStream.secondTicks.length > 0 ? activeStream.secondTicks : [];
    }
    if (activeStream.livePrice === null || activeStream.livePrice <= 0) {
      return activeStream.candles;
    }
    const copy = [...activeStream.candles];
    const last = copy[copy.length - 1];
    copy[copy.length - 1] = {
      ...last,
      close: activeStream.livePrice,
      high: Math.max(last.high ?? last.close, activeStream.livePrice),
      low: Math.min(last.low ?? last.close, activeStream.livePrice),
    };
    return copy;
  }, [activeStream.candles, activeStream.secondTicks, activeStream.livePrice]);

  const summary = useMemo(() => summarizePoolPriceWindow(points), [points]);
  const momentum = useMemo(
    () => computeLiveMomentum(activeStream.secondTicks),
    [activeStream.secondTicks],
  );

  return {
    points,
    secondTicks: activeStream.secondTicks,
    trades: activeStream.trades,
    summary,
    livePrice: activeStream.livePrice,
    lastTickDeltaUsd: activeStream.lastTickDeltaUsd,
    lastTickAtMs: activeStream.lastTickAtMs,
    momentum,
    loading: activeStream.loading,
    error: activeStream.error,
  };
}
