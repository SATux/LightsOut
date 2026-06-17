import { useState, useMemo, useCallback } from 'react';
import { useTelemetry } from '../../api/hooks';
import { useDrivers } from '../../api/hooks';
import { useLaps } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { TelemetryChart } from './TelemetryChart';
import { TelemetryTable } from './TelemetryTable';
import type { TelemetryChannel, DriverSelection } from './TelemetryChart';

const DRIVER_COLORS = ['#e10600', '#1e88e5', '#10b981', '#f59e0b'];
const MAX_DRIVERS = 4;

const ALL_CHANNELS: TelemetryChannel[] = ['speed', 'rpm', 'throttle', 'brake', 'drs', 'gear'];

const CHANNEL_LABELS: Record<TelemetryChannel, string> = {
  speed: 'Speed',
  rpm: 'RPM',
  throttle: 'Throttle',
  brake: 'Brake',
  drs: 'DRS',
  gear: 'Gear',
};

export type ViewMode = 'chart' | 'table';

export function TelemetryPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const sessionKey = currentSession?.session_key ?? 0;

  const [viewMode, setViewMode] = useState<ViewMode>('chart');
  const [selectedDriverNumbers, setSelectedDriverNumbers] = useState<number[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<TelemetryChannel[]>(['speed']);
  const [leftYAxis, setLeftYAxis] = useState<TelemetryChannel>('speed');
  const [rightYAxis, setRightYAxis] = useState<TelemetryChannel | null>(null);
  const [selectedLap, setSelectedLap] = useState<number | undefined>(undefined);

  // Fetch drivers for the session
  const { data: drivers } = useDrivers({ session_key: sessionKey });

  // Fetch laps to build lap selector
  const { data: lapsData } = useLaps({ session_key: sessionKey });

  // Fetch telemetry for selected parameters
  const { data: telemetryData, loading, error } = useTelemetry({
    session_key: sessionKey,
    driver_number: selectedDriverNumbers.length === 1 ? selectedDriverNumbers[0] : undefined,
    lap_number: selectedLap,
  });

  // Build available laps list
  const availableLaps = useMemo(() => {
    if (!lapsData) return [];
    const lapNumbers = new Set(lapsData.map((l) => l.lap_number));
    return Array.from(lapNumbers).sort((a, b) => a - b);
  }, [lapsData]);

  // Build driver selections with colors
  const selectedDrivers: DriverSelection[] = useMemo(() => {
    return selectedDriverNumbers.map((num, idx) => {
      const driver = drivers?.find((d) => d.driver_number === num);
      return {
        driverNumber: num,
        name: driver?.name_acronym ?? driver?.full_name ?? `#${num}`,
        color: DRIVER_COLORS[idx % DRIVER_COLORS.length],
      };
    });
  }, [selectedDriverNumbers, drivers]);

  // Filter telemetry data for selected drivers (when multi-driver fetching individually isn't supported)
  const filteredTelemetryData = useMemo(() => {
    if (!telemetryData) return [];
    if (selectedDriverNumbers.length === 0) return [];
    const driverSet = new Set(selectedDriverNumbers);
    return telemetryData.filter((d) => driverSet.has(d.driver_number));
  }, [telemetryData, selectedDriverNumbers]);

  const toggleDriver = useCallback((driverNumber: number) => {
    setSelectedDriverNumbers((prev) => {
      if (prev.includes(driverNumber)) {
        return prev.filter((n) => n !== driverNumber);
      }
      if (prev.length >= MAX_DRIVERS) return prev;
      return [...prev, driverNumber];
    });
  }, []);

  const toggleChannel = useCallback((channel: TelemetryChannel) => {
    setSelectedChannels((prev) => {
      if (prev.includes(channel)) {
        return prev.length > 1 ? prev.filter((c) => c !== channel) : prev;
      }
      return [...prev, channel];
    });
  }, []);

  return (
    <div className="telemetry-panel" aria-label="Telemetry Panel">
      {/* View Mode Toggle */}
      <div className="telemetry-controls" role="toolbar" aria-label="Telemetry view controls">
        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            onClick={() => setViewMode('chart')}
            className={viewMode === 'chart' ? 'active' : ''}
            aria-pressed={viewMode === 'chart'}
          >
            Chart
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={viewMode === 'table' ? 'active' : ''}
            aria-pressed={viewMode === 'table'}
          >
            Table
          </button>
        </div>

        {/* Driver Selector */}
        <fieldset className="driver-selector" aria-label="Select drivers (max 4)">
          <legend>Drivers (max {MAX_DRIVERS})</legend>
          <div className="driver-checkboxes">
            {drivers?.map((driver) => {
              const isSelected = selectedDriverNumbers.includes(driver.driver_number);
              const idx = selectedDriverNumbers.indexOf(driver.driver_number);
              const color = idx >= 0 ? DRIVER_COLORS[idx] : undefined;
              return (
                <label
                  key={driver.driver_number}
                  className={`driver-checkbox ${isSelected ? 'selected' : ''}`}
                  style={{ borderColor: color }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleDriver(driver.driver_number)}
                    disabled={!isSelected && selectedDriverNumbers.length >= MAX_DRIVERS}
                    aria-label={`Select ${driver.name_acronym ?? driver.full_name}`}
                  />
                  <span style={{ color: color ?? 'inherit' }}>
                    {driver.name_acronym ?? driver.full_name}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Lap Selector */}
        <div className="lap-selector">
          <label htmlFor="lap-select">Lap:</label>
          <select
            id="lap-select"
            value={selectedLap ?? ''}
            onChange={(e) => setSelectedLap(e.target.value ? Number(e.target.value) : undefined)}
            aria-label="Select lap number"
          >
            <option value="">All laps</option>
            {availableLaps.map((lap) => (
              <option key={lap} value={lap}>
                Lap {lap}
              </option>
            ))}
          </select>
        </div>

        {/* Channel Selection (only for chart view) */}
        {viewMode === 'chart' && (
          <>
            <fieldset className="channel-selector" aria-label="Select telemetry channels">
              <legend>Channels</legend>
              <div className="channel-buttons">
                {ALL_CHANNELS.map((channel) => (
                  <button
                    key={channel}
                    onClick={() => toggleChannel(channel)}
                    className={selectedChannels.includes(channel) ? 'active' : ''}
                    aria-pressed={selectedChannels.includes(channel)}
                  >
                    {CHANNEL_LABELS[channel]}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Y-Axis Configuration */}
            <div className="axis-config" role="group" aria-label="Y-axis configuration">
              <label htmlFor="left-y-axis">Left Y-Axis:</label>
              <select
                id="left-y-axis"
                value={leftYAxis}
                onChange={(e) => setLeftYAxis(e.target.value as TelemetryChannel)}
              >
                {ALL_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>{CHANNEL_LABELS[ch]}</option>
                ))}
              </select>
              <label htmlFor="right-y-axis">Right Y-Axis:</label>
              <select
                id="right-y-axis"
                value={rightYAxis ?? ''}
                onChange={(e) => setRightYAxis(e.target.value ? (e.target.value as TelemetryChannel) : null)}
              >
                <option value="">None</option>
                {ALL_CHANNELS.filter((ch) => ch !== leftYAxis).map((ch) => (
                  <option key={ch} value={ch}>{CHANNEL_LABELS[ch]}</option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* Loading/Error States */}
      {loading && <div className="telemetry-loading" role="status">Loading telemetry data...</div>}
      {error && <div className="telemetry-error" role="alert">Error: {error}</div>}

      {/* Content */}
      {!loading && !error && viewMode === 'chart' && (
        <TelemetryChart
          data={filteredTelemetryData}
          selectedDrivers={selectedDrivers}
          selectedChannels={selectedChannels}
          leftYAxis={leftYAxis}
          rightYAxis={rightYAxis}
        />
      )}
      {!loading && !error && viewMode === 'table' && (
        <TelemetryTable
          data={filteredTelemetryData}
          selectedDrivers={selectedDrivers}
        />
      )}
    </div>
  );
}
