import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AERODROME_NVDAC_USDC_POOL_ADDRESS } from '../lib/constants';
import {
  BASE_MAINNET_RPC_URLS,
  CHART_REFRESH_INTERVAL_MS,
  computeLiveMomentum,
  decodeAerodromeSlot0Price,
  GECKOTERMINAL_NVDAC_OHLCV_URL,
  GECKOTERMINAL_NVDAC_TRADES_URL,
  MAX_WINDOW_CANDLES,
  parseGeckoTerminalOhlcv,
  parseGeckoTerminalTrades,
  POOL_SPOT_POLL_INTERVAL_MS,
  seedSecondTicksFromData,
  summarizePoolPriceWindow,
  TRADES_REFRESH_INTERVAL_MS,
  type LiveMomentum,
  type PoolPricePoint,
  type PoolPriceSummary,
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

export function usePoolPriceChart(): PoolPriceChartState {
  const [candles, setCandles] = useState<PoolPricePoint[]>([]);
  const [secondTicks, setSecondTicks] = useState<PoolPricePoint[]>([]);
  const [trades, setTrades] = useState<PoolTradeTick[]>([]);
  const [livePrice, setLivePrice] = useState<number | null>(null);
  const [lastTickDeltaUsd, setLastTickDeltaUsd] = useState<number>(0);
  const [lastTickAtMs, setLastTickAtMs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const livePriceRef = useRef<number | null>(null);
  const prevTickPriceRef = useRef<number | null>(null);
  const usdPerUsdcRef = useRef<number>(1);
  const rpcIdxRef = useRef<number>(0);
  const pendingTradeMarkRef = useRef<{ side: 'buy' | 'sell' } | null>(null);
  const seededRef = useRef<boolean>(false);
  const candlesRef = useRef<PoolPricePoint[]>([]);
  const tradesRef = useRef<PoolTradeTick[]>([]);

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

  const pollSlot0 = useCallback(async (signal?: AbortSignal): Promise<number | null> => {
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
                to: AERODROME_NVDAC_USDC_POOL_ADDRESS,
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
        const decoded = decodeAerodromeSlot0Price(json.result, usdPerUsdcRef.current);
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
  }, []);

  const loadOhlcvAndTrades = useCallback(
    async (signal?: AbortSignal, includeOhlcv = true) => {
      try {
        const reqs: Promise<Response | null>[] = [
          includeOhlcv
            ? fetch(GECKOTERMINAL_NVDAC_OHLCV_URL, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                signal,
              }).catch(() => null)
            : Promise.resolve(null),
          fetch(GECKOTERMINAL_NVDAC_TRADES_URL, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal,
          }).catch(() => null),
        ];

        const [ohlcvRes, tradesRes] = await Promise.all(reqs);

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
          // Calibrate USDC->USD ratio if available in trades payload
          const rawList = (tJson as { data?: Array<{ attributes?: Record<string, unknown> }> })?.data;
          if (Array.isArray(rawList) && rawList.length > 0) {
            const firstAttrs = rawList[0]?.attributes;
            if (firstAttrs) {
              const fromAddr = String(firstAttrs.from_token_address ?? '').toLowerCase();
              const usdcUsd =
                fromAddr === '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
                  ? Number(firstAttrs.price_from_in_usd)
                  : Number(firstAttrs.price_to_in_usd);
              if (Number.isFinite(usdcUsd) && usdcUsd > 0.9 && usdcUsd < 1.1) {
                usdPerUsdcRef.current = usdcUsd;
              }
            }
          }

          const parsedTrades = parseGeckoTerminalTrades(tJson);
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
    const controller = new AbortController();

    // Immediate parallel bootstrap: GeckoTerminal candles+trades AND live Base slot0
    void Promise.all([
      loadOhlcvAndTrades(controller.signal, true),
      pollSlot0(controller.signal).then((spotPrice) => {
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

    // 1.5s fast on-chain Base mainnet pool spot poll
    const spotInterval = window.setInterval(() => {
      void pollSlot0(controller.signal).then((spotPrice) => {
        if (controller.signal.aborted || spotPrice === null) return;
        applyNewLivePrice(spotPrice);
      });
    }, POOL_SPOT_POLL_INTERVAL_MS);

    // 12s GeckoTerminal trades poll for exact trade dots
    const tradesInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(controller.signal, false);
    }, TRADES_REFRESH_INTERVAL_MS);

    // 30s GeckoTerminal 1m OHLCV refresh
    const ohlcvInterval = window.setInterval(() => {
      void loadOhlcvAndTrades(controller.signal, true);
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
      window.clearInterval(spotInterval);
      window.clearInterval(tradesInterval);
      window.clearInterval(ohlcvInterval);
      window.clearInterval(tickInterval);
    };
  }, [applyNewLivePrice, loadOhlcvAndTrades, pollSlot0]);

  // Merge live spot price onto the latest minute candle so 1m/15m/30m views stay live too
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
