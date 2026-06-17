import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DriverList, computeDriverSummary, formatLapTime } from './DriverList';
import type { DriverInfo, LapData, PitStopData, PositionData } from '../../api/types';

// Mock API hooks
const mockUseDrivers = vi.fn();
const mockUseLaps = vi.fn();
const mockUsePitStops = vi.fn();
const mockUsePositions = vi.fn();

vi.mock('../../api/hooks', () => ({
  useDrivers: (...args: unknown[]) => mockUseDrivers(...args),
  useLaps: (...args: unknown[]) => mockUseLaps(...args),
  usePitStops: (...args: unknown[]) => mockUsePitStops(...args),
  usePositions: (...args: unknown[]) => mockUsePositions(...args),
}));

vi.mock('../../store/sessionStore', () => ({
  useSessionStore: () => ({
    currentSession: { session_key: 9159 },
  }),
}));

const mockDrivers: DriverInfo[] = [
  {
    driver_number: 1,
    full_name: 'Max Verstappen',
    name_acronym: 'VER',
    team_name: 'Red Bull Racing',
    team_colour: '3671C6',
    country_code: 'NED',
    headshot_url: 'https://example.com/verstappen.png',
  },
  {
    driver_number: 44,
    full_name: 'Lewis Hamilton',
    name_acronym: 'HAM',
    team_name: 'Mercedes',
    team_colour: '27F4D2',
    country_code: 'GBR',
    headshot_url: 'https://example.com/hamilton.png',
  },
  {
    driver_number: 16,
    full_name: 'Charles Leclerc',
    name_acronym: 'LEC',
    team_name: 'Ferrari',
    team_colour: 'E8002D',
    country_code: 'MON',
    headshot_url: null as unknown as string,
  },
];

const mockLaps: LapData[] = [
  { driver_number: 1, lap_number: 1, lap_duration: 92.456, duration_sector_1: 28.1, duration_sector_2: 33.2, duration_sector_3: 31.156, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 1, lap_number: 2, lap_duration: 90.123, duration_sector_1: 27.5, duration_sector_2: 32.8, duration_sector_3: 29.823, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
  { driver_number: 1, lap_number: 3, lap_duration: 89.500, duration_sector_1: 27.2, duration_sector_2: 32.5, duration_sector_3: 29.800, is_pit_out_lap: false, is_personal_best: false, is_valid: false },
  { driver_number: 44, lap_number: 1, lap_duration: 91.800, duration_sector_1: 28.0, duration_sector_2: 33.0, duration_sector_3: 30.800, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
  { driver_number: 44, lap_number: 2, lap_duration: 90.500, duration_sector_1: 27.8, duration_sector_2: 32.9, duration_sector_3: 29.800, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
];

const mockPitStops: PitStopData[] = [
  { driver_number: 1, date: '2024-03-02T15:20:00Z', pit_duration: 24.5, lap_number: 15 },
  { driver_number: 1, date: '2024-03-02T15:40:00Z', pit_duration: 23.8, lap_number: 30 },
  { driver_number: 44, date: '2024-03-02T15:22:00Z', pit_duration: 25.1, lap_number: 16 },
];

const mockPositions: PositionData[] = [
  { driver_number: 1, date: '2024-03-02T15:00:00Z', position: 3 },
  { driver_number: 1, date: '2024-03-02T15:30:00Z', position: 1 },
  { driver_number: 44, date: '2024-03-02T15:00:00Z', position: 2 },
  { driver_number: 44, date: '2024-03-02T15:30:00Z', position: 2 },
];

describe('formatLapTime', () => {
  it('returns dash for null', () => {
    expect(formatLapTime(null)).toBe('-');
  });

  it('formats time under 60 seconds without minutes', () => {
    expect(formatLapTime(45.678)).toBe('45.678');
  });

  it('formats time over 60 seconds with minutes', () => {
    expect(formatLapTime(90.123)).toBe('1:30.123');
  });

  it('pads seconds to 6 characters (including dot)', () => {
    expect(formatLapTime(61.5)).toBe('1:01.500');
  });
});

describe('computeDriverSummary', () => {
  it('computes best lap from valid laps only', () => {
    const summary = computeDriverSummary(1, mockLaps, mockPitStops, mockPositions);
    // Valid laps for driver 1: 92.456 and 90.123 (89.500 is invalid)
    expect(summary.bestLap).toBe(90.123);
  });

  it('computes latest position correctly', () => {
    const summary = computeDriverSummary(1, mockLaps, mockPitStops, mockPositions);
    // Latest position for driver 1 (by date) is P1
    expect(summary.position).toBe(1);
  });

  it('counts pit stops correctly', () => {
    const summary = computeDriverSummary(1, mockLaps, mockPitStops, mockPositions);
    expect(summary.pitStops).toBe(2);
  });

  it('counts total laps completed', () => {
    const summary = computeDriverSummary(1, mockLaps, mockPitStops, mockPositions);
    expect(summary.lapsCompleted).toBe(3);
  });

  it('computes best sector times from valid laps only', () => {
    const summary = computeDriverSummary(1, mockLaps, mockPitStops, mockPositions);
    // Valid laps: lap1 (28.1, 33.2, 31.156) and lap2 (27.5, 32.8, 29.823)
    expect(summary.bestSector1).toBe(27.5);
    expect(summary.bestSector2).toBe(32.8);
    expect(summary.bestSector3).toBe(29.823);
  });

  it('returns null values for driver with no data', () => {
    const summary = computeDriverSummary(99, mockLaps, mockPitStops, mockPositions);
    expect(summary.bestLap).toBeNull();
    expect(summary.position).toBeNull();
    expect(summary.pitStops).toBe(0);
    expect(summary.lapsCompleted).toBe(0);
    expect(summary.bestSector1).toBeNull();
    expect(summary.bestSector2).toBeNull();
    expect(summary.bestSector3).toBeNull();
  });
});

describe('DriverList component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLaps.mockReturnValue({ data: mockLaps });
    mockUsePitStops.mockReturnValue({ data: mockPitStops });
    mockUsePositions.mockReturnValue({ data: mockPositions });
  });

  it('shows loading skeleton when drivers are loading', () => {
    mockUseDrivers.mockReturnValue({ data: null, loading: true, error: null });

    render(<DriverList />);
    expect(screen.getByLabelText('Driver list loading')).toBeInTheDocument();
  });

  it('shows error message when driver fetch fails', () => {
    mockUseDrivers.mockReturnValue({ data: null, loading: false, error: 'API error' });

    render(<DriverList />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/API error/)).toBeInTheDocument();
  });

  it('shows empty state when no drivers', () => {
    mockUseDrivers.mockReturnValue({ data: [], loading: false, error: null });

    render(<DriverList />);
    expect(screen.getByText(/No driver data available/)).toBeInTheDocument();
  });

  it('renders driver cards with correct information', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    expect(screen.getByText('Max Verstappen')).toBeInTheDocument();
    expect(screen.getByText('VER')).toBeInTheDocument();
    expect(screen.getByText('Red Bull Racing')).toBeInTheDocument();
    expect(screen.getByText('NED')).toBeInTheDocument();

    expect(screen.getByText('Lewis Hamilton')).toBeInTheDocument();
    expect(screen.getByText('HAM')).toBeInTheDocument();
    expect(screen.getByText('Mercedes')).toBeInTheDocument();
  });

  it('applies team color to driver cards', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    const verstappenCard = screen.getByLabelText(/Max Verstappen/);
    expect(verstappenCard).toHaveStyle({ '--team-color': '#3671C6' });
  });

  it('shows headshot images when URL is available', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    const img = screen.getByAltText('Max Verstappen headshot') as HTMLImageElement;
    expect(img.src).toBe('https://example.com/verstappen.png');
  });

  it('shows placeholder when no headshot URL', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);
    // Leclerc has no headshot, should show acronym as placeholder
    const placeholders = screen.getAllByText('LEC');
    expect(placeholders.length).toBeGreaterThanOrEqual(1);
  });

  it('shows session summary panel when a driver card is clicked', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    fireEvent.click(screen.getByLabelText(/Max Verstappen/));

    // Session summary should appear
    expect(screen.getByLabelText(/Session summary for Max Verstappen/)).toBeInTheDocument();
    expect(screen.getByText('1:30.123')).toBeInTheDocument(); // best lap
    expect(screen.getByText('P1')).toBeInTheDocument(); // position
    expect(screen.getByText('2')).toBeInTheDocument(); // pit stops
    expect(screen.getByText('3')).toBeInTheDocument(); // laps completed
  });

  it('hides summary panel when clicking the same driver again', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    const card = screen.getByLabelText(/Max Verstappen/);
    fireEvent.click(card);
    expect(screen.getByLabelText(/Session summary for Max Verstappen/)).toBeInTheDocument();

    fireEvent.click(card);
    expect(screen.queryByLabelText(/Session summary for Max Verstappen/)).not.toBeInTheDocument();
  });

  it('supports keyboard interaction on driver cards', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);

    const card = screen.getByLabelText(/Max Verstappen/);
    fireEvent.keyDown(card, { key: 'Enter' });

    expect(screen.getByLabelText(/Session summary for Max Verstappen/)).toBeInTheDocument();
  });

  it('displays best sector times in the summary', () => {
    mockUseDrivers.mockReturnValue({ data: mockDrivers, loading: false, error: null });

    render(<DriverList />);
    fireEvent.click(screen.getByLabelText(/Max Verstappen/));

    // Best sectors for driver 1: S1=27.5, S2=32.8, S3=29.823
    expect(screen.getByText('27.500')).toBeInTheDocument();
    expect(screen.getByText('32.800')).toBeInTheDocument();
    expect(screen.getByText('29.823')).toBeInTheDocument();
  });
});
