import { useState, useEffect } from 'react';
import { usePollingStore } from '../../store/pollingStore';
import './ConnectivityBanner.css';

/**
 * Displays a non-blocking warning banner when:
 * - The browser detects offline state (navigator.onLine === false)
 * - The polling service is in an error state (backend unreachable)
 *
 * The banner renders at the top of the page below the header,
 * without blocking interaction with the rest of the dashboard.
 */
export function ConnectivityBanner() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const { connectionStatus, consecutiveErrors } = usePollingStore();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Show banner if offline or if backend is unreachable after multiple errors
  const showOfflineBanner = !isOnline;
  const showBackendBanner = connectionStatus === 'error' && consecutiveErrors >= 2;

  if (!showOfflineBanner && !showBackendBanner) return null;

  return (
    <div
      className={`connectivity-banner ${showOfflineBanner ? 'connectivity-banner--offline' : 'connectivity-banner--backend'}`}
      role="alert"
      aria-live="polite"
    >
      <span className="connectivity-banner__icon" aria-hidden="true">
        {showOfflineBanner ? '!' : '~'}
      </span>
      <span className="connectivity-banner__text">
        {showOfflineBanner
          ? 'Network connectivity lost. Displaying last known data.'
          : 'Backend unreachable. Retrying automatically...'}
      </span>
    </div>
  );
}
