/**
 * LapTimeComparison component.
 * Cross-session lap time comparison chart enabling comparison of:
 * - Same driver at different races
 * - Same track across different years
 *
 * Uses the LineChart component for rendering with multi-series support.
 *
 * Implements Requirements 18.1, 18.2
 */

import { useState, useMemo, useEffect } from 'react';
import { LineChart } from '../common';
import type { SeriesConfig } from '../common/types';
import type { LapData } from '../../api/types';
import { get } from '../../api/client';
import type { APIResponse } from '../../api/types';
import { DataFreshnessIndicator, determineFreshnessLevel } from './DataFreshnessIndicator';
import './historical.css';

export interface ComparisonSession {
  sessionKey: number;
  label: string;
  color: string;
  isLive?: boolean;
  lastUpdated?: string;
}

export interface LapTimeComparisonProps {
  /** Sessions to compare. Each session is displayed as a separate line. */
  comparisonSessions?: ComparisonSession[];
  /** Filter by a specific driver number (for same driver across races) */
  driverNumber?: number;
}

const COMPARISON_COLORS = [
  '#e10600', // F1 Red
  '#00d2be', // Mercedes Teal
  '#0600ef', // Red Bull Blue
  '#ff8700', // McLaren Orange
  '#006f62', // Aston Martin Green
  '#2b4562', // AlphaTauri Navy
  '#b6babd', // Haas Grey
  '#900000', // Ferrari Dark
];

/**
 * Formats lap time in seconds to mm:ss.xxx format.
 */
export function formatLapTime(seconds: number | undefined): string {
  if (seconds === undefined || seconds === null || seconds <= 0) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins}:${secs.toFixed(3).padStart(6, '0')}`;
  }
  return secs.toFixed(3);
}

/**
 * Transforms lap data from multiple sessions into a chart-friendly format.
 * X-axis is lap number, Y-axis is lap time (seconds).
 * Each session becomes a series keyed by its label.
 */
export function buildComparisonData(
  lapDataMap: Map<number, LapData[]>,
  comparisonSessions: ComparisonSession[]
): Record<string, unknown>[] {
  if (comparisonSessions.length === 0) return [];

  // Find the max lap number across all sessions
  let maxLap = 0;
  for (const laps of lapDataMap.values()) {
    for (const lap of laps) {
      if (lap.lap_number > maxLap) maxLap = lap.lap_number;
    }
  }

  if (maxLap === 0) return [];

  const dataPoints: Record<string, unknown>[] = [];

  for (let lapNum = 1; lapNum <= maxLap; lapNum++) {
    const point: Record<string, unknown> = { lap: lapNum };

    for (const cs of comparisonSessions) {
      const sessionLaps = lapDataMap.get(cs.sessionKey);
      if (sessionLaps) {
        const lapEntry = sessionLaps.find((l) => l.lap_number === lapNum);
        if (lapEntry && lapEntry.lap_duration && lapEntry.lap_duration > 0) {
          point[cs.label] = lapEntry.lap_duration;
        }
      }
    }

    // Only include data points that have at least one session's data
    const hasData = comparisonSessions.some((cs) => point[cs.label] !== undefined);
    if (hasData) {
      dataPoints.push(point);
    }
  }

  return dataPoints;
}

/**
 * Custom hook to fetch laps for multiple sessions without violating hook rules.
 * Fetches lap data for each comparison session using direct API calls.
 */
function useComparisonLaps(
  comparisonSessions: ComparisonSession[],
  driverNumber?: number
) {
  const [lapDataMap, setLapDataMap] = useState<Map<number, LapData[]>>(new Map());
  const [loading, setLoading] = useState(false);

  // Create a stable key from session keys and driver
  const sessionsKey = comparisonSessions.map((cs) => cs.sessionKey).join(',');

  useEffect(() => {
    if (comparisonSessions.length === 0) {
      setLapDataMap(new Map());
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function fetchAll() {
      const map = new Map<number, LapData[]>();

      await Promise.all(
        comparisonSessions.map(async (cs) => {
          try {
            const params: Record<string, unknown> = { session_key: cs.sessionKey };
            if (driverNumber) params.driver_number = driverNumber;
            const response: APIResponse<LapData> = await get<LapData>('/api/laps', params);
            if (!cancelled && response.data) {
              const validLaps = response.data.filter(
                (lap) => lap.lap_duration && lap.lap_duration > 0 && lap.is_valid
              );
              map.set(cs.sessionKey, validLaps);
            }
          } catch {
            // If a session fails, just skip it
            if (!cancelled) {
              map.set(cs.sessionKey, []);
            }
          }
        })
      );

      if (!cancelled) {
        setLapDataMap(map);
        setLoading(false);
      }
    }

    fetchAll();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionsKey, driverNumber]);

  return { lapDataMap, loading };
}

export function LapTimeComparison({
  comparisonSessions = [],
  driverNumber,
}: LapTimeComparisonProps) {
  const { lapDataMap, loading } = useComparisonLaps(comparisonSessions, driverNumber);

  const chartData = useMemo(
    () => buildComparisonData(lapDataMap, comparisonSessions),
    [lapDataMap, comparisonSessions]
  );

  const series: SeriesConfig[] = useMemo(
    () =>
      comparisonSessions.map((cs, idx) => ({
        dataKey: cs.label,
        name: cs.label,
        color: cs.color || COMPARISON_COLORS[idx % COMPARISON_COLORS.length],
        yAxisId: 'left' as const,
      })),
    [comparisonSessions]
  );

  if (comparisonSessions.length === 0) {
    return (
      <div className="lap-comparison lap-comparison--empty" aria-label="Lap time comparison">
        <p className="lap-comparison__placeholder">
          Select sessions to compare lap times. Add sessions using the search above.
        </p>
      </div>
    );
  }

  return (
    <div className="lap-comparison" aria-label="Cross-session lap time comparison">
      {/* Freshness indicators for each compared session */}
      <div className="lap-comparison__freshness" role="group" aria-label="Data freshness indicators">
        {comparisonSessions.map((cs) => (
          <div key={cs.sessionKey} className="lap-comparison__freshness-item">
            <span
              className="lap-comparison__color-swatch"
              style={{ backgroundColor: cs.color }}
              aria-hidden="true"
            />
            <span className="lap-comparison__session-label">{cs.label}</span>
            <DataFreshnessIndicator
              level={determineFreshnessLevel(cs.isLive ?? false, cs.lastUpdated)}
              lastUpdated={cs.lastUpdated}
            />
          </div>
        ))}
      </div>

      {loading && (
        <div className="lap-comparison__loading" aria-busy="true">
          Loading lap data...
        </div>
      )}

      {!loading && chartData.length > 0 && (
        <LineChart
          data={chartData}
          height={400}
          xAxis={{
            dataKey: 'lap',
            label: 'Lap Number',
          }}
          yAxis={{
            dataKey: '',
            label: 'Lap Time',
            unit: 's',
            tickFormatter: (value) => formatLapTime(value as number),
          }}
          series={series}
          showTooltip
          showLegend
          showGrid
          brush={{ enabled: true, dataKey: 'lap' }}
          ariaLabel="Lap time comparison across sessions"
          curveType="monotone"
        />
      )}

      {!loading && chartData.length === 0 && comparisonSessions.length > 0 && (
        <p className="lap-comparison__no-data">
          No lap time data available for the selected sessions
          {driverNumber ? ` and driver #${driverNumber}` : ''}.
        </p>
      )}
    </div>
  );
}
