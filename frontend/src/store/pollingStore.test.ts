import { describe, it, expect, beforeEach } from 'vitest';
import { usePollingStore } from './pollingStore';

describe('pollingStore', () => {
  beforeEach(() => {
    usePollingStore.setState({
      isPolling: false,
      lastPollTime: null,
      consecutiveErrors: 0,
      connectionStatus: 'disconnected',
    });
  });

  it('sets polling state', () => {
    usePollingStore.getState().setPolling(true);
    const state = usePollingStore.getState();
    expect(state.isPolling).toBe(true);
    expect(state.connectionStatus).toBe('polling');
  });

  it('sets disconnected status when polling stops', () => {
    usePollingStore.getState().setPolling(true);
    usePollingStore.getState().setPolling(false);
    expect(usePollingStore.getState().connectionStatus).toBe('disconnected');
  });

  it('records success', () => {
    usePollingStore.getState().setPolling(true);
    usePollingStore.getState().recordSuccess();

    const state = usePollingStore.getState();
    expect(state.consecutiveErrors).toBe(0);
    expect(state.connectionStatus).toBe('connected');
    expect(state.lastPollTime).not.toBeNull();
  });

  it('records errors and increments counter', () => {
    usePollingStore.getState().recordError();
    expect(usePollingStore.getState().consecutiveErrors).toBe(1);
    expect(usePollingStore.getState().connectionStatus).toBe('error');

    usePollingStore.getState().recordError();
    expect(usePollingStore.getState().consecutiveErrors).toBe(2);
  });

  it('resets errors', () => {
    usePollingStore.getState().recordError();
    usePollingStore.getState().recordError();
    usePollingStore.getState().resetErrors();

    const state = usePollingStore.getState();
    expect(state.consecutiveErrors).toBe(0);
    expect(state.connectionStatus).toBe('connected');
  });

  it('success resets consecutive error count', () => {
    usePollingStore.getState().recordError();
    usePollingStore.getState().recordError();
    usePollingStore.getState().recordSuccess();

    expect(usePollingStore.getState().consecutiveErrors).toBe(0);
  });
});
