import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityRow } from '../lib/constants';
import {
  POLL_IDLE_STOP_MS,
  POLL_INTERVAL_MS,
  fetchActivityFeed,
  mergeFeedRows,
} from '../lib/activityApi';

export function useActivityFeed() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [pollingStopped, setPollingStopped] = useState<boolean>(false);

  const cursorRef = useRef<string | null>(null);
  const lastActivityMsRef = useRef<number>(Date.now());
  const inFlightRef = useRef<boolean>(false);
  const stoppedRef = useRef<boolean>(false);

  const pollOnce = useCallback(async (resetIdle = false) => {
    if (inFlightRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    if (resetIdle) {
      lastActivityMsRef.current = Date.now();
      stoppedRef.current = false;
      setPollingStopped(false);
    }

    if (stoppedRef.current) return;

    inFlightRef.current = true;
    try {
      const page = await fetchActivityFeed(cursorRef.current, 50);
      if (page.cursor) {
        cursorRef.current = page.cursor;
      }

      let added = 0;
      setRows((prev) => {
        const merged = mergeFeedRows(prev, page.rows, 50);
        added = merged.addedCount;
        return merged.rows;
      });

      if (added > 0) {
        lastActivityMsRef.current = Date.now();
      } else if (Date.now() - lastActivityMsRef.current >= POLL_IDLE_STOP_MS) {
        stoppedRef.current = true;
        setPollingStopped(true);
      }

      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message.trim() : '';
      setError(
        msg && msg !== '[object Object]' ? msg : 'Unable to load activity feed.',
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void pollOnce(true);

    const intervalId = window.setInterval(() => {
      if (stoppedRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (Date.now() - lastActivityMsRef.current >= POLL_IDLE_STOP_MS) {
        stoppedRef.current = true;
        setPollingStopped(true);
        return;
      }
      void pollOnce(false);
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !stoppedRef.current) {
        void pollOnce(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [pollOnce]);

  const appendRow = useCallback((row: ActivityRow) => {
    lastActivityMsRef.current = Date.now();
    stoppedRef.current = false;
    setPollingStopped(false);
    setRows((prev) => mergeFeedRows(prev, [row], 50).rows);
  }, []);

  const refresh = useCallback(async () => {
    cursorRef.current = null;
    await pollOnce(true);
  }, [pollOnce]);

  return {
    rows,
    loading,
    error,
    pollingStopped,
    appendRow,
    refresh,
  };
}
