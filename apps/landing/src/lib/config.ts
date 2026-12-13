export interface LandingMarketAsset {
  id: number;
  ticker: string;
  name: string;
}

const EVM_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

export const BASE_MAINNET_USDC_ADDRESS =
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;
export const BASESCAN_ADDRESS_BASE_URL = 'https://basescan.org/address/' as const;
export const DEFAULT_APP_URL = 'https://app.predock.xyz/' as const;

function readEnvVar(name: string): string | undefined {
  if (typeof import.meta === 'undefined') return undefined;
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[name];
}

export function getAppUrl(): string {
  const raw = readEnvVar('VITE_APP_URL')?.trim();
  if (!raw) return DEFAULT_APP_URL;
  return raw.endsWith('/') ? raw : `${raw}/`;
}

export function getLandingContractInfo(): {
  marketAddress: string;
  isMarketConfigured: boolean;
  usdcAddress: string;
} {
  const rawMarket = readEnvVar('VITE_MARKET_ADDRESS')?.trim() ?? '';
  const isMarketConfigured = EVM_ADDRESS_REGEX.test(rawMarket);

  const rawUsdc = readEnvVar('VITE_USDC_ADDRESS')?.trim() ?? '';
  const usdcAddress = EVM_ADDRESS_REGEX.test(rawUsdc)
    ? rawUsdc
    : BASE_MAINNET_USDC_ADDRESS;

  return {
    marketAddress: isMarketConfigured ? rawMarket : '',
    isMarketConfigured,
    usdcAddress,
  };
}

export function getLandingAssets(): LandingMarketAsset[] {
  const raw = readEnvVar('VITE_ASSETS')?.trim();
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const seenIds = new Set<number>();
  const assets: LandingMarketAsset[] = [];

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const id = Number(record.id);
    if (!Number.isInteger(id) || id <= 0 || seenIds.has(id)) continue;

    const ticker = typeof record.ticker === 'string' ? record.ticker.trim() : '';
    if (!ticker) continue;

    const rawName = typeof record.name === 'string' ? record.name.trim() : '';
    seenIds.add(id);
    assets.push({
      id,
      ticker,
      name: rawName || ticker,
    });
  }

  return assets;
}
