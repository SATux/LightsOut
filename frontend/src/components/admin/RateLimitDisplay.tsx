import { useMemo } from 'react';
import { useAdminHealth, useAdminApiKeyInfo } from '../../api/hooks/useAdmin';

/**
 * Displays rate limit usage, access tier, and API key status.
 * Rate limit values are derived from health/status data since the backend
 * enforces 3 req/s and 30 req/min for the free tier.
 */
export function RateLimitDisplay() {
  const { data: healthData, loading: healthLoading } = useAdminHealth();
  const { data: apiKeyData, loading: apiKeyLoading } = useAdminApiKeyInfo();

  const health = useMemo(() => (healthData && healthData.length > 0 ? healthData[0] : null), [healthData]);
  const apiKeyInfo = useMemo(() => (apiKeyData && apiKeyData.length > 0 ? apiKeyData[0] : null), [apiKeyData]);

  const isLoading = healthLoading || apiKeyLoading;
  const tier = apiKeyInfo?.tier ?? 'free';
  const isPaid = tier === 'paid';

  // Rate limits for free tier
  const maxPerSecond = 3;
  const maxPerMinute = 30;

  return (
    <section className="admin-section" aria-labelledby="ratelimit-heading">
      <h3 id="ratelimit-heading">Rate Limiting & Access Tier</h3>

      {isLoading && <p className="admin-loading" role="status">Loading...</p>}

      {!isLoading && (
        <div className="admin-card-grid">
          <div className="admin-card">
            <span className="admin-card-label">Access Tier</span>
            <span className={`admin-card-value ${isPaid ? 'admin-status--ok' : 'admin-status--inactive'}`}>
              {isPaid ? 'Paid' : 'Free / Community'}
            </span>
          </div>
          <div className="admin-card">
            <span className="admin-card-label">API Key Status</span>
            <span className={`admin-card-value ${health?.api_key_configured ? 'admin-status--ok' : 'admin-status--inactive'}`}>
              {health?.api_key_configured ? 'Configured' : 'Not Configured'}
            </span>
          </div>
          <div className="admin-card">
            <span className="admin-card-label">Rate Limit (per second)</span>
            <span className="admin-card-value">
              {isPaid ? 'Unlimited' : `${maxPerSecond} req/s`}
            </span>
          </div>
          <div className="admin-card">
            <span className="admin-card-label">Rate Limit (per minute)</span>
            <span className="admin-card-value">
              {isPaid ? 'Unlimited' : `${maxPerMinute} req/min`}
            </span>
          </div>
          <div className="admin-card">
            <span className="admin-card-label">Polling Status</span>
            <span className={`admin-card-value ${health?.polling_active ? 'admin-status--ok' : 'admin-status--inactive'}`}>
              {health?.polling_active ? 'Active' : 'Inactive'}
            </span>
          </div>
          <div className="admin-card">
            <span className="admin-card-label">Live Telemetry</span>
            <span className={`admin-card-value ${isPaid ? 'admin-status--ok' : 'admin-status--inactive'}`}>
              {isPaid ? 'Available' : 'Requires API Key'}
            </span>
          </div>
        </div>
      )}

      {!isPaid && !isLoading && (
        <p className="admin-help-text admin-rate-limit-note">
          The free tier is limited to {maxPerSecond} requests/second and {maxPerMinute} requests/minute.
          Add a paid API key to unlock unlimited requests and live telemetry.
        </p>
      )}
    </section>
  );
}
