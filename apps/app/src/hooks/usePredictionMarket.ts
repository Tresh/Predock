import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWriteContract } from 'wagmi';
import { ERC20_ABI, PREDICTION_MARKET_ABI } from '../lib/abi';
import type { MarketAsset } from '../lib/assets';
import {
  APPROVAL_AMOUNT_USDC,
  BASE_MAINNET_CHAIN_ID,
  IS_MARKET_CONFIGURED,
  PREDICTION_MARKET_ADDRESS,
  RoundPhase,
  USDC_ADDRESS,
  type AssetConfig,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import { isHiddenEmptyRound, isPositionClaimable } from '../lib/predictionMath';
import { baseMainnetClient } from '../lib/wagmiConfig';

export interface TxFeedback {
  stage: 'idle' | 'confirm_wallet' | 'pending' | 'confirmed' | 'failed';
  actionLabel?: string;
  txHash?: `0x${string}`;
  message?: string;
}

export function usePredictionMarket(
  userAddress?: `0x${string}`,
  assets: ReadonlyArray<MarketAsset> = [],
) {
  const [rounds, setRounds] = useState<RoundData[]>([]);
  const [positions, setPositions] = useState<Record<string, PositionData>>({});
  const [allowance, setAllowance] = useState<bigint>(0n);
  const [usdcBalance, setUsdcBalance] = useState<bigint>(0n);
  const [ethBalance, setEthBalance] = useState<bigint>(0n);
  const [roundCap, setRoundCap] = useState<bigint | null>(null);
  const [assetConfigs, setAssetConfigs] = useState<Record<number, AssetConfig>>({});
  const [priceAdapterAddress, setPriceAdapterAddress] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [positionsReadyAddress, setPositionsReadyAddress] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);
  const pendingRefetchRef = useRef(false);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const { writeContractAsync } = useWriteContract();

  const refresh = useCallback(async () => {
    if (!IS_MARKET_CONFIGURED) {
      setRounds([]);
      setPositions({});
      setAllowance(0n);
      setUsdcBalance(0n);
      setEthBalance(0n);
      setRoundCap(null);
      setAssetConfigs({});
      setLoadError(null);
      setLoading(false);
      return;
    }

    if (isFetchingRef.current) {
      pendingRefetchRef.current = true;
      return;
    }
    isFetchingRef.current = true;

    try {
      const metaCalls = [
        {
          address: PREDICTION_MARKET_ADDRESS,
          abi: PREDICTION_MARKET_ABI,
          functionName: 'nextRoundId' as const,
        },
        {
          address: PREDICTION_MARKET_ADDRESS,
          abi: PREDICTION_MARKET_ABI,
          functionName: 'roundCap' as const,
        },
        ...assets.map((asset) => ({
          address: PREDICTION_MARKET_ADDRESS,
          abi: PREDICTION_MARKET_ABI,
          functionName: 'assets' as const,
          args: [asset.id] as const,
        })),
      ];

      const metaResults = await baseMainnetClient.multicall({
        contracts: metaCalls,
        allowFailure: true,
      });

      const nextIdRes = metaResults[0];
      if (nextIdRes?.status !== 'success') {
        throw nextIdRes?.error ?? new Error('Unable to read nextRoundId');
      }
      const nextId = nextIdRes.result as bigint;

      const roundCapRes = metaResults[1];
      if (roundCapRes?.status === 'success') {
        setRoundCap(roundCapRes.result as bigint);
      }

      if (assets.length > 0) {
        const nextAssetConfigs: Record<number, AssetConfig> = {};
        assets.forEach((asset, idx) => {
          const assetRes = metaResults[2 + idx];
          if (assetRes?.status === 'success' && assetRes.result) {
            const [enabled, minStake, maxStake] = assetRes.result as readonly [
              boolean,
              bigint,
              bigint,
            ];
            nextAssetConfigs[asset.id] = {
              enabled: Boolean(enabled),
              minStake,
              maxStake,
            };
          }
        });
        setAssetConfigs(nextAssetConfigs);
      }

      const latestId = nextId > 1n ? nextId - 1n : 0n;
      const startId = latestId > 200n ? latestId - 199n : 1n;

      let loadedRounds: RoundData[] = [];

      if (latestId >= 1n) {
        const ids: bigint[] = [];
        for (let id = startId; id <= latestId; id += 1n) {
          ids.push(id);
        }

        const calls = ids.flatMap((id) => [
          {
            address: PREDICTION_MARKET_ADDRESS,
            abi: PREDICTION_MARKET_ABI,
            functionName: 'getRound' as const,
            args: [id] as const,
          },
          {
            address: PREDICTION_MARKET_ADDRESS,
            abi: PREDICTION_MARKET_ABI,
            functionName: 'phase' as const,
            args: [id] as const,
          },
        ]);

        const results = await baseMainnetClient.multicall({
          contracts: calls,
          allowFailure: true,
        });

        const parsed: RoundData[] = [];
        for (let i = 0; i < ids.length; i += 1) {
          const roundRes = results[i * 2];
          const phaseRes = results[i * 2 + 1];
          if (roundRes?.status !== 'success' || !roundRes.result) continue;

          const r = roundRes.result as unknown as {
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
          };

          const phaseVal =
            phaseRes?.status === 'success' ? Number(phaseRes.result) : RoundPhase.Final;

          parsed.push({
            id: ids[i],
            assetId: Number(r.assetId),
            duration: Number(r.duration),
            lockTime: r.lockTime,
            endTime: r.endTime,
            feeBps: Number(r.feeBps),
            status: Number(r.status),
            outcome: Number(r.outcome),
            upPool: r.upPool,
            downPool: r.downPool,
            distributable: r.distributable,
            unpaid: r.unpaid,
            claimedStake: r.claimedStake,
            openPrice: r.openPrice,
            closePrice: r.closePrice,
            phase: phaseVal,
          });
        }

        loadedRounds = parsed.sort((a, b) => Number(b.id - a.id));
      }

      setRounds(loadedRounds);

      if (userAddress) {
        const userCalls = [
          {
            address: USDC_ADDRESS,
            abi: ERC20_ABI,
            functionName: 'allowance' as const,
            args: [userAddress, PREDICTION_MARKET_ADDRESS] as const,
          },
          {
            address: USDC_ADDRESS,
            abi: ERC20_ABI,
            functionName: 'balanceOf' as const,
            args: [userAddress] as const,
          },
          ...loadedRounds.map((round) => ({
            address: PREDICTION_MARKET_ADDRESS,
            abi: PREDICTION_MARKET_ABI,
            functionName: 'getPosition' as const,
            args: [round.id, userAddress] as const,
          })),
        ];

        const [userResults, nativeBal] = await Promise.all([
          baseMainnetClient.multicall({
            contracts: userCalls,
            allowFailure: true,
          }),
          baseMainnetClient.getBalance({ address: userAddress }).catch(() => 0n),
        ]);

        setEthBalance(nativeBal);

        const allowanceRes = userResults[0];
        const balanceRes = userResults[1];
        if (allowanceRes?.status === 'success') {
          setAllowance(allowanceRes.result as bigint);
        }
        if (balanceRes?.status === 'success') {
          setUsdcBalance(balanceRes.result as bigint);
        }

        const nextPositions: Record<string, PositionData> = {};
        loadedRounds.forEach((round, idx) => {
          const posRes = userResults[2 + idx];
          if (posRes?.status === 'success' && posRes.result) {
            const [amount, side, claimed] = posRes.result as readonly [
              bigint,
              number,
              boolean,
            ];
            if (amount > 0n) {
              nextPositions[round.id.toString()] = {
                amount,
                side: Number(side),
                claimed,
              };
            }
          }
        });
        setPositions(nextPositions);
        setPositionsReadyAddress(userAddress.toLowerCase());
      } else {
        setPositions({});
        setPositionsReadyAddress(null);
        setAllowance(0n);
        setUsdcBalance(0n);
        setEthBalance(0n);
      }

      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? 'Could not reach Base RPC.'
          : 'Unable to load rounds.',
      );
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
      if (pendingRefetchRef.current) {
        pendingRefetchRef.current = false;
        void refreshRef.current();
      }
    }
  }, [userAddress, assets]);

  refreshRef.current = refresh;

  const fetchPriceAdapter = useCallback(async () => {
    if (!IS_MARKET_CONFIGURED) return;
    try {
      const adapter = (await baseMainnetClient.readContract({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'priceAdapter',
      })) as `0x${string}`;
      setPriceAdapterAddress(adapter);
    } catch {
      // Non-blocking for non-admin view
    }
  }, []);

  useEffect(() => {
    if (!userAddress) {
      setPositions({});
      setPositionsReadyAddress(null);
    } else if (positionsReadyAddress !== userAddress.toLowerCase()) {
      setPositions({});
    }
    void refresh();
  }, [refresh, userAddress]);

  const hasLiveRound = useMemo(
    () => rounds.some((r) => r.phase !== RoundPhase.Final && !isHiddenEmptyRound(r)),
    [rounds],
  );

  useEffect(() => {
    if (!IS_MARKET_CONFIGURED) return;
    const intervalMs = hasLiveRound ? 3000 : 10000;
    const id = window.setInterval(() => {
      void refresh();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [hasLiveRound, refresh]);

  const quotePayout = useCallback(
    async (roundId: bigint, side: number, amount: bigint): Promise<bigint | null> => {
      if (!IS_MARKET_CONFIGURED) return null;
      if (side !== 1 && side !== 2) return null;
      if (amount <= 0n) return null;
      try {
        const payout = (await baseMainnetClient.readContract({
          address: PREDICTION_MARKET_ADDRESS,
          abi: PREDICTION_MARKET_ABI,
          functionName: 'quotePayout',
          args: [roundId, side, amount],
        })) as bigint;
        return payout;
      } catch {
        return null;
      }
    },
    [],
  );

  const readFreshAllowance = useCallback(async (): Promise<bigint> => {
    if (!userAddress || !IS_MARKET_CONFIGURED) return 0n;
    const current = (await baseMainnetClient.readContract({
      address: USDC_ADDRESS,
      abi: ERC20_ABI,
      functionName: 'allowance',
      args: [userAddress, PREDICTION_MARKET_ADDRESS],
    })) as bigint;
    setAllowance(current);
    return current;
  }, [userAddress]);

  const approveUsdc = useCallback(async () => {
    if (!IS_MARKET_CONFIGURED) {
      throw new Error('Market contract is not configured.');
    }
    const hash = await writeContractAsync({
      address: USDC_ADDRESS,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [PREDICTION_MARKET_ADDRESS, APPROVAL_AMOUNT_USDC],
      chainId: BASE_MAINNET_CHAIN_ID,
    });
    return hash;
  }, [writeContractAsync]);

  const submitBet = useCallback(
    async (roundId: bigint, side: number, amount: bigint) => {
      if (!IS_MARKET_CONFIGURED) {
        throw new Error('Market contract is not configured.');
      }
      const hash = await writeContractAsync({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'bet',
        args: [roundId, side, amount],
        chainId: BASE_MAINNET_CHAIN_ID,
      });
      return hash;
    },
    [writeContractAsync],
  );

  const submitClaim = useCallback(
    async (roundId: bigint) => {
      if (!IS_MARKET_CONFIGURED) {
        throw new Error('Market contract is not configured.');
      }
      const hash = await writeContractAsync({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'claim',
        args: [roundId],
        chainId: BASE_MAINNET_CHAIN_ID,
      });
      return hash;
    },
    [writeContractAsync],
  );

  const claimableRounds = useMemo(() => {
    return rounds.filter((r) => {
      const pos = positions[r.id.toString()];
      return isPositionClaimable(r.status, r.outcome, pos);
    });
  }, [rounds, positions]);

  const positionsLoading = Boolean(
    userAddress && positionsReadyAddress !== userAddress.toLowerCase(),
  );

  return {
    rounds,
    positions,
    allowance,
    usdcBalance,
    ethBalance,
    roundCap,
    assetConfigs,
    priceAdapterAddress,
    loading,
    positionsLoading,
    loadError,
    claimableRounds,
    refresh,
    fetchPriceAdapter,
    quotePayout,
    readFreshAllowance,
    approveUsdc,
    submitBet,
    submitClaim,
  };
}
