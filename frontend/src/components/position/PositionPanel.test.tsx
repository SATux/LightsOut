import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PositionPanel } from './PositionPanel';
import {
  StandingsTable,
  getCurrentPositions,
  getPositionChange,
  getLatestIntervals,
  getDriverLapCount,
} from './StandingsTable';
import { PositionChart, buildPositionChartData } from './PositionChart';
import type { PositionData, IntervalData, DriverInfo } from '../../api/types';

// Mock hooks
vi.mock('../../api/hooks', () => ({
  usePositions: vi.fn(() => ({
    data: mockPositions,
    loading: false,
    error: null,
    refetch: vi.fn(),
  })),
  useIntervals: vi.fn(() => ({
    data: mockIntervals,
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

const mockPositions: PositionData[] = [
  // Lap 1 positions
  { driver_number: 1, date: '2024-03-24T15:00:01Z', position: 1 },
  { driver_number: 44, date: '2024-03-24T15:00:01Z', position: 2 },
  { driver_number: 16, date: '2024-03-24T15:00:01Z', position: 3 },
  // Lap 2 positions - Hamilton overtakes Verstappen
  { driver_number: 1, date: '2024-03-24T15:01:30Z', position: 2 },
  { driver_number: 44, date: '2024-03-24T15:01:30Z', position: 1 },
  { driver_number: 16, date: '2024-03-24T15:01:30Z', position: 3 },
];

const mockIntervals: IntervalData[] = [
  { driver_number: 44, date: '2024-03-24T15:01:30Z', gap_to_leader: 0, interval_to_ahead: 0 },
  { driver_number: 1, date: '2024-03-24T15:01:30Z', gap_to_leader: 1.234, interval_to_ahead: 1.234 },
  { driver_number: 16, date: '2024-03-24T15:01:30Z', gap_to_leader: 3.567, interval_to_ahead: 2.333 },
];

describe('PositionPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<PositionPanel />);
    expect(screen.getByLabelText('Position and Interval Panel')).toBeInTheDocument();
  });

  it('displays Standings and Position Chart toggle buttons', () => {
    render(<PositionPanel />);
    expect(screen.getByRole('button', { name: /standings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /position chart/i })).toBeInTheDocument();
  });

  it('defaults to table (standings) view', () => {
    render(<PositionPanel />);
    const tableBtn = screen.getByRole('button', { name: /standings/i });
    expect(tableBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to chart view', () => {
    render(<PositionPanel />);
    const chartBtn = screen.getByRole('button', { name: /position chart/i });
    fireEvent.click(chartBtn);
    expect(chartBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders standings table in table mode', () => {
    render(<PositionPanel />);
    expect(screen.getByLabelText('Race standings table')).toBeInTheDocument();
  });

  it('renders position chart in chart mode', () => {
    render(<PositionPanel />);
    fireEvent.click(screen.getByRole('button', { name: /position chart/i }));
    expect(screen.getByLabelText('Position evolution chart')).toBeInTheDocument();
  });
});

describe('StandingsTable', () => {
  it('renders table with correct column headers', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    expect(screen.getByText('Pos')).toBeInTheDocument();
    expect(screen.getByText('Driver')).toBeInTheDocument();
    expect(screen.getByText('Gap to Leader')).toBeInTheDocument();
    expect(screen.getByText('Gap to Ahead')).toBeInTheDocument();
    expect(screen.getByText('Laps')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
  });

  it('shows drivers sorted by current position', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    const rows = screen.getAllByRole('row');
    // Header + 3 data rows
    expect(rows.length).toBe(4);
    // First data row should be P1 (Hamilton after overtake)
    expect(rows[1]).toHaveAttribute('aria-label', 'Position 1: HAM');
    expect(rows[2]).toHaveAttribute('aria-label', 'Position 2: VER');
    expect(rows[3]).toHaveAttribute('aria-label', 'Position 3: LEC');
  });

  it('shows green gained indicator when position improved', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    // Hamilton gained position (2 -> 1)
    expect(screen.getByLabelText('Position gained')).toBeInTheDocument();
  });

  it('shows red lost indicator when position dropped', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    // Verstappen lost position (1 -> 2)
    expect(screen.getByLabelText('Position lost')).toBeInTheDocument();
  });

  it('displays gap to leader', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    // Leader shows "LEADER" in both gap columns (gap_to_leader=0 and interval_to_ahead=0)
    expect(screen.getAllByText('LEADER').length).toBe(2);
    // VER has gap_to_leader=1.234 and interval_to_ahead=1.234 (same value in both columns)
    expect(screen.getAllByText('+1.234').length).toBe(2);
    expect(screen.getByText('+3.567')).toBeInTheDocument();
  });

  it('displays gap to ahead', () => {
    render(<StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />);
    expect(screen.getByText('+2.333')).toBeInTheDocument();
  });

  it('shows empty state when no data', () => {
    render(<StandingsTable positions={[]} intervals={[]} drivers={mockDrivers} />);
    expect(screen.getByText(/No position data available/)).toBeInTheDocument();
  });

  it('shows retired status', () => {
    render(
      <StandingsTable
        positions={mockPositions}
        intervals={mockIntervals}
        drivers={mockDrivers}
        retiredDrivers={[16]}
      />
    );
    expect(screen.getByLabelText('Retired')).toBeInTheDocument();
  });

  it('shows pit status', () => {
    render(
      <StandingsTable
        positions={mockPositions}
        intervals={mockIntervals}
        drivers={mockDrivers}
        pitStops={[{ driver_number: 1, date: '2024-03-24T15:01:30Z' }]}
      />
    );
    expect(screen.getByLabelText('In pit lane')).toBeInTheDocument();
  });

  it('applies team color to driver name', () => {
    const { container } = render(
      <StandingsTable positions={mockPositions} intervals={mockIntervals} drivers={mockDrivers} />
    );
    const driverCells = container.querySelectorAll('.driver-cell');
    // Hamilton (first) should have color #27F4D2
    expect(driverCells[0]).toHaveStyle({ color: '#27F4D2' });
  });
});

describe('StandingsTable - utility functions', () => {
  it('getCurrentPositions returns latest position per driver', () => {
    const result = getCurrentPositions(mockPositions);
    expect(result.get(1)).toBe(2); // Verstappen dropped to P2
    expect(result.get(44)).toBe(1); // Hamilton moved to P1
    expect(result.get(16)).toBe(3); // Leclerc stayed P3
  });

  it('getPositionChange detects gained position', () => {
    // Hamilton: 2 -> 1 (gained)
    expect(getPositionChange(mockPositions, 44)).toBe('gained');
  });

  it('getPositionChange detects lost position', () => {
    // Verstappen: 1 -> 2 (lost)
    expect(getPositionChange(mockPositions, 1)).toBe('lost');
  });

  it('getPositionChange detects unchanged position', () => {
    // Leclerc: 3 -> 3 (unchanged)
    expect(getPositionChange(mockPositions, 16)).toBe('unchanged');
  });

  it('getPositionChange returns unchanged for single entry', () => {
    const singlePos: PositionData[] = [
      { driver_number: 99, date: '2024-03-24T15:00:01Z', position: 5 },
    ];
    expect(getPositionChange(singlePos, 99)).toBe('unchanged');
  });

  it('getLatestIntervals returns most recent interval per driver', () => {
    const multiIntervals: IntervalData[] = [
      { driver_number: 1, date: '2024-03-24T15:00:00Z', gap_to_leader: 2.0, interval_to_ahead: 2.0 },
      { driver_number: 1, date: '2024-03-24T15:01:30Z', gap_to_leader: 1.234, interval_to_ahead: 1.234 },
    ];
    const result = getLatestIntervals(multiIntervals);
    expect(result.get(1)?.gap_to_leader).toBe(1.234);
  });

  it('getDriverLapCount uses laps data when available', () => {
    const laps = [
      { driver_number: 1, lap_number: 1 },
      { driver_number: 1, lap_number: 2 },
      { driver_number: 1, lap_number: 3 },
      { driver_number: 44, lap_number: 1 },
      { driver_number: 44, lap_number: 2 },
    ];
    const result = getDriverLapCount(mockPositions, laps);
    expect(result.get(1)).toBe(3);
    expect(result.get(44)).toBe(2);
  });

  it('getDriverLapCount falls back to position count', () => {
    const result = getDriverLapCount(mockPositions);
    expect(result.get(1)).toBe(2); // 2 position entries
    expect(result.get(44)).toBe(2);
  });
});

describe('PositionChart', () => {
  it('shows empty state when no data', () => {
    render(<PositionChart positions={[]} drivers={mockDrivers} />);
    expect(screen.getByText(/No position evolution data available/)).toBeInTheDocument();
  });

  it('renders chart with position data', () => {
    render(<PositionChart positions={mockPositions} drivers={mockDrivers} />);
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });

  it('renders a line per driver when no selection', () => {
    render(<PositionChart positions={mockPositions} drivers={mockDrivers} />);
    const lines = screen.getAllByTestId('chart-line');
    expect(lines.length).toBe(3); // All 3 drivers
  });

  it('renders lines only for selected drivers', () => {
    render(
      <PositionChart positions={mockPositions} drivers={mockDrivers} selectedDriverNumbers={[1, 44]} />
    );
    const lines = screen.getAllByTestId('chart-line');
    expect(lines.length).toBe(2);
  });
});

describe('buildPositionChartData', () => {
  it('returns empty for no positions', () => {
    const result = buildPositionChartData([], [1]);
    expect(result.chartData).toEqual([]);
    expect(result.maxLap).toBe(0);
  });

  it('returns empty for no drivers', () => {
    const result = buildPositionChartData(mockPositions, []);
    expect(result.chartData).toEqual([]);
    expect(result.maxLap).toBe(0);
  });

  it('builds correct chart data structure', () => {
    const result = buildPositionChartData(mockPositions, [1, 44]);
    expect(result.maxLap).toBe(2);
    expect(result.chartData.length).toBe(2);
    // Lap 1
    expect(result.chartData[0].lap).toBe(1);
    expect(result.chartData[0].driver_1).toBe(1); // VER P1 at lap 1
    expect(result.chartData[0].driver_44).toBe(2); // HAM P2 at lap 1
    // Lap 2
    expect(result.chartData[1].lap).toBe(2);
    expect(result.chartData[1].driver_1).toBe(2); // VER dropped to P2
    expect(result.chartData[1].driver_44).toBe(1); // HAM up to P1
  });

  it('handles drivers with different number of position entries', () => {
    const positions: PositionData[] = [
      { driver_number: 1, date: '2024-03-24T15:00:01Z', position: 1 },
      { driver_number: 1, date: '2024-03-24T15:01:30Z', position: 2 },
      { driver_number: 1, date: '2024-03-24T15:03:00Z', position: 2 },
      { driver_number: 44, date: '2024-03-24T15:00:01Z', position: 2 },
      { driver_number: 44, date: '2024-03-24T15:01:30Z', position: 1 },
    ];
    const result = buildPositionChartData(positions, [1, 44]);
    expect(result.maxLap).toBe(3);
    expect(result.chartData.length).toBe(3);
    // Driver 44 only has 2 entries, so lap 3 won't have driver_44
    expect(result.chartData[2].driver_44).toBeUndefined();
  });
});
