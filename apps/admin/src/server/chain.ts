import { createPublicClient, encodeFunctionData, formatEther, formatUnits, http, parseUnits } from 'viem';
import { base } from 'viem/chains';
import type { SafeCallPayload, UserClaimsSummary } from './types.js';

export const DEFAULT_MARKET_ADDRESS =
  '0x1a7b020d888184Cc46Ae8897084867fF144AEc0A' as const;

export const ADMIN_MARKET_ABI = [
  {
    type: 'function',
    name: 'nextRoundId',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'roundCap',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'paused',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'feeBps',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint16' }],
  },
  {
    type: 'function',
    name: 'refundGracePeriod',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint64' }],
  },
  {
    type: 'function',
    name: 'priceAdapter',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'assets',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint32' }],
    outputs: [
      { name: 'enabled', type: 'bool' },
      { name: 'minStake', type: 'uint256' },
      { name: 'maxStake', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'getRound',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'assetId', type: 'uint32' },
          { name: 'duration', type: 'uint32' },
          { name: 'lockTime', type: 'uint64' },
          { name: 'endTime', type: 'uint64' },
          { name: 'feeBps', type: 'uint16' },
          { name: 'status', type: 'uint8' },
          { name: 'outcome', type: 'uint8' },
          { name: 'upPool', type: 'uint128' },
          { name: 'downPool', type: 'uint128' },
          { name: 'distributable', type: 'uint128' },
          { name: 'unpaid', type: 'uint128' },
          { name: 'claimedStake', type: 'uint128' },
          { name: 'openPrice', type: 'uint256' },
          { name: 'closePrice', type: 'uint256' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'phase',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    type: 'function',
    name: 'getPosition',
    stateMutability: 'view',
    inputs: [
      { name: 'roundId', type: 'uint256' },
      { name: 'user', type: 'address' },
    ],
    outputs: [
      { name: 'amount', type: 'uint128' },
      { name: 'side', type: 'uint8' },
      { name: 'claimed', type: 'bool' },
    ],
  },
  {
    type: 'function',
    name: 'pause',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'unpause',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setRoundCap',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'newCap', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setFeeBps',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'newFeeBps', type: 'uint16' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setAssetConfig',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'assetId', type: 'uint32' },
      { name: 'enabled', type: 'bool' },
      { name: 'minStake', type: 'uint256' },
      { name: 'maxStake', type: 'uint256' },
    ],
    outputs: [],
  },
] as const;

export const GNOSIS_SAFE_ABI = [
  {
    type: 'function',
    name: 'getOwners',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address[]' }],
  },
  {
    type: 'function',
    name: 'getThreshold',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'nonce',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

export interface ConfiguredMarketAsset {
  id: number;
  ticker: string;
  name: string;
  pool: string;
}

export function getConfiguredAssetsFromEnv(): ConfiguredMarketAsset[] {
  const raw = (process.env.ASSETS_JSON ?? process.env.VITE_ASSETS ?? '').trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item, idx) => ({
            id: Number(item.id ?? idx + 1),
            ticker: String(item.ticker ?? `ASSET${idx + 1}`),
            name: String(item.name ?? item.ticker ?? `Asset ${idx + 1}`),
            pool: String(item.pool ?? ''),
          }));
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return [
    { id: 1, ticker: 'NVDA', name: 'NVIDIA (Tokenized)', pool: '' },
    { id: 2, ticker: 'TSLA', name: 'Tesla (Tokenized)', pool: '' },
  ];
}

export function getSafeAppUrl(safeAddress?: string | null): string | null {
  const addr = (safeAddress ?? process.env.SAFE_ADDRESS ?? '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) return null;
  return `https://app.safe.global/home?safe=base:${addr}`;
}

export function buildMarketSafeCalls(params: {
  marketAddress: string;
  safeAddress?: string | null;
  assetId?: number;
  enabled?: boolean;
  minStakeUsdc?: string;
  maxStakeUsdc?: string;
  roundCapUsdc?: string;
  feeBps?: number;
}): {
  pauseCall: SafeCallPayload;
  unpauseCall: SafeCallPayload;
  setRoundCapCall: SafeCallPayload | null;
  setFeeBpsCall: SafeCallPayload | null;
  setAssetConfigCall: SafeCallPayload | null;
} {
  const safeUrl = getSafeAppUrl(params.safeAddress);
  const to = /^0x[a-fA-F0-9]{40}$/.test(params.marketAddress)
    ? params.marketAddress
    : DEFAULT_MARKET_ADDRESS;

  const pauseCall: SafeCallPayload = {
    title: 'Pause PredictionMarket',
    to,
    value: '0',
    data: encodeFunctionData({ abi: ADMIN_MARKET_ABI, functionName: 'pause' }),
    summary: 'pause()',
    safeUrl,
  };

  const unpauseCall: SafeCallPayload = {
    title: 'Unpause PredictionMarket',
    to,
    value: '0',
    data: encodeFunctionData({ abi: ADMIN_MARKET_ABI, functionName: 'unpause' }),
    summary: 'unpause()',
    safeUrl,
  };

  let setRoundCapCall: SafeCallPayload | null = null;
  if (params.roundCapUsdc && /^\d+(\.\d{1,6})?$/.test(params.roundCapUsdc)) {
    const units = parseUnits(params.roundCapUsdc, 6);
    setRoundCapCall = {
      title: `Set round cap to $${params.roundCapUsdc}`,
      to,
      value: '0',
      data: encodeFunctionData({
        abi: ADMIN_MARKET_ABI,
        functionName: 'setRoundCap',
        args: [units],
      }),
      summary: `setRoundCap(${units.toString()})`,
      safeUrl,
    };
  }

  let setFeeBpsCall: SafeCallPayload | null = null;
  if (typeof params.feeBps === 'number' && Number.isInteger(params.feeBps)) {
    setFeeBpsCall = {
      title: `Set fee to ${params.feeBps} bps`,
      to,
      value: '0',
      data: encodeFunctionData({
        abi: ADMIN_MARKET_ABI,
        functionName: 'setFeeBps',
        args: [params.feeBps],
      }),
      summary: `setFeeBps(${params.feeBps})`,
      safeUrl,
    };
  }

  let setAssetConfigCall: SafeCallPayload | null = null;
  if (
    typeof params.assetId === 'number' &&
    typeof params.enabled === 'boolean' &&
    params.minStakeUsdc &&
    params.maxStakeUsdc &&
    /^\d+(\.\d{1,6})?$/.test(params.minStakeUsdc) &&
    /^\d+(\.\d{1,6})?$/.test(params.maxStakeUsdc)
  ) {
    const minUnits = parseUnits(params.minStakeUsdc, 6);
    const maxUnits = parseUnits(params.maxStakeUsdc, 6);
    setAssetConfigCall = {
      title: `${params.enabled ? 'Enable' : 'Disable'} asset #${params.assetId}`,
      to,
      value: '0',
      data: encodeFunctionData({
        abi: ADMIN_MARKET_ABI,
        functionName: 'setAssetConfig',
        args: [params.assetId, params.enabled, minUnits, maxUnits],
      }),
      summary: `setAssetConfig(${params.assetId}, ${params.enabled}, ${minUnits}, ${maxUnits})`,
      safeUrl,
    };
  }

  return { pauseCall, unpauseCall, setRoundCapCall, setFeeBpsCall, setAssetConfigCall };
}

export interface OnChainRoundRow {
  id: number;
  assetId: number;
  duration: number;
  lockTime: number;
  endTime: number;
  feeBps: number;
  status: number;
  outcome: number;
  phase: number;
  upPoolUsdc: string;
  downPoolUsdc: string;
  totalPoolUsdc: string;
  feeUsdc: string;
  openPrice: string;
  closePrice: string;
  basescanMarketUrl: string;
}

export interface SafeStatusInfo {
  configured: boolean;
  address: string | null;
  safeUrl: string | null;
  owners: string[];
  threshold: number | null;
  nonce: number | null;
  warning: string | null;
  readError: string | null;
}

export interface MarketChainSnapshot {
  rpcConfigured: boolean;
  marketAddress: string;
  paused: boolean | null;
  nextRoundId: number;
  roundCapUsdc: string | null;
  priceAdapter: string | null;
  keeperAddress: string | null;
  keeperEthBalance: string | null;
  keeperLowBalance: boolean;
  assets: Array<
    ConfiguredMarketAsset & {
      enabled: boolean | null;
      minStakeUsdc: string | null;
      maxStakeUsdc: string | null;
      roundCapUsdc: string | null;
    }
  >;
  rounds: OnChainRoundRow[];
  safe: SafeStatusInfo;
  readError: string | null;
}

export interface ChainReader {
  getSnapshot: (maxRounds?: number) => Promise<MarketChainSnapshot>;
  getUserClaimsSummary?: (wallet: string, maxRounds?: number) => Promise<UserClaimsSummary>;
}

export function createBaseChainReader(): ChainReader {
  return {
    async getSnapshot(maxRounds = 120): Promise<MarketChainSnapshot> {
      const rpcUrl = (
        process.env.BASE_MAINNET_RPC_URL ??
        process.env.VITE_BASE_MAINNET_RPC_URL ??
        ''
      ).trim();
      const marketAddress = (
        process.env.MARKET_ADDRESS ??
        process.env.VITE_MARKET_ADDRESS ??
        DEFAULT_MARKET_ADDRESS
      ).trim() as `0x${string}`;
      const safeAddressRaw = (process.env.SAFE_ADDRESS ?? '').trim();
      const keeperAddressRaw = (process.env.KEEPER_ADDRESS ?? '').trim();
      const configuredAssets = getConfiguredAssetsFromEnv();

      const safeInfo: SafeStatusInfo = {
        configured: /^0x[a-fA-F0-9]{40}$/.test(safeAddressRaw),
        address: /^0x[a-fA-F0-9]{40}$/.test(safeAddressRaw) ? safeAddressRaw : null,
        safeUrl: getSafeAppUrl(safeAddressRaw),
        owners: [],
        threshold: null,
        nonce: null,
        warning: null,
        readError: null,
      };

      if (!rpcUrl) {
        return {
          rpcConfigured: false,
          marketAddress,
          paused: null,
          nextRoundId: 0,
          roundCapUsdc: null,
          priceAdapter: null,
          keeperAddress: /^0x[a-fA-F0-9]{40}$/.test(keeperAddressRaw) ? keeperAddressRaw : null,
          keeperEthBalance: null,
          keeperLowBalance: false,
          assets: configuredAssets.map((a) => ({
            ...a,
            enabled: null,
            minStakeUsdc: null,
            maxStakeUsdc: null,
            roundCapUsdc: null,
          })),
          rounds: [],
          safe: safeInfo,
          readError: 'BASE_MAINNET_RPC_URL is not configured.',
        };
      }

      const client = createPublicClient({ chain: base, transport: http(rpcUrl) });
      let readError: string | null = null;
      let nextRoundId = 0;
      let roundCapUsdc: string | null = null;
      let paused: boolean | null = null;
      let priceAdapter: string | null = null;
      let keeperEthBalance: string | null = null;
      let keeperLowBalance = false;

      try {
        const [nextIdRes, capRes] = await Promise.all([
          client.readContract({
            address: marketAddress,
            abi: ADMIN_MARKET_ABI,
            functionName: 'nextRoundId',
          }),
          client.readContract({
            address: marketAddress,
            abi: ADMIN_MARKET_ABI,
            functionName: 'roundCap',
          }),
        ]);
        nextRoundId = Number(nextIdRes);
        roundCapUsdc = formatUnits(capRes, 6);
      } catch (err) {
        readError = err instanceof Error ? err.message : 'Unable to read market contract';
      }

      try {
        paused = await client.readContract({
          address: marketAddress,
          abi: ADMIN_MARKET_ABI,
          functionName: 'paused',
        });
      } catch {
        paused = null;
      }

      try {
        priceAdapter = await client.readContract({
          address: marketAddress,
          abi: ADMIN_MARKET_ABI,
          functionName: 'priceAdapter',
        });
      } catch {
        priceAdapter = null;
      }

      if (/^0x[a-fA-F0-9]{40}$/.test(keeperAddressRaw)) {
        try {
          const bal = await client.getBalance({ address: keeperAddressRaw as `0x${string}` });
          keeperEthBalance = Number(formatEther(bal)).toFixed(5);
          keeperLowBalance = bal < 2_000_000_000_000_000n; // < 0.002 ETH
        } catch {
          keeperEthBalance = null;
        }
      }

      const assetRows = await Promise.all(
        configuredAssets.map(async (asset) => {
          try {
            const [enabled, minStake, maxStake] = await client.readContract({
              address: marketAddress,
              abi: ADMIN_MARKET_ABI,
              functionName: 'assets',
              args: [asset.id],
            });
            return {
              ...asset,
              enabled,
              minStakeUsdc: formatUnits(minStake, 6),
              maxStakeUsdc: formatUnits(maxStake, 6),
              roundCapUsdc,
            };
          } catch {
            return {
              ...asset,
              enabled: null,
              minStakeUsdc: null,
              maxStakeUsdc: null,
              roundCapUsdc,
            };
          }
        }),
      );

      const rounds: OnChainRoundRow[] = [];
      if (nextRoundId > 1) {
        const latest = nextRoundId - 1;
        const startId = Math.max(1, latest - maxRounds + 1);
        const ids: number[] = [];
        for (let id = latest; id >= startId; id -= 1) {
          ids.push(id);
        }

        const fetched = await Promise.all(
          ids.map(async (id) => {
            try {
              const [r, ph] = await Promise.all([
                client.readContract({
                  address: marketAddress,
                  abi: ADMIN_MARKET_ABI,
                  functionName: 'getRound',
                  args: [BigInt(id)],
                }),
                client.readContract({
                  address: marketAddress,
                  abi: ADMIN_MARKET_ABI,
                  functionName: 'phase',
                  args: [BigInt(id)],
                }),
              ]);
              const total = r.upPool + r.downPool;
              const feeRaw =
                r.status === 2 && r.outcome !== 3 && total > r.distributable
                  ? total - r.distributable
                  : 0n;
              return {
                id,
                assetId: Number(r.assetId),
                duration: Number(r.duration),
                lockTime: Number(r.lockTime),
                endTime: Number(r.endTime),
                feeBps: Number(r.feeBps),
                status: Number(r.status),
                outcome: Number(r.outcome),
                phase: Number(ph),
                upPoolUsdc: formatUnits(r.upPool, 6),
                downPoolUsdc: formatUnits(r.downPool, 6),
                totalPoolUsdc: formatUnits(total, 6),
                feeUsdc: formatUnits(feeRaw, 6),
                openPrice: r.openPrice > 0n ? formatUnits(r.openPrice, 8) : '--',
                closePrice: r.closePrice > 0n ? formatUnits(r.closePrice, 8) : '--',
                basescanMarketUrl: `https://basescan.org/address/${marketAddress}`,
              } satisfies OnChainRoundRow;
            } catch {
              return null;
            }
          }),
        );

        for (const item of fetched) {
          if (item) rounds.push(item);
        }
      }

      if (safeInfo.configured && safeInfo.address) {
        try {
          const [owners, threshold, nonce] = await Promise.all([
            client.readContract({
              address: safeInfo.address as `0x${string}`,
              abi: GNOSIS_SAFE_ABI,
              functionName: 'getOwners',
            }),
            client.readContract({
              address: safeInfo.address as `0x${string}`,
              abi: GNOSIS_SAFE_ABI,
              functionName: 'getThreshold',
            }),
            client.readContract({
              address: safeInfo.address as `0x${string}`,
              abi: GNOSIS_SAFE_ABI,
              functionName: 'nonce',
            }),
          ]);
          safeInfo.owners = owners.map((o) => o);
          safeInfo.threshold = Number(threshold);
          safeInfo.nonce = Number(nonce);
          if (safeInfo.threshold < 2) {
            safeInfo.warning = `Safe threshold is ${safeInfo.threshold} (recommended >= 2).`;
          }
        } catch (err) {
          safeInfo.readError =
            err instanceof Error ? err.message : 'Unable to read Safe contract';
        }
      }

      return {
        rpcConfigured: true,
        marketAddress,
        paused,
        nextRoundId,
        roundCapUsdc,
        priceAdapter,
        keeperAddress: /^0x[a-fA-F0-9]{40}$/.test(keeperAddressRaw) ? keeperAddressRaw : null,
        keeperEthBalance,
        keeperLowBalance,
        assets: assetRows,
        rounds,
        safe: safeInfo,
        readError,
      };
    },

    async getUserClaimsSummary(wallet: string, maxRounds = 80): Promise<UserClaimsSummary> {
      const rpcUrl = (
        process.env.BASE_MAINNET_RPC_URL ??
        process.env.VITE_BASE_MAINNET_RPC_URL ??
        ''
      ).trim();
      const marketAddress = (
        process.env.MARKET_ADDRESS ??
        process.env.VITE_MARKET_ADDRESS ??
        DEFAULT_MARKET_ADDRESS
      ).trim() as `0x${string}`;

      if (!rpcUrl || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
        return { rpcConfigured: false, scannedRounds: 0, claimedCount: 0, claimableCount: 0 };
      }

      const client = createPublicClient({ chain: base, transport: http(rpcUrl) });
      try {
        const nextIdRes = await client.readContract({
          address: marketAddress,
          abi: ADMIN_MARKET_ABI,
          functionName: 'nextRoundId',
        });
        const nextRoundId = Number(nextIdRes);
        if (nextRoundId <= 1) {
          return { rpcConfigured: true, scannedRounds: 0, claimedCount: 0, claimableCount: 0 };
        }
        const latest = nextRoundId - 1;
        const startId = Math.max(1, latest - maxRounds + 1);
        const ids: number[] = [];
        for (let id = latest; id >= startId; id -= 1) {
          ids.push(id);
        }

        const results = await Promise.all(
          ids.map(async (id) => {
            try {
              const [pos, round] = await Promise.all([
                client.readContract({
                  address: marketAddress,
                  abi: ADMIN_MARKET_ABI,
                  functionName: 'getPosition',
                  args: [BigInt(id), wallet as `0x${string}`],
                }),
                client.readContract({
                  address: marketAddress,
                  abi: ADMIN_MARKET_ABI,
                  functionName: 'getRound',
                  args: [BigInt(id)],
                }),
              ]);
              const [amount, side, claimed] = pos;
              if (amount <= 0n) return { claimed: false, claimable: false };
              if (claimed) return { claimed: true, claimable: false };
              const settled = Number(round.status) === 2;
              const outcome = Number(round.outcome);
              const isWinnerOrRefund = settled && (outcome === 3 || outcome === Number(side));
              return { claimed: false, claimable: isWinnerOrRefund };
            } catch {
              return { claimed: false, claimable: false };
            }
          }),
        );

        return {
          rpcConfigured: true,
          scannedRounds: ids.length,
          claimedCount: results.filter((r) => r.claimed).length,
          claimableCount: results.filter((r) => r.claimable).length,
        };
      } catch {
        return { rpcConfigured: true, scannedRounds: 0, claimedCount: 0, claimableCount: 0 };
      }
    },
  };
}
