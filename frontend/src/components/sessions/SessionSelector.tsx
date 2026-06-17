import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSessions } from '../../api/hooks';
import { useMeetings } from '../../api/hooks/useMeetings';
import { useSessionStore } from '../../store/sessionStore';
import type { SessionInfo, MeetingInfo } from '../../api/types';
import './SessionSelector.css';

/**
 * Determines session status from the session's status field.
 * Returns: 'live' | 'completed' | 'upcoming'
 */
export function getSessionStatus(session: SessionInfo): 'live' | 'completed' | 'upcoming' {
  if (session.status === 'live') return 'live';
  if (session.status === 'completed') return 'completed';
  return 'upcoming';
}

/**
 * Selects the default session from a list of sessions.
 * Priority: live > most recent completed > nearest upcoming.
 */
export function selectDefaultSession(sessions: SessionInfo[]): SessionInfo | null {
  if (!sessions || sessions.length === 0) return null;

  // Priority 1: live session
  const liveSessions = sessions.filter((s) => getSessionStatus(s) === 'live');
  if (liveSessions.length > 0) return liveSessions[0];

  // Priority 2: most recent completed session (latest date_start)
  const completedSessions = sessions
    .filter((s) => getSessionStatus(s) === 'completed')
    .sort((a, b) => {
      const dateA = a.date_start ? new Date(a.date_start).getTime() : 0;
      const dateB = b.date_start ? new Date(b.date_start).getTime() : 0;
      return dateB - dateA;
    });
  if (completedSessions.length > 0) return completedSessions[0];

  // Priority 3: nearest upcoming session (closest future date_start)
  const now = Date.now();
  const upcomingSessions = sessions
    .filter((s) => getSessionStatus(s) === 'upcoming')
    .sort((a, b) => {
      const dateA = a.date_start ? new Date(a.date_start).getTime() : Infinity;
      const dateB = b.date_start ? new Date(b.date_start).getTime() : Infinity;
      return Math.abs(dateA - now) - Math.abs(dateB - now);
    });
  if (upcomingSessions.length > 0) return upcomingSessions[0];

  return null;
}

/**
 * Groups sessions by year from their meeting data.
 */
export function getAvailableYears(meetings: MeetingInfo[]): number[] {
  const years = [...new Set(meetings.map((m) => m.year))];
  return years.sort((a, b) => b - a); // newest first
}

/**
 * Groups meetings by the selected year.
 */
export function getMeetingsForYear(meetings: MeetingInfo[], year: number): MeetingInfo[] {
  return meetings.filter((m) => m.year === year);
}

/**
 * Groups sessions by meeting_key.
 */
export function getSessionsForMeeting(
  sessions: SessionInfo[],
  meetingKey: number
): SessionInfo[] {
  return sessions.filter((s) => s.meeting_key === meetingKey);
}

export function SessionSelector() {
  const { data: sessions, loading: sessionsLoading, error: sessionsError } = useSessions();
  const { data: meetings, loading: meetingsLoading } = useMeetings();
  const { currentSession, setCurrentSession, setSessions, setIsLive } = useSessionStore();

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedMeetingKey, setSelectedMeetingKey] = useState<number | null>(null);
  const [hasAutoSelected, setHasAutoSelected] = useState(false);

  const loading = sessionsLoading || meetingsLoading;

  // Derive available years from meetings
  const availableYears = useMemo(() => {
    if (!meetings) return [];
    return getAvailableYears(meetings);
  }, [meetings]);

  // Auto-select most recent year
  useEffect(() => {
    if (availableYears.length > 0 && selectedYear === null) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  // Get meetings for selected year
  const filteredMeetings = useMemo(() => {
    if (!meetings || selectedYear === null) return [];
    return getMeetingsForYear(meetings, selectedYear);
  }, [meetings, selectedYear]);

  // Get sessions for selected meeting
  const filteredSessions = useMemo(() => {
    if (!sessions || selectedMeetingKey === null) return [];
    return getSessionsForMeeting(sessions, selectedMeetingKey);
  }, [sessions, selectedMeetingKey]);

  // Store sessions in global state and auto-select default
  useEffect(() => {
    if (sessions && sessions.length > 0) {
      setSessions(sessions);

      if (!hasAutoSelected && !currentSession) {
        const defaultSession = selectDefaultSession(sessions);
        if (defaultSession) {
          setCurrentSession(defaultSession);
          setIsLive(getSessionStatus(defaultSession) === 'live');

          // Auto-select meeting for the default session
          if (meetings) {
            const meeting = meetings.find(
              (m) => m.meeting_key === defaultSession.meeting_key
            );
            if (meeting) {
              setSelectedYear(meeting.year);
              setSelectedMeetingKey(meeting.meeting_key);
            }
          }
        }
        setHasAutoSelected(true);
      }
    }
  }, [sessions, meetings, hasAutoSelected, currentSession, setSessions, setCurrentSession, setIsLive]);

  const handleYearChange = useCallback((year: number) => {
    setSelectedYear(year);
    setSelectedMeetingKey(null);
  }, []);

  const handleMeetingSelect = useCallback((meetingKey: number) => {
    setSelectedMeetingKey(meetingKey);
  }, []);

  const handleSessionSelect = useCallback(
    (session: SessionInfo) => {
      setCurrentSession(session);
      setIsLive(getSessionStatus(session) === 'live');
    },
    [setCurrentSession, setIsLive]
  );

  if (loading) {
    return (
      <div className="session-selector" aria-busy="true" aria-label="Session selector loading">
        <div className="session-selector__skeleton">
          <div className="skeleton-bar" />
          <div className="skeleton-bar skeleton-bar--short" />
          <div className="skeleton-bar skeleton-bar--medium" />
        </div>
      </div>
    );
  }

  if (sessionsError) {
    return (
      <div className="session-selector session-selector--error" role="alert">
        <p className="session-selector__error-msg">
          Failed to load sessions: {sessionsError}
        </p>
      </div>
    );
  }

  return (
    <div className="session-selector" aria-label="Session selector">
      {/* Year Dropdown */}
      <div className="session-selector__section">
        <label className="session-selector__label" htmlFor="year-select">
          Season
        </label>
        <select
          id="year-select"
          className="session-selector__select"
          value={selectedYear ?? ''}
          onChange={(e) => handleYearChange(Number(e.target.value))}
          aria-label="Select season year"
        >
          <option value="" disabled>
            Select year
          </option>
          {availableYears.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>

      {/* Meeting List */}
      {selectedYear !== null && (
        <div className="session-selector__section">
          <span className="session-selector__label">Event</span>
          <ul className="session-selector__meeting-list" role="listbox" aria-label="Select event">
            {filteredMeetings.map((meeting) => (
              <li
                key={meeting.meeting_key}
                role="option"
                aria-selected={selectedMeetingKey === meeting.meeting_key}
                className={`session-selector__meeting-item ${
                  selectedMeetingKey === meeting.meeting_key
                    ? 'session-selector__meeting-item--selected'
                    : ''
                }`}
                onClick={() => handleMeetingSelect(meeting.meeting_key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleMeetingSelect(meeting.meeting_key);
                  }
                }}
                tabIndex={0}
              >
                <span className="meeting-name">{meeting.meeting_name}</span>
                {meeting.circuit_short_name && (
                  <span className="meeting-circuit">{meeting.circuit_short_name}</span>
                )}
              </li>
            ))}
            {filteredMeetings.length === 0 && (
              <li className="session-selector__empty">No events for {selectedYear}</li>
            )}
          </ul>
        </div>
      )}

      {/* Session List */}
      {selectedMeetingKey !== null && (
        <div className="session-selector__section">
          <span className="session-selector__label">Session</span>
          <ul className="session-selector__session-list" role="listbox" aria-label="Select session">
            {filteredSessions.map((session) => {
              const status = getSessionStatus(session);
              const isSelected = currentSession?.session_key === session.session_key;
              return (
                <li
                  key={session.session_key}
                  role="option"
                  aria-selected={isSelected}
                  className={`session-selector__session-item ${
                    isSelected ? 'session-selector__session-item--selected' : ''
                  }`}
                  onClick={() => handleSessionSelect(session)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSessionSelect(session);
                    }
                  }}
                  tabIndex={0}
                >
                  <span className="session-name">{session.session_name}</span>
                  <span className="session-type">{session.session_type}</span>
                  <span className={`session-badge session-badge--${status}`}>
                    {status === 'live' && (
                      <span className="session-badge__pulse" aria-hidden="true" />
                    )}
                    {status}
                  </span>
                </li>
              );
            })}
            {filteredSessions.length === 0 && (
              <li className="session-selector__empty">No sessions for this event</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
