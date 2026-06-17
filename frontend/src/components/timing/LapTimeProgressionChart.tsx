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
import type { LapData, DriverInfo } from '../../api/types';

const DRIVER_COLORS = ['#e10600', '#1e88e5', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

export interface LapTimeProgressionChartProps {
  laps: LapData[];
  drivers: DriverInfo[];
  selectedDriverNumbers: number[];
}

/**
 * Line chart showing lap time progression: X = lap_number, Y = lap_duration, one line per driver.
 */
export function LapTimeProgressionChart({
  laps,
  drivers,
  selectedDriverNumbers,
}: LapTimeProgressionChartProps) {
  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  // Build chart data: each row is a lap number, with columns for each driver's time
  const chartData = useMemo(() => {
    const lapMap = new Map<number, Record<string, unknown>>();

    const driversToShow = selectedDriverNumbers.length > 0 ? selectedDriverNumbers : [];

    for (const lap of laps) {
      if (!driversToShow.includes(lap.driver_number)) continue;
      if (lap.lap_duration == null) continue;

      if (!lapMap.has(lap.lap_number)) {
        lapMap.set(lap.lap_number, { lap_number: lap.lap_number });
      }
      const row = lapMap.get(lap.lap_number)!;
      row[`d${lap.driver_number}`] = lap.lap_duration;
    }

    return Array.from(lapMap.values()).sort(
      (a, b) => (a.lap_number as number) - (b.lap_number as number)
    );
  }, [laps, selectedDriverNumbers]);

  // Build lines for selected drivers
  const lines = useMemo(() => {
    return selectedDriverNumbers.map((num, idx) => {
      const driver = driverMap.get(num);
      const color = driver?.team_colour
        ? `#${driver.team_colour.replace('#', '')}`
        : DRIVER_COLORS[idx % DRIVER_COLORS.length];
      const name = driver?.name_acronym ?? driver?.full_name ?? `#${num}`;
      return (
        <Line
          key={num}
          type="monotone"
          dataKey={`d${num}`}
          stroke={color}
          dot={false}
          name={name}
          connectNulls
          isAnimationActive={false}
        />
      );
    });
  }, [selectedDriverNumbers, driverMap]);

  if (chartData.length === 0 || selectedDriverNumbers.length === 0) {
    return (
      <div className="lap-progression-empty" role="status" aria-label="No lap progression data">
        <p>Select drivers to view lap time progression.</p>
      </div>
    );
  }

  return (
    <div className="lap-time-progression-chart" aria-label="Lap time progression chart">
      <ResponsiveContainer width="100%" height={350}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis
            dataKey="lap_number"
            label={{ value: 'Lap', position: 'insideBottom', offset: -5 }}
          />
          <YAxis
            label={{ value: 'Time (s)', angle: -90, position: 'insideLeft' }}
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => v.toFixed(1)}
          />
          <Tooltip
            labelFormatter={(label) => `Lap ${label}`}
            formatter={(value) => [`${Number(value).toFixed(3)}s`]}
          />
          <Legend />
          {lines}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
