import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RoundPhase,
  type RoundData,
} from '../lib/constants';
import {
  WAKE_TIMEOUT_MS,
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
  const [waitingFallbackStartMs, setWaitingFallbackStartMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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

  const contractHasOpenRound = useMemo(() => {
    if (!assetId) return false;
    return rounds.some((r) => {
      if (r.assetId !== assetId) return false;
      if (r.phase === RoundPhase.Betting) return true;
      if (r.phase === RoundPhase.Locked) {
        return r.upPool > 0n || r.downPool > 0n;
      }
      return false;
    });
  }, [assetId, rounds]);

  // Clear waiting / error / timeout state once the contract actually reports an open round for this asset
  useEffect(() => {
    if (!assetId) return;
    if (contractHasOpenRound) {
      client.clearNotAwakeFlag(assetId);
      setWaitingFallbackStartMs(null);
    }
  }, [client, assetId, contractHasOpenRound]);

  const currentWakeStatus =
    assetId !== null ? (statusesByAsset[assetId] ?? client.getStatus(assetId)) : null;

  // Track fallback wait start if an active round later finishes and enters waiting state within the 1-min cooldown
  useEffect(() => {
    if (!enabled || !assetId || contractHasOpenRound || currentWakeStatus?.failed) {
      setWaitingFallbackStartMs(null);
      return;
    }
    if (currentWakeStatus?.wakeSucceededAtMs !== null) {
      setWaitingFallbackStartMs(null);
      return;
    }
    setWaitingFallbackStartMs((prev) => prev ?? Date.now());
  }, [
    enabled,
    assetId,
    contractHasOpenRound,
    currentWakeStatus?.failed,
    currentWakeStatus?.wakeSucceededAtMs,
  ]);

  const waitOriginMs =
    currentWakeStatus && !currentWakeStatus.failed
      ? (currentWakeStatus.wakeSucceededAtMs ?? waitingFallbackStartMs)
      : null;

  // Tick once per second while waiting so the 150s timeout triggers promptly
  useEffect(() => {
    if (!enabled || !assetId || contractHasOpenRound || waitOriginMs === null) {
      return;
    }

    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [enabled, assetId, contractHasOpenRound, waitOriginMs]);

  const waitingTimedOut = useMemo(() => {
    if (!enabled || !assetId || contractHasOpenRound) return false;
    if (!currentWakeStatus || currentWakeStatus.failed) return false;
    if (waitOriginMs === null) return false;
    return nowMs - waitOriginMs >= WAKE_TIMEOUT_MS;
  }, [enabled, assetId, contractHasOpenRound, currentWakeStatus, waitOriginMs, nowMs]);

  const wakeAfterBet = useCallback(
    async (betAssetId: number) => {
      return client.wakeAfterBet(betAssetId);
    },
    [client],
  );

  const retryWake = useCallback(
    async (retryAssetId?: number | null) => {
      const targetId = retryAssetId ?? assetId;
      if (!targetId) return null;
      const now = Date.now();
      setNowMs(now);
      setWaitingFallbackStartMs(null);
      return client.retry(targetId);
    },
    [client, assetId],
  );

  return {
    wakeStatus: currentWakeStatus,
    waitingTimedOut,
    wakeAfterBet,
    retryWake,
  };
}
