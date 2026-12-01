export interface MarketAsset {
  id: number;
  ticker: string;
  name: string;
  pool: `0x${string}`;
}

const EVM_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

export function parseAssetsConfig(raw: string | undefined): MarketAsset[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const seenIds = new Set<number>();
  const assets: MarketAsset[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;

    const id = Number(record.id);
    if (!Number.isInteger(id) || id <= 0 || seenIds.has(id)) continue;

    const ticker = typeof record.ticker === 'string' ? record.ticker.trim() : '';
    if (!ticker) continue;

    const rawName = typeof record.name === 'string' ? record.name.trim() : '';
    const name = rawName || ticker;

    const poolRaw = typeof record.pool === 'string' ? record.pool.trim() : '';
    if (!EVM_ADDRESS_REGEX.test(poolRaw)) continue;

    seenIds.add(id);
    assets.push({
      id,
      ticker,
      name,
      pool: poolRaw.toLowerCase() as `0x${string}`,
    });
  }

  return assets;
}

export function getConfiguredAssets(): MarketAsset[] {
  const rawEnv =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
          .VITE_ASSETS
      : undefined;
  return parseAssetsConfig(rawEnv);
}

export function findAssetById(
  assets: ReadonlyArray<MarketAsset>,
  assetId: number | null | undefined,
): MarketAsset | undefined {
  if (assetId === null || assetId === undefined) return undefined;
  return assets.find((a) => a.id === assetId);
}
