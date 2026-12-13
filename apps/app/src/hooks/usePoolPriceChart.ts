import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MarketAsset } from '../lib/assets';
import { BASE_MAINNET_USDC_ADDRESS } from '../lib/constants';
import {
  BASE_MAINNET_RPC_URLS,
  CHART_REFRESH_INTERVAL_MS,
  computeLiveMomentum,
  decodeAerodromeSlot0Price,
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

const SLOT0_CALLDATA = '0x3850c7bd' as const;
const MAX_SECOND_TICKS = 600;

export function usePoolPriceChart(
  selectedAsset: MarketAsset | null,
  externalSpotPrice: number | null = null,
  externalTokenMeta?: PoolTokenMeta,
): PoolPriceChartState {
  const poolAddress = selectedAsset?.pool ?? null;

  const [candles, setCandles] = useState<PoolPricePoint[]>([]);
  const [secondTicks, setSecondTicks] = useState<PoolPricePoint[]>([]);
  const [trades, setTrades] = useState<PoolTradeTick[]>([]);
  const [livePrice, setLivePrice] = useState<number | null>(externalSpotPrice);
  const [lastTickDeltaUsd, setLastTickDeltaUsd] = useState<number>(0);
  const [lastTickAtMs, setLastTickAtMs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(Boolean(poolAddress));
  const [error, setError] = useState<string | null>(null);

  const livePriceRef = useRef<number | null>(externalSpotPrice);
  const prevTickPriceRef = useRef<number | null>(null);
  const usdPerUsdcRef = useRef<number>(1);
  const rpcIdxRef = useRef<number>(0);
  const tokenMetaRef = useRef<PoolTokenMeta | undefined>(externalTokenMeta);
  const pendingTradeMarkRef = useRef<{ side: 'buy' | 'sell' } | null>(null);
  const seededRef = useRef<boolean>(false);
  const candlesRef = useRef<PoolPricePoint[]>([]);
  const tradesRef = useRef<PoolTradeTick[]>([]);

  useEffect(() => {
    tokenMetaRef.current = externalTokenMeta;
  }, [externalTokenMeta]);

  const applyNewLivePrice = useCallback(
    (nextPrice: number, tradeSide?: 'buy' | 'sell') => {
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;
      const prev = livePriceRef.current;
      livePriceRef.current = nextPrice;
      setLivePrice(nextPrice);

      if (prev !== null && Math.abs(nextPrice - prev) > 1e-6) {
        const delta = nextPrice - prev;
        setLastTickDeltaUsd(delta);
        setLastTickAtMs(Date.now());
        pendingTradeMarkRef.current = {
          side: tradeSide ?? (delta > 0 ? 'buy' : 'sell'),
        };
      }
    },
    [],
  );

  // Sync spot updates from the shared multi-asset slot0 poller
  useEffect(() => {
    if (!poolAddress || externalSpotPrice === null || !(externalSpotPrice > 0)) return;
    applyNewLivePrice(externalSpotPrice);
    if (!seededRef.current) {
      const nowSec = Math.floor(Date.now() / 1000);
      const seeded = seedSecondTicksFromData(
        candlesRef.current,
        tradesRef.current,
        externalSpotPrice,
        nowSec,
        120,
      );
      if (seeded.length > 0) {
        seededRef.current = true;
        prevTickPriceRef.current = seeded[seeded.length - 1].close;
        setSecondTicks(seeded);
        setError(null);
        setLoading(false);
      }
    }
  }, [poolAddress, externalSpotPrice, applyNewLivePrice]);

  const pollSlot0 = useCallback(
    async (targetPool: string, signal?: AbortSignal): Promise<number | null> => {
      const meta =
        tokenMetaRef.current ??
        (await resolvePoolTokenMeta(targetPool, BASE_MAINNET_RPC_URLS, signal));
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
    async (targetPool: string, signal?: AbortSignal, includeOhlcv = true) => {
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
        if (signal?.aborted) return;

        let nextCandles = candlesRef.current;
        if (ohlcvRes && ohlcvRes.ok) {
          const json = (await ohlcvRes.json()) as unknown;
          const parsed = parseGeckoTerminalOhlcv(json, MAX_WINDOW_CANDLES);
          if (parsed.length > 0) {
            nextCandles = parsed;
            candlesRef.current = parsed;
            setCandles(parsed);
          }
        }

        let nextTrades = tradesRef.current;
        if (tradesRes && tradesRes.ok) {
          const tJson = (await tradesRes.json()) as unknown;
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
              if (Number.isFinite(usdcUsd) && usdcUsd > 0.9 && usdcUsd < 1.1) {
                usdPerUsdcRef.current = usdcUsd;
              }
            }
          }

          const parsedTrades = parseGeckoTerminalTrades(
            tJson,
            tokenMetaRef.current?.tokenAddress,
          );
          if (parsedTrades.length > 0) {
            nextTrades = parsedTrades;
            tradesRef.current = parsedTrades;
            setTrades(parsedTrades);
          }
        }

        const latestTrade = nextTrades[nextTrades.length - 1];
        const latestCandle = nextCandles[nextCandles.length - 1];
        const bestInitial =
          livePriceRef.current ?? latestTrade?.price ?? latestCandle?.close ?? null;

        if (bestInitial !== null && bestInitial > 0) {
          if (livePriceRef.current === null) {
            livePriceRef.current = bestInitial;
            setLivePrice(bestInitial);
          } else if (latestTrade && latestTrade.timestamp >= Math.floor(Date.now() / 1000) - 10) {
            applyNewLivePrice(latestTrade.price, latestTrade.side);
          }

          if (!seededRef.current) {
            const nowSec = Math.floor(Date.now() / 1000);
            const seeded = seedSecondTicksFromData(
              nextCandles,
              nextTrades,
              livePriceRef.current,
              nowSec,
              120,
            );
            if (seeded.length > 0) {
              seededRef.current = true;
              prevTickPriceRef.current = seeded[seeded.length - 1].close;
              setSecondTicks(seeded);
            }
          }
          setError(null);
        } else if (nextCandles.length === 0 && livePriceRef.current === null) {
          setError('Chart unavailable right now');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (candlesRef.current.length === 0 && livePriceRef.current === null) {
          setError('Chart unavailable right now');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [applyNewLivePrice],
  );

  useEffect(() => {
    // Reset chart stream cleanly whenever selected asset pool changes
    candlesRef.current = [];
    tradesRef.current = [];
    seededRef.current = false;
    prevTickPriceRef.current = null;
    pendingTradeMarkRef.current = null;
    livePriceRef.current = externalSpotPrice && externalSpotPrice > 0 ? externalSpotPrice : null;

    setCandles([]);
    setTrades([]);
    setLastTickDeltaUsd(0);
    setLastTickAtMs(0);
    setError(null);

    if (!poolAddress) {
      setSecondTicks([]);
      setLivePrice(null);
      setLoading(false);
      return;
    }

    setLivePrice(livePriceRef.current);
    if (livePriceRef.current !== null) {
      const nowSec = Math.floor(Date.now() / 1000);
      const seeded = seedSecondTicksFromData([], [], livePriceRef.current, nowSec, 60);
      seededRef.current = true;
      prevTickPriceRef.current = livePriceRef.current;
      setSecondTicks(seeded);
      setLoading(false);
    } else {
      setSecondTicks([]);
      setLoading(true);
    }

    const controller = new AbortController();

    void Promise.all([
      loadOhlcvAndTrades(poolAddress, controller.signal, true),
      pollSlot0(poolAddress, controller.signal).then((spotPrice) => {
        if (controller.signal.aborted || spotPrice === null) return;
        applyNewLivePrice(spotPrice);
        if (!seededRef.current) {
          const nowSec = Math.floor(Date.now() / 1000);
          const seeded = seedSecondTicksFromData(
            candlesRef.current,
            tradesRef.current,
            spotPrice,
            nowSec,
            120,
          );
          if (seeded.length > 0) {
            seededRef.current = true;
            prevTickPriceRef.current = seeded[seeded.length - 1].close;
            setSecondTicks(seeded);
            setError(null);
            setLoading(false);
          }
        }
      }),
    ]);

    const tradesInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(poolAddress, controller.signal, false);
    }, TRADES_REFRESH_INTERVAL_MS);

    const ohlcvInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(poolAddress, controller.signal, true);
    }, CHART_REFRESH_INTERVAL_MS);

    // 1-second live tick clock ("lit by lit" second-by-second stream)
    const tickInterval = window.setInterval(() => {
      const price = livePriceRef.current;
      if (price === null || price <= 0) return;

      const nowSec = Math.floor(Date.now() / 1000);
      const pendingMark = pendingTradeMarkRef.current;
      pendingTradeMarkRef.current = null;

      const prevPrice = prevTickPriceRef.current;
      const moved = prevPrice !== null && Math.abs(price - prevPrice) > 1e-6;
      const tradeSide =
        pendingMark?.side ??
        (moved && prevPrice !== null ? (price > prevPrice ? 'buy' : 'sell') : undefined);
      prevTickPriceRef.current = price;

      setSecondTicks((prev) => {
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
      });
    }, 1000);

    return () => {
      controller.abort();
      window.clearInterval(tradesInterval);
      window.clearInterval(ohlcvInterval);
      window.clearInterval(tickInterval);
    };
  }, [poolAddress, applyNewLivePrice, loadOhlcvAndTrades, pollSlot0]);

  const points = useMemo(() => {
    if (candles.length === 0) return secondTicks.length > 0 ? secondTicks : [];
    if (livePrice === null || livePrice <= 0) return candles;
    const copy = [...candles];
    const last = copy[copy.length - 1];
    copy[copy.length - 1] = {
      ...last,
      close: livePrice,
      high: Math.max(last.high ?? last.close, livePrice),
      low: Math.min(last.low ?? last.close, livePrice),
    };
    return copy;
  }, [candles, secondTicks, livePrice]);

  const summary = useMemo(() => summarizePoolPriceWindow(points), [points]);
  const momentum = useMemo(() => computeLiveMomentum(secondTicks), [secondTicks]);

  return {
    points,
    secondTicks,
    trades,
    summary,
    livePrice,
    lastTickDeltaUsd,
    lastTickAtMs,
    momentum,
    loading,
    error,
  };
}
