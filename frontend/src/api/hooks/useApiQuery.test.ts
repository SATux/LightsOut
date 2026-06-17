import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useApiQuery } from './useApiQuery';
import * as client from '../client';
import type { APIResponse } from '../types';

vi.mock('../client', () => ({
  get: vi.fn(),
  default: {},
}));

describe('useApiQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should fetch data and return it', async () => {
    const mockResponse: APIResponse<{ id: number }> = {
      data: [{ id: 1 }, { id: 2 }],
      metadata: {
        is_live: false,
        last_updated: '2024-01-01T00:00:00Z',
        is_stale: false,
        page: 1,
        page_size: 100,
      },
      error: null,
    };

    vi.mocked(client.get).mockResolvedValue(mockResponse);

    const { result } = renderHook(() => useApiQuery<{ id: number }>('/api/test'));

    // Initially loading
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toEqual([{ id: 1 }, { id: 2 }]);
    expect(result.current.error).toBeNull();
  });

  it('should set error when API returns error envelope', async () => {
    const mockResponse: APIResponse<unknown> = {
      data: [],
      metadata: {
        is_live: false,
        last_updated: '2024-01-01T00:00:00Z',
        is_stale: false,
        page: 1,
        page_size: 100,
      },
      error: { code: 'NOT_FOUND', message: 'Session not found' },
    };

    vi.mocked(client.get).mockResolvedValue(mockResponse);

    const { result } = renderHook(() => useApiQuery<unknown>('/api/test'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.error).toBe('Session not found');
  });

  it('should set error when request throws', async () => {
    vi.mocked(client.get).mockRejectedValue(new Error('Network Error'));

    const { result } = renderHook(() => useApiQuery<unknown>('/api/test'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.error).toBe('Network Error');
  });

  it('should not fetch when enabled is false', async () => {
    const { result } = renderHook(() =>
      useApiQuery<unknown>('/api/test', undefined, { enabled: false })
    );

    // Should not be loading when disabled
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(client.get).not.toHaveBeenCalled();
  });

  it('should pass params to the get function', async () => {
    const mockResponse: APIResponse<unknown> = {
      data: [],
      metadata: {
        is_live: false,
        last_updated: '2024-01-01T00:00:00Z',
        is_stale: false,
        page: 1,
        page_size: 100,
      },
      error: null,
    };

    vi.mocked(client.get).mockResolvedValue(mockResponse);

    renderHook(() =>
      useApiQuery<unknown>('/api/sessions', { year: 2024, session_type: 'Race' })
    );

    await waitFor(() => {
      expect(client.get).toHaveBeenCalledWith(
        '/api/sessions',
        { year: 2024, session_type: 'Race' },
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      );
    });
  });

  it('should refetch data when refetch is called', async () => {
    const mockResponse: APIResponse<{ id: number }> = {
      data: [{ id: 1 }],
      metadata: {
        is_live: false,
        last_updated: '2024-01-01T00:00:00Z',
        is_stale: false,
        page: 1,
        page_size: 100,
      },
      error: null,
    };

    vi.mocked(client.get).mockResolvedValue(mockResponse);

    const { result } = renderHook(() => useApiQuery<{ id: number }>('/api/test'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(client.get).toHaveBeenCalledTimes(1);

    // Trigger refetch
    result.current.refetch();

    await waitFor(() => {
      expect(client.get).toHaveBeenCalledTimes(2);
    });
  });
});
