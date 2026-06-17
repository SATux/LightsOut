import { useState } from 'react';
import { usePitStops } from '../../api/hooks/usePitStops';
import { useStints } from '../../api/hooks/useStints';
import { useDrivers } from '../../api/hooks/useDrivers';
import { useSessionStore } from '../../store/sessionStore';
import { PitStopTable } from './PitStopTable';
import { StrategyTimeline } from './StrategyTimeline';

type StrategyView = 'timeline' | 'pitstops';

/**
 * StrategyPanel is the main container for pit stop and tyre strategy data.
 * It shows a strategy timeline (horizontal bar chart of compounds) and a
 * sortable pit stop table with summary stats.
 */
export function StrategyPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const sessionKey = currentSession?.session_key ?? 0;

  const { data: pitStops, loading: pitLoading, error: pitError } = usePitStops({ session_key: sessionKey });
  const { data: stints, loading: stintsLoading, error: stintsError } = useStints({ session_key: sessionKey });
  const { data: drivers, loading: driversLoading } = useDrivers({ session_key: sessionKey });

  const [view, setView] = useState<StrategyView>('timeline');

  const loading = pitLoading || stintsLoading || driversLoading;
  const error = pitError || stintsError;

  if (!currentSession) {
    return (
      <div className="strategy-panel" aria-label="Strategy Panel" role="region">
        <p>Select a session to view strategy data.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="strategy-panel strategy-panel--loading" aria-label="Strategy Panel" role="region">
        <div className="loading-skeleton" aria-label="Loading strategy data">Loading strategy data...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="strategy-panel strategy-panel--error" aria-label="Strategy Panel" role="region">
        <p className="error-message" role="alert">Error loading strategy data: {error}</p>
      </div>
    );
  }

  return (
    <div className="strategy-panel" aria-label="Strategy Panel" role="region">
      <div className="strategy-panel__header">
        <h2 className="strategy-panel__title">Pit Stop &amp; Strategy</h2>
        <div className="strategy-panel__view-toggle" role="group" aria-label="Strategy view toggle">
          <button
            onClick={() => setView('timeline')}
            aria-pressed={view === 'timeline'}
            className={`view-toggle-btn ${view === 'timeline' ? 'view-toggle-btn--active' : ''}`}
          >
            Strategy Timeline
          </button>
          <button
            onClick={() => setView('pitstops')}
            aria-pressed={view === 'pitstops'}
            className={`view-toggle-btn ${view === 'pitstops' ? 'view-toggle-btn--active' : ''}`}
          >
            Pit Stops
          </button>
        </div>
      </div>

      <div className="strategy-panel__content">
        {view === 'timeline' && (
          <StrategyTimeline
            stints={stints ?? []}
            drivers={drivers ?? []}
          />
        )}
        {view === 'pitstops' && (
          <PitStopTable
            pitStops={pitStops ?? []}
            drivers={drivers ?? []}
          />
        )}
      </div>
    </div>
  );
}
