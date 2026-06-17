import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TimingPanel } from './TimingPanel';
import { LapTimesTable, getPersonalBests, getSessionBestLapTime, getSessionBestSectors, getPersonalBestSectors } from './LapTimesTable';
import { SectorSplits } from './SectorSplits';
import { LapTimeProgressionChart } from './LapTimeProgressionChart';
import type { LapData, DriverInfo } from '../../api/types';

// Mock hooks
vi.mock('../../api/hooks', () => ({
  useLaps: vi.fn(() => ({
    data: mockLaps,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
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

// Mock recharts
vi.mock('recharts', () => ({
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
  Line: () => <div data-testid="chart-line" />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const mockDrivers: DriverInfo[] = [
  { driver_number: 1, full_name: 'Max Verstappen', name_acronym: 'VER', team_name: 'Red Bull', team_colour: '3671C6', country_code: 'NL' },
  { driver_number: 44, full_name: 'Lewis Hamilton', name_acronym: 'HAM', team_name: 'Mercedes', team_colour: '27F4D2', country_code: 'GB' },
  { driver_number: 16, full_name: 'Charles Leclerc', name_acronym: 'LEC', team_name: 'Ferrari', team_colour: 'E8002D', country_code: 'MC' },
];

const mockLaps: LapData[] = [
  { driver_number: 1, lap_number: 1, lap_duration: 92.5, duration_sector_1: 28.1, duration_sector_2: 33.2, duration_sector_3: 31.2, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 1, lap_number: 2, lap_duration: 91.0, duration_sector_1: 27.8, duration_sector_2: 32.9, duration_sector_3: 30.3, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
  { driver_number: 1, lap_number: 3, lap_duration: 91.5, duration_sector_1: 28.0, duration_sector_2: 33.0, duration_sector_3: 30.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 44, lap_number: 1, lap_duration: 93.1, duration_sector_1: 28.5, duration_sector_2: 33.4, duration_sector_3: 31.2, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 44, lap_number: 2, lap_duration: 91.8, duration_sector_1: 28.0, duration_sector_2: 32.8, duration_sector_3: 31.0, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
  { driver_number: 16, lap_number: 1, lap_duration: 93.5, duration_sector_1: 28.8, duration_sector_2: 33.6, duration_sector_3: 31.1, is_pit_out_lap: false, is_personal_best: false, is_valid: false },
];

describe('TimingPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<TimingPanel />);
    expect(screen.getByLabelText('Lap Timing Panel')).toBeInTheDocument();
  });

  it('displays Table and Progression Chart toggle buttons', () => {
    render(<TimingPanel />);
    expect(screen.getByRole('button', { name: /table/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /progression chart/i })).toBeInTheDocument();
  });

  it('defaults to table view', () => {
    render(<TimingPanel />);
    const tableBtn = screen.getByRole('button', { name: /table/i });
    expect(tableBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows driver filter dropdown', () => {
    render(<TimingPanel />);
    expect(screen.getByLabelText('Filter by driver')).toBeInTheDocument();
  });

  it('switches to progression chart view', () => {
    render(<TimingPanel />);
    const chartBtn = screen.getByRole('button', { name: /progression chart/i });
    fireEvent.click(chartBtn);
    expect(chartBtn).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('LapTimesTable', () => {
  it('renders table with laps data', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('shows empty state when no laps', () => {
    render(<LapTimesTable laps={[]} drivers={mockDrivers} />);
    expect(screen.getByText(/No lap timing data available/)).toBeInTheDocument();
  });

  it('displays correct column headers', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    expect(screen.getByText(/^Driver/)).toBeInTheDocument();
    expect(screen.getByText(/^Lap(?! Time)/)).toBeInTheDocument();
    expect(screen.getByText(/^Lap Time/)).toBeInTheDocument();
    expect(screen.getByText(/^S1/)).toBeInTheDocument();
    expect(screen.getByText(/^S2/)).toBeInTheDocument();
    expect(screen.getByText(/^S3/)).toBeInTheDocument();
    expect(screen.getByText('Valid')).toBeInTheDocument();
  });

  it('sorts by clicking column header', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    const lapTimeHeader = screen.getByText(/^Lap Time/);
    fireEvent.click(lapTimeHeader);
    expect(lapTimeHeader.textContent).toContain('▲');
    fireEvent.click(lapTimeHeader);
    expect(lapTimeHeader.textContent).toContain('▼');
  });

  it('filters by driver', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} filterDriverNumber={1} />);
    // Only driver 1 laps should show (3 laps)
    const rows = screen.getAllByRole('row');
    // Header + 3 data rows
    expect(rows.length).toBe(4);
  });

  it('shows pagination', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    expect(screen.getByLabelText('Previous page')).toBeInTheDocument();
    expect(screen.getByLabelText('Next page')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();
  });

  it('displays invalid lap marker', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    expect(screen.getByLabelText('Invalid lap')).toBeInTheDocument();
  });

  it('applies session-best class to best lap time', () => {
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} />);
    // Best lap is 91.0 (driver 1, lap 2)
    // Find the cell with session best class
    const rows = screen.getAllByRole('row');
    // Second row (after header) should be lap 1, third row lap 2 (default sorted by lap_number)
    // With default sort by lap_number asc, order is: driver 1 lap 1, driver 44 lap 1, driver 16 lap 1, driver 1 lap 2, etc.
    const cells = rows[4]?.querySelectorAll('td'); // driver 1 lap 2 (4th data row in sorted order)
    if (cells) {
      // The lap_duration cell (index 2) should have session-best class
      expect(cells[2]?.className).toContain('session-best');
    }
  });

  it('calls onSelectLap when a row is clicked', () => {
    const onSelectLap = vi.fn();
    render(<LapTimesTable laps={mockLaps} drivers={mockDrivers} onSelectLap={onSelectLap} />);
    const rows = screen.getAllByRole('row');
    fireEvent.click(rows[1]); // First data row
    expect(onSelectLap).toHaveBeenCalledTimes(1);
  });
});

describe('LapTimesTable - utility functions', () => {
  it('getPersonalBests returns minimum lap time per driver', () => {
    const bests = getPersonalBests(mockLaps);
    expect(bests.get(1)).toBe(91.0);
    expect(bests.get(44)).toBe(91.8);
    // Driver 16 has invalid lap only
    expect(bests.has(16)).toBe(false);
  });

  it('getSessionBestLapTime returns overall best', () => {
    expect(getSessionBestLapTime(mockLaps)).toBe(91.0);
  });

  it('getSessionBestSectors returns best sector times across valid laps', () => {
    const bests = getSessionBestSectors(mockLaps);
    expect(bests.sector_1).toBe(27.8);
    expect(bests.sector_2).toBe(32.8);
    expect(bests.sector_3).toBe(30.3);
  });

  it('getPersonalBestSectors returns best per driver', () => {
    const bests = getPersonalBestSectors(mockLaps);
    expect(bests.get(1)?.sector_1).toBe(27.8);
    expect(bests.get(44)?.sector_2).toBe(32.8);
    expect(bests.has(16)).toBe(false); // invalid laps excluded
  });

  it('excludes invalid laps from personal bests', () => {
    const bests = getPersonalBests(mockLaps);
    expect(bests.has(16)).toBe(false);
  });
});

describe('SectorSplits', () => {
  const sessionBests = { sector_1: 27.8, sector_2: 32.8, sector_3: 30.3 };
  const personalBests = { sector_1: 27.8, sector_2: 32.9, sector_3: 30.3 };

  it('shows empty state when no lap selected', () => {
    render(<SectorSplits lap={null} />);
    expect(screen.getByText(/Select a lap to view sector splits/)).toBeInTheDocument();
  });

  it('displays sector times for selected lap', () => {
    const lap = mockLaps[0]; // Driver 1, Lap 1: S1=28.1, S2=33.2, S3=31.2
    render(<SectorSplits lap={lap} sessionBestSectors={sessionBests} personalBestSectors={personalBests} />);
    expect(screen.getByText('28.100')).toBeInTheDocument();
    expect(screen.getByText('33.200')).toBeInTheDocument();
    expect(screen.getByText('31.200')).toBeInTheDocument();
  });

  it('displays driver and lap info', () => {
    const lap = mockLaps[0];
    render(<SectorSplits lap={lap} />);
    expect(screen.getByText(/Driver #1 — Lap 1/)).toBeInTheDocument();
  });

  it('shows invalid badge for invalid laps', () => {
    const lap = mockLaps[5]; // Driver 16, invalid
    render(<SectorSplits lap={lap} />);
    expect(screen.getByLabelText('Invalid lap')).toBeInTheDocument();
  });

  it('applies session-best class when sector matches session best', () => {
    // Lap with sector_2 = 32.8 which is session best
    const lap = mockLaps[4]; // driver 44, lap 2: S2=32.8
    const { container } = render(
      <SectorSplits lap={lap} sessionBestSectors={sessionBests} personalBestSectors={{ sector_1: 28.0, sector_2: 32.8, sector_3: 31.0 }} />
    );
    const sessionBestCells = container.querySelectorAll('.sector-session-best');
    expect(sessionBestCells.length).toBeGreaterThan(0);
  });

  it('shows legend with color categories', () => {
    render(<SectorSplits lap={mockLaps[0]} />);
    expect(screen.getByText(/Session Best/)).toBeInTheDocument();
    expect(screen.getByText(/Personal Best/)).toBeInTheDocument();
    expect(screen.getByText(/Invalid/)).toBeInTheDocument();
  });
});

describe('LapTimeProgressionChart', () => {
  it('shows empty state when no drivers selected', () => {
    render(
      <LapTimeProgressionChart laps={mockLaps} drivers={mockDrivers} selectedDriverNumbers={[]} />
    );
    expect(screen.getByText(/Select drivers to view lap time progression/)).toBeInTheDocument();
  });

  it('renders chart when drivers selected', () => {
    render(
      <LapTimeProgressionChart laps={mockLaps} drivers={mockDrivers} selectedDriverNumbers={[1, 44]} />
    );
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });

  it('renders a line per selected driver', () => {
    render(
      <LapTimeProgressionChart laps={mockLaps} drivers={mockDrivers} selectedDriverNumbers={[1, 44]} />
    );
    const lines = screen.getAllByTestId('chart-line');
    expect(lines.length).toBe(2);
  });
});
