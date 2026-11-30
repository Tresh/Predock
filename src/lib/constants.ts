export const BASE_SEPOLIA_CHAIN_ID = 84532 as const;

export const PREDICTION_MARKET_ADDRESS =
  '0x9266501763D23FF19d8Fe3975D0340097eCC6D7D' as const;

// Reference only — never called directly by the app
export const SIGNED_PRICE_ADAPTER_ADDRESS =
  '0x0CFf0EdDAa85546a3796d7D964f3a17d67e6E611' as const;

export const TEST_USDC_ADDRESS =
  '0x036CbD53842c5426634e7929541eC2318f3dCF7e' as const;

export const NVDAC_TOKEN_ADDRESS =
  '0xb20000000000000000000078ee7ce2fE4908108C' as const;

export const NVDAC_DECIMALS = 8 as const;

export const AERODROME_NVDAC_USDC_POOL_ADDRESS =
  '0x853f5f1b92b16714fe6cda67caad0856b83c7ab9' as const;

export const ASSET_TICKER = 'NVDAc' as const;

export const USDC_DECIMALS = 6 as const;
export const NVDAC_ASSET_ID = 1 as const;

export const MIN_STAKE_USDC = 1_000_000n; // 1 USDC
export const MAX_STAKE_USDC = 100_000_000n; // 100 USDC

export const BASESCAN_TX_BASE_URL = 'https://sepolia.basescan.org/tx/';
export const QUICK_STAKES = [1, 5, 10, 25] as const;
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
  side: 'UP' | 'DOWN';
  amount: number | string;
  tx_hash: string;
  created_at: string;
}
