import { useCallback, useEffect, useRef, useState } from 'react';
import type { MarketAsset } from '../lib/assets';
import {
  BASE_MAINNET_RPC_URLS,
  decodeAerodromeSlot0Price,
  getCachedPoolTokenMeta,
  POOL_SPOT_POLL_INTERVAL_MS,
  resolvePoolTokenMeta,
  type PoolTokenMeta,
} from '../lib/poolChart';

const SLOT0_CALLDATA = '0x3850c7bd' as const;

export interface AssetPoolPricesState {
  pricesByAssetId: Record<number, number>;
  tokenMetaByPool: Record<string, PoolTokenMeta>;
}

export function useAssetPoolPrices(
  assets: ReadonlyArray<MarketAsset>,
): AssetPoolPricesState {
  const [pricesByAssetId, setPricesByAssetId] = useState<Record<number, number>>({});
  const [tokenMetaByPool, setTokenMetaByPool] = useState<Record<string, PoolTokenMeta>>({});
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

  useEffect(() => {
    if (assets.length === 0) {
      setPricesByAssetId({});
      return;
    }

    const controller = new AbortController();
    void pollAllPools(controller.signal);

    const id = window.setInterval(() => {
      void pollAllPools(controller.signal);
    }, POOL_SPOT_POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(id);
    };
  }, [assets, pollAllPools]);

  return {
    pricesByAssetId,
    tokenMetaByPool,
  };
}
