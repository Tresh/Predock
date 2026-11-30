import { useCallback, useEffect, useState } from 'react';
import {
  CHART_REFRESH_INTERVAL_MS,
  GECKOTERMINAL_NVDAC_OHLCV_URL,
  MAX_WINDOW_CANDLES,
  parseGeckoTerminalOhlcv,
  summarizePoolPriceWindow,
  type PoolPricePoint,
  type PoolPriceSummary,
} from '../lib/poolChart';

export interface PoolPriceChartState {
  points: PoolPricePoint[];
  summary: PoolPriceSummary | null;
  loading: boolean;
  error: string | null;
}

export function usePoolPriceChart(): PoolPriceChartState {
  const [points, setPoints] = useState<PoolPricePoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch(GECKOTERMINAL_NVDAC_OHLCV_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const json = (await res.json()) as unknown;
      const parsed = parseGeckoTerminalOhlcv(json, MAX_WINDOW_CANDLES);

      if (parsed.length === 0) {
        setPoints([]);
        setError('Chart unavailable right now');
      } else {
        setPoints(parsed);
        setError(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setPoints([]);
      setError('Chart unavailable right now');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);

    // Strictly refresh every 30 seconds to stay well under public API rate limits
    const intervalId = window.setInterval(() => {
      void load(controller.signal);
    }, CHART_REFRESH_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [load]);

  const summary = summarizePoolPriceWindow(points);

  return {
    points,
    summary,
    loading,
    error,
  };
}
