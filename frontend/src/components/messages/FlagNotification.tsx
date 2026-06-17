import { useEffect, useRef, useState, useCallback } from 'react';
import type { RaceControlMessage } from '../../api/types';
import { getFlagColor } from './RaceControlFeed';

export interface FlagAlert {
  id: string;
  flag: string;
  message: string;
  timestamp: string;
}

/** Flags that can trigger notifications */
export const NOTIFICATION_FLAG_TYPES = [
  'Red',
  'Yellow',
  'Double Yellow',
  'Safety Car',
  'Virtual Safety Car',
  'Blue',
  'Black',
  'Chequered',
] as const;

export type NotificationFlagType = (typeof NOTIFICATION_FLAG_TYPES)[number];

/**
 * Check if a race control message represents a flag change that should trigger a notification
 */
export function shouldNotify(
  message: RaceControlMessage,
  enabledFlags: string[]
): boolean {
  if (!message.flag) return false;
  // Normalize flag for comparison
  const flag = message.flag.replace(/_/g, ' ');
  return enabledFlags.some(
    (enabled) => flag.toLowerCase().includes(enabled.toLowerCase())
  );
}

export interface FlagNotificationProps {
  messages: RaceControlMessage[];
  enabledFlags: string[];
  /** Auto-dismiss duration in ms (default 10000, 0 = manual dismiss only) */
  autoDismissMs?: number;
}

/**
 * Toast notification component for flag status changes.
 * Displays prominent alerts when flag changes occur during live sessions.
 */
export function FlagNotification({
  messages,
  enabledFlags,
  autoDismissMs = 10000,
}: FlagNotificationProps) {
  const [alerts, setAlerts] = useState<FlagAlert[]>([]);
  const processedRef = useRef<Set<string>>(new Set());

  // Process new flag messages
  useEffect(() => {
    const newAlerts: FlagAlert[] = [];
    for (const msg of messages) {
      const key = `${msg.date}-${msg.flag}-${msg.message}`;
      if (processedRef.current.has(key)) continue;
      if (!shouldNotify(msg, enabledFlags)) continue;

      processedRef.current.add(key);
      newAlerts.push({
        id: key,
        flag: msg.flag!,
        message: msg.message ?? `${msg.flag} Flag`,
        timestamp: msg.date,
      });
    }
    if (newAlerts.length > 0) {
      setAlerts((prev) => [...newAlerts, ...prev]);
    }
  }, [messages, enabledFlags]);

  // Auto-dismiss logic
  useEffect(() => {
    if (autoDismissMs <= 0 || alerts.length === 0) return;
    const timer = setTimeout(() => {
      setAlerts((prev) => prev.slice(0, -1)); // Remove oldest (last in array)
    }, autoDismissMs);
    return () => clearTimeout(timer);
  }, [alerts, autoDismissMs]);

  const dismiss = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    setAlerts([]);
  }, []);

  if (alerts.length === 0) return null;

  return (
    <div
      className="flag-notification-container"
      role="alert"
      aria-live="assertive"
      aria-label="Flag notifications"
    >
      {alerts.length > 1 && (
        <button
          className="dismiss-all-btn"
          onClick={dismissAll}
          aria-label="Dismiss all notifications"
        >
          Dismiss All ({alerts.length})
        </button>
      )}
      {alerts.map((alert) => {
        const flagColor = getFlagColor(alert.flag) ?? '#FFD700';
        const time = new Date(alert.timestamp).toLocaleTimeString();
        return (
          <div
            key={alert.id}
            className="flag-notification-toast"
            style={{ borderLeftColor: flagColor, backgroundColor: `${flagColor}22` }}
            role="status"
            aria-label={`Flag alert: ${alert.flag}`}
          >
            <div className="toast-header">
              <span className="toast-flag" style={{ color: flagColor }}>
                ⚠️ {alert.flag.replace(/_/g, ' ')}
              </span>
              <span className="toast-time">{time}</span>
              <button
                className="toast-dismiss"
                onClick={() => dismiss(alert.id)}
                aria-label={`Dismiss ${alert.flag} notification`}
              >
                ✕
              </button>
            </div>
            <p className="toast-message">{alert.message}</p>
          </div>
        );
      })}
    </div>
  );
}
