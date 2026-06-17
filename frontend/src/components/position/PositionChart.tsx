import { useMemo } from 'react';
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
import type { PositionData, DriverInfo } from '../../api/types';

export interface PositionChartProps {
  positions: PositionData[];
  drivers: DriverInfo[];
  selectedDriverNumbers?: number[];
}

/**
 * Builds chart data: each data point is one "lap" (or position entry index),
 * with one key per driver showing their position at that point.
 *
 * Position data from OpenF1 is timestamped. We group by temporal order
 * to approximate lap-by-lap position changes.
 */
export function buildPositionChartData(
  positions: PositionData[],
  driverNumbers: number[],
): { chartData: Record<string, number | string>[]; maxLap: number } {
  if (positions.length === 0 || driverNumbers.length === 0) {
    return { chartData: [], maxLap: 0 };
  }

  // Group positions by driver and sort by date
  const driverPositions = new Map<number, PositionData[]>();
  for (const pos of positions) {
    if (!driverNumbers.includes(pos.driver_number)) continue;
    const list = driverPositions.get(pos.driver_number) ?? [];
    list.push(pos);
    driverPositions.set(pos.driver_number, list);
  }

  // Sort each driver's positions by date
  for (const list of driverPositions.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Find the maximum number of position entries (use as lap proxy)
  let maxEntries = 0;
  for (const list of driverPositions.values()) {
    maxEntries = Math.max(maxEntries, list.length);
  }

  // Build chart data: one entry per "lap" index
  const chartData: Record<string, number | string>[] = [];
  for (let i = 0; i < maxEntries; i++) {
    const point: Record<string, number | string> = { lap: i + 1 };
    for (const driverNum of driverNumbers) {
      const list = driverPositions.get(driverNum);
      if (list && i < list.length) {
        point[`driver_${driverNum}`] = list[i].position;
      }
    }
    chartData.push(point);
  }

  return { chartData, maxLap: maxEntries };
}

// Distinct colors for up to 20+ drivers
const DEFAULT_COLORS = [
  '#3671C6', '#27F4D2', '#E8002D', '#FF8000', '#64C4FF',
  '#B6BABD', '#6692FF', '#52E252', '#2293D1', '#C92D4B',
  '#F596C8', '#FFFFFF', '#00D2BE', '#DC0000', '#0090FF',
  '#005AFF', '#900000', '#00E701', '#FFF500', '#B6BABD',
];

export function PositionChart({
  positions,
  drivers,
  selectedDriverNumbers,
}: PositionChartProps) {
  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  // Determine which drivers to show
  const driversToPlot = useMemo(() => {
    if (selectedDriverNumbers && selectedDriverNumbers.length > 0) {
      return selectedDriverNumbers;
    }
    // Default: all drivers who have position data
    const uniqueDrivers = new Set(positions.map((p) => p.driver_number));
    return Array.from(uniqueDrivers);
  }, [positions, selectedDriverNumbers]);

  const { chartData, maxLap } = useMemo(
    () => buildPositionChartData(positions, driversToPlot),
    [positions, driversToPlot],
  );

  if (chartData.length === 0) {
    return (
      <div className="position-chart-empty" role="status" aria-label="No position data for chart">
        <p>No position evolution data available.</p>
      </div>
    );
  }

  // Max position for Y-axis (inverted: P1 at top)
  const maxPosition = useMemo(() => {
    let max = 1;
    for (const pos of positions) {
      if (pos.position > max) max = pos.position;
    }
    return max;
  }, [positions]);

  return (
    <div className="position-chart-container" aria-label="Position evolution chart">
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
          <XAxis
            dataKey="lap"
            label={{ value: 'Lap', position: 'insideBottom', offset: -5 }}
            domain={[1, maxLap]}
            stroke="#999"
          />
          <YAxis
            reversed
            domain={[1, maxPosition]}
            label={{ value: 'Position', angle: -90, position: 'insideLeft' }}
            stroke="#999"
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #333' }}
            labelFormatter={(label) => `Lap ${label}`}
            formatter={(value, name) => {
              const driverNum = parseInt(String(name).replace('driver_', ''));
              const driver = driverMap.get(driverNum);
              return [`P${value}`, driver?.name_acronym ?? `#${driverNum}`];
            }}
          />
          <Legend
            formatter={(value: string) => {
              const driverNum = parseInt(value.replace('driver_', ''));
              const driver = driverMap.get(driverNum);
              return driver?.name_acronym ?? `#${driverNum}`;
            }}
          />
          {driversToPlot.map((driverNum, idx) => {
            const driver = driverMap.get(driverNum);
            const color = driver?.team_colour
              ? `#${driver.team_colour.replace('#', '')}`
              : DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
            return (
              <Line
                key={driverNum}
                type="monotone"
                dataKey={`driver_${driverNum}`}
                name={`driver_${driverNum}`}
                stroke={color}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
