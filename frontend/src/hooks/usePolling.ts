import { useEffect, useRef, useCallback } from 'react';
import { usePollingStore } from '../store/pollingStore';
import type { ConnectionStatus } from '../store/pollingStore';

export interface UsePollingOptions {
  fetchFn: () => Promise<void>;
  interval: number;
  enabled: boolean;
}

export interface UsePollingReturn {
  isPolling: boolean;
  connectionStatus: ConnectionStatus;
  lastPollTime: string | null;
  start: () => void;
  stop: () => void;
}

const BASE_BACKOFF = 10_000; // 10 seconds
const MAX_BACKOFF = 60_000; // 60 seconds

function getBackoffDelay(consecutiveErrors: number): number {
  const delay = BASE_BACKOFF * Math.pow(2, consecutiveErrors - 1);
  return Math.min(delay, MAX_BACKOFF);
}

export function usePolling({
  fetchFn,
  interval,
  enabled,
}: UsePollingOptions): UsePollingReturn {
  const {
    isPolling,
    connectionStatus,
    lastPollTime,
    setPolling,
    recordSuccess,
    recordError,
  } = usePollingStore();

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const isActiveRef = useRef(false);
  const fetchFnRef = useRef(fetchFn);

  // Keep the fetchFn ref up to date without triggering re-renders
  fetchFnRef.current = fetchFn;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const executePoll = useCallback(async () => {
    if (!isMountedRef.current || !isActiveRef.current) return;

    try {
      await fetchFnRef.current();
      if (!isMountedRef.current || !isActiveRef.current) return;
      recordSuccess();
      // Schedule next poll at normal interval
      timerRef.current = setTimeout(() => {
        executePoll();
      }, interval);
    } catch {
      if (!isMountedRef.current || !isActiveRef.current) return;
      recordError();
      // Schedule next poll with exponential backoff
      const currentErrors = usePollingStore.getState().consecutiveErrors;
      const backoff = getBackoffDelay(currentErrors);
      timerRef.current = setTimeout(() => {
        executePoll();
      }, backoff);
    }
  }, [interval, recordSuccess, recordError]);

  const start = useCallback(() => {
    isActiveRef.current = true;
    setPolling(true);
    clearTimer();
    executePoll();
  }, [setPolling, clearTimer, executePoll]);

  const stop = useCallback(() => {
    isActiveRef.current = false;
    clearTimer();
    setPolling(false);
  }, [clearTimer, setPolling]);

  // Handle enabled state changes
  useEffect(() => {
    if (enabled) {
      start();
    } else {
      stop();
    }

    return () => {
      clearTimer();
      isActiveRef.current = false;
    };
  }, [enabled, start, stop, clearTimer]);

  // Page Visibility API — pause polling when tab is hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!enabled) return;
      if (document.hidden) {
        clearTimer();
      } else if (isMountedRef.current && isActiveRef.current) {
        // Resume polling when tab becomes visible again
        clearTimer();
        executePoll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, clearTimer, executePoll]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isActiveRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  return {
    isPolling,
    connectionStatus,
    lastPollTime,
    start,
    stop,
  };
}
