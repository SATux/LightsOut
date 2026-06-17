import { describe, it, expect, beforeEach } from 'vitest';
import { useNotificationStore } from './notificationStore';

describe('notificationStore', () => {
  beforeEach(() => {
    useNotificationStore.setState({
      notifications: [],
      unreadCount: 0,
    });
  });

  it('adds a notification', () => {
    useNotificationStore.getState().addNotification({
      type: 'info',
      message: 'Session started',
    });

    const state = useNotificationStore.getState();
    expect(state.notifications).toHaveLength(1);
    expect(state.notifications[0].message).toBe('Session started');
    expect(state.notifications[0].type).toBe('info');
    expect(state.notifications[0].id).toBeDefined();
    expect(state.notifications[0].timestamp).toBeDefined();
    expect(state.unreadCount).toBe(1);
  });

  it('dismisses a notification', () => {
    useNotificationStore.getState().addNotification({
      type: 'warning',
      message: 'Yellow flag',
    });
    const id = useNotificationStore.getState().notifications[0].id;

    useNotificationStore.getState().dismissNotification(id);
    expect(useNotificationStore.getState().notifications).toHaveLength(0);
    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });

  it('does not decrement unreadCount below 0', () => {
    useNotificationStore.getState().dismissNotification('nonexistent-id');
    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });

  it('clears all notifications', () => {
    useNotificationStore.getState().addNotification({ type: 'info', message: 'One' });
    useNotificationStore.getState().addNotification({ type: 'error', message: 'Two' });
    useNotificationStore.getState().clearAll();

    expect(useNotificationStore.getState().notifications).toHaveLength(0);
    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });

  it('adds notifications in reverse chronological order', () => {
    useNotificationStore.getState().addNotification({ type: 'info', message: 'First' });
    useNotificationStore.getState().addNotification({ type: 'info', message: 'Second' });

    const notifications = useNotificationStore.getState().notifications;
    expect(notifications[0].message).toBe('Second');
    expect(notifications[1].message).toBe('First');
  });
});
