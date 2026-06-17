import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StrategyPanel } from './StrategyPanel';
import { PitStopTable, computePitStopSummary } from './PitStopTable';
import { StrategyTimeline, groupStintsByDriver, calculateTotalLaps } from './StrategyTimeline';
import { StintBar, getCompoundColor, getCompoundTextColor, COMPOUND_COLORS } from './StintBar';
import type { PitStopData, StintData, DriverInfo } from '../../api/types';

// Mock hooks
const mockPitStops: PitStopData[] = [
  { driver_number: 1, date: '2024-03-24T15:20:00Z', pit_duration: 22.5, lap_number: 15 },
  { driver_number: 1, date: '2024-03-24T15:50:00Z', pit_duration: 23.1, lap_number: 35 },
  { driver_number: 44, date: '2024-03-24T15:22:00Z', pit_duration: 21.8, lap_number: 16 },
  { driver_number: 44, date: '2024-03-24T15:48:00Z', pit_duration: 24.0, lap_number: 33 },
  { driver_number: 16, date: '2024-03-24T15:25:00Z', pit_duration: 22.0, lap_number: 18 },
];

const mockStints: StintData[] = [
  { driver_number: 1, stint_number: 1, compound: 'SOFT', lap_start: 1, lap_end: 15, tyre_age_at_start: 0 },
  { driver_number: 1, stint_number: 2, compound: 'MEDIUM', lap_start: 16, lap_end: 35, tyre_age_at_start: 0 },
  { driver_number: 1, stint_number: 3, compound: 'HARD', lap_start: 36, lap_end: 57, tyre_age_at_start: 0 },
  { driver_number: 44, stint_number: 1, compound: 'MEDIUM', lap_start: 1, lap_end: 16, tyre_age_at_start: 0 },
  { driver_number: 44, stint_number: 2, compound: 'HARD', lap_start: 17, lap_end: 33, tyre_age_at_start: 0 },
  { driver_number: 44, stint_number: 3, compound: 'SOFT', lap_start: 34, lap_end: 57, tyre_age_at_start: 0 },
  { driver_number: 16, stint_number: 1, compound: 'SOFT', lap_start: 1, lap_end: 18, tyre_age_at_start: 0 },
  { driver_number: 16, stint_number: 2, compound: 'MEDIUM', lap_start: 19, lap_end: 57, tyre_age_at_start: 0 },
];

const mockDrivers: DriverInfo[] = [
  { driver_number: 1, full_name: 'Max Verstappen', name_acronym: 'VER', team_name: 'Red Bull', team_colour: '3671C6', country_code: 'NL' },
  { driver_number: 44, full_name: 'Lewis Hamilton', name_acronym: 'HAM', team_name: 'Mercedes', team_colour: '27F4D2', country_code: 'GB' },
  { driver_number: 16, full_name: 'Charles Leclerc', name_acronym: 'LEC', team_name: 'Ferrari', team_colour: 'E8002D', country_code: 'MC' },
];

vi.mock('../../api/hooks/usePitStops', () => ({
  usePitStops: vi.fn(() => ({
    data: mockPitStops,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
}));

vi.mock('../../api/hooks/useStints', () => ({
  useStints: vi.fn(() => ({
    data: mockStints,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
}));

vi.mock('../../api/hooks/useDrivers', () => ({
  useDrivers: vi.fn(() => ({
    data: mockDrivers,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
}));

vi.mock('../../store/sessionStore', () => ({
  useSessionStore: vi.fn((selector: (state: unknown) => unknown) =>
    selector({
      currentSession: { session_key: 9159, session_name: 'Race', session_type: 'Race', meeting_key: 1, date_start: '2024-03-24' },
    })
  ),
}));

describe('StrategyPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<StrategyPanel />);
    expect(screen.getByLabelText('Strategy Panel')).toBeInTheDocument();
  });

  it('displays view toggle buttons', () => {
    render(<StrategyPanel />);
    expect(screen.getByRole('button', { name: /strategy timeline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pit stops/i })).toBeInTheDocument();
  });

  it('defaults to timeline view', () => {
    render(<StrategyPanel />);
    const timelineBtn = screen.getByRole('button', { name: /strategy timeline/i });
    expect(timelineBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to pit stops view', () => {
    render(<StrategyPanel />);
    const pitBtn = screen.getByRole('button', { name: /pit stops/i });
    fireEvent.click(pitBtn);
    expect(pitBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows title', () => {
    render(<StrategyPanel />);
    expect(screen.getByText('Pit Stop & Strategy')).toBeInTheDocument();
  });
});

describe('PitStopTable', () => {
  it('renders table with pit stop data', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('shows empty state when no pit stops', () => {
    render(<PitStopTable pitStops={[]} drivers={mockDrivers} />);
    expect(screen.getByText(/No pit stop data available/)).toBeInTheDocument();
  });

  it('displays correct column headers', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    expect(screen.getByText(/^Driver/)).toBeInTheDocument();
    expect(screen.getByText(/^Lap/)).toBeInTheDocument();
    expect(screen.getByText(/^Duration/)).toBeInTheDocument();
  });

  it('sorts by clicking column header', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    const durationHeader = screen.getByText(/^Duration/);
    fireEvent.click(durationHeader);
    expect(durationHeader.textContent).toContain('\u25B2');
    fireEvent.click(durationHeader);
    expect(durationHeader.textContent).toContain('\u25BC');
  });

  it('displays pit stop summary with fastest stop', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    const fastestEl = screen.getByLabelText('Fastest pit stop');
    expect(fastestEl).toBeInTheDocument();
    // Fastest is HAM at 21.8s
    expect(fastestEl.textContent).toContain('HAM');
    expect(fastestEl.textContent).toContain('21.800s');
  });

  it('displays stops per driver', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    expect(screen.getByLabelText('Stops per driver')).toBeInTheDocument();
    expect(screen.getByText(/VER: 2 stops/)).toBeInTheDocument();
    expect(screen.getByText(/HAM: 2 stops/)).toBeInTheDocument();
    expect(screen.getByText(/LEC: 1 stop/)).toBeInTheDocument();
  });

  it('shows all pit stops in the table', () => {
    render(<PitStopTable pitStops={mockPitStops} drivers={mockDrivers} />);
    const rows = screen.getAllByRole('row');
    // header + 5 data rows
    expect(rows.length).toBe(6);
  });
});

describe('PitStopTable - computePitStopSummary', () => {
  it('returns correct stop counts per driver', () => {
    const { stopsPerDriver } = computePitStopSummary(mockPitStops, mockDrivers);
    const ver = stopsPerDriver.find((s) => s.driverNumber === 1);
    const ham = stopsPerDriver.find((s) => s.driverNumber === 44);
    const lec = stopsPerDriver.find((s) => s.driverNumber === 16);
    expect(ver?.stopCount).toBe(2);
    expect(ham?.stopCount).toBe(2);
    expect(lec?.stopCount).toBe(1);
  });

  it('returns fastest stop correctly', () => {
    const { fastestStop } = computePitStopSummary(mockPitStops, mockDrivers);
    expect(fastestStop).not.toBeNull();
    expect(fastestStop!.pit_duration).toBe(21.8);
    expect(fastestStop!.driver_number).toBe(44);
  });

  it('handles empty pit stops', () => {
    const { stopsPerDriver, fastestStop } = computePitStopSummary([], mockDrivers);
    expect(stopsPerDriver.length).toBe(0);
    expect(fastestStop).toBeNull();
  });

  it('handles pit stops with null duration', () => {
    const stops: PitStopData[] = [
      { driver_number: 1, date: '2024-03-24T15:20:00Z', lap_number: 15 },
    ];
    const { fastestStop } = computePitStopSummary(stops, mockDrivers);
    expect(fastestStop).toBeNull();
  });
});

describe('StrategyTimeline', () => {
  it('renders timeline with driver rows', () => {
    render(<StrategyTimeline stints={mockStints} drivers={mockDrivers} totalLaps={57} />);
    expect(screen.getByLabelText('Tyre strategy timeline')).toBeInTheDocument();
  });

  it('shows empty state when no stints', () => {
    render(<StrategyTimeline stints={[]} drivers={mockDrivers} />);
    expect(screen.getByText(/No tyre strategy data available/)).toBeInTheDocument();
  });

  it('displays compound legend', () => {
    render(<StrategyTimeline stints={mockStints} drivers={mockDrivers} totalLaps={57} />);
    expect(screen.getByLabelText('Compound legend')).toBeInTheDocument();
    expect(screen.getByText('Soft')).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText('Hard')).toBeInTheDocument();
    expect(screen.getByText('Intermediate')).toBeInTheDocument();
    expect(screen.getByText('Wet')).toBeInTheDocument();
  });

  it('displays driver names', () => {
    render(<StrategyTimeline stints={mockStints} drivers={mockDrivers} totalLaps={57} />);
    expect(screen.getByText('VER')).toBeInTheDocument();
    expect(screen.getByText('HAM')).toBeInTheDocument();
    expect(screen.getByText('LEC')).toBeInTheDocument();
  });

  it('shows lap axis header', () => {
    render(<StrategyTimeline stints={mockStints} drivers={mockDrivers} totalLaps={57} />);
    expect(screen.getByText('Lap 1')).toBeInTheDocument();
    expect(screen.getByText('Lap 57')).toBeInTheDocument();
  });
});

describe('StrategyTimeline - groupStintsByDriver', () => {
  it('groups stints correctly by driver', () => {
    const groups = groupStintsByDriver(mockStints);
    expect(groups.get(1)?.length).toBe(3);
    expect(groups.get(44)?.length).toBe(3);
    expect(groups.get(16)?.length).toBe(2);
  });

  it('sorts stints within each group by stint_number', () => {
    const unsorted: StintData[] = [
      { driver_number: 1, stint_number: 3, compound: 'HARD', lap_start: 36, lap_end: 57 },
      { driver_number: 1, stint_number: 1, compound: 'SOFT', lap_start: 1, lap_end: 15 },
      { driver_number: 1, stint_number: 2, compound: 'MEDIUM', lap_start: 16, lap_end: 35 },
    ];
    const groups = groupStintsByDriver(unsorted);
    const driver1 = groups.get(1)!;
    expect(driver1[0].stint_number).toBe(1);
    expect(driver1[1].stint_number).toBe(2);
    expect(driver1[2].stint_number).toBe(3);
  });

  it('handles empty input', () => {
    const groups = groupStintsByDriver([]);
    expect(groups.size).toBe(0);
  });
});

describe('StrategyTimeline - calculateTotalLaps', () => {
  it('returns max lap_end from all stints', () => {
    expect(calculateTotalLaps(mockStints)).toBe(57);
  });

  it('returns 1 when no stints', () => {
    expect(calculateTotalLaps([])).toBe(1);
  });

  it('handles stints with null lap_end', () => {
    const stints: StintData[] = [
      { driver_number: 1, stint_number: 1, compound: 'SOFT', lap_start: 1 },
    ];
    expect(calculateTotalLaps(stints)).toBe(1);
  });
});

describe('StintBar', () => {
  const stints: StintData[] = [
    { driver_number: 1, stint_number: 1, compound: 'SOFT', lap_start: 1, lap_end: 15 },
    { driver_number: 1, stint_number: 2, compound: 'MEDIUM', lap_start: 16, lap_end: 35 },
    { driver_number: 1, stint_number: 3, compound: 'HARD', lap_start: 36, lap_end: 57 },
  ];

  it('renders segments for each stint', () => {
    const { container } = render(<StintBar stints={stints} totalLaps={57} />);
    const segments = container.querySelectorAll('.stint-bar__segment');
    expect(segments.length).toBe(3);
  });

  it('applies correct compound colors', () => {
    const { container } = render(<StintBar stints={stints} totalLaps={57} />);
    const segments = container.querySelectorAll('.stint-bar__segment');
    expect((segments[0] as HTMLElement).style.backgroundColor).toBe('rgb(225, 6, 0)'); // SOFT red
    expect((segments[1] as HTMLElement).style.backgroundColor).toBe('rgb(245, 197, 24)'); // MEDIUM yellow
    expect((segments[2] as HTMLElement).style.backgroundColor).toBe('rgb(255, 255, 255)'); // HARD white
  });

  it('shows empty bar when no stints', () => {
    render(<StintBar stints={[]} totalLaps={57} />);
    expect(screen.getByLabelText('No stint data')).toBeInTheDocument();
  });

  it('shows empty bar when totalLaps is 0', () => {
    render(<StintBar stints={stints} totalLaps={0} />);
    expect(screen.getByLabelText('No stint data')).toBeInTheDocument();
  });

  it('has accessible aria-label on segments', () => {
    render(<StintBar stints={stints} totalLaps={57} />);
    expect(screen.getByLabelText('SOFT compound, laps 1 to 15')).toBeInTheDocument();
    expect(screen.getByLabelText('MEDIUM compound, laps 16 to 35')).toBeInTheDocument();
    expect(screen.getByLabelText('HARD compound, laps 36 to 57')).toBeInTheDocument();
  });

  it('displays compound initial letter in segment', () => {
    const { container } = render(<StintBar stints={stints} totalLaps={57} />);
    const segments = container.querySelectorAll('.stint-bar__segment');
    expect(segments[0].textContent).toBe('S');
    expect(segments[1].textContent).toBe('M');
    expect(segments[2].textContent).toBe('H');
  });
});

describe('StintBar - getCompoundColor', () => {
  it('returns correct colors for each compound', () => {
    expect(getCompoundColor('SOFT')).toBe('#e10600');
    expect(getCompoundColor('MEDIUM')).toBe('#f5c518');
    expect(getCompoundColor('HARD')).toBe('#ffffff');
    expect(getCompoundColor('INTERMEDIATE')).toBe('#4eb85f');
    expect(getCompoundColor('WET')).toBe('#0080ff');
  });

  it('is case-insensitive', () => {
    expect(getCompoundColor('soft')).toBe('#e10600');
    expect(getCompoundColor('Medium')).toBe('#f5c518');
    expect(getCompoundColor('HARD')).toBe('#ffffff');
  });

  it('returns fallback for unknown compound', () => {
    expect(getCompoundColor('HYPERSOFT')).toBe('#888888');
    expect(getCompoundColor(undefined)).toBe('#888888');
  });
});

describe('StintBar - getCompoundTextColor', () => {
  it('returns dark text for light backgrounds', () => {
    expect(getCompoundTextColor('HARD')).toBe('#000000');
    expect(getCompoundTextColor('MEDIUM')).toBe('#000000');
  });

  it('returns light text for dark backgrounds', () => {
    expect(getCompoundTextColor('SOFT')).toBe('#ffffff');
    expect(getCompoundTextColor('WET')).toBe('#ffffff');
    expect(getCompoundTextColor('INTERMEDIATE')).toBe('#ffffff');
  });

  it('returns white for unknown compound', () => {
    expect(getCompoundTextColor(undefined)).toBe('#ffffff');
  });
});

describe('StintBar - COMPOUND_COLORS', () => {
  it('contains all five F1 tyre compounds', () => {
    expect(Object.keys(COMPOUND_COLORS)).toHaveLength(5);
    expect(COMPOUND_COLORS).toHaveProperty('SOFT');
    expect(COMPOUND_COLORS).toHaveProperty('MEDIUM');
    expect(COMPOUND_COLORS).toHaveProperty('HARD');
    expect(COMPOUND_COLORS).toHaveProperty('INTERMEDIATE');
    expect(COMPOUND_COLORS).toHaveProperty('WET');
  });
});
