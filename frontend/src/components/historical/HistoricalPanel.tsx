/**
 * HistoricalPanel component.
 * Main panel for historical data access and comparison.
 * Combines session search, session selection for comparison, and lap time comparison chart.
 *
 * Implements Requirements 18.1, 18.2, 18.3, 18.4, 18.5
 */

import { useState, useCallback } from 'react';
import { SessionSearch } from './SessionSearch';
import { LapTimeComparison, type ComparisonSession } from './LapTimeComparison';
import { DataFreshnessIndicator, determineFreshnessLevel } from './DataFreshnessIndicator';
import { useMeetings } from '../../api/hooks/useMeetings';
import { useSessionStore } from '../../store/sessionStore';
import type { SessionInfo } from '../../api/types';
import './historical.css';

const COMPARISON_COLORS = [
  '#e10600',
  '#00d2be',
  '#0600ef',
  '#ff8700',
  '#006f62',
  '#2b4562',
  '#b6babd',
  '#900000',
];

export function HistoricalPanel() {
  const { data: meetings } = useMeetings();
  const { currentSession, isLive } = useSessionStore();

  const [comparisonSessions, setComparisonSessions] = useState<ComparisonSession[]>([]);
  const [driverFilter, setDriverFilter] = useState<number | undefined>(undefined);
  const [driverInput, setDriverInput] = useState('');

  const addSessionToComparison = useCallback(
    (session: SessionInfo) => {
      // Don't add duplicates
      if (comparisonSessions.some((cs) => cs.sessionKey === session.session_key)) return;
      // Max 4 sessions for comparison
      if (comparisonSessions.length >= 4) return;

      const meeting = meetings?.find((m) => m.meeting_key === session.meeting_key);
      const label = meeting
        ? `${meeting.circuit_short_name ?? meeting.meeting_name} ${session.session_name} (${meeting.year})`
        : `Session ${session.session_key}`;

      const newSession: ComparisonSession = {
        sessionKey: session.session_key,
        label,
        color: COMPARISON_COLORS[comparisonSessions.length % COMPARISON_COLORS.length],
        isLive: session.status === 'live',
        lastUpdated: session.date_start ?? undefined,
      };

      setComparisonSessions((prev) => [...prev, newSession]);
    },
    [comparisonSessions, meetings]
  );

  const removeSessionFromComparison = useCallback((sessionKey: number) => {
    setComparisonSessions((prev) => prev.filter((cs) => cs.sessionKey !== sessionKey));
  }, []);

  const clearComparison = useCallback(() => {
    setComparisonSessions([]);
  }, []);

  const handleDriverFilterChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setDriverInput(value);
    const num = parseInt(value, 10);
    setDriverFilter(isNaN(num) || num <= 0 ? undefined : num);
  }, []);

  return (
    <div className="historical-panel" aria-label="Historical data access and comparison">
      <div className="historical-panel__header">
        <h3 className="historical-panel__title">Historical Comparison</h3>
        {currentSession && (
          <DataFreshnessIndicator
            level={determineFreshnessLevel(isLive, currentSession.date_start ?? undefined)}
            lastUpdated={currentSession.date_start ?? undefined}
          />
        )}
      </div>

      {/* Session Search */}
      <SessionSearch onSessionSelect={addSessionToComparison} />

      {/* Comparison configuration */}
      <div className="historical-panel__config">
        <div className="historical-panel__driver-filter">
          <label htmlFor="comparison-driver" className="historical-panel__label">
            Driver # (optional)
          </label>
          <input
            id="comparison-driver"
            type="text"
            className="historical-panel__input"
            placeholder="e.g. 1"
            value={driverInput}
            onChange={handleDriverFilterChange}
            aria-label="Filter comparison by driver number"
          />
        </div>

        {/* Selected sessions for comparison */}
        {comparisonSessions.length > 0 && (
          <div className="historical-panel__selected">
            <div className="historical-panel__selected-header">
              <span className="historical-panel__selected-title">
                Comparing {comparisonSessions.length} session{comparisonSessions.length !== 1 ? 's' : ''}
              </span>
              <button
                className="historical-panel__clear-btn"
                onClick={clearComparison}
                aria-label="Clear all comparison sessions"
              >
                Clear All
              </button>
            </div>
            <ul className="historical-panel__session-list" role="list">
              {comparisonSessions.map((cs) => (
                <li key={cs.sessionKey} className="historical-panel__session-tag">
                  <span
                    className="historical-panel__color-dot"
                    style={{ backgroundColor: cs.color }}
                    aria-hidden="true"
                  />
                  <span className="historical-panel__tag-label">{cs.label}</span>
                  <button
                    className="historical-panel__remove-btn"
                    onClick={() => removeSessionFromComparison(cs.sessionKey)}
                    aria-label={`Remove ${cs.label} from comparison`}
                  >
                    &times;
                  </button>
                </li>
              ))}
            </ul>
            {comparisonSessions.length >= 4 && (
              <p className="historical-panel__max-notice">
                Maximum 4 sessions can be compared at once.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Lap Time Comparison Chart */}
      <LapTimeComparison
        comparisonSessions={comparisonSessions}
        driverNumber={driverFilter}
      />
    </div>
  );
}
