import { useEffect, useCallback } from 'react';
import { useNotificationStore } from '../../store/notificationStore';
import type { Notification } from '../../store/notificationStore';
import './ToastNotification.css';

const AUTO_DISMISS_MS = 5000;

interface ToastItemProps {
  notification: Notification;
  onDismiss: (id: string) => void;
}

function ToastItem({ notification, onDismiss }: ToastItemProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(notification.id);
    }, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [notification.id, onDismiss]);

  const iconMap: Record<Notification['type'], string> = {
    info: 'i',
    warning: '!',
    error: 'x',
    flag: 'F',
  };

  return (
    <div
      className={`toast-item toast-item--${notification.type}`}
      role="alert"
      aria-live="polite"
    >
      <span className="toast-icon" aria-hidden="true">
        {iconMap[notification.type]}
      </span>
      <span className="toast-message">{notification.message}</span>
      <button
        className="toast-dismiss"
        onClick={() => onDismiss(notification.id)}
        aria-label="Dismiss notification"
      >
        &times;
      </button>
    </div>
  );
}

export function ToastNotification() {
  const { notifications, dismissNotification } = useNotificationStore();

  const handleDismiss = useCallback(
    (id: string) => {
      dismissNotification(id);
    },
    [dismissNotification]
  );

  // Only show the 5 most recent notifications
  const visibleNotifications = notifications.slice(0, 5);

  if (visibleNotifications.length === 0) return null;

  return (
    <div className="toast-container" aria-label="Notifications">
      {visibleNotifications.map((n) => (
        <ToastItem key={n.id} notification={n} onDismiss={handleDismiss} />
      ))}
    </div>
  );
}
