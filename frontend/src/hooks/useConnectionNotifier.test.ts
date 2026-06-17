import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useConnectionNotifier } from './useConnectionNotifier';
import { usePollingStore } from '../store/pollingStore';
import { useNotificationStore } from '../store/notificationStore';

describe('useConnectionNotifier', () => {
  beforeEach(() => {
    act(() => {
      usePollingStore.setState({
        isPolling: false,
        lastPollTime: null,
        consecutiveErrors: 0,
        connectionStatus: 'disconnected',
      });
      useNotificationStore.getState().clearAll();
    });
  });

  it('adds a warning notification when first error occurs', () => {
    renderHook(() => useConnectionNotifier());

    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 1,
      });
    });

    const notifications = useNotificationStore.getState().notifications;
    expect(notifications.length).toBe(1);
    expect(notifications[0].type).toBe('warning');
    expect(notifications[0].message).toContain('Backend unreachable');
  });

  it('adds an info notification when connection is restored', () => {
    // Start in error state
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 3,
      });
    });

    renderHook(() => useConnectionNotifier());

    // Transition to connected
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'connected',
        consecutiveErrors: 0,
      });
    });

    const notifications = useNotificationStore.getState().notifications;
    const infoNotification = notifications.find((n) => n.type === 'info');
    expect(infoNotification).toBeDefined();
    expect(infoNotification!.message).toContain('Connection restored');
  });

  it('does not add duplicate notifications for multiple consecutive errors', () => {
    renderHook(() => useConnectionNotifier());

    // First error: should add notification
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 1,
      });
    });

    // Second error: should NOT add another notification (still in error state)
    act(() => {
      usePollingStore.setState({
        connectionStatus: 'error',
        consecutiveErrors: 2,
      });
    });

    const notifications = useNotificationStore.getState().notifications;
    const warnings = notifications.filter((n) => n.type === 'warning');
    expect(warnings.length).toBe(1);
  });
});
