import { useState, useCallback, useRef, useEffect } from 'react';
import type { LiveUpdateResponse } from '../types';
import apiClient from '../client';

export interface UseLiveUpdatesResult {
  data: LiveUpdateResponse | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Hook for fetching live incremental updates.
 * Accepts an ISO timestamp `since` and fetches delta data from /api/live/updates.
 */
export function useLiveUpdates(since?: string): UseLiveUpdatesResult {
  const [data, setData] = useState<LiveUpdateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchData = useCallback(async () => {
    if (!since) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const response = await apiClient.get<LiveUpdateResponse>('/api/live/updates', {
        params: { since },
        signal: controller.signal,
      });
      setData(response.data);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'CanceledError') return;
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [since]);

  useEffect(() => {
    fetchData();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
