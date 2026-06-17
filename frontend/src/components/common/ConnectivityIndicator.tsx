import type { ConnectionStatus } from '../../store/pollingStore';

export interface ConnectivityIndicatorProps {
  status: ConnectionStatus;
  lastPollTime: string | null;
}

const STATUS_CONFIG: Record<ConnectionStatus, { label: string; className: string; icon: string }> = {
  connected: { label: 'Connected', className: 'connectivity--connected', icon: '●' },
  polling: { label: 'Polling...', className: 'connectivity--polling', icon: '◌' },
  error: { label: 'Connection Error', className: 'connectivity--error', icon: '⚠' },
  disconnected: { label: 'Disconnected', className: 'connectivity--disconnected', icon: '○' },
};

/**
 * Visual indicator showing the current live data connection status.
 * Displays connected/polling/error/disconnected states with appropriate styling.
 */
export function ConnectivityIndicator({ status, lastPollTime }: ConnectivityIndicatorProps) {
  const config = STATUS_CONFIG[status];

  const formattedTime = lastPollTime
    ? new Date(lastPollTime).toLocaleTimeString()
    : null;

  return (
    <div
      className={`connectivity-indicator ${config.className}`}
      role="status"
      aria-live="polite"
      aria-label={`Connection status: ${config.label}`}
    >
      <span className="connectivity-indicator__icon" aria-hidden="true">
        {config.icon}
      </span>
      <span className="connectivity-indicator__label">
        {config.label}
      </span>
      {formattedTime && (
        <span className="connectivity-indicator__time" aria-label={`Last updated at ${formattedTime}`}>
          {formattedTime}
        </span>
      )}
    </div>
  );
}
