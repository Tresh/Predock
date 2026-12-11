export const BASE_MAINNET_CHAIN_ID = 8453 as const;

const EVM_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

function readEnvVar(name: string): string | undefined {
  if (typeof import.meta === 'undefined') return undefined;
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.[name];
}

export function parseEnvAddress(
  raw: string | undefined,
  fallback?: `0x${string}`,
): { address: `0x${string}`; isConfigured: boolean } {
  const trimmed = raw?.trim() ?? '';
  if (EVM_ADDRESS_REGEX.test(trimmed)) {
    return { address: trimmed as `0x${string}`, isConfigured: true };
  }
  return {
    address: fallback ?? '0x0000000000000000000000000000000000000000',
    isConfigured: Boolean(fallback),
  };
}

export function parseApprovalAmountUsdc(raw: string | undefined): bigint {
  const trimmed = raw?.trim() ?? '';
  const parsed = trimmed ? Number(trimmed) : 50;
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 50_000_000n;
  }
  const scaled = Math.round(parsed * 1_000_000);
  return scaled > 0 ? BigInt(scaled) : 50_000_000n;
}

const marketAddressConfig = parseEnvAddress(readEnvVar('VITE_MARKET_ADDRESS'));
export const PREDICTION_MARKET_ADDRESS = marketAddressConfig.address;
export const IS_MARKET_CONFIGURED = marketAddressConfig.isConfigured;

export const BASE_MAINNET_USDC_ADDRESS =
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;

export const USDC_ADDRESS = parseEnvAddress(
  readEnvVar('VITE_USDC_ADDRESS'),
  BASE_MAINNET_USDC_ADDRESS,
).address;

export const APPROVAL_AMOUNT_USDC = parseApprovalAmountUsdc(
  readEnvVar('VITE_APPROVAL_AMOUNT_USDC'),
);

export const USDC_DECIMALS = 6 as const;
export const DEFAULT_ASSET_DECIMALS = 8 as const;

export const MIN_STAKE_USDC = 1_000_000n; // 1 USDC
export const MAX_STAKE_USDC = 1_000_000n; // 1 USDC default beta cap before assets(id) loads

export const BASESCAN_BASE_URL = 'https://basescan.org' as const;
export const BASESCAN_TX_BASE_URL = 'https://basescan.org/tx/' as const;
export const BASESCAN_ADDRESS_BASE_URL = 'https://basescan.org/address/' as const;

export const QUICK_STAKES = [1] as const;
export const ROUND_DURATIONS = [30, 60] as const;

export type RoundDuration = (typeof ROUND_DURATIONS)[number];

export enum RoundStatus {
  None = 0,
  Open = 1,
  Settled = 2,
}

export enum RoundOutcome {
  None = 0,
  Up = 1,
  Down = 2,
  Refund = 3,
}

export enum RoundPhase {
  Betting = 0,
  Locked = 1,
  AwaitingSettlement = 2,
  Final = 3,
}

export enum Side {
  None = 0,
  Up = 1,
  Down = 2,
}

export interface AssetConfig {
  enabled: boolean;
  minStake: bigint;
  maxStake: bigint;
}

export interface RoundData {
  id: bigint;
  assetId: number;
  duration: number;
  lockTime: bigint;
  endTime: bigint;
  feeBps: number;
  status: number;
  outcome: number;
  upPool: bigint;
  downPool: bigint;
  distributable: bigint;
  unpaid: bigint;
  claimedStake: bigint;
  openPrice: bigint;
  closePrice: bigint;
  phase: number;
}

export interface PositionData {
  amount: bigint;
  side: number;
  claimed: boolean;
}

export interface ActivityRow {
  id: string;
  wallet: string;
  round_id: number;
  asset_id?: number | null;
  side: 'UP' | 'DOWN';
  amount: number | string;
  tx_hash: string;
  created_at: string;
}
