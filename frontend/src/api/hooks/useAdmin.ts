import { useState, useCallback } from 'react';
import { useApiQuery } from './useApiQuery';
import { get, post, put, del } from '../client';
import type { UseApiQueryResult } from './useApiQuery';
import type {
  HealthInfo,
  CacheStats,
  CachedSession,
  PruningEvent,
  ApiKeyInfo,
} from '../types';

// --- Query Hooks ---

export function useAdminHealth(): UseApiQueryResult<HealthInfo> {
  return useApiQuery<HealthInfo>('/api/admin/health');
}

export function useAdminCacheStats(): UseApiQueryResult<CacheStats> {
  return useApiQuery<CacheStats>('/api/admin/cache/stats');
}

export function useAdminCachedSessions(): UseApiQueryResult<CachedSession> {
  return useApiQuery<CachedSession>('/api/admin/cache/sessions');
}

export function useAdminPruningHistory(): UseApiQueryResult<PruningEvent> {
  return useApiQuery<PruningEvent>('/api/admin/prune/history');
}

export function useAdminApiKeyInfo(): UseApiQueryResult<ApiKeyInfo> {
  return useApiQuery<ApiKeyInfo>('/api/admin/api-key');
}

// --- Mutation Hooks ---

export interface UsePruneMutationResult {
  prune: (maxAgeDays?: number) => Promise<void>;
  loading: boolean;
  error: string | null;
  lastResult: PruningEvent | null;
}

export function usePruneMutation(): UsePruneMutationResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<PruningEvent | null>(null);

  const prune = useCallback(async (maxAgeDays?: number) => {
    setLoading(true);
    setError(null);
    try {
      const body = maxAgeDays != null ? { max_age_days: maxAgeDays } : undefined;
      const response = await post<PruningEvent>('/api/admin/prune', body);
      if (response.error) {
        setError(response.error.message);
      } else if (response.data && response.data.length > 0) {
        setLastResult(response.data[0]);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to trigger pruning';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  return { prune, loading, error, lastResult };
}

export interface UseApiKeyMutationResult {
  setApiKey: (key: string) => Promise<boolean>;
  deleteApiKey: () => Promise<boolean>;
  loading: boolean;
  error: string | null;
}

export function useApiKeyMutation(): UseApiKeyMutationResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setApiKey = useCallback(async (key: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      const response = await put<ApiKeyInfo>('/api/admin/api-key', { key });
      if (response.error) {
        setError(response.error.message);
        return false;
      }
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to set API key';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteApiKey = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      await del('/api/admin/api-key');
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to delete API key';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return { setApiKey, deleteApiKey, loading, error };
}

export interface UseCacheInvalidationResult {
  invalidate: (table: string, sessionKey: number) => Promise<boolean>;
  loading: boolean;
  error: string | null;
}

export function useCacheInvalidation(): UseCacheInvalidationResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invalidate = useCallback(async (table: string, sessionKey: number): Promise<boolean> => {
    setLoading(true);
    setError(null);
    try {
      await post('/api/admin/cache/invalidate', { table, session_key: sessionKey });
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to invalidate cache';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return { invalidate, loading, error };
}

export interface UseExportResult {
  exportData: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function useExportData(): UseExportResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await get<unknown>('/api/admin/export');
      // Trigger download as JSON file
      const blob = new Blob([JSON.stringify(response, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `f1-dashboard-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to export data';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  return { exportData, loading, error };
}
