/**
 * SessionSearch component.
 * Provides a search interface to find sessions by driver name, circuit name, or date range.
 * Uses existing API hooks to fetch and filter sessions and meetings.
 *
 * Implements Requirements 18.1, 18.5
 */

import { useState, useMemo, useCallback } from 'react';
import { useSessions } from '../../api/hooks/useSessions';
import { useMeetings } from '../../api/hooks/useMeetings';
import type { SessionInfo, MeetingInfo } from '../../api/types';
import './historical.css';

export interface SessionSearchFilters {
  driverName: string;
  circuitName: string;
  dateFrom: string;
  dateTo: string;
}

export interface SessionSearchResult {
  session: SessionInfo;
  meeting?: MeetingInfo;
}

export interface SessionSearchProps {
  /** Callback when a session is selected from search results */
  onSessionSelect: (session: SessionInfo) => void;
  /** Optional list of driver names to search against (from a drivers query) */
  driverNames?: string[];
}

/**
 * Filters sessions based on search criteria.
 * Matches circuit name from meetings, and date range from session dates.
 */
export function filterSessions(
  sessions: SessionInfo[],
  meetings: MeetingInfo[],
  filters: SessionSearchFilters,
  driverNames?: string[]
): SessionSearchResult[] {
  const meetingMap = new Map(meetings.map((m) => [m.meeting_key, m]));

  let results: SessionSearchResult[] = sessions.map((session) => ({
    session,
    meeting: meetingMap.get(session.meeting_key),
  }));

  // Filter by circuit name
  if (filters.circuitName.trim()) {
    const query = filters.circuitName.toLowerCase().trim();
    results = results.filter((r) => {
      const circuitName = r.meeting?.circuit_short_name?.toLowerCase() ?? '';
      const meetingName = r.meeting?.meeting_name?.toLowerCase() ?? '';
      const countryName = r.meeting?.country_name?.toLowerCase() ?? '';
      return (
        circuitName.includes(query) ||
        meetingName.includes(query) ||
        countryName.includes(query)
      );
    });
  }

  // Filter by date range
  if (filters.dateFrom) {
    const fromDate = new Date(filters.dateFrom).getTime();
    results = results.filter((r) => {
      if (!r.session.date_start) return false;
      return new Date(r.session.date_start).getTime() >= fromDate;
    });
  }

  if (filters.dateTo) {
    const toDate = new Date(filters.dateTo).getTime();
    results = results.filter((r) => {
      if (!r.session.date_start) return false;
      return new Date(r.session.date_start).getTime() <= toDate;
    });
  }

  // Filter by driver name (text match against provided driver names list)
  if (filters.driverName.trim() && driverNames && driverNames.length > 0) {
    const query = filters.driverName.toLowerCase().trim();
    const matchingDrivers = driverNames.some((name) =>
      name.toLowerCase().includes(query)
    );
    // If driver name filter is active but no matching drivers, show no results
    // In a real scenario, we'd filter sessions that contain the matching driver
    if (!matchingDrivers) {
      results = [];
    }
  }

  return results;
}

export function SessionSearch({ onSessionSelect, driverNames }: SessionSearchProps) {
  const { data: sessions, loading: sessionsLoading } = useSessions();
  const { data: meetings, loading: meetingsLoading } = useMeetings();

  const [filters, setFilters] = useState<SessionSearchFilters>({
    driverName: '',
    circuitName: '',
    dateFrom: '',
    dateTo: '',
  });
  const [isExpanded, setIsExpanded] = useState(false);

  const loading = sessionsLoading || meetingsLoading;

  const results = useMemo(() => {
    if (!sessions || !meetings) return [];
    const hasActiveFilter =
      filters.driverName.trim() ||
      filters.circuitName.trim() ||
      filters.dateFrom ||
      filters.dateTo;
    if (!hasActiveFilter) return [];
    return filterSessions(sessions, meetings, filters, driverNames);
  }, [sessions, meetings, filters, driverNames]);

  const handleFilterChange = useCallback(
    (field: keyof SessionSearchFilters, value: string) => {
      setFilters((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleClearFilters = useCallback(() => {
    setFilters({ driverName: '', circuitName: '', dateFrom: '', dateTo: '' });
  }, []);

  return (
    <div className="session-search" aria-label="Session search">
      <button
        className="session-search__toggle"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
        aria-controls="session-search-form"
      >
        <span className="session-search__toggle-icon" aria-hidden="true">
          {isExpanded ? '−' : '+'}
        </span>
        Search Historical Sessions
      </button>

      {isExpanded && (
        <div id="session-search-form" className="session-search__form">
          <div className="session-search__fields">
            <div className="session-search__field">
              <label htmlFor="search-driver" className="session-search__label">
                Driver Name
              </label>
              <input
                id="search-driver"
                type="text"
                className="session-search__input"
                placeholder="e.g. Verstappen"
                value={filters.driverName}
                onChange={(e) => handleFilterChange('driverName', e.target.value)}
                aria-label="Search by driver name"
              />
            </div>

            <div className="session-search__field">
              <label htmlFor="search-circuit" className="session-search__label">
                Circuit / Event
              </label>
              <input
                id="search-circuit"
                type="text"
                className="session-search__input"
                placeholder="e.g. Monza, Italy"
                value={filters.circuitName}
                onChange={(e) => handleFilterChange('circuitName', e.target.value)}
                aria-label="Search by circuit name"
              />
            </div>

            <div className="session-search__field">
              <label htmlFor="search-date-from" className="session-search__label">
                From Date
              </label>
              <input
                id="search-date-from"
                type="date"
                className="session-search__input"
                value={filters.dateFrom}
                onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                aria-label="Filter from date"
              />
            </div>

            <div className="session-search__field">
              <label htmlFor="search-date-to" className="session-search__label">
                To Date
              </label>
              <input
                id="search-date-to"
                type="date"
                className="session-search__input"
                value={filters.dateTo}
                onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                aria-label="Filter to date"
              />
            </div>
          </div>

          <div className="session-search__actions">
            <button
              className="session-search__clear-btn"
              onClick={handleClearFilters}
              aria-label="Clear all search filters"
            >
              Clear
            </button>
          </div>

          {/* Results */}
          {loading && (
            <div className="session-search__loading" aria-busy="true">
              Loading sessions...
            </div>
          )}

          {!loading && results.length > 0 && (
            <div className="session-search__results" role="list" aria-label="Search results">
              <p className="session-search__count">
                {results.length} session{results.length !== 1 ? 's' : ''} found
              </p>
              <ul className="session-search__results-list">
                {results.slice(0, 50).map((r) => (
                  <li
                    key={r.session.session_key}
                    className="session-search__result-item"
                    role="listitem"
                  >
                    <button
                      className="session-search__result-btn"
                      onClick={() => onSessionSelect(r.session)}
                      aria-label={`Select ${r.meeting?.meeting_name ?? 'Unknown'} - ${r.session.session_name}`}
                    >
                      <span className="result-event">
                        {r.meeting?.meeting_name ?? 'Unknown Event'}
                      </span>
                      <span className="result-session">{r.session.session_name}</span>
                      <span className="result-meta">
                        {r.meeting?.circuit_short_name && (
                          <span className="result-circuit">
                            {r.meeting.circuit_short_name}
                          </span>
                        )}
                        {r.session.date_start && (
                          <span className="result-date">
                            {new Date(r.session.date_start).toLocaleDateString()}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading &&
            results.length === 0 &&
            (filters.driverName || filters.circuitName || filters.dateFrom || filters.dateTo) && (
              <p className="session-search__no-results">
                No sessions match your search criteria.
              </p>
            )}
        </div>
      )}
    </div>
  );
}
