import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePolling } from './usePolling';
import { usePollingStore } from '../store/pollingStore';

describe('usePolling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    usePollingStore.setState({
      isPolling: false,
      lastPollTime: null,
      consecutiveErrors: 0,
      connectionStatus: 'disconnected',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts polling when enabled', async () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined);
    renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    // fetchFn is called immediately on start
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('does not start polling when disabled', () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined);
    renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: false })
    );

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('polls at the configured interval after success', async () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined);
    renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    // First poll fires immediately
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    // Advance by interval
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('applies exponential backoff on failure', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('Network error'));
    renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    // First poll fails immediately
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(usePollingStore.getState().consecutiveErrors).toBe(1);

    // Next poll should be after 10s backoff (BASE_BACKOFF * 2^0)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9999);
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('resets backoff on successful poll', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValue(undefined);

    renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    // First poll fails
    await act(async () => {
      await Promise.resolve();
    });
    expect(usePollingStore.getState().consecutiveErrors).toBe(1);

    // Wait for backoff and second poll succeeds
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(usePollingStore.getState().consecutiveErrors).toBe(0);
    expect(usePollingStore.getState().connectionStatus).toBe('connected');
  });

  it('stops polling on unmount', async () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined);
    const { unmount } = renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    // Should not poll after unmount
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('returns correct status properties', async () => {
    const fetchFn = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      usePolling({ fetchFn, interval: 5000, enabled: true })
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.isPolling).toBe(true);
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.lastPollTime).not.toBeNull();
  });
});
