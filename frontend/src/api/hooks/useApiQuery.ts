import { useState, useEffect, useCallback, useRef } from 'react';
import type { APIResponse } from '../types';
import { get } from '../client';

export interface UseApiQueryResult<T> {
  data: T[] | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Generic hook for fetching data from the API.
 * Accepts a URL and optional params object, returns typed data with loading/error state.
 * The hook re-fetches when url or params change.
 * Pass `enabled: false` to skip fetching until ready.
 */
export function useApiQuery<T, P extends object = object>(
  url: string,
  params?: P,
  options?: { enabled?: boolean }
): UseApiQueryResult<T> {
  const [data, setData] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enabled = options?.enabled ?? true;
  const paramsKey = JSON.stringify(params);
  const abortRef = useRef<AbortController | null>(null);

  const fetchData = useCallback(async () => {
    if (!enabled) return;

    // Cancel any in-flight request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const queryParams = params as unknown as Record<string, unknown>;
      const response: APIResponse<T> = await get<T>(url, queryParams, {
        signal: controller.signal,
      });

      if (response.error) {
        setError(response.error.message);
        setData(null);
      } else {
        setData(response.data);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'CanceledError') return;
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
      setData(null);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, paramsKey, enabled]);

  useEffect(() => {
    fetchData();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
