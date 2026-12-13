import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RoundPhase,
  type RoundData,
} from '../lib/constants';
import {
  WorkerWakeClient,
  type WakeAssetStatus,
} from '../lib/workerWake';

export function useWorkerWake(params: {
  assetId: number | null;
  enabled: boolean;
  rounds: ReadonlyArray<Pick<RoundData, 'assetId' | 'phase' | 'upPool' | 'downPool'>>;
}) {
  const { assetId, enabled, rounds } = params;
  const [statusesByAsset, setStatusesByAsset] = useState<
    Record<number, WakeAssetStatus>
  >({});

  const client = useMemo(
    () =>
      new WorkerWakeClient({
        onStatusChange: (status) => {
          setStatusesByAsset((prev) => ({
            ...prev,
            [status.assetId]: status,
          }));
        },
      }),
    [],
  );

  // Trigger wake once when opening Play screen for an asset (throttled to 1x/min per asset)
  useEffect(() => {
    if (!enabled || !assetId) return;
    void client.wakeOnVisit(assetId);
  }, [client, enabled, assetId]);

  // Clear "not awake yet" once the contract actually reports an open betting round for this asset
  useEffect(() => {
    if (!assetId) return;
    const contractHasBettingRound = rounds.some(
      (r) => r.assetId === assetId && r.phase === RoundPhase.Betting,
    );
    if (contractHasBettingRound) {
      client.clearNotAwakeFlag(assetId);
    }
  }, [client, assetId, rounds]);

  const wakeAfterBet = useCallback(
    async (betAssetId: number) => {
      return client.wakeAfterBet(betAssetId);
    },
    [client],
  );

  const currentWakeStatus =
    assetId !== null ? (statusesByAsset[assetId] ?? client.getStatus(assetId)) : null;

  return {
    wakeStatus: currentWakeStatus,
    wakeAfterBet,
  };
}
