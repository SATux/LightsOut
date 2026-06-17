import { useState, useMemo, useCallback } from 'react';
import { useDrivers, useLaps, usePitStops, usePositions } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import type { DriverInfo, LapData, PitStopData, PositionData } from '../../api/types';
import './DriverList.css';

/**
 * Session summary stats for a single driver.
 */
export interface DriverSessionSummary {
  bestLap: number | null;
  position: number | null;
  pitStops: number;
  lapsCompleted: number;
  bestSector1: number | null;
  bestSector2: number | null;
  bestSector3: number | null;
}

/**
 * Computes session summary stats for a specific driver from laps, pit stops, and positions data.
 */
export function computeDriverSummary(
  driverNumber: number,
  laps: LapData[],
  pitStops: PitStopData[],
  positions: PositionData[]
): DriverSessionSummary {
  const driverLaps = laps.filter((l) => l.driver_number === driverNumber);
  const driverPitStops = pitStops.filter((p) => p.driver_number === driverNumber);
  const driverPositions = positions.filter((p) => p.driver_number === driverNumber);

  // Best lap time (minimum valid lap_duration)
  const validLapTimes = driverLaps
    .filter((l) => l.is_valid && l.lap_duration != null)
    .map((l) => l.lap_duration as number);
  const bestLap = validLapTimes.length > 0 ? Math.min(...validLapTimes) : null;

  // Latest position
  const latestPosition = driverPositions.length > 0
    ? driverPositions.sort((a, b) => b.date.localeCompare(a.date))[0].position
    : null;

  // Pit stop count
  const pitStopCount = driverPitStops.length;

  // Laps completed
  const lapsCompleted = driverLaps.length;

  // Best sector times
  const sector1Times = driverLaps
    .filter((l) => l.is_valid && l.duration_sector_1 != null)
    .map((l) => l.duration_sector_1 as number);
  const bestSector1 = sector1Times.length > 0 ? Math.min(...sector1Times) : null;

  const sector2Times = driverLaps
    .filter((l) => l.is_valid && l.duration_sector_2 != null)
    .map((l) => l.duration_sector_2 as number);
  const bestSector2 = sector2Times.length > 0 ? Math.min(...sector2Times) : null;

  const sector3Times = driverLaps
    .filter((l) => l.is_valid && l.duration_sector_3 != null)
    .map((l) => l.duration_sector_3 as number);
  const bestSector3 = sector3Times.length > 0 ? Math.min(...sector3Times) : null;

  return {
    bestLap,
    position: latestPosition,
    pitStops: pitStopCount,
    lapsCompleted,
    bestSector1,
    bestSector2,
    bestSector3,
  };
}

/**
 * Formats a lap time in seconds to a display string (e.g., 1:23.456).
 */
export function formatLapTime(seconds: number | null): string {
  if (seconds == null) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins}:${secs.toFixed(3).padStart(6, '0')}`;
  }
  return secs.toFixed(3);
}

/**
 * Formats a sector time in seconds to a display string.
 */
function formatSectorTime(seconds: number | null): string {
  if (seconds == null) return '-';
  return seconds.toFixed(3);
}

export interface DriverListProps {
  /** Override session_key (uses store current session if not provided) */
  sessionKey?: number;
}

/**
 * DriverList displays driver cards for the selected session with name, abbreviation,
 * number, team, country, and headshot. Clicking a card reveals a session summary panel.
 */
export function DriverList({ sessionKey }: DriverListProps) {
  const { currentSession } = useSessionStore();
  const activeSessionKey = sessionKey ?? currentSession?.session_key ?? 0;

  const { data: drivers, loading: driversLoading, error: driversError } = useDrivers({
    session_key: activeSessionKey,
  });
  const { data: laps } = useLaps({ session_key: activeSessionKey });
  const { data: pitStops } = usePitStops({ session_key: activeSessionKey });
  const { data: positions } = usePositions({ session_key: activeSessionKey });

  const [selectedDriver, setSelectedDriver] = useState<number | null>(null);

  const handleDriverSelect = useCallback((driverNumber: number) => {
    setSelectedDriver((prev) => (prev === driverNumber ? null : driverNumber));
  }, []);

  // Compute summary for selected driver
  const selectedSummary = useMemo(() => {
    if (selectedDriver == null) return null;
    return computeDriverSummary(
      selectedDriver,
      laps ?? [],
      pitStops ?? [],
      positions ?? []
    );
  }, [selectedDriver, laps, pitStops, positions]);

  const selectedDriverInfo = useMemo(() => {
    if (selectedDriver == null || !drivers) return null;
    return drivers.find((d) => d.driver_number === selectedDriver) ?? null;
  }, [selectedDriver, drivers]);

  if (driversLoading) {
    return (
      <div className="driver-list" aria-busy="true" aria-label="Driver list loading">
        <div className="driver-list__skeleton">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="driver-card-skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (driversError) {
    return (
      <div className="driver-list driver-list--error" role="alert">
        <p className="driver-list__error-msg">Failed to load drivers: {driversError}</p>
      </div>
    );
  }

  if (!drivers || drivers.length === 0) {
    return (
      <div className="driver-list driver-list--empty" role="status" aria-label="No drivers available">
        <p className="driver-list__empty-msg">No driver data available for this session.</p>
      </div>
    );
  }

  return (
    <div className="driver-list" aria-label="Driver information">
      {/* Driver Cards Grid */}
      <div className="driver-list__grid" role="list" aria-label="Drivers in session">
        {drivers.map((driver) => (
          <DriverCard
            key={driver.driver_number}
            driver={driver}
            isSelected={selectedDriver === driver.driver_number}
            onSelect={handleDriverSelect}
          />
        ))}
      </div>

      {/* Session Summary Panel */}
      {selectedDriver != null && selectedDriverInfo && selectedSummary && (
        <DriverSummaryPanel
          driver={selectedDriverInfo}
          summary={selectedSummary}
        />
      )}
    </div>
  );
}

// --- Sub-components ---

interface DriverCardProps {
  driver: DriverInfo;
  isSelected: boolean;
  onSelect: (driverNumber: number) => void;
}

function DriverCard({ driver, isSelected, onSelect }: DriverCardProps) {
  const teamColor = driver.team_colour
    ? `#${driver.team_colour.replace('#', '')}`
    : undefined;

  return (
    <div
      role="listitem"
      className={`driver-card ${isSelected ? 'driver-card--selected' : ''}`}
      style={{ '--team-color': teamColor ?? 'var(--color-text-muted)' } as React.CSSProperties}
      onClick={() => onSelect(driver.driver_number)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(driver.driver_number);
        }
      }}
      tabIndex={0}
      aria-label={`${driver.full_name}, number ${driver.driver_number}, ${driver.team_name ?? 'No team'}`}
      aria-selected={isSelected}
    >
      {/* Team color accent bar */}
      <div className="driver-card__accent" aria-hidden="true" />

      {/* Headshot */}
      <div className="driver-card__headshot">
        {driver.headshot_url ? (
          <img
            src={driver.headshot_url}
            alt={`${driver.full_name} headshot`}
            className="driver-card__img"
            loading="lazy"
          />
        ) : (
          <div className="driver-card__img-placeholder" aria-hidden="true">
            {driver.name_acronym ?? driver.full_name.charAt(0)}
          </div>
        )}
      </div>

      {/* Driver Info */}
      <div className="driver-card__info">
        <span className="driver-card__number">{driver.driver_number}</span>
        <span className="driver-card__name">{driver.full_name}</span>
        <span className="driver-card__abbreviation">{driver.name_acronym ?? '-'}</span>
        <span className="driver-card__team">{driver.team_name ?? 'Independent'}</span>
        {driver.country_code && (
          <span className="driver-card__country" aria-label={`Country: ${driver.country_code}`}>
            {driver.country_code}
          </span>
        )}
      </div>
    </div>
  );
}

interface DriverSummaryPanelProps {
  driver: DriverInfo;
  summary: DriverSessionSummary;
}

function DriverSummaryPanel({ driver, summary }: DriverSummaryPanelProps) {
  const teamColor = driver.team_colour
    ? `#${driver.team_colour.replace('#', '')}`
    : undefined;

  return (
    <div
      className="driver-summary"
      style={{ '--team-color': teamColor ?? 'var(--color-text-muted)' } as React.CSSProperties}
      aria-label={`Session summary for ${driver.full_name}`}
    >
      <h3 className="driver-summary__title">
        <span className="driver-summary__title-number">{driver.driver_number}</span>
        {driver.full_name}
      </h3>

      <div className="driver-summary__stats">
        <div className="driver-summary__stat" aria-label="Best lap time">
          <span className="driver-summary__stat-label">Best Lap</span>
          <span className="driver-summary__stat-value">
            {formatLapTime(summary.bestLap)}
          </span>
        </div>

        <div className="driver-summary__stat" aria-label="Current position">
          <span className="driver-summary__stat-label">Position</span>
          <span className="driver-summary__stat-value">
            {summary.position != null ? `P${summary.position}` : '-'}
          </span>
        </div>

        <div className="driver-summary__stat" aria-label="Number of pit stops">
          <span className="driver-summary__stat-label">Pit Stops</span>
          <span className="driver-summary__stat-value">{summary.pitStops}</span>
        </div>

        <div className="driver-summary__stat" aria-label="Laps completed">
          <span className="driver-summary__stat-label">Laps</span>
          <span className="driver-summary__stat-value">{summary.lapsCompleted}</span>
        </div>
      </div>

      {/* Best sector times */}
      <div className="driver-summary__sectors" aria-label="Best sector times">
        <span className="driver-summary__sectors-label">Best Sectors</span>
        <div className="driver-summary__sectors-grid">
          <div className="driver-summary__sector">
            <span className="driver-summary__sector-label">S1</span>
            <span className="driver-summary__sector-value">
              {formatSectorTime(summary.bestSector1)}
            </span>
          </div>
          <div className="driver-summary__sector">
            <span className="driver-summary__sector-label">S2</span>
            <span className="driver-summary__sector-value">
              {formatSectorTime(summary.bestSector2)}
            </span>
          </div>
          <div className="driver-summary__sector">
            <span className="driver-summary__sector-label">S3</span>
            <span className="driver-summary__sector-value">
              {formatSectorTime(summary.bestSector3)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
