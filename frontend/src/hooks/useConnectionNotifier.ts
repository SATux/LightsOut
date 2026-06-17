import { useEffect, useRef } from 'react';
import { usePollingStore } from '../store/pollingStore';
import { useNotificationStore } from '../store/notificationStore';

/**
 * Watches polling store state and issues toast notifications when:
 * - Backend becomes unreachable (first error after connected state)
 * - Connection is restored after errors
 *
 * This keeps notifications non-blocking while informing the user
 * about connectivity issues without requiring manual polling state checks.
 */
export function useConnectionNotifier(): void {
  const { connectionStatus, consecutiveErrors } = usePollingStore();
  const addNotification = useNotificationStore((s) => s.addNotification);
  const prevStatusRef = useRef(connectionStatus);

  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = connectionStatus;

    // Transitioned to error state — notify once
    if (connectionStatus === 'error' && prevStatus !== 'error' && consecutiveErrors === 1) {
      addNotification({
        type: 'warning',
        message: 'Backend unreachable. Will retry automatically with increasing delay.',
      });
    }

    // Recovered from error state — notify recovery
    if (connectionStatus === 'connected' && prevStatus === 'error') {
      addNotification({
        type: 'info',
        message: 'Connection restored. Data is up to date.',
      });
    }
  }, [connectionStatus, consecutiveErrors, addNotification]);
}
