import { useCallback, useEffect, useState } from 'react';
import type { ActivityRow } from '../lib/constants';
import {
  fetchRecentActivity,
  isSupabaseConfigured,
  subscribeToActivity,
} from '../lib/supabase';

export function useActivityFeed() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchRecentActivity();
      setRows(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activity feed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();

    if (!isSupabaseConfigured) return;

    const unsubscribe = subscribeToActivity((newRow) => {
      setRows((prev) => {
        if (prev.some((r) => r.id === newRow.id || r.tx_hash === newRow.tx_hash)) {
          return prev;
        }
        return [...prev, newRow].slice(-50);
      });
    });

    return unsubscribe;
  }, [load]);

  const appendRow = useCallback((row: ActivityRow) => {
    setRows((prev) => {
      if (prev.some((r) => r.id === row.id || r.tx_hash === row.tx_hash)) {
        return prev;
      }
      return [...prev, row].slice(-50);
    });
  }, []);

  return {
    rows,
    loading,
    error,
    appendRow,
    refresh: load,
  };
}
