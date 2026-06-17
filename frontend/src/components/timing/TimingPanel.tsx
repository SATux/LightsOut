import { useState, useMemo, useCallback } from 'react';
import { useLaps, useDrivers } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { LapTimesTable, getSessionBestSectors, getPersonalBestSectors } from './LapTimesTable';
import { SectorSplits } from './SectorSplits';
import { LapTimeProgressionChart } from './LapTimeProgressionChart';
import type { LapData } from '../../api/types';

export type TimingViewMode = 'table' | 'chart';

export function TimingPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const sessionKey = currentSession?.session_key ?? 0;

  const [viewMode, setViewMode] = useState<TimingViewMode>('table');
  const [filterDriverNumber, setFilterDriverNumber] = useState<number | null>(null);
  const [selectedLap, setSelectedLap] = useState<LapData | null>(null);
  const [selectedDriverNumbers, setSelectedDriverNumbers] = useState<number[]>([]);

  // Fetch data
  const { data: laps, loading, error } = useLaps({ session_key: sessionKey });
  const { data: drivers } = useDrivers({ session_key: sessionKey });

  const lapsArray = laps ?? [];
  const driversArray = drivers ?? [];

  // Compute session/personal bests for sector display
  const sessionBestSectors = useMemo(() => getSessionBestSectors(lapsArray), [lapsArray]);
  const personalBestSectors = useMemo(() => getPersonalBestSectors(lapsArray), [lapsArray]);

  const handleSelectLap = useCallback((lap: LapData) => {
    setSelectedLap(lap);
  }, []);

  const toggleDriverForChart = useCallback((driverNumber: number) => {
    setSelectedDriverNumbers((prev) => {
      if (prev.includes(driverNumber)) {
        return prev.filter((n) => n !== driverNumber);
      }
      return [...prev, driverNumber];
    });
  }, []);

  return (
    <div className="timing-panel" aria-label="Lap Timing Panel">
      {/* Controls */}
      <div className="timing-controls" role="toolbar" aria-label="Timing view controls">
        <div className="view-toggle" role="group" aria-label="View mode">
          <button
            onClick={() => setViewMode('table')}
            className={viewMode === 'table' ? 'active' : ''}
            aria-pressed={viewMode === 'table'}
          >
            Table
          </button>
          <button
            onClick={() => setViewMode('chart')}
            className={viewMode === 'chart' ? 'active' : ''}
            aria-pressed={viewMode === 'chart'}
          >
            Progression Chart
          </button>
        </div>

        {/* Driver Filter */}
        <div className="driver-filter">
          <label htmlFor="timing-driver-filter">Filter Driver:</label>
          <select
            id="timing-driver-filter"
            value={filterDriverNumber ?? ''}
            onChange={(e) => setFilterDriverNumber(e.target.value ? Number(e.target.value) : null)}
            aria-label="Filter by driver"
          >
            <option value="">All Drivers</option>
            {driversArray.map((d) => (
              <option key={d.driver_number} value={d.driver_number}>
                {d.name_acronym ?? d.full_name} (#{d.driver_number})
              </option>
            ))}
          </select>
        </div>

        {/* Driver selection for chart mode */}
        {viewMode === 'chart' && (
          <fieldset className="chart-driver-selector" aria-label="Select drivers for progression chart">
            <legend>Drivers</legend>
            <div className="driver-checkboxes">
              {driversArray.map((driver) => {
                const isSelected = selectedDriverNumbers.includes(driver.driver_number);
                return (
                  <label
                    key={driver.driver_number}
                    className={`driver-checkbox ${isSelected ? 'selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleDriverForChart(driver.driver_number)}
                      aria-label={`Select ${driver.name_acronym ?? driver.full_name}`}
                    />
                    <span>{driver.name_acronym ?? driver.full_name}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      {/* Loading/Error states */}
      {loading && <div className="timing-loading" role="status">Loading lap timing data...</div>}
      {error && <div className="timing-error" role="alert">Error: {error}</div>}

      {/* Content */}
      {!loading && !error && viewMode === 'table' && (
        <div className="timing-table-content">
          <LapTimesTable
            laps={lapsArray}
            drivers={driversArray}
            filterDriverNumber={filterDriverNumber}
            onSelectLap={handleSelectLap}
          />
          <SectorSplits
            lap={selectedLap}
            sessionBestSectors={sessionBestSectors}
            personalBestSectors={
              selectedLap
                ? personalBestSectors.get(selectedLap.driver_number)
                : undefined
            }
          />
        </div>
      )}

      {!loading && !error && viewMode === 'chart' && (
        <LapTimeProgressionChart
          laps={lapsArray}
          drivers={driversArray}
          selectedDriverNumbers={selectedDriverNumbers}
        />
      )}
    </div>
  );
}
