import { useMemo } from 'react';
import {
  useAdminHealth,
  useAdminCacheStats,
  useAdminCachedSessions,
  useExportData,
} from '../../api/hooks/useAdmin';
import type { CachedSession } from '../../api/types';
import { PruningControls } from './PruningControls';
import { ApiKeyManagement } from './ApiKeyManagement';
import { RateLimitDisplay } from './RateLimitDisplay';
import './AdminDashboard.css';

/** Formats bytes into a human-readable string (e.g., "1.5 GB"). */
export function formatBytes(bytes: number | undefined | null): string {
  if (bytes == null || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

/** Formats a duration in seconds to a human-readable string. */
export function formatUptime(seconds: number | undefined | null): string {
  if (seconds == null) return 'N/A';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export function AdminDashboard() {
  const { data: healthData, loading: healthLoading, error: healthError, refetch: refetchHealth } = useAdminHealth();
  const { data: statsData, loading: statsLoading, error: statsError, refetch: refetchStats } = useAdminCacheStats();
  const { data: sessionsData, loading: sessionsLoading, error: sessionsError } = useAdminCachedSessions();
  const { exportData, loading: exportLoading, error: exportError } = useExportData();

  const health = useMemo(() => (healthData && healthData.length > 0 ? healthData[0] : null), [healthData]);
  const stats = useMemo(() => (statsData && statsData.length > 0 ? statsData[0] : null), [statsData]);
  const sessions: CachedSession[] = useMemo(() => sessionsData ?? [], [sessionsData]);

  const refreshAll = () => {
    refetchHealth();
    refetchStats();
  };

  return (
    <div className="admin-dashboard" aria-label="Admin Dashboard">
      <div className="admin-header">
        <h2>Admin Dashboard</h2>
        <div className="admin-header-actions">
          <button
            className="admin-btn admin-btn--secondary"
            onClick={refreshAll}
            aria-label="Refresh all data"
          >
            Refresh
          </button>
          <button
            className="admin-btn admin-btn--secondary"
            onClick={exportData}
            disabled={exportLoading}
            aria-label="Export database statistics as JSON"
          >
            {exportLoading ? 'Exporting...' : 'Export Stats'}
          </button>
        </div>
        {exportError && <p className="admin-error" role="alert">{exportError}</p>}
      </div>

      {/* Health Metrics */}
      <section className="admin-section" aria-labelledby="health-heading">
        <h3 id="health-heading">System Health</h3>
        {healthLoading && <p className="admin-loading" role="status">Loading health metrics...</p>}
        {healthError && <p className="admin-error" role="alert">Error: {healthError}</p>}
        {health && (
          <div className="admin-card-grid">
            <div className="admin-card">
              <span className="admin-card-label">Status</span>
              <span className={`admin-card-value admin-status--${health.status}`}>
                {health.status}
              </span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Uptime</span>
              <span className="admin-card-value">{formatUptime(health.uptime)}</span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Database</span>
              <span className={`admin-card-value ${health.db_available ? 'admin-status--ok' : 'admin-status--error'}`}>
                {health.db_available ? 'Available' : 'Unavailable'}
              </span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">DB Size</span>
              <span className="admin-card-value">{formatBytes(health.db_size_bytes)}</span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Polling</span>
              <span className={`admin-card-value ${health.polling_active ? 'admin-status--ok' : 'admin-status--inactive'}`}>
                {health.polling_active ? 'Active' : 'Inactive'}
              </span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">API Key</span>
              <span className={`admin-card-value ${health.api_key_configured ? 'admin-status--ok' : 'admin-status--inactive'}`}>
                {health.api_key_configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Cache Stats */}
      <section className="admin-section" aria-labelledby="cache-heading">
        <h3 id="cache-heading">Cache Statistics</h3>
        {statsLoading && <p className="admin-loading" role="status">Loading cache stats...</p>}
        {statsError && <p className="admin-error" role="alert">Error: {statsError}</p>}
        {stats && (
          <div className="admin-card-grid">
            <div className="admin-card">
              <span className="admin-card-label">Cached Sessions</span>
              <span className="admin-card-value">{stats.total_sessions}</span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Total Size</span>
              <span className="admin-card-value">{formatBytes(stats.total_size_bytes)}</span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Oldest Entry</span>
              <span className="admin-card-value">
                {stats.oldest_entry ? new Date(stats.oldest_entry).toLocaleDateString() : 'N/A'}
              </span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Newest Entry</span>
              <span className="admin-card-value">
                {stats.newest_entry ? new Date(stats.newest_entry).toLocaleDateString() : 'N/A'}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Cached Sessions List */}
      <section className="admin-section" aria-labelledby="sessions-heading">
        <h3 id="sessions-heading">Cached Sessions</h3>
        {sessionsLoading && <p className="admin-loading" role="status">Loading sessions...</p>}
        {sessionsError && <p className="admin-error" role="alert">Error: {sessionsError}</p>}
        {!sessionsLoading && !sessionsError && sessions.length === 0 && (
          <p className="admin-empty">No cached sessions found.</p>
        )}
        {sessions.length > 0 && (
          <div className="admin-table-wrapper">
            <table className="admin-table" aria-label="Cached sessions list">
              <thead>
                <tr>
                  <th scope="col">Session Key</th>
                  <th scope="col">Table</th>
                  <th scope="col">Last Fetched</th>
                  <th scope="col">Complete</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session, idx) => (
                  <tr key={`${session.table}-${session.session_key}-${idx}`}>
                    <td>{session.session_key}</td>
                    <td>{session.table}</td>
                    <td>{new Date(session.last_fetched).toLocaleString()}</td>
                    <td>
                      <span className={`admin-badge ${session.is_complete ? 'admin-badge--success' : 'admin-badge--warning'}`}>
                        {session.is_complete ? 'Complete' : 'Partial'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pruning Controls */}
      <PruningControls />

      {/* API Key Management */}
      <ApiKeyManagement />

      {/* Rate Limit Display */}
      <RateLimitDisplay />
    </div>
  );
}
