import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  SessionSelector,
  getSessionStatus,
  selectDefaultSession,
  getAvailableYears,
  getMeetingsForYear,
  getSessionsForMeeting,
} from './SessionSelector';
import type { SessionInfo, MeetingInfo } from '../../api/types';

// Mock the API hooks
const mockUseSessions = vi.fn();
const mockUseMeetings = vi.fn();
const mockSetCurrentSession = vi.fn();
const mockSetSessions = vi.fn();
const mockSetIsLive = vi.fn();

vi.mock('../../api/hooks', () => ({
  useSessions: (...args: unknown[]) => mockUseSessions(...args),
}));

vi.mock('../../api/hooks/useMeetings', () => ({
  useMeetings: (...args: unknown[]) => mockUseMeetings(...args),
}));

vi.mock('../../store/sessionStore', () => ({
  useSessionStore: () => ({
    currentSession: null,
    setCurrentSession: mockSetCurrentSession,
    setSessions: mockSetSessions,
    setIsLive: mockSetIsLive,
  }),
}));

const mockMeetings: MeetingInfo[] = [
  {
    meeting_key: 1,
    meeting_name: 'Bahrain Grand Prix',
    meeting_official_name: 'FORMULA 1 BAHRAIN GRAND PRIX 2024',
    circuit_short_name: 'Sakhir',
    country_name: 'Bahrain',
    year: 2024,
  },
  {
    meeting_key: 2,
    meeting_name: 'Saudi Arabian Grand Prix',
    meeting_official_name: 'FORMULA 1 SAUDI ARABIAN GRAND PRIX 2024',
    circuit_short_name: 'Jeddah',
    country_name: 'Saudi Arabia',
    year: 2024,
  },
  {
    meeting_key: 3,
    meeting_name: 'Abu Dhabi Grand Prix',
    meeting_official_name: 'FORMULA 1 ABU DHABI GRAND PRIX 2023',
    circuit_short_name: 'Yas Marina',
    country_name: 'UAE',
    year: 2023,
  },
];

const mockSessions: SessionInfo[] = [
  {
    session_key: 101,
    meeting_key: 1,
    session_name: 'Practice 1',
    session_type: 'Practice',
    date_start: '2024-02-29T11:30:00Z',
    date_end: '2024-02-29T12:30:00Z',
    status: 'completed',
  },
  {
    session_key: 102,
    meeting_key: 1,
    session_name: 'Qualifying',
    session_type: 'Qualifying',
    date_start: '2024-03-01T15:00:00Z',
    date_end: '2024-03-01T16:00:00Z',
    status: 'completed',
  },
  {
    session_key: 103,
    meeting_key: 1,
    session_name: 'Race',
    session_type: 'Race',
    date_start: '2024-03-02T15:00:00Z',
    status: 'live',
  },
  {
    session_key: 201,
    meeting_key: 2,
    session_name: 'Practice 1',
    session_type: 'Practice',
    date_start: '2024-03-07T13:30:00Z',
    status: 'upcoming',
  },
  {
    session_key: 301,
    meeting_key: 3,
    session_name: 'Race',
    session_type: 'Race',
    date_start: '2023-11-26T13:00:00Z',
    status: 'completed',
  },
];

describe('getSessionStatus', () => {
  it('returns live for a live session', () => {
    const session: SessionInfo = {
      session_key: 1,
      meeting_key: 1,
      session_name: 'Race',
      session_type: 'Race',
      status: 'live',
    };
    expect(getSessionStatus(session)).toBe('live');
  });

  it('returns completed for a completed session', () => {
    const session: SessionInfo = {
      session_key: 1,
      meeting_key: 1,
      session_name: 'Race',
      session_type: 'Race',
      status: 'completed',
    };
    expect(getSessionStatus(session)).toBe('completed');
  });

  it('returns upcoming for sessions with unknown status', () => {
    const session: SessionInfo = {
      session_key: 1,
      meeting_key: 1,
      session_name: 'Race',
      session_type: 'Race',
      status: 'unknown',
    };
    expect(getSessionStatus(session)).toBe('upcoming');
  });

  it('returns upcoming for sessions with no status', () => {
    const session: SessionInfo = {
      session_key: 1,
      meeting_key: 1,
      session_name: 'Race',
      session_type: 'Race',
    };
    expect(getSessionStatus(session)).toBe('upcoming');
  });
});

describe('selectDefaultSession', () => {
  it('returns null for empty array', () => {
    expect(selectDefaultSession([])).toBeNull();
  });

  it('returns null for null/undefined input', () => {
    expect(selectDefaultSession(null as unknown as SessionInfo[])).toBeNull();
  });

  it('selects the live session when available', () => {
    const result = selectDefaultSession(mockSessions);
    expect(result?.session_key).toBe(103);
    expect(result?.status).toBe('live');
  });

  it('selects most recent completed session when no live session exists', () => {
    const sessionsWithoutLive = mockSessions.filter((s) => s.status !== 'live');
    const result = selectDefaultSession(sessionsWithoutLive);
    // session_key 102 has the most recent date_start among completed
    expect(result?.session_key).toBe(102);
  });

  it('selects nearest upcoming session when no completed or live sessions exist', () => {
    const upcomingOnly: SessionInfo[] = [
      {
        session_key: 201,
        meeting_key: 2,
        session_name: 'Practice 1',
        session_type: 'Practice',
        date_start: '2099-03-07T13:30:00Z',
        status: 'upcoming',
      },
      {
        session_key: 202,
        meeting_key: 2,
        session_name: 'Race',
        session_type: 'Race',
        date_start: '2099-03-09T15:00:00Z',
        status: 'upcoming',
      },
    ];
    const result = selectDefaultSession(upcomingOnly);
    // The first one is closer to now
    expect(result?.session_key).toBe(201);
  });
});

describe('getAvailableYears', () => {
  it('returns years sorted newest first', () => {
    const years = getAvailableYears(mockMeetings);
    expect(years).toEqual([2024, 2023]);
  });

  it('returns empty for empty meetings', () => {
    expect(getAvailableYears([])).toEqual([]);
  });

  it('deduplicates years', () => {
    const years = getAvailableYears(mockMeetings);
    expect(years.length).toBe(2);
  });
});

describe('getMeetingsForYear', () => {
  it('filters meetings by year', () => {
    const meetings2024 = getMeetingsForYear(mockMeetings, 2024);
    expect(meetings2024.length).toBe(2);
    expect(meetings2024.every((m) => m.year === 2024)).toBe(true);
  });

  it('returns empty for non-existent year', () => {
    expect(getMeetingsForYear(mockMeetings, 2025)).toEqual([]);
  });
});

describe('getSessionsForMeeting', () => {
  it('filters sessions by meeting_key', () => {
    const sessions = getSessionsForMeeting(mockSessions, 1);
    expect(sessions.length).toBe(3);
    expect(sessions.every((s) => s.meeting_key === 1)).toBe(true);
  });

  it('returns empty for non-existent meeting_key', () => {
    expect(getSessionsForMeeting(mockSessions, 999)).toEqual([]);
  });
});

describe('SessionSelector component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading skeleton when data is loading', () => {
    mockUseSessions.mockReturnValue({ data: null, loading: true, error: null });
    mockUseMeetings.mockReturnValue({ data: null, loading: true, error: null });

    render(<SessionSelector />);
    expect(screen.getByLabelText('Session selector loading')).toBeInTheDocument();
  });

  it('shows error message when session fetch fails', () => {
    mockUseSessions.mockReturnValue({
      data: null,
      loading: false,
      error: 'Network error',
    });
    mockUseMeetings.mockReturnValue({ data: [], loading: false, error: null });

    render(<SessionSelector />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Network error/)).toBeInTheDocument();
  });

  it('renders year selector with available years', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);
    expect(screen.getByLabelText('Select season year')).toBeInTheDocument();
    expect(screen.getByText('2024')).toBeInTheDocument();
    expect(screen.getByText('2023')).toBeInTheDocument();
  });

  it('shows meetings list when year is selected', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);

    // Year 2024 is auto-selected (newest first)
    expect(screen.getByText('Bahrain Grand Prix')).toBeInTheDocument();
    expect(screen.getByText('Saudi Arabian Grand Prix')).toBeInTheDocument();
  });

  it('shows session list when a meeting is clicked', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);

    // Click on Bahrain Grand Prix
    fireEvent.click(screen.getByText('Bahrain Grand Prix'));

    // Should show sessions for that meeting (using class-specific selectors to avoid duplicate text)
    const sessionNames = screen.getAllByText('Practice 1');
    expect(sessionNames.length).toBeGreaterThanOrEqual(1);

    // Check that the session list section is rendered
    const sessionList = screen.getByRole('listbox', { name: 'Select session' });
    expect(sessionList).toBeInTheDocument();
    expect(sessionList.querySelectorAll('[role="option"]').length).toBe(3);
  });

  it('displays status badges for sessions', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);
    fireEvent.click(screen.getByText('Bahrain Grand Prix'));

    // Should show status badges
    expect(screen.getByText('live')).toBeInTheDocument();
    expect(screen.getAllByText('completed').length).toBeGreaterThanOrEqual(1);
  });

  it('calls setCurrentSession when a session is clicked', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);
    fireEvent.click(screen.getByText('Bahrain Grand Prix'));

    // Click the session item containing "Qualifying" session_name
    const sessionList = screen.getByRole('listbox', { name: 'Select session' });
    const sessionItems = sessionList.querySelectorAll('[role="option"]');
    // Session order: Practice 1, Qualifying, Race (from mock data)
    fireEvent.click(sessionItems[1]); // Qualifying

    expect(mockSetCurrentSession).toHaveBeenCalledWith(
      expect.objectContaining({ session_key: 102 })
    );
  });

  it('calls setIsLive(true) when selecting a live session', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);
    fireEvent.click(screen.getByText('Bahrain Grand Prix'));

    // Click the third session item (Race - live)
    const sessionList = screen.getByRole('listbox', { name: 'Select session' });
    const sessionItems = sessionList.querySelectorAll('[role="option"]');
    fireEvent.click(sessionItems[2]); // Race (live)

    expect(mockSetIsLive).toHaveBeenCalledWith(true);
  });

  it('supports keyboard interaction on meeting items', () => {
    mockUseSessions.mockReturnValue({ data: mockSessions, loading: false, error: null });
    mockUseMeetings.mockReturnValue({ data: mockMeetings, loading: false, error: null });

    render(<SessionSelector />);

    const meetingItem = screen.getByText('Bahrain Grand Prix').closest('li')!;
    fireEvent.keyDown(meetingItem, { key: 'Enter' });

    // Should show sessions after Enter key press
    expect(screen.getByText('Practice 1')).toBeInTheDocument();
  });
});
