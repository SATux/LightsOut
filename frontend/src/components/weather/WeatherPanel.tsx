import { useState, useMemo } from 'react';
import { useWeather } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { WeatherChart } from './WeatherChart';
import type { WeatherData } from '../../api/types';

export type WeatherViewMode = 'summary' | 'chart';

/** Returns the most recent weather reading from the dataset. */
export function getLatestWeather(data: WeatherData[]): WeatherData | null {
  if (data.length === 0) return null;
  return data.reduce((latest, item) =>
    item.date > latest.date ? item : latest
  );
}

/** Formats wind direction degrees into a cardinal compass direction. */
export function formatWindDirection(degrees: number | undefined): string {
  if (degrees === undefined || degrees === null) return 'N/A';
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(degrees / 45) % 8;
  return directions[index];
}

export function WeatherPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const sessionKey = currentSession?.session_key ?? 0;

  const [viewMode, setViewMode] = useState<WeatherViewMode>('summary');

  const { data: weatherData, loading, error } = useWeather({ session_key: sessionKey });

  const weatherArray = useMemo(() => weatherData ?? [], [weatherData]);
  const latestWeather = useMemo(() => getLatestWeather(weatherArray), [weatherArray]);

  return (
    <div className="weather-panel" aria-label="Weather Panel">
      {/* Controls */}
      <div className="weather-controls" role="toolbar" aria-label="Weather view controls">
        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            onClick={() => setViewMode('summary')}
            className={viewMode === 'summary' ? 'active' : ''}
            aria-pressed={viewMode === 'summary'}
          >
            Current
          </button>
          <button
            onClick={() => setViewMode('chart')}
            className={viewMode === 'chart' ? 'active' : ''}
            aria-pressed={viewMode === 'chart'}
          >
            History
          </button>
        </div>
      </div>

      {/* Loading/Error states */}
      {loading && <div className="weather-loading" role="status">Loading weather data...</div>}
      {error && <div className="weather-error" role="alert">Error: {error}</div>}

      {/* Summary View */}
      {!loading && !error && viewMode === 'summary' && (
        <WeatherSummary weather={latestWeather} />
      )}

      {/* Chart View */}
      {!loading && !error && viewMode === 'chart' && (
        <WeatherChart data={weatherArray} />
      )}
    </div>
  );
}

interface WeatherSummaryProps {
  weather: WeatherData | null;
}

function WeatherSummary({ weather }: WeatherSummaryProps) {
  if (!weather) {
    return (
      <div className="weather-empty" role="status">
        No weather data available for this session.
      </div>
    );
  }

  return (
    <div className="weather-summary" aria-label="Current weather conditions">
      <div className="weather-grid">
        <WeatherCard
          label="Air Temp"
          value={weather.air_temperature != null ? `${weather.air_temperature.toFixed(1)}°C` : 'N/A'}
          icon="🌡️"
        />
        <WeatherCard
          label="Track Temp"
          value={weather.track_temperature != null ? `${weather.track_temperature.toFixed(1)}°C` : 'N/A'}
          icon="🛣️"
        />
        <WeatherCard
          label="Humidity"
          value={weather.humidity != null ? `${weather.humidity.toFixed(0)}%` : 'N/A'}
          icon="💧"
        />
        <WeatherCard
          label="Wind"
          value={weather.wind_speed != null ? `${weather.wind_speed.toFixed(1)} m/s` : 'N/A'}
          subtitle={formatWindDirection(weather.wind_direction)}
          icon="💨"
        />
        <WeatherCard
          label="Pressure"
          value={weather.pressure != null ? `${weather.pressure.toFixed(0)} mbar` : 'N/A'}
          icon="🔽"
        />
        <WeatherCard
          label="Rainfall"
          value={weather.rainfall ? 'Yes' : 'No'}
          icon={weather.rainfall ? '🌧️' : '☀️'}
        />
      </div>
    </div>
  );
}

interface WeatherCardProps {
  label: string;
  value: string;
  icon: string;
  subtitle?: string;
}

function WeatherCard({ label, value, icon, subtitle }: WeatherCardProps) {
  return (
    <div className="weather-card" aria-label={`${label}: ${value}`}>
      <span className="weather-card-icon" aria-hidden="true">{icon}</span>
      <span className="weather-card-label">{label}</span>
      <span className="weather-card-value">{value}</span>
      {subtitle && <span className="weather-card-subtitle">{subtitle}</span>}
    </div>
  );
}
