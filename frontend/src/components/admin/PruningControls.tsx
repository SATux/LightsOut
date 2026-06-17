import { useState, useMemo } from 'react';
import { usePruneMutation, useAdminPruningHistory } from '../../api/hooks/useAdmin';
import { formatBytes } from './AdminDashboard';
import type { PruningEvent } from '../../api/types';

export function PruningControls() {
  const [maxAgeDays, setMaxAgeDays] = useState<string>('30');
  const { prune, loading: pruneLoading, error: pruneError, lastResult } = usePruneMutation();
  const { data: historyData, loading: historyLoading, error: historyError, refetch: refetchHistory } = useAdminPruningHistory();

  const history: PruningEvent[] = useMemo(() => historyData ?? [], [historyData]);

  const handlePrune = async () => {
    const days = parseInt(maxAgeDays, 10);
    await prune(isNaN(days) ? undefined : days);
    refetchHistory();
  };

  return (
    <section className="admin-section" aria-labelledby="pruning-heading">
      <h3 id="pruning-heading">Data Pruning</h3>

      {/* Manual Pruning Trigger */}
      <div className="admin-pruning-form">
        <div className="admin-form-group">
          <label htmlFor="max-age-days" className="admin-form-label">
            Max age (days)
          </label>
          <input
            id="max-age-days"
            type="number"
            min="1"
            max="365"
            value={maxAgeDays}
            onChange={(e) => setMaxAgeDays(e.target.value)}
            className="admin-input"
            aria-describedby="max-age-help"
          />
          <span id="max-age-help" className="admin-help-text">
            Remove sessions older than this number of days (favorites preserved).
          </span>
        </div>
        <button
          className="admin-btn admin-btn--danger"
          onClick={handlePrune}
          disabled={pruneLoading}
          aria-label="Trigger manual data pruning"
        >
          {pruneLoading ? 'Pruning...' : 'Prune Data'}
        </button>
      </div>

      {pruneError && <p className="admin-error" role="alert">{pruneError}</p>}

      {lastResult && (
        <div className="admin-pruning-result" role="status" aria-live="polite">
          <p>
            Pruning completed: removed {lastResult.sessions_removed?.length ?? 0} session(s),
            freed {formatBytes(lastResult.data_removed_bytes)}.
            New DB size: {formatBytes(lastResult.new_db_size_bytes)}.
          </p>
        </div>
      )}

      {/* Pruning History */}
      <div className="admin-pruning-history">
        <h4>Pruning History</h4>
        {historyLoading && <p className="admin-loading" role="status">Loading history...</p>}
        {historyError && <p className="admin-error" role="alert">Error: {historyError}</p>}
        {!historyLoading && !historyError && history.length === 0 && (
          <p className="admin-empty">No pruning events recorded.</p>
        )}
        {history.length > 0 && (
          <div className="admin-table-wrapper">
            <table className="admin-table" aria-label="Pruning history">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Trigger</th>
                  <th scope="col">Sessions Removed</th>
                  <th scope="col">Data Freed</th>
                  <th scope="col">New DB Size</th>
                </tr>
              </thead>
              <tbody>
                {history.map((event, idx) => (
                  <tr key={`${event.triggered_at}-${idx}`}>
                    <td>{new Date(event.triggered_at).toLocaleString()}</td>
                    <td>
                      <span className={`admin-badge ${event.trigger_type === 'automatic' ? 'admin-badge--warning' : 'admin-badge--info'}`}>
                        {event.trigger_type}
                      </span>
                    </td>
                    <td>{event.sessions_removed?.length ?? 0}</td>
                    <td>{formatBytes(event.data_removed_bytes)}</td>
                    <td>{formatBytes(event.new_db_size_bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
