import { useMemo, useState } from 'react';
import type { TeamRadioData, DriverInfo } from '../../api/types';
import { AudioPlayer } from './AudioPlayer';

export interface TeamRadioEntry {
  driver_number: number;
  driverName: string;
  teamName: string;
  teamColour: string;
  date: string;
  recording_url: string;
}

export interface TeamRadioListProps {
  radioData: TeamRadioData[];
  drivers: DriverInfo[];
}

/**
 * Builds a driver lookup map from driver info array.
 */
export function buildDriverMap(drivers: DriverInfo[]): Map<number, DriverInfo> {
  const map = new Map<number, DriverInfo>();
  for (const d of drivers) {
    map.set(d.driver_number, d);
  }
  return map;
}

/**
 * Enriches raw team radio data with driver information.
 * Returns entries sorted chronologically (newest first).
 */
export function enrichRadioEntries(
  radioData: TeamRadioData[],
  driverMap: Map<number, DriverInfo>,
): TeamRadioEntry[] {
  return radioData
    .map((radio) => {
      const driver = driverMap.get(radio.driver_number);
      return {
        driver_number: radio.driver_number,
        driverName: driver?.full_name ?? driver?.name_acronym ?? `Driver #${radio.driver_number}`,
        teamName: driver?.team_name ?? '',
        teamColour: driver?.team_colour ?? '',
        date: radio.date,
        recording_url: radio.recording_url,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Filters radio entries by driver number.
 * Returns all entries if driverFilter is null/undefined.
 */
export function filterByDriver(
  entries: TeamRadioEntry[],
  driverFilter: number | null,
): TeamRadioEntry[] {
  if (driverFilter == null) return entries;
  return entries.filter((e) => e.driver_number === driverFilter);
}

/**
 * Gets unique drivers from radio data for the filter dropdown.
 */
export function getUniqueDriverOptions(
  entries: TeamRadioEntry[],
): { driver_number: number; name: string; teamColour: string }[] {
  const seen = new Map<number, { name: string; teamColour: string }>();
  for (const entry of entries) {
    if (!seen.has(entry.driver_number)) {
      seen.set(entry.driver_number, {
        name: entry.driverName,
        teamColour: entry.teamColour,
      });
    }
  }
  return Array.from(seen.entries()).map(([driver_number, info]) => ({
    driver_number,
    ...info,
  }));
}

/**
 * Formats an ISO date string to a readable date/time display.
 */
export function formatRadioDateTime(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Team Radio List component.
 * Displays chronological radio recordings with driver name (team-colored),
 * date/time, audio player, and driver filtering.
 */
export function TeamRadioList({ radioData, drivers }: TeamRadioListProps) {
  const [driverFilter, setDriverFilter] = useState<number | null>(null);

  const driverMap = useMemo(() => buildDriverMap(drivers), [drivers]);

  const allEntries = useMemo(
    () => enrichRadioEntries(radioData, driverMap),
    [radioData, driverMap],
  );

  const driverOptions = useMemo(() => getUniqueDriverOptions(allEntries), [allEntries]);

  const filteredEntries = useMemo(
    () => filterByDriver(allEntries, driverFilter),
    [allEntries, driverFilter],
  );

  const handleFilterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setDriverFilter(value === '' ? null : Number(value));
  };

  if (radioData.length === 0) {
    return (
      <div className="team-radio-empty" role="status" aria-label="No team radio data available">
        <p>No team radio recordings available for this session.</p>
      </div>
    );
  }

  return (
    <div className="team-radio-panel" aria-label="Team radio recordings">
      <div className="team-radio-header">
        <h3>Team Radio</h3>
        <div className="team-radio-filter">
          <label htmlFor="radio-driver-filter">Filter by driver:</label>
          <select
            id="radio-driver-filter"
            value={driverFilter ?? ''}
            onChange={handleFilterChange}
            aria-label="Filter radio recordings by driver"
          >
            <option value="">All Drivers</option>
            {driverOptions.map((opt) => (
              <option key={opt.driver_number} value={opt.driver_number}>
                {opt.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ul className="team-radio-list" role="list" aria-label="Radio recordings list">
        {filteredEntries.map((entry, index) => (
          <li
            key={`${entry.driver_number}-${entry.date}-${index}`}
            className="team-radio-item"
            role="listitem"
          >
            <div className="radio-entry-info">
              <span
                className="radio-driver-name"
                style={{
                  color: entry.teamColour
                    ? `#${entry.teamColour.replace('#', '')}`
                    : undefined,
                }}
                aria-label={`Driver: ${entry.driverName}`}
              >
                {entry.driverName}
              </span>
              {entry.teamName && (
                <span className="radio-team-name">{entry.teamName}</span>
              )}
              <span className="radio-datetime" aria-label={`Recorded at ${entry.date}`}>
                {formatRadioDateTime(entry.date)}
              </span>
            </div>
            <AudioPlayer
              recordingUrl={entry.recording_url}
              label={`Play radio from ${entry.driverName}`}
            />
          </li>
        ))}
      </ul>

      {filteredEntries.length === 0 && driverFilter != null && (
        <p className="team-radio-no-results" role="status">
          No radio recordings for the selected driver.
        </p>
      )}
    </div>
  );
}
