import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TelemetryPanel } from './TelemetryPanel';
import { TelemetryChart } from './TelemetryChart';
import { TelemetryTable } from './TelemetryTable';
import type { CarDataPoint } from '../../api/types';
import type { DriverSelection, TelemetryChannel } from './TelemetryChart';

// Mock the hooks
vi.mock('../../api/hooks', () => ({
  useTelemetry: vi.fn(() => ({
    data: mockTelemetryData,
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
  useLaps: vi.fn(() => ({
    data: mockLaps,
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

// Mock recharts to avoid SVG rendering issues in tests
vi.mock('recharts', () => ({
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="line-chart">{children}</div>,
  Line: () => <div data-testid="chart-line" />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Brush: () => <div />,
}));

const mockDrivers = [
  { driver_number: 1, full_name: 'Max Verstappen', name_acronym: 'VER', team_name: 'Red Bull', team_colour: '#3671C6' },
  { driver_number: 44, full_name: 'Lewis Hamilton', name_acronym: 'HAM', team_name: 'Mercedes', team_colour: '#27F4D2' },
  { driver_number: 16, full_name: 'Charles Leclerc', name_acronym: 'LEC', team_name: 'Ferrari', team_colour: '#E8002D' },
  { driver_number: 4, full_name: 'Lando Norris', name_acronym: 'NOR', team_name: 'McLaren', team_colour: '#FF8000' },
  { driver_number: 63, full_name: 'George Russell', name_acronym: 'RUS', team_name: 'Mercedes', team_colour: '#27F4D2' },
];

const mockLaps = [
  { driver_number: 1, lap_number: 1, lap_duration: 92.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 1, lap_number: 2, lap_duration: 91.2, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
  { driver_number: 44, lap_number: 1, lap_duration: 93.1, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
];

const mockTelemetryData: CarDataPoint[] = [
  { date: '2024-03-24T15:00:01Z', driver_number: 1, speed: 310, rpm: 12500, throttle: 100, brake: 0, drs: 12, n_gear: 8 },
  { date: '2024-03-24T15:00:02Z', driver_number: 1, speed: 315, rpm: 12800, throttle: 100, brake: 0, drs: 12, n_gear: 8 },
  { date: '2024-03-24T15:00:03Z', driver_number: 1, speed: 280, rpm: 11000, throttle: 50, brake: 30, drs: 0, n_gear: 7 },
  { date: '2024-03-24T15:00:01Z', driver_number: 44, speed: 305, rpm: 12400, throttle: 100, brake: 0, drs: 12, n_gear: 8 },
  { date: '2024-03-24T15:00:02Z', driver_number: 44, speed: 308, rpm: 12600, throttle: 95, brake: 0, drs: 12, n_gear: 8 },
];

describe('TelemetryPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<TelemetryPanel />);
    expect(screen.getByLabelText('Telemetry Panel')).toBeInTheDocument();
  });

  it('displays Chart and Table view toggle buttons', () => {
    render(<TelemetryPanel />);
    expect(screen.getByRole('button', { name: /chart/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /table/i })).toBeInTheDocument();
  });

  it('defaults to chart view', () => {
    render(<TelemetryPanel />);
    const chartBtn = screen.getByRole('button', { name: /chart/i });
    expect(chartBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('toggles between chart and table view', () => {
    render(<TelemetryPanel />);
    const tableBtn = screen.getByRole('button', { name: /table/i });
    fireEvent.click(tableBtn);
    expect(tableBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /chart/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('renders driver checkboxes', () => {
    render(<TelemetryPanel />);
    expect(screen.getByLabelText('Select VER')).toBeInTheDocument();
    expect(screen.getByLabelText('Select HAM')).toBeInTheDocument();
    expect(screen.getByLabelText('Select LEC')).toBeInTheDocument();
  });

  it('limits driver selection to max 4', () => {
    render(<TelemetryPanel />);
    // Select 4 drivers
    fireEvent.click(screen.getByLabelText('Select VER'));
    fireEvent.click(screen.getByLabelText('Select HAM'));
    fireEvent.click(screen.getByLabelText('Select LEC'));
    fireEvent.click(screen.getByLabelText('Select NOR'));

    // 5th driver checkbox should be disabled
    const rusCheckbox = screen.getByLabelText('Select RUS') as HTMLInputElement;
    expect(rusCheckbox.disabled).toBe(true);
  });

  it('renders lap selector dropdown', () => {
    render(<TelemetryPanel />);
    expect(screen.getByLabelText('Select lap number')).toBeInTheDocument();
    // Should have "All laps" option + lap 1 + lap 2
    const lapSelect = screen.getByLabelText('Select lap number') as HTMLSelectElement;
    expect(lapSelect.options.length).toBeGreaterThan(1);
  });

  it('renders channel selection buttons in chart mode', () => {
    render(<TelemetryPanel />);
    expect(screen.getByRole('button', { name: 'Speed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'RPM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Throttle' })).toBeInTheDocument();
  });

  it('hides channel selectors in table mode', () => {
    render(<TelemetryPanel />);
    fireEvent.click(screen.getByRole('button', { name: /table/i }));
    expect(screen.queryByLabelText('Select telemetry channels')).not.toBeInTheDocument();
  });

  it('renders Y-axis configuration in chart mode', () => {
    render(<TelemetryPanel />);
    expect(screen.getByLabelText('Left Y-Axis:')).toBeInTheDocument();
    expect(screen.getByLabelText('Right Y-Axis:')).toBeInTheDocument();
  });
});

describe('TelemetryChart', () => {
  const defaultProps = {
    data: mockTelemetryData,
    selectedDrivers: [
      { driverNumber: 1, name: 'VER', color: '#e10600' },
      { driverNumber: 44, name: 'HAM', color: '#1e88e5' },
    ] as DriverSelection[],
    selectedChannels: ['speed'] as TelemetryChannel[],
    leftYAxis: 'speed' as TelemetryChannel,
    rightYAxis: null,
  };

  it('renders chart with data', () => {
    render(<TelemetryChart {...defaultProps} />);
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });

  it('shows empty state when no data', () => {
    render(<TelemetryChart {...defaultProps} data={[]} />);
    expect(screen.getByText(/No telemetry data available/)).toBeInTheDocument();
  });

  it('renders empty state when no drivers match data', () => {
    render(
      <TelemetryChart
        {...defaultProps}
        selectedDrivers={[{ driverNumber: 99, name: 'TST', color: '#000' }]}
      />
    );
    expect(screen.getByText(/No telemetry data available/)).toBeInTheDocument();
  });
});

describe('TelemetryTable', () => {
  const drivers: DriverSelection[] = [
    { driverNumber: 1, name: 'VER', color: '#e10600' },
    { driverNumber: 44, name: 'HAM', color: '#1e88e5' },
  ];

  it('renders table with data', () => {
    render(<TelemetryTable data={mockTelemetryData} selectedDrivers={drivers} />);
    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  it('shows empty state when no matching data', () => {
    render(
      <TelemetryTable
        data={mockTelemetryData}
        selectedDrivers={[{ driverNumber: 99, name: 'TST', color: '#000' }]}
      />
    );
    expect(screen.getByText(/No telemetry data available/)).toBeInTheDocument();
  });

  it('displays correct column headers', () => {
    render(<TelemetryTable data={mockTelemetryData} selectedDrivers={drivers} />);
    // Date is the default sort column, so it includes the sort indicator
    expect(screen.getByText(/^Date/)).toBeInTheDocument();
    expect(screen.getByText('Driver')).toBeInTheDocument();
    expect(screen.getByText('Speed (km/h)')).toBeInTheDocument();
    expect(screen.getByText('RPM')).toBeInTheDocument();
  });

  it('supports sorting by clicking column headers', () => {
    render(<TelemetryTable data={mockTelemetryData} selectedDrivers={drivers} />);
    const speedHeader = screen.getByText('Speed (km/h)');
    fireEvent.click(speedHeader);
    // Should now show ascending indicator
    expect(speedHeader.textContent).toContain('▲');
    fireEvent.click(speedHeader);
    expect(speedHeader.textContent).toContain('▼');
  });

  it('shows pagination controls', () => {
    render(<TelemetryTable data={mockTelemetryData} selectedDrivers={drivers} />);
    expect(screen.getByLabelText('Previous page')).toBeInTheDocument();
    expect(screen.getByLabelText('Next page')).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of/)).toBeInTheDocument();
  });

  it('paginates data correctly', () => {
    // Create more data than page size
    const largeData: CarDataPoint[] = Array.from({ length: 60 }, (_, i) => ({
      date: `2024-03-24T15:00:${String(i).padStart(2, '0')}Z`,
      driver_number: 1,
      speed: 300 + i,
      rpm: 12000,
      throttle: 100,
      brake: 0,
      drs: 0,
      n_gear: 8,
    }));

    render(
      <TelemetryTable
        data={largeData}
        selectedDrivers={[{ driverNumber: 1, name: 'VER', color: '#e10600' }]}
        pageSize={50}
      />
    );
    expect(screen.getByText('Page 1 of 2 (60 rows)')).toBeInTheDocument();

    // Navigate to next page
    fireEvent.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('Page 2 of 2 (60 rows)')).toBeInTheDocument();
  });
});
