import { useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { WeatherData } from '../../api/types';

export type WeatherParameter =
  | 'air_temperature'
  | 'track_temperature'
  | 'humidity'
  | 'wind_speed'
  | 'pressure';

export const WEATHER_PARAM_CONFIG: Record<WeatherParameter, { label: string; unit: string; color: string }> = {
  air_temperature: { label: 'Air Temp', unit: '°C', color: '#ff7300' },
  track_temperature: { label: 'Track Temp', unit: '°C', color: '#e10600' },
  humidity: { label: 'Humidity', unit: '%', color: '#387908' },
  wind_speed: { label: 'Wind Speed', unit: 'm/s', color: '#8884d8' },
  pressure: { label: 'Pressure', unit: 'mbar', color: '#82ca9d' },
};

export const ALL_WEATHER_PARAMS: WeatherParameter[] = [
  'air_temperature',
  'track_temperature',
  'humidity',
  'wind_speed',
  'pressure',
];

export interface WeatherChartProps {
  data: WeatherData[];
  defaultParams?: WeatherParameter[];
}

export interface WeatherChartDataPoint {
  date: string;
  timeLabel: string;
  air_temperature?: number;
  track_temperature?: number;
  humidity?: number;
  wind_speed?: number;
  pressure?: number;
}

/** Transforms raw weather data into sorted chart-ready data points. */
export function buildWeatherChartData(data: WeatherData[]): WeatherChartDataPoint[] {
  return data
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => ({
      date: item.date,
      timeLabel: formatTimeLabel(item.date),
      air_temperature: item.air_temperature ?? undefined,
      track_temperature: item.track_temperature ?? undefined,
      humidity: item.humidity ?? undefined,
      wind_speed: item.wind_speed ?? undefined,
      pressure: item.pressure ?? undefined,
    }));
}

function formatTimeLabel(dateStr: string): string {
  if (dateStr.includes('T')) {
    return dateStr.split('T')[1]?.slice(0, 5) ?? dateStr;
  }
  return dateStr;
}

export function WeatherChart({ data, defaultParams }: WeatherChartProps) {
  const [selectedParams, setSelectedParams] = useState<WeatherParameter[]>(
    defaultParams ?? ['air_temperature', 'track_temperature']
  );

  const chartData = useMemo(() => buildWeatherChartData(data), [data]);

  const toggleParam = (param: WeatherParameter) => {
    setSelectedParams((prev) => {
      if (prev.includes(param)) {
        // Don't allow deselecting the last parameter
        if (prev.length === 1) return prev;
        return prev.filter((p) => p !== param);
      }
      return [...prev, param];
    });
  };

  if (chartData.length === 0) {
    return (
      <div className="weather-chart-empty" role="status" aria-label="No weather history available">
        <p>No weather history data available for this session.</p>
      </div>
    );
  }

  return (
    <div className="weather-chart" aria-label="Weather history chart">
      {/* Parameter selector */}
      <div className="weather-param-selector" role="group" aria-label="Weather parameter selection">
        {ALL_WEATHER_PARAMS.map((param) => {
          const config = WEATHER_PARAM_CONFIG[param];
          const isActive = selectedParams.includes(param);
          return (
            <button
              key={param}
              className={`param-toggle ${isActive ? 'active' : ''}`}
              onClick={() => toggleParam(param)}
              aria-pressed={isActive}
              style={{ borderColor: isActive ? config.color : undefined }}
            >
              {config.label}
            </button>
          );
        })}
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis
            dataKey="timeLabel"
            label={{ value: 'Time', position: 'insideBottom', offset: -5 }}
          />
          <YAxis />
          <Tooltip
            labelFormatter={(_label, payload) => {
              if (payload && payload.length > 0) {
                const firstEntry = payload[0] as { payload?: WeatherChartDataPoint };
                if (firstEntry?.payload) {
                  return firstEntry.payload.date;
                }
              }
              return '';
            }}
          />
          <Legend />
          {selectedParams.map((param) => {
            const config = WEATHER_PARAM_CONFIG[param];
            return (
              <Line
                key={param}
                type="monotone"
                dataKey={param}
                stroke={config.color}
                name={`${config.label} (${config.unit})`}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
