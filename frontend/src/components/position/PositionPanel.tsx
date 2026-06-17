import { useState } from 'react';
import { usePositions, useIntervals, useDrivers } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { StandingsTable } from './StandingsTable';
import { PositionChart } from './PositionChart';

export type PositionViewMode = 'table' | 'chart';

export function PositionPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const sessionKey = currentSession?.session_key ?? 0;

  const [viewMode, setViewMode] = useState<PositionViewMode>('table');

  // Fetch data
  const { data: positions, loading: posLoading, error: posError } = usePositions({ session_key: sessionKey });
  const { data: intervals, loading: intLoading, error: intError } = useIntervals({ session_key: sessionKey });
  const { data: drivers } = useDrivers({ session_key: sessionKey });

  const positionsArray = positions ?? [];
  const intervalsArray = intervals ?? [];
  const driversArray = drivers ?? [];

  const loading = posLoading || intLoading;
  const error = posError || intError;

  return (
    <div className="position-panel" aria-label="Position and Interval Panel">
      {/* Controls */}
      <div className="position-controls" role="toolbar" aria-label="Position view controls">
        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            onClick={() => setViewMode('table')}
            className={viewMode === 'table' ? 'active' : ''}
            aria-pressed={viewMode === 'table'}
          >
            Standings
          </button>
          <button
            onClick={() => setViewMode('chart')}
            className={viewMode === 'chart' ? 'active' : ''}
            aria-pressed={viewMode === 'chart'}
          >
            Position Chart
          </button>
        </div>
      </div>

      {/* Loading/Error states */}
      {loading && <div className="position-loading" role="status">Loading position data...</div>}
      {error && <div className="position-error" role="alert">Error: {error}</div>}

      {/* Content */}
      {!loading && !error && viewMode === 'table' && (
        <StandingsTable
          positions={positionsArray}
          intervals={intervalsArray}
          drivers={driversArray}
        />
      )}

      {!loading && !error && viewMode === 'chart' && (
        <PositionChart
          positions={positionsArray}
          drivers={driversArray}
        />
      )}
    </div>
  );
}
