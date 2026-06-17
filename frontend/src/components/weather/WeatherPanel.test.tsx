import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeatherPanel, getLatestWeather, formatWindDirection } from './WeatherPanel';
import { WeatherChart, buildWeatherChartData, WEATHER_PARAM_CONFIG, ALL_WEATHER_PARAMS } from './WeatherChart';
import type { WeatherData } from '../../api/types';

// Mock hooks
const mockWeatherData: WeatherData[] = [
  {
    date: '2024-03-24T14:00:00Z',
    air_temperature: 22.5,
    track_temperature: 38.2,
    humidity: 45,
    wind_speed: 3.2,
    wind_direction: 180,
    pressure: 1013,
    rainfall: false,
  },
  {
    date: '2024-03-24T14:30:00Z',
    air_temperature: 23.1,
    track_temperature: 40.5,
    humidity: 42,
    wind_speed: 4.1,
    wind_direction: 225,
    pressure: 1012,
    rainfall: false,
  },
  {
    date: '2024-03-24T15:00:00Z',
    air_temperature: 21.8,
    track_temperature: 36.7,
    humidity: 65,
    wind_speed: 5.6,
    wind_direction: 270,
    pressure: 1010,
    rainfall: true,
  },
];

vi.mock('../../api/hooks', () => ({
  useWeather: vi.fn(() => ({
    data: mockWeatherData,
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
  Line: ({ dataKey }: { dataKey: string }) => <div data-testid={`chart-line-${dataKey}`} />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('WeatherPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    render(<WeatherPanel />);
    expect(screen.getByLabelText('Weather Panel')).toBeInTheDocument();
  });

  it('displays Current and History toggle buttons', () => {
    render(<WeatherPanel />);
    expect(screen.getByRole('button', { name: /current/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /history/i })).toBeInTheDocument();
  });

  it('defaults to summary view', () => {
    render(<WeatherPanel />);
    const summaryBtn = screen.getByRole('button', { name: /current/i });
    expect(summaryBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to chart view when History is clicked', () => {
    render(<WeatherPanel />);
    const chartBtn = screen.getByRole('button', { name: /history/i });
    fireEvent.click(chartBtn);
    expect(chartBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('displays current weather conditions in summary mode', () => {
    render(<WeatherPanel />);
    // Latest data point is the one from 15:00:00 (rainfall true)
    expect(screen.getByLabelText(/Air Temp/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Track Temp/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Humidity/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Wind/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Pressure/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Rainfall/)).toBeInTheDocument();
  });

  it('displays the most recent weather values', () => {
    render(<WeatherPanel />);
    // Latest: air_temperature=21.8, track_temperature=36.7, humidity=65, wind_speed=5.6, rainfall=true
    expect(screen.getByText('21.8°C')).toBeInTheDocument();
    expect(screen.getByText('36.7°C')).toBeInTheDocument();
    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('5.6 m/s')).toBeInTheDocument();
    expect(screen.getByText('1010 mbar')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument(); // Rainfall
  });

  it('shows wind direction as cardinal direction', () => {
    render(<WeatherPanel />);
    // wind_direction: 270 -> 'W'
    expect(screen.getByText('W')).toBeInTheDocument();
  });

  it('renders weather chart in history view', () => {
    render(<WeatherPanel />);
    fireEvent.click(screen.getByRole('button', { name: /history/i }));
    expect(screen.getByLabelText('Weather history chart')).toBeInTheDocument();
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });

  it('shows loading state', async () => {
    const { useWeather } = await import('../../api/hooks');
    vi.mocked(useWeather).mockReturnValueOnce({
      data: null,
      loading: true,
      error: null,
      refetch: vi.fn(),
    });
    render(<WeatherPanel />);
    expect(screen.getByText('Loading weather data...')).toBeInTheDocument();
  });

  it('shows error state', async () => {
    const { useWeather } = await import('../../api/hooks');
    vi.mocked(useWeather).mockReturnValueOnce({
      data: null,
      loading: false,
      error: 'Network error',
      refetch: vi.fn(),
    });
    render(<WeatherPanel />);
    expect(screen.getByText('Error: Network error')).toBeInTheDocument();
  });

  it('shows empty state when no weather data', async () => {
    const { useWeather } = await import('../../api/hooks');
    vi.mocked(useWeather).mockReturnValueOnce({
      data: [],
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<WeatherPanel />);
    expect(screen.getByText(/No weather data available/)).toBeInTheDocument();
  });
});

describe('getLatestWeather', () => {
  it('returns null for empty array', () => {
    expect(getLatestWeather([])).toBeNull();
  });

  it('returns the most recent entry by date', () => {
    const result = getLatestWeather(mockWeatherData);
    expect(result?.date).toBe('2024-03-24T15:00:00Z');
    expect(result?.air_temperature).toBe(21.8);
  });

  it('works with single entry', () => {
    const single: WeatherData[] = [
      { date: '2024-01-01T00:00:00Z', air_temperature: 10, track_temperature: 15, humidity: 50, wind_speed: 2, wind_direction: 0, pressure: 1000, rainfall: false },
    ];
    const result = getLatestWeather(single);
    expect(result?.date).toBe('2024-01-01T00:00:00Z');
  });

  it('handles out-of-order dates', () => {
    const unordered: WeatherData[] = [
      { date: '2024-03-24T15:00:00Z', air_temperature: 21, track_temperature: 36, humidity: 65, wind_speed: 5, wind_direction: 270, pressure: 1010, rainfall: true },
      { date: '2024-03-24T14:00:00Z', air_temperature: 22, track_temperature: 38, humidity: 45, wind_speed: 3, wind_direction: 180, pressure: 1013, rainfall: false },
      { date: '2024-03-24T16:00:00Z', air_temperature: 20, track_temperature: 34, humidity: 70, wind_speed: 6, wind_direction: 315, pressure: 1008, rainfall: true },
    ];
    const result = getLatestWeather(unordered);
    expect(result?.date).toBe('2024-03-24T16:00:00Z');
  });
});

describe('formatWindDirection', () => {
  it('returns N for 0 degrees', () => {
    expect(formatWindDirection(0)).toBe('N');
  });

  it('returns NE for 45 degrees', () => {
    expect(formatWindDirection(45)).toBe('NE');
  });

  it('returns E for 90 degrees', () => {
    expect(formatWindDirection(90)).toBe('E');
  });

  it('returns SE for 135 degrees', () => {
    expect(formatWindDirection(135)).toBe('SE');
  });

  it('returns S for 180 degrees', () => {
    expect(formatWindDirection(180)).toBe('S');
  });

  it('returns SW for 225 degrees', () => {
    expect(formatWindDirection(225)).toBe('SW');
  });

  it('returns W for 270 degrees', () => {
    expect(formatWindDirection(270)).toBe('W');
  });

  it('returns NW for 315 degrees', () => {
    expect(formatWindDirection(315)).toBe('NW');
  });

  it('returns N for 360 degrees (wraps around)', () => {
    expect(formatWindDirection(360)).toBe('N');
  });

  it('returns N/A for undefined', () => {
    expect(formatWindDirection(undefined)).toBe('N/A');
  });
});

describe('WeatherChart', () => {
  it('shows empty state when no data', () => {
    render(<WeatherChart data={[]} />);
    expect(screen.getByText(/No weather history data available/)).toBeInTheDocument();
  });

  it('renders chart with data', () => {
    render(<WeatherChart data={mockWeatherData} />);
    expect(screen.getByTestId('line-chart')).toBeInTheDocument();
  });

  it('renders parameter toggle buttons', () => {
    render(<WeatherChart data={mockWeatherData} />);
    for (const param of ALL_WEATHER_PARAMS) {
      const config = WEATHER_PARAM_CONFIG[param];
      expect(screen.getByRole('button', { name: config.label })).toBeInTheDocument();
    }
  });

  it('defaults to air temp and track temp selected', () => {
    render(<WeatherChart data={mockWeatherData} />);
    expect(screen.getByTestId('chart-line-air_temperature')).toBeInTheDocument();
    expect(screen.getByTestId('chart-line-track_temperature')).toBeInTheDocument();
  });

  it('toggles parameter on click', () => {
    render(<WeatherChart data={mockWeatherData} />);
    // Add humidity
    const humidityBtn = screen.getByRole('button', { name: /humidity/i });
    fireEvent.click(humidityBtn);
    expect(screen.getByTestId('chart-line-humidity')).toBeInTheDocument();
  });

  it('does not allow deselecting the last parameter', () => {
    render(<WeatherChart data={mockWeatherData} defaultParams={['humidity']} />);
    // Only humidity is selected, try to deselect it
    const humidityBtn = screen.getByRole('button', { name: /humidity/i });
    fireEvent.click(humidityBtn);
    // Should still be present
    expect(screen.getByTestId('chart-line-humidity')).toBeInTheDocument();
  });

  it('uses custom default params when provided', () => {
    render(<WeatherChart data={mockWeatherData} defaultParams={['wind_speed', 'pressure']} />);
    expect(screen.getByTestId('chart-line-wind_speed')).toBeInTheDocument();
    expect(screen.getByTestId('chart-line-pressure')).toBeInTheDocument();
  });
});

describe('buildWeatherChartData', () => {
  it('returns empty for empty input', () => {
    expect(buildWeatherChartData([])).toEqual([]);
  });

  it('sorts data by date ascending', () => {
    const unordered: WeatherData[] = [
      { date: '2024-03-24T15:00:00Z', air_temperature: 21, track_temperature: 36, humidity: 65, wind_speed: 5, wind_direction: 270, pressure: 1010, rainfall: true },
      { date: '2024-03-24T14:00:00Z', air_temperature: 22, track_temperature: 38, humidity: 45, wind_speed: 3, wind_direction: 180, pressure: 1013, rainfall: false },
    ];
    const result = buildWeatherChartData(unordered);
    expect(result[0].date).toBe('2024-03-24T14:00:00Z');
    expect(result[1].date).toBe('2024-03-24T15:00:00Z');
  });

  it('maps all weather parameters correctly', () => {
    const result = buildWeatherChartData(mockWeatherData);
    expect(result.length).toBe(3);
    expect(result[0].air_temperature).toBe(22.5);
    expect(result[0].track_temperature).toBe(38.2);
    expect(result[0].humidity).toBe(45);
    expect(result[0].wind_speed).toBe(3.2);
    expect(result[0].pressure).toBe(1013);
  });

  it('extracts time labels from ISO dates', () => {
    const result = buildWeatherChartData(mockWeatherData);
    expect(result[0].timeLabel).toBe('14:00');
    expect(result[1].timeLabel).toBe('14:30');
    expect(result[2].timeLabel).toBe('15:00');
  });

  it('handles null weather values as undefined', () => {
    const dataWithNulls: WeatherData[] = [
      { date: '2024-03-24T14:00:00Z', air_temperature: undefined, track_temperature: undefined, humidity: undefined, wind_speed: undefined, wind_direction: undefined, pressure: undefined, rainfall: false },
    ];
    const result = buildWeatherChartData(dataWithNulls);
    expect(result[0].air_temperature).toBeUndefined();
    expect(result[0].track_temperature).toBeUndefined();
    expect(result[0].humidity).toBeUndefined();
  });
});
