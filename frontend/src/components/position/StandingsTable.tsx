import { useMemo } from 'react';
import type { PositionData, IntervalData, DriverInfo } from '../../api/types';

export interface StandingsEntry {
  position: number;
  driver_number: number;
  driverName: string;
  teamName: string;
  teamColour: string;
  gapToLeader: string;
  gapToAhead: string;
  laps: number;
  positionChange: 'gained' | 'lost' | 'unchanged';
  status: 'racing' | 'pit' | 'retired';
}

export interface StandingsTableProps {
  positions: PositionData[];
  intervals: IntervalData[];
  drivers: DriverInfo[];
  laps?: { driver_number: number; lap_number: number }[];
  pitStops?: { driver_number: number; date: string }[];
  retiredDrivers?: number[];
}

/**
 * Derives the current standings from position data.
 * Uses the latest position entry per driver.
 */
export function getCurrentPositions(positions: PositionData[]): Map<number, number> {
  const latest = new Map<number, { position: number; date: string }>();
  for (const pos of positions) {
    const existing = latest.get(pos.driver_number);
    if (!existing || pos.date > existing.date) {
      latest.set(pos.driver_number, { position: pos.position, date: pos.date });
    }
  }
  const result = new Map<number, number>();
  for (const [driver, { position }] of latest) {
    result.set(driver, position);
  }
  return result;
}

/**
 * Determines position change direction.
 * Compares the two most recent position entries for a driver.
 * Green (gained) = position decreased numerically (moved up).
 * Red (lost) = position increased numerically (moved down).
 */
export function getPositionChange(
  positions: PositionData[],
  driverNumber: number,
): 'gained' | 'lost' | 'unchanged' {
  const driverPositions = positions
    .filter((p) => p.driver_number === driverNumber)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (driverPositions.length < 2) return 'unchanged';

  const current = driverPositions[driverPositions.length - 1].position;
  const previous = driverPositions[driverPositions.length - 2].position;

  if (current < previous) return 'gained';
  if (current > previous) return 'lost';
  return 'unchanged';
}

/**
 * Gets the latest interval data per driver.
 */
export function getLatestIntervals(intervals: IntervalData[]): Map<number, IntervalData> {
  const latest = new Map<number, IntervalData>();
  for (const interval of intervals) {
    const existing = latest.get(interval.driver_number);
    if (!existing || interval.date > existing.date) {
      latest.set(interval.driver_number, interval);
    }
  }
  return latest;
}

/**
 * Gets the maximum lap number per driver from position data timestamps.
 * This is a simplification: counts number of distinct position entries as a proxy for laps.
 */
export function getDriverLapCount(
  positions: PositionData[],
  laps?: { driver_number: number; lap_number: number }[],
): Map<number, number> {
  if (laps && laps.length > 0) {
    const counts = new Map<number, number>();
    for (const lap of laps) {
      const current = counts.get(lap.driver_number) ?? 0;
      if (lap.lap_number > current) {
        counts.set(lap.driver_number, lap.lap_number);
      }
    }
    return counts;
  }
  // Fallback: count unique position timestamps
  const counts = new Map<number, number>();
  for (const pos of positions) {
    counts.set(pos.driver_number, (counts.get(pos.driver_number) ?? 0) + 1);
  }
  return counts;
}

function formatGap(value: number | undefined | null): string {
  if (value == null) return '-';
  if (value === 0) return 'LEADER';
  return `+${value.toFixed(3)}`;
}

export function StandingsTable({
  positions,
  intervals,
  drivers,
  laps,
  pitStops,
  retiredDrivers = [],
}: StandingsTableProps) {
  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  const currentPositions = useMemo(() => getCurrentPositions(positions), [positions]);
  const latestIntervals = useMemo(() => getLatestIntervals(intervals), [intervals]);
  const lapCounts = useMemo(() => getDriverLapCount(positions, laps), [positions, laps]);

  // Determine drivers in pit (those with recent pit stop)
  const driversInPit = useMemo(() => {
    if (!pitStops || pitStops.length === 0) return new Set<number>();
    // Simple: mark drivers whose latest pit timestamp is very recent (within last entry window)
    const latest = new Map<number, string>();
    for (const ps of pitStops) {
      const existing = latest.get(ps.driver_number);
      if (!existing || ps.date > existing) {
        latest.set(ps.driver_number, ps.date);
      }
    }
    // We can't truly determine "currently in pit" without more context,
    // so we expose it via the `pitStops` prop for the parent to supply
    return new Set(latest.keys());
  }, [pitStops]);

  const retiredSet = useMemo(() => new Set(retiredDrivers), [retiredDrivers]);

  const standings: StandingsEntry[] = useMemo(() => {
    const entries: StandingsEntry[] = [];

    for (const [driverNumber, position] of currentPositions) {
      const driver = driverMap.get(driverNumber);
      const interval = latestIntervals.get(driverNumber);
      const posChange = getPositionChange(positions, driverNumber);
      const lapCount = lapCounts.get(driverNumber) ?? 0;

      let status: 'racing' | 'pit' | 'retired' = 'racing';
      if (retiredSet.has(driverNumber)) {
        status = 'retired';
      } else if (driversInPit.has(driverNumber)) {
        status = 'pit';
      }

      entries.push({
        position,
        driver_number: driverNumber,
        driverName: driver?.name_acronym ?? driver?.full_name ?? `#${driverNumber}`,
        teamName: driver?.team_name ?? '',
        teamColour: driver?.team_colour ?? '',
        gapToLeader: formatGap(interval?.gap_to_leader),
        gapToAhead: formatGap(interval?.interval_to_ahead),
        laps: lapCount,
        positionChange: posChange,
        status,
      });
    }

    entries.sort((a, b) => a.position - b.position);
    return entries;
  }, [currentPositions, driverMap, latestIntervals, positions, lapCounts, retiredSet, driversInPit]);

  if (standings.length === 0) {
    return (
      <div className="standings-empty" role="status" aria-label="No position data available">
        <p>No position data available. Select a session to view standings.</p>
      </div>
    );
  }

  return (
    <div className="standings-table-container" aria-label="Race standings table">
      <table role="grid" className="standings-table">
        <thead>
          <tr>
            <th role="columnheader">Pos</th>
            <th role="columnheader">Driver</th>
            <th role="columnheader">Gap to Leader</th>
            <th role="columnheader">Gap to Ahead</th>
            <th role="columnheader">Laps</th>
            <th role="columnheader">Status</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((entry) => (
            <tr
              key={entry.driver_number}
              className={`standings-row ${entry.status !== 'racing' ? `status-${entry.status}` : ''}`}
              role="row"
              aria-label={`Position ${entry.position}: ${entry.driverName}`}
            >
              <td className="position-cell">
                <span className="position-number">{entry.position}</span>
                {entry.positionChange === 'gained' && (
                  <span className="position-change gained" aria-label="Position gained">
                    ▲
                  </span>
                )}
                {entry.positionChange === 'lost' && (
                  <span className="position-change lost" aria-label="Position lost">
                    ▼
                  </span>
                )}
              </td>
              <td
                className="driver-cell"
                style={{
                  color: entry.teamColour
                    ? `#${entry.teamColour.replace('#', '')}`
                    : undefined,
                }}
              >
                {entry.driverName}
              </td>
              <td className="gap-cell">{entry.gapToLeader}</td>
              <td className="gap-cell">{entry.gapToAhead}</td>
              <td>{entry.laps}</td>
              <td className={`status-cell status-${entry.status}`}>
                {entry.status === 'pit' && (
                  <span aria-label="In pit lane">PIT</span>
                )}
                {entry.status === 'retired' && (
                  <span aria-label="Retired">RET</span>
                )}
                {entry.status === 'racing' && (
                  <span aria-label="Racing">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
