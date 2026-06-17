import { create } from 'zustand';

export type ConnectionStatus = 'connected' | 'polling' | 'error' | 'disconnected';

export interface PollingState {
  isPolling: boolean;
  lastPollTime: string | null;
  consecutiveErrors: number;
  connectionStatus: ConnectionStatus;
}

export interface PollingActions {
  setPolling: (isPolling: boolean) => void;
  recordSuccess: () => void;
  recordError: () => void;
  resetErrors: () => void;
}

export type PollingStore = PollingState & PollingActions;

export const usePollingStore = create<PollingStore>((set) => ({
  isPolling: false,
  lastPollTime: null,
  consecutiveErrors: 0,
  connectionStatus: 'disconnected',

  setPolling: (isPolling) =>
    set({
      isPolling,
      connectionStatus: isPolling ? 'polling' : 'disconnected',
    }),

  recordSuccess: () =>
    set({
      lastPollTime: new Date().toISOString(),
      consecutiveErrors: 0,
      connectionStatus: 'connected',
    }),

  recordError: () =>
    set((state) => {
      const errors = state.consecutiveErrors + 1;
      return {
        consecutiveErrors: errors,
        connectionStatus: 'error',
      };
    }),

  resetErrors: () =>
    set({
      consecutiveErrors: 0,
      connectionStatus: 'connected',
    }),
}));
