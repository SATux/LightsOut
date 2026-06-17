import { useCallback, useEffect, useRef } from 'react';
import { usePolling } from './usePolling';
import { useSessionStore } from '../store/sessionStore';
import { usePreferencesStore } from '../store/preferencesStore';
import { useLiveDataStore } from '../store/liveDataStore';
import { useNotificationStore } from '../store/notificationStore';
import apiClient from '../api/client';
import type { LiveUpdateResponse } from '../api/types';
import type { ConnectionStatus } from '../store/pollingStore';

export interface UseLiveDashboardReturn {
  /** Whether the polling loop is active */
  isPolling: boolean;
  /** Current connection status */
  connectionStatus: ConnectionStatus;
  /** ISO timestamp of last successful poll */
  lastPollTime: string | null;
  /** Start polling manually */
  start: () => void;
  /** Stop polling manually */
  stop: () => void;
}

/**
 * Main hook that orchestrates live dashboard polling.
 * Connects the usePolling hook to the /api/live/updates endpoint,
 * distributes updates to the live data store, and handles session
 * end transitions.
 */
export function useLiveDashboard(): UseLiveDashboardReturn {
  const isLive = useSessionStore((s) => s.isLive);
  const currentSession = useSessionStore((s) => s.currentSession);
  const setIsLive = useSessionStore((s) => s.setIsLive);
  const pollingInterval = usePreferencesStore((s) => s.preferences.polling_interval_seconds);
  const addNotification = useNotificationStore((s) => s.addNotification);

  const applyUpdate = useLiveDataStore((s) => s.applyUpdate);
  const lastPollTimestamp = useLiveDataStore((s) => s.lastPollTimestamp);
  const setLastPollTimestamp = useLiveDataStore((s) => s.setLastPollTimestamp);
  const resetLiveData = useLiveDataStore((s) => s.reset);

  // Track previous session to reset data on session change
  const prevSessionKeyRef = useRef<number | null>(null);

  useEffect(() => {
    const sessionKey = currentSession?.session_key ?? null;
    if (prevSessionKeyRef.current !== null && prevSessionKeyRef.current !== sessionKey) {
      resetLiveData();
    }
    prevSessionKeyRef.current = sessionKey;
  }, [currentSession?.session_key, resetLiveData]);

  /**
   * The fetch function called by usePolling on each cycle.
   * Fetches delta updates from the backend and distributes to stores.
   */
  const fetchLiveUpdates = useCallback(async () => {
    const since = lastPollTimestamp ?? new Date(Date.now() - 30000).toISOString();

    const response = await apiClient.get<{ data: Array<Record<string, unknown>> }>('/api/live/updates', {
      params: { since },
    });

    // The backend wraps the LiveUpdateResponse in data[0] of the API envelope
    const envelope = response.data as unknown as { data: Record<string, unknown>[]; metadata: Record<string, unknown> };
    const payload = envelope.data?.[0] as unknown as LiveUpdateResponse | undefined;

    if (!payload) return;

    // Apply the update to the live data store
    applyUpdate(payload);

    // Update the poll timestamp to now for the next delta query
    setLastPollTimestamp(new Date().toISOString());

    // Handle session end transition
    if (payload.session_status === 'completed') {
      setIsLive(false);
      addNotification({
        type: 'info',
        message: 'Session has ended. Displaying final results.',
      });
    }
  }, [lastPollTimestamp, applyUpdate, setLastPollTimestamp, setIsLive, addNotification]);

  const { isPolling, connectionStatus, lastPollTime, start, stop } = usePolling({
    fetchFn: fetchLiveUpdates,
    interval: pollingInterval * 1000, // Convert seconds to milliseconds
    enabled: isLive,
  });

  return {
    isPolling,
    connectionStatus,
    lastPollTime,
    start,
    stop,
  };
}
