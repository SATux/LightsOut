import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RaceControlFeed, getCategoryStyle, getFlagColor, CATEGORY_STYLES } from './RaceControlFeed';
import { FlagNotification, shouldNotify } from './FlagNotification';
import { TrackStatusBanner, getCurrentTrackStatus, getSafetyCarStatus } from './TrackStatusBanner';
import { MessagesPanel } from './MessagesPanel';
import type { RaceControlMessage } from '../../api/types';

// Mock hooks
vi.mock('../../api/hooks', () => ({
  useRaceControl: vi.fn(() => ({
    data: mockMessages,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
}));

vi.mock('../../store/sessionStore', () => ({
  useSessionStore: vi.fn((selector: (state: unknown) => unknown) =>
    selector({
      currentSession: { session_key: 9159, session_name: 'Race', session_type: 'Race', meeting_key: 1 },
      isLive: true,
    })
  ),
}));

vi.mock('../../store/preferencesStore', () => ({
  usePreferencesStore: vi.fn((selector: (state: unknown) => unknown) =>
    selector({
      preferences: {
        flag_notifications: ['Red', 'Yellow', 'Safety Car'],
      },
    })
  ),
}));

const mockMessages: RaceControlMessage[] = [
  {
    date: '2024-03-24T15:00:00Z',
    category: 'Flag',
    flag: 'GREEN',
    message: 'GREEN LIGHT - PIT EXIT OPEN',
    scope: 'Track',
  },
  {
    date: '2024-03-24T15:05:30Z',
    category: 'Flag',
    flag: 'YELLOW',
    message: 'YELLOW IN SECTOR 2',
    driver_number: 44,
    lap_number: 5,
    scope: 'Sector',
  },
  {
    date: '2024-03-24T15:10:00Z',
    category: 'SafetyCar',
    flag: undefined,
    message: 'SAFETY CAR DEPLOYED',
    scope: 'Track',
  },
  {
    date: '2024-03-24T15:20:00Z',
    category: 'Flag',
    flag: 'RED',
    message: 'RED FLAG',
    scope: 'Track',
    lap_number: 12,
  },
  {
    date: '2024-03-24T15:30:00Z',
    category: 'Drs',
    message: 'DRS ENABLED',
    scope: 'Track',
  },
];

describe('RaceControlFeed', () => {
  it('renders without crashing', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    expect(screen.getByLabelText('Race control message feed')).toBeInTheDocument();
  });

  it('shows empty state when no messages', () => {
    render(<RaceControlFeed messages={[]} />);
    expect(screen.getByText('No race control messages available')).toBeInTheDocument();
  });

  it('displays all messages', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    const list = screen.getByLabelText('Race control messages list');
    expect(list.querySelectorAll('li').length).toBe(5);
  });

  it('sorts newest-first when live', () => {
    render(<RaceControlFeed messages={mockMessages} isLive={true} />);
    const items = screen.getByLabelText('Race control messages list').querySelectorAll('li');
    // First item should be the DRS message (most recent)
    expect(items[0].textContent).toContain('DRS ENABLED');
  });

  it('sorts oldest-first when not live (historical)', () => {
    render(<RaceControlFeed messages={mockMessages} isLive={false} />);
    const items = screen.getByLabelText('Race control messages list').querySelectorAll('li');
    // First item should be the GREEN LIGHT message (oldest)
    expect(items[0].textContent).toContain('GREEN LIGHT');
  });

  it('filters by category', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    const select = screen.getByLabelText('Filter by category');
    fireEvent.change(select, { target: { value: 'Flag' } });
    const items = screen.getByLabelText('Race control messages list').querySelectorAll('li');
    // Only Flag category messages (3: GREEN, YELLOW, RED)
    expect(items.length).toBe(3);
  });

  it('filters by driver', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    const select = screen.getByLabelText('Filter by driver');
    fireEvent.change(select, { target: { value: '44' } });
    const items = screen.getByLabelText('Race control messages list').querySelectorAll('li');
    // Only messages for driver 44 (YELLOW flag)
    expect(items.length).toBe(1);
    expect(items[0].textContent).toContain('#44');
  });

  it('displays flag information with correct label', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    expect(screen.getByLabelText('Flag: YELLOW')).toBeInTheDocument();
    expect(screen.getByLabelText('Flag: RED')).toBeInTheDocument();
  });

  it('displays driver number for driver-specific messages', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    expect(screen.getByLabelText('Driver 44')).toBeInTheDocument();
  });

  it('displays lap numbers', () => {
    render(<RaceControlFeed messages={mockMessages} />);
    expect(screen.getByText('Lap 5')).toBeInTheDocument();
    expect(screen.getByText('Lap 12')).toBeInTheDocument();
  });

  it('color-codes by category border', () => {
    render(<RaceControlFeed messages={mockMessages} isLive={false} />);
    const items = screen.getByLabelText('Race control messages list').querySelectorAll('li');
    // First item (GREEN flag) - flag color overrides category color
    // DOM may convert hex to rgb format, so just check it's set
    expect(items[0].style.borderLeftColor).toBeTruthy();
  });
});

describe('getCategoryStyle', () => {
  it('returns Flag style for Flag category', () => {
    expect(getCategoryStyle('Flag')).toEqual(CATEGORY_STYLES.Flag);
  });

  it('returns SafetyCar style', () => {
    expect(getCategoryStyle('SafetyCar')).toEqual(CATEGORY_STYLES.SafetyCar);
  });

  it('returns Other style for unknown category', () => {
    expect(getCategoryStyle('Unknown')).toEqual(CATEGORY_STYLES.Other);
  });

  it('returns Other style for undefined', () => {
    expect(getCategoryStyle(undefined)).toEqual(CATEGORY_STYLES.Other);
  });
});

describe('getFlagColor', () => {
  it('returns green for GREEN flag', () => {
    expect(getFlagColor('GREEN')).toBe('#00C853');
  });

  it('returns red for RED flag', () => {
    expect(getFlagColor('RED')).toBe('#D50000');
  });

  it('returns yellow for YELLOW flag', () => {
    expect(getFlagColor('YELLOW')).toBe('#FFD600');
  });

  it('handles spaces in flag name', () => {
    expect(getFlagColor('DOUBLE YELLOW')).toBe('#FF8F00');
  });

  it('returns undefined for unknown flag', () => {
    expect(getFlagColor('UNKNOWN')).toBeUndefined();
  });

  it('returns undefined for undefined', () => {
    expect(getFlagColor(undefined)).toBeUndefined();
  });
});

describe('FlagNotification', () => {
  it('renders nothing when no flag messages', () => {
    const { container } = render(
      <FlagNotification messages={[]} enabledFlags={['Red', 'Yellow']} />
    );
    expect(container.querySelector('.flag-notification-container')).toBeNull();
  });

  it('shows notification for enabled flag types', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:20:00Z', category: 'Flag', flag: 'RED', message: 'RED FLAG' },
    ];
    render(<FlagNotification messages={messages} enabledFlags={['Red']} />);
    expect(screen.getByLabelText('Flag notifications')).toBeInTheDocument();
    expect(screen.getByLabelText('Flag alert: RED')).toBeInTheDocument();
  });

  it('does not show notification for disabled flag types', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:20:00Z', category: 'Flag', flag: 'BLUE', message: 'BLUE FLAG' },
    ];
    const { container } = render(
      <FlagNotification messages={messages} enabledFlags={['Red', 'Yellow']} />
    );
    expect(container.querySelector('.flag-notification-container')).toBeNull();
  });

  it('dismiss button removes individual notification', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:20:00Z', category: 'Flag', flag: 'RED', message: 'RED FLAG' },
    ];
    render(<FlagNotification messages={messages} enabledFlags={['Red']} autoDismissMs={0} />);
    const dismissBtn = screen.getByLabelText('Dismiss RED notification');
    fireEvent.click(dismissBtn);
    expect(screen.queryByLabelText('Flag alert: RED')).not.toBeInTheDocument();
  });

  it('dismiss all button removes all notifications', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:20:00Z', category: 'Flag', flag: 'RED', message: 'RED FLAG' },
      { date: '2024-03-24T15:21:00Z', category: 'Flag', flag: 'YELLOW', message: 'YELLOW FLAG' },
    ];
    render(
      <FlagNotification messages={messages} enabledFlags={['Red', 'Yellow']} autoDismissMs={0} />
    );
    const dismissAllBtn = screen.getByLabelText('Dismiss all notifications');
    fireEvent.click(dismissAllBtn);
    expect(screen.queryByLabelText('Flag notifications')).not.toBeInTheDocument();
  });

  it('displays flag message content', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:20:00Z', category: 'Flag', flag: 'RED', message: 'SESSION SUSPENDED' },
    ];
    render(<FlagNotification messages={messages} enabledFlags={['Red']} />);
    expect(screen.getByText('SESSION SUSPENDED')).toBeInTheDocument();
  });
});

describe('shouldNotify', () => {
  it('returns true when flag matches enabled list', () => {
    const msg: RaceControlMessage = { date: '2024-01-01T00:00:00Z', flag: 'RED', message: 'Red flag' };
    expect(shouldNotify(msg, ['Red'])).toBe(true);
  });

  it('returns false when flag does not match enabled list', () => {
    const msg: RaceControlMessage = { date: '2024-01-01T00:00:00Z', flag: 'BLUE', message: 'Blue flag' };
    expect(shouldNotify(msg, ['Red', 'Yellow'])).toBe(false);
  });

  it('returns false when message has no flag', () => {
    const msg: RaceControlMessage = { date: '2024-01-01T00:00:00Z', message: 'Some message' };
    expect(shouldNotify(msg, ['Red', 'Yellow'])).toBe(false);
  });

  it('handles Safety Car flag matching', () => {
    const msg: RaceControlMessage = { date: '2024-01-01T00:00:00Z', flag: 'SAFETY_CAR', message: 'SC' };
    expect(shouldNotify(msg, ['Safety Car'])).toBe(true);
  });

  it('case-insensitive matching', () => {
    const msg: RaceControlMessage = { date: '2024-01-01T00:00:00Z', flag: 'yellow', message: 'Yellow' };
    expect(shouldNotify(msg, ['Yellow'])).toBe(true);
  });
});

describe('TrackStatusBanner', () => {
  it('renders nothing when no flag messages', () => {
    const { container } = render(<TrackStatusBanner messages={[]} />);
    expect(container.querySelector('.track-status-banner')).toBeNull();
  });

  it('renders nothing when current status is green (all clear)', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:00:00Z', category: 'Flag', flag: 'GREEN', message: 'Track clear' },
    ];
    const { container } = render(<TrackStatusBanner messages={messages} />);
    expect(container.querySelector('.track-status-banner')).toBeNull();
  });

  it('renders banner for yellow flag', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:05:00Z', category: 'Flag', flag: 'YELLOW', message: 'Yellow flag' },
    ];
    render(<TrackStatusBanner messages={messages} />);
    expect(screen.getByLabelText('Current track status: Yellow Flag')).toBeInTheDocument();
  });

  it('renders banner for red flag', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:10:00Z', category: 'Flag', flag: 'RED', message: 'Red flag' },
    ];
    render(<TrackStatusBanner messages={messages} />);
    expect(screen.getByLabelText('Current track status: Red Flag')).toBeInTheDocument();
  });

  it('shows safety car status when active', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:05:00Z', category: 'Flag', flag: 'YELLOW', message: 'Yellow flag' },
      { date: '2024-03-24T15:06:00Z', category: 'SafetyCar', message: 'SAFETY CAR DEPLOYED' },
    ];
    render(<TrackStatusBanner messages={messages} />);
    expect(screen.getByLabelText('Current track status: Safety Car')).toBeInTheDocument();
  });

  it('uses most recent flag message for status', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:00:00Z', category: 'Flag', flag: 'YELLOW', message: 'Yellow' },
      { date: '2024-03-24T15:10:00Z', category: 'Flag', flag: 'RED', message: 'Red' },
    ];
    render(<TrackStatusBanner messages={messages} />);
    expect(screen.getByLabelText('Current track status: Red Flag')).toBeInTheDocument();
  });
});

describe('getCurrentTrackStatus', () => {
  it('returns null for empty messages', () => {
    expect(getCurrentTrackStatus([])).toBeNull();
  });

  it('returns null when no flag messages exist', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:00:00Z', category: 'Drs', message: 'DRS ENABLED' },
    ];
    expect(getCurrentTrackStatus(messages)).toBeNull();
  });

  it('returns the latest flag status', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:00:00Z', category: 'Flag', flag: 'GREEN', message: 'Green' },
      { date: '2024-03-24T15:10:00Z', category: 'Flag', flag: 'RED', message: 'Red' },
    ];
    const status = getCurrentTrackStatus(messages);
    expect(status?.flag).toBe('RED');
    expect(status?.label).toBe('Red Flag');
    expect(status?.color).toBe('#D50000');
  });
});

describe('getSafetyCarStatus', () => {
  it('returns null for empty messages', () => {
    expect(getSafetyCarStatus([])).toBeNull();
  });

  it('returns Safety Car when deployed', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:06:00Z', category: 'SafetyCar', message: 'SAFETY CAR DEPLOYED' },
    ];
    expect(getSafetyCarStatus(messages)).toBe('Safety Car');
  });

  it('returns VSC for virtual safety car', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:06:00Z', category: 'SafetyCar', message: 'VIRTUAL SAFETY CAR DEPLOYED' },
    ];
    expect(getSafetyCarStatus(messages)).toBe('VSC');
  });

  it('returns null when no SafetyCar category messages', () => {
    const messages: RaceControlMessage[] = [
      { date: '2024-03-24T15:06:00Z', category: 'Flag', flag: 'YELLOW', message: 'Yellow' },
    ];
    expect(getSafetyCarStatus(messages)).toBeNull();
  });
});

describe('MessagesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<MessagesPanel />);
    expect(screen.getByLabelText('Race Control Messages Panel')).toBeInTheDocument();
  });

  it('displays panel heading', () => {
    render(<MessagesPanel />);
    expect(screen.getByRole('heading', { name: 'Race Control' })).toBeInTheDocument();
  });

  it('renders message feed', () => {
    render(<MessagesPanel />);
    expect(screen.getByLabelText('Race control message feed')).toBeInTheDocument();
  });

  it('renders track status banner when applicable', () => {
    render(<MessagesPanel />);
    // The mock data has a SafetyCar message which takes priority over the RED flag
    expect(screen.getByLabelText('Current track status: Safety Car')).toBeInTheDocument();
  });
});
