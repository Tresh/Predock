import { useCallback, useEffect, useRef, useState } from 'react';
import type { MarketAsset } from '../lib/assets';
import {
  BASE_MAINNET_RPC_URLS,
  CHART_REFRESH_INTERVAL_MS,
  decodeAerodromeSlot0Price,
  getCachedPoolTokenMeta,
  getDexScreenerPairUrl,
  getGeckoTerminalPoolDetailUrl,
  getGeckoTerminalTokenUrl,
  parseDexScreenerPairStats,
  parseGeckoTerminalPoolStats,
  parseGeckoTerminalTokenStats,
  POOL_SPOT_POLL_INTERVAL_MS,
  resolvePoolTokenMeta,
  type PoolMarketStats,
  type PoolTokenMeta,
} from '../lib/poolChart';

const SLOT0_CALLDATA = '0x3850c7bd' as const;

export interface AssetPoolPricesState {
  pricesByAssetId: Record<number, number>;
  tokenMetaByPool: Record<string, PoolTokenMeta>;
  marketStatsByAssetId: Record<number, PoolMarketStats>;
}

async function fetchAssetMarketStats(
  asset: MarketAsset,
  tokenAddress: string | null,
  signal?: AbortSignal,
): Promise<PoolMarketStats | null> {
  if (tokenAddress) {
    try {
      const tokenRes = await fetch(getGeckoTerminalTokenUrl(tokenAddress), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });
      if (tokenRes.ok) {
        const json = (await tokenRes.json()) as unknown;
        const parsed = parseGeckoTerminalTokenStats(json, asset.pool);
        if (parsed && (parsed.marketCapUsd !== null || parsed.fdvUsd !== null)) {
          return parsed;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
    }
  }

  try {
    const dexRes = await fetch(getDexScreenerPairUrl(asset.pool), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (dexRes.ok) {
      const json = (await dexRes.json()) as unknown;
      const parsed = parseDexScreenerPairStats(json, asset.pool);
      if (parsed) return parsed;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
  }

  try {
    const poolRes = await fetch(getGeckoTerminalPoolDetailUrl(asset.pool), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (poolRes.ok) {
      const json = (await poolRes.json()) as unknown;
      const parsed = parseGeckoTerminalPoolStats(json, asset.pool);
      if (parsed) return parsed;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
  }

  return null;
}

export function useAssetPoolPrices(
  assets: ReadonlyArray<MarketAsset>,
): AssetPoolPricesState {
  const [pricesByAssetId, setPricesByAssetId] = useState<Record<number, number>>({});
  const [tokenMetaByPool, setTokenMetaByPool] = useState<Record<string, PoolTokenMeta>>({});
  const [marketStatsByAssetId, setMarketStatsByAssetId] = useState<
    Record<number, PoolMarketStats>
  >({});
  const rpcIdxRef = useRef<number>(0);

  const pollAllPools = useCallback(
    async (signal?: AbortSignal) => {
      if (assets.length === 0) return;

      // Resolve token0/token1/decimals metadata once per pool
      const metas = await Promise.all(
        assets.map(async (asset) => {
          const cached = getCachedPoolTokenMeta(asset.pool);
          if (cached) return { pool: asset.pool, meta: cached };
          const resolved = await resolvePoolTokenMeta(
            asset.pool,
            BASE_MAINNET_RPC_URLS,
            signal,
          );
          return { pool: asset.pool, meta: resolved };
        }),
      );

      if (signal?.aborted) return;

      const metaMap: Record<string, PoolTokenMeta> = {};
      for (const entry of metas) {
        metaMap[entry.pool.toLowerCase()] = entry.meta;
      }
      setTokenMetaByPool((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(metaMap);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => prev[k]?.tokenAddress === metaMap[k]?.tokenAddress)
        ) {
          return prev;
        }
        return metaMap;
      });

      // Poll slot0() across every asset pool on Base mainnet
      for (let attempt = 0; attempt < BASE_MAINNET_RPC_URLS.length; attempt += 1) {
        const idx = (rpcIdxRef.current + attempt) % BASE_MAINNET_RPC_URLS.length;
        const url = BASE_MAINNET_RPC_URLS[idx];
        try {
          const responses = await Promise.all(
            assets.map(async (asset) => {
              const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  jsonrpc: '2.0',
                  id: asset.id,
                  method: 'eth_call',
                  params: [
                    {
                      to: asset.pool,
                      data: SLOT0_CALLDATA,
                    },
                    'latest',
                  ],
                }),
                signal,
              });
              if (!res.ok) return null;
              const json = (await res.json()) as { result?: string };
              if (!json.result) return null;
              const meta = metaMap[asset.pool.toLowerCase()];
              const decoded = decodeAerodromeSlot0Price(json.result, 1, meta);
              return decoded !== null ? { id: asset.id, price: decoded } : null;
            }),
          );

          if (signal?.aborted) return;

          const updates: Record<number, number> = {};
          let anySuccess = false;
          for (const item of responses) {
            if (item && item.price > 0) {
              updates[item.id] = item.price;
              anySuccess = true;
            }
          }

          if (anySuccess) {
            rpcIdxRef.current = idx;
            setPricesByAssetId((prev) => ({ ...prev, ...updates }));
            return;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }
    },
    [assets],
  );

  const pollMarketStats = useCallback(
    async (signal?: AbortSignal) => {
      if (assets.length === 0) return;
      const entries = await Promise.all(
        assets.map(async (asset) => {
          const cachedMeta = getCachedPoolTokenMeta(asset.pool);
          const stats = await fetchAssetMarketStats(
            asset,
            cachedMeta?.tokenAddress ?? null,
            signal,
          );
          return { id: asset.id, stats };
        }),
      );
      if (signal?.aborted) return;

      setMarketStatsByAssetId((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const entry of entries) {
          if (entry.stats) {
            next[entry.id] = entry.stats;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [assets],
  );

  useEffect(() => {
    if (assets.length === 0) {
      setPricesByAssetId({});
      setMarketStatsByAssetId({});
      return;
    }

    const controller = new AbortController();
    void pollAllPools(controller.signal).then(() => {
      if (!controller.signal.aborted) {
        void pollMarketStats(controller.signal);
      }
    });

    const spotId = window.setInterval(() => {
      void pollAllPools(controller.signal);
    }, POOL_SPOT_POLL_INTERVAL_MS);

    const statsId = window.setInterval(() => {
      void pollMarketStats(controller.signal);
    }, CHART_REFRESH_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(spotId);
      window.clearInterval(statsId);
    };
  }, [assets, pollAllPools, pollMarketStats]);

  return {
    pricesByAssetId,
    tokenMetaByPool,
    marketStatsByAssetId,
  };
}
