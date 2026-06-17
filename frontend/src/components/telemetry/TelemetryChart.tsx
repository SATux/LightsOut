import type { ReactNode } from 'react';
import { useState, useMemo, useCallback } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Brush,
} from 'recharts';
import type { CarDataPoint } from '../../api/types';

export type TelemetryChannel = 'speed' | 'rpm' | 'throttle' | 'brake' | 'drs' | 'gear';

export interface DriverSelection {
  driverNumber: number;
  name: string;
  color: string;
}

export interface TelemetryChartProps {
  data: CarDataPoint[];
  selectedDrivers: DriverSelection[];
  selectedChannels: TelemetryChannel[];
  leftYAxis: TelemetryChannel;
  rightYAxis: TelemetryChannel | null;
}

const CHANNEL_CONFIG: Record<TelemetryChannel, { label: string; unit: string; domain: [number, number] }> = {
  speed: { label: 'Speed', unit: 'km/h', domain: [0, 380] },
  rpm: { label: 'RPM', unit: 'rpm', domain: [0, 15000] },
  throttle: { label: 'Throttle', unit: '%', domain: [0, 100] },
  brake: { label: 'Brake', unit: '%', domain: [0, 100] },
  drs: { label: 'DRS', unit: '', domain: [0, 14] },
  gear: { label: 'Gear', unit: '', domain: [0, 8] },
};

function channelToDataKey(channel: TelemetryChannel): keyof CarDataPoint {
  if (channel === 'gear') return 'n_gear';
  return channel;
}

export function TelemetryChart({
  data,
  selectedDrivers,
  selectedChannels,
  leftYAxis,
  rightYAxis,
}: TelemetryChartProps) {
  const [zoomStart, setZoomStart] = useState<number | undefined>(undefined);
  const [zoomEnd, setZoomEnd] = useState<number | undefined>(undefined);

  // Merge all drivers' data into a unified timeline keyed by date
  const chartData = useMemo(() => {
    const timeMap = new Map<string, Record<string, unknown>>();

    for (const point of data) {
      if (!selectedDrivers.some((d) => d.driverNumber === point.driver_number)) continue;

      const key = point.date;
      if (!timeMap.has(key)) {
        timeMap.set(key, { date: key });
      }
      const row = timeMap.get(key)!;

      for (const channel of selectedChannels) {
        const dataKey = channelToDataKey(channel);
        const fieldKey = `${channel}_d${point.driver_number}`;
        row[fieldKey] = point[dataKey] ?? null;
      }
    }

    const sorted = Array.from(timeMap.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );

    // Add numeric index for x-axis
    return sorted.map((row, idx) => ({ ...row, _index: idx, date: row.date as string }));
  }, [data, selectedDrivers, selectedChannels]);

  const handleBrushChange = useCallback((range: { startIndex?: number; endIndex?: number }) => {
    setZoomStart(range.startIndex);
    setZoomEnd(range.endIndex);
  }, []);

  const leftConfig = CHANNEL_CONFIG[leftYAxis];
  const rightConfig = rightYAxis ? CHANNEL_CONFIG[rightYAxis] : null;

  // Generate line series
  const lines = useMemo(() => {
    const result: ReactNode[] = [];
    for (const driver of selectedDrivers) {
      for (const channel of selectedChannels) {
        const yAxisId = channel === rightYAxis ? 'right' : 'left';
        const key = `${channel}_d${driver.driverNumber}`;
        const dashArray = channel === rightYAxis ? '5 5' : undefined;
        result.push(
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            yAxisId={yAxisId}
            stroke={driver.color}
            strokeDasharray={dashArray}
            dot={false}
            name={`${driver.name} - ${CHANNEL_CONFIG[channel].label}`}
            connectNulls
            isAnimationActive={false}
          />
        );
      }
    }
    return result;
  }, [selectedDrivers, selectedChannels, rightYAxis]);

  if (chartData.length === 0) {
    return (
      <div className="telemetry-chart-empty" role="status" aria-label="No telemetry data available">
        <p>No telemetry data available. Select a session, driver, and lap to view charts.</p>
      </div>
    );
  }

  return (
    <div className="telemetry-chart" aria-label="Telemetry time-series chart">
      <ResponsiveContainer width="100%" height={400}>
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
        >
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis
            dataKey="_index"
            label={{ value: 'Time', position: 'insideBottom', offset: -5 }}
            tickFormatter={(idx: number) => {
              const row = chartData[idx];
              if (!row) return '';
              const dateStr = String(row.date);
              // Show only time portion if possible
              const timePart = dateStr.includes('T') ? dateStr.split('T')[1]?.slice(0, 8) : dateStr;
              return timePart ?? dateStr;
            }}
          />
          <YAxis
            yAxisId="left"
            label={{ value: `${leftConfig.label} (${leftConfig.unit})`, angle: -90, position: 'insideLeft' }}
            domain={leftConfig.domain}
          />
          {rightConfig && (
            <YAxis
              yAxisId="right"
              orientation="right"
              label={{ value: `${rightConfig.label} (${rightConfig.unit})`, angle: 90, position: 'insideRight' }}
              domain={rightConfig.domain}
            />
          )}
          {!rightConfig && <YAxis yAxisId="right" orientation="right" hide />}
          <Tooltip
            labelFormatter={(label: unknown) => {
              const idx = Number(label);
              const row = chartData[idx];
              return row ? String(row.date) : '';
            }}
          />
          <Legend />
          {lines}
          <Brush
            dataKey="_index"
            height={30}
            stroke="var(--accent-color, #e10600)"
            startIndex={zoomStart}
            endIndex={zoomEnd}
            onChange={handleBrushChange}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
