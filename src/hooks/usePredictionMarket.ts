import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWriteContract } from 'wagmi';
import { ERC20_ABI, PREDICTION_MARKET_ABI } from '../lib/abi';
import {
  BASE_SEPOLIA_CHAIN_ID,
  NVDAC_ASSET_ID,
  PREDICTION_MARKET_ADDRESS,
  RoundPhase,
  TEST_USDC_ADDRESS,
  type PositionData,
  type RoundData,
} from '../lib/constants';
import { isPositionClaimable } from '../lib/predictionMath';
import { baseSepoliaClient } from '../lib/wagmiConfig';

export interface TxFeedback {
  stage: 'idle' | 'confirm_wallet' | 'pending' | 'confirmed' | 'failed';
  actionLabel?: string;
  txHash?: `0x${string}`;
  message?: string;
}

export function usePredictionMarket(userAddress?: `0x${string}`) {
  const [rounds, setRounds] = useState<RoundData[]>([]);
  const [positions, setPositions] = useState<Record<string, PositionData>>({});
  const [allowance, setAllowance] = useState<bigint>(0n);
  const [usdcBalance, setUsdcBalance] = useState<bigint>(0n);
  const [ethBalance, setEthBalance] = useState<bigint>(0n);
  const [priceAdapterAddress, setPriceAdapterAddress] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [positionsReadyAddress, setPositionsReadyAddress] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const isFetchingRef = useRef(false);
  const pendingRefetchRef = useRef(false);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const { writeContractAsync } = useWriteContract();

  const refresh = useCallback(async () => {
    if (isFetchingRef.current) {
      pendingRefetchRef.current = true;
      return;
    }
    isFetchingRef.current = true;

    try {
      const nextId = (await baseSepoliaClient.readContract({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'nextRoundId',
      })) as bigint;

      const latestId = nextId > 1n ? nextId - 1n : 0n;
      const startId = latestId > 50n ? latestId - 49n : 1n;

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

        const results = await baseSepoliaClient.multicall({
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

          if (Number(r.assetId) !== NVDAC_ASSET_ID) continue;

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
            address: TEST_USDC_ADDRESS,
            abi: ERC20_ABI,
            functionName: 'allowance' as const,
            args: [userAddress, PREDICTION_MARKET_ADDRESS] as const,
          },
          {
            address: TEST_USDC_ADDRESS,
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
          baseSepoliaClient.multicall({
            contracts: userCalls,
            allowFailure: true,
          }),
          baseSepoliaClient.getBalance({ address: userAddress }).catch(() => 0n),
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
          ? 'Could not reach Base Sepolia RPC.'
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
  }, [userAddress]);

  refreshRef.current = refresh;

  const fetchPriceAdapter = useCallback(async () => {
    try {
      const adapter = (await baseSepoliaClient.readContract({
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
    () => rounds.some((r) => r.phase !== RoundPhase.Final),
    [rounds],
  );

  useEffect(() => {
    const intervalMs = hasLiveRound ? 3000 : 10000;
    const id = window.setInterval(() => {
      void refresh();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [hasLiveRound, refresh]);

  const quotePayout = useCallback(
    async (roundId: bigint, side: number, amount: bigint): Promise<bigint | null> => {
      if (side !== 1 && side !== 2) return null;
      if (amount <= 0n) return null;
      try {
        const payout = (await baseSepoliaClient.readContract({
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

  const approveUsdc = useCallback(
    async (amount: bigint) => {
      const hash = await writeContractAsync({
        address: TEST_USDC_ADDRESS,
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [PREDICTION_MARKET_ADDRESS, amount],
        chainId: BASE_SEPOLIA_CHAIN_ID,
      });
      return hash;
    },
    [writeContractAsync],
  );

  const submitBet = useCallback(
    async (roundId: bigint, side: number, amount: bigint) => {
      const hash = await writeContractAsync({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'bet',
        args: [roundId, side, amount],
        chainId: BASE_SEPOLIA_CHAIN_ID,
      });
      return hash;
    },
    [writeContractAsync],
  );

  const submitClaim = useCallback(
    async (roundId: bigint) => {
      const hash = await writeContractAsync({
        address: PREDICTION_MARKET_ADDRESS,
        abi: PREDICTION_MARKET_ABI,
        functionName: 'claim',
        args: [roundId],
        chainId: BASE_SEPOLIA_CHAIN_ID,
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
    priceAdapterAddress,
    loading,
    positionsLoading,
    loadError,
    claimableRounds,
    refresh,
    fetchPriceAdapter,
    quotePayout,
    approveUsdc,
    submitBet,
    submitClaim,
  };
}
