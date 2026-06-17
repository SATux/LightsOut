import { useState, useMemo } from 'react';
import type { LapData, DriverInfo } from '../../api/types';

export type SortColumn = 'driver' | 'lap_number' | 'lap_duration' | 'sector_1' | 'sector_2' | 'sector_3';
export type SortDirection = 'asc' | 'desc';

export interface LapTimesTableProps {
  laps: LapData[];
  drivers: DriverInfo[];
  sessionBestLap?: number;
  sessionBestSectors?: { sector_1?: number; sector_2?: number; sector_3?: number };
  pageSize?: number;
  filterDriverNumber?: number | null;
  onSelectLap?: (lap: LapData) => void;
}

/**
 * Finds the personal best lap time for each driver.
 */
export function getPersonalBests(laps: LapData[]): Map<number, number> {
  const bests = new Map<number, number>();
  for (const lap of laps) {
    if (!lap.is_valid || lap.lap_duration == null) continue;
    const current = bests.get(lap.driver_number);
    if (current == null || lap.lap_duration < current) {
      bests.set(lap.driver_number, lap.lap_duration);
    }
  }
  return bests;
}

/**
 * Finds the session best lap time across all drivers.
 */
export function getSessionBestLapTime(laps: LapData[]): number | undefined {
  let best: number | undefined;
  for (const lap of laps) {
    if (!lap.is_valid || lap.lap_duration == null) continue;
    if (best == null || lap.lap_duration < best) {
      best = lap.lap_duration;
    }
  }
  return best;
}

/**
 * Finds session best sector times.
 */
export function getSessionBestSectors(laps: LapData[]): { sector_1?: number; sector_2?: number; sector_3?: number } {
  let s1: number | undefined;
  let s2: number | undefined;
  let s3: number | undefined;
  for (const lap of laps) {
    if (!lap.is_valid) continue;
    if (lap.duration_sector_1 != null && (s1 == null || lap.duration_sector_1 < s1)) s1 = lap.duration_sector_1;
    if (lap.duration_sector_2 != null && (s2 == null || lap.duration_sector_2 < s2)) s2 = lap.duration_sector_2;
    if (lap.duration_sector_3 != null && (s3 == null || lap.duration_sector_3 < s3)) s3 = lap.duration_sector_3;
  }
  return { sector_1: s1, sector_2: s2, sector_3: s3 };
}

/**
 * Finds personal best sector times per driver.
 */
export function getPersonalBestSectors(laps: LapData[]): Map<number, { sector_1?: number; sector_2?: number; sector_3?: number }> {
  const bests = new Map<number, { sector_1?: number; sector_2?: number; sector_3?: number }>();
  for (const lap of laps) {
    if (!lap.is_valid) continue;
    const current = bests.get(lap.driver_number) ?? {};
    if (lap.duration_sector_1 != null && (current.sector_1 == null || lap.duration_sector_1 < current.sector_1)) {
      current.sector_1 = lap.duration_sector_1;
    }
    if (lap.duration_sector_2 != null && (current.sector_2 == null || lap.duration_sector_2 < current.sector_2)) {
      current.sector_2 = lap.duration_sector_2;
    }
    if (lap.duration_sector_3 != null && (current.sector_3 == null || lap.duration_sector_3 < current.sector_3)) {
      current.sector_3 = lap.duration_sector_3;
    }
    bests.set(lap.driver_number, current);
  }
  return bests;
}

function formatTime(seconds: number | undefined): string {
  if (seconds == null) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  if (mins > 0) {
    return `${mins}:${secs.toFixed(3).padStart(6, '0')}`;
  }
  return secs.toFixed(3);
}

export function LapTimesTable({
  laps,
  drivers,
  pageSize = 50,
  filterDriverNumber = null,
  onSelectLap,
}: LapTimesTableProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('lap_number');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [page, setPage] = useState(1);

  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  // Compute bests
  const personalBests = useMemo(() => getPersonalBests(laps), [laps]);
  const sessionBestLapTime = useMemo(() => getSessionBestLapTime(laps), [laps]);
  const sessionBestSectors = useMemo(() => getSessionBestSectors(laps), [laps]);
  const personalBestSectors = useMemo(() => getPersonalBestSectors(laps), [laps]);

  // Filtered laps
  const filteredLaps = useMemo(() => {
    if (filterDriverNumber == null) return laps;
    return laps.filter((l) => l.driver_number === filterDriverNumber);
  }, [laps, filterDriverNumber]);

  // Sorted laps
  const sortedLaps = useMemo(() => {
    const sorted = [...filteredLaps];
    sorted.sort((a, b) => {
      let cmp = 0;
      switch (sortColumn) {
        case 'driver': {
          const nameA = driverMap.get(a.driver_number)?.name_acronym ?? '';
          const nameB = driverMap.get(b.driver_number)?.name_acronym ?? '';
          cmp = nameA.localeCompare(nameB);
          break;
        }
        case 'lap_number':
          cmp = a.lap_number - b.lap_number;
          break;
        case 'lap_duration':
          cmp = (a.lap_duration ?? Infinity) - (b.lap_duration ?? Infinity);
          break;
        case 'sector_1':
          cmp = (a.duration_sector_1 ?? Infinity) - (b.duration_sector_1 ?? Infinity);
          break;
        case 'sector_2':
          cmp = (a.duration_sector_2 ?? Infinity) - (b.duration_sector_2 ?? Infinity);
          break;
        case 'sector_3':
          cmp = (a.duration_sector_3 ?? Infinity) - (b.duration_sector_3 ?? Infinity);
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [filteredLaps, sortColumn, sortDirection, driverMap]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedLaps.length / pageSize));
  const paginatedLaps = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedLaps.slice(start, start + pageSize);
  }, [sortedLaps, page, pageSize]);

  // Reset page when filter or sort changes
  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
    setPage(1);
  };

  const sortIndicator = (col: SortColumn) => {
    if (sortColumn !== col) return '';
    return sortDirection === 'asc' ? ' ▲' : ' ▼';
  };

  const getSectorClassName = (
    lap: LapData,
    sector: 'sector_1' | 'sector_2' | 'sector_3',
    value: number | undefined,
  ): string => {
    if (!lap.is_valid) return 'lap-invalid';
    if (value == null) return '';
    const sessionBest = sessionBestSectors[sector];
    if (sessionBest != null && value === sessionBest) return 'session-best';
    const driverBests = personalBestSectors.get(lap.driver_number);
    if (driverBests?.[sector] != null && value === driverBests[sector]) return 'personal-best';
    return '';
  };

  const getLapClassName = (lap: LapData): string => {
    if (!lap.is_valid) return 'lap-invalid';
    if (lap.lap_duration == null) return '';
    if (sessionBestLapTime != null && lap.lap_duration === sessionBestLapTime) return 'session-best';
    const pb = personalBests.get(lap.driver_number);
    if (pb != null && lap.lap_duration === pb) return 'personal-best';
    return '';
  };

  if (filteredLaps.length === 0) {
    return (
      <div className="lap-times-empty" role="status" aria-label="No lap timing data available">
        <p>No lap timing data available. Select a session to view lap times.</p>
      </div>
    );
  }

  return (
    <div className="lap-times-table-container" aria-label="Lap times table">
      <table role="grid" className="lap-times-table">
        <thead>
          <tr>
            <th
              onClick={() => handleSort('driver')}
              aria-sort={sortColumn === 'driver' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              Driver{sortIndicator('driver')}
            </th>
            <th
              onClick={() => handleSort('lap_number')}
              aria-sort={sortColumn === 'lap_number' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              Lap{sortIndicator('lap_number')}
            </th>
            <th
              onClick={() => handleSort('lap_duration')}
              aria-sort={sortColumn === 'lap_duration' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              Lap Time{sortIndicator('lap_duration')}
            </th>
            <th
              onClick={() => handleSort('sector_1')}
              aria-sort={sortColumn === 'sector_1' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              S1{sortIndicator('sector_1')}
            </th>
            <th
              onClick={() => handleSort('sector_2')}
              aria-sort={sortColumn === 'sector_2' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              S2{sortIndicator('sector_2')}
            </th>
            <th
              onClick={() => handleSort('sector_3')}
              aria-sort={sortColumn === 'sector_3' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              S3{sortIndicator('sector_3')}
            </th>
            <th role="columnheader">Valid</th>
          </tr>
        </thead>
        <tbody>
          {paginatedLaps.map((lap) => {
            const driver = driverMap.get(lap.driver_number);
            const lapClass = getLapClassName(lap);
            return (
              <tr
                key={`${lap.driver_number}-${lap.lap_number}`}
                className={`lap-row ${!lap.is_valid ? 'invalid-lap' : ''}`}
                onClick={() => onSelectLap?.(lap)}
                role="row"
                aria-label={`${driver?.name_acronym ?? lap.driver_number} Lap ${lap.lap_number}`}
              >
                <td style={{ color: driver?.team_colour ? `#${driver.team_colour.replace('#', '')}` : undefined }}>
                  {driver?.name_acronym ?? `#${lap.driver_number}`}
                </td>
                <td>{lap.lap_number}</td>
                <td className={lapClass}>{formatTime(lap.lap_duration)}</td>
                <td className={getSectorClassName(lap, 'sector_1', lap.duration_sector_1)}>
                  {formatTime(lap.duration_sector_1)}
                </td>
                <td className={getSectorClassName(lap, 'sector_2', lap.duration_sector_2)}>
                  {formatTime(lap.duration_sector_2)}
                </td>
                <td className={getSectorClassName(lap, 'sector_3', lap.duration_sector_3)}>
                  {formatTime(lap.duration_sector_3)}
                </td>
                <td>
                  {lap.is_valid ? '✓' : <span className="invalid-marker" aria-label="Invalid lap">✗</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Pagination */}
      <nav className="pagination" aria-label="Lap times pagination">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          ← Prev
        </button>
        <span aria-live="polite">
          Page {page} of {totalPages} ({sortedLaps.length} laps)
        </span>
        <button
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          Next →
        </button>
      </nav>
    </div>
  );
}
