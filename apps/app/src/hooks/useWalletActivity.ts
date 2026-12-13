import { useCallback, useEffect, useState } from 'react';
import type { ActivityRow } from '../lib/constants';
import {
  fetchWalletActivity,
  prependWalletRows,
} from '../lib/activityApi';

export function useWalletActivity(walletAddress?: `0x${string}`) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalAmount, setTotalAmount] = useState<string>('0');
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    if (!walletAddress) {
      setRows([]);
      setNextCursor(null);
      setHasMore(false);
      setTotalCount(0);
      setTotalAmount('0');
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    try {
      const res = await fetchWalletActivity({ wallet: walletAddress, limit: 20 });
      setRows(res.rows);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
      setTotalCount(res.totalCount);
      setTotalAmount(res.totalAmount);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message.trim() : '';
      setError(
        msg && msg !== '[object Object]' ? msg : 'Unable to load wallet bets.',
      );
    } finally {
      setLoading(false);
    }
  }, [walletAddress]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (!walletAddress || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchWalletActivity({
        wallet: walletAddress,
        limit: 20,
        before: nextCursor,
      });
      setRows((prev) => {
        const seen = new Set(prev.map((r) => (r.tx_hash || r.id).toLowerCase()));
        const appended = res.rows.filter(
          (r) => !seen.has((r.tx_hash || r.id).toLowerCase()),
        );
        return [...prev, ...appended];
      });
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
      setTotalCount(res.totalCount);
      setTotalAmount(res.totalAmount);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message.trim() : '';
      setError(
        msg && msg !== '[object Object]' ? msg : 'Unable to load more bets.',
      );
    } finally {
      setLoadingMore(false);
    }
  }, [walletAddress, nextCursor, loadingMore]);

  const prependRow = useCallback((row: ActivityRow) => {
    setRows((prev) => {
      const next = prependWalletRows(prev, [row]);
      if (next.length > prev.length) {
        setTotalCount((c) => Math.max(c + 1, next.length));
        setTotalAmount((amt) => {
          const prevNum = Number(amt);
          const addedNum = Number(row.amount);
          if (!Number.isFinite(prevNum) || !Number.isFinite(addedNum)) return amt;
          return (prevNum + addedNum).toFixed(6);
        });
      }
      return next;
    });
  }, []);

  return {
    rows,
    nextCursor,
    hasMore,
    totalCount,
    totalAmount,
    loading,
    loadingMore,
    error,
    loadMore,
    refresh: loadInitial,
    prependRow,
  };
}
