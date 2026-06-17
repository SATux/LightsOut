import { useState, useMemo } from 'react';
import type { PitStopData, DriverInfo } from '../../api/types';

export type PitStopSortColumn = 'driver' | 'lap_number' | 'pit_duration';
export type SortDirection = 'asc' | 'desc';

export interface PitStopSummary {
  driverNumber: number;
  driverName: string;
  stopCount: number;
}

export interface PitStopTableProps {
  pitStops: PitStopData[];
  drivers: DriverInfo[];
  pageSize?: number;
}

/**
 * Compute pit stop summary: number of stops per driver and fastest stop.
 */
export function computePitStopSummary(
  pitStops: PitStopData[],
  drivers: DriverInfo[]
): { stopsPerDriver: PitStopSummary[]; fastestStop: PitStopData | null } {
  const driverMap = new Map<number, string>();
  for (const d of drivers) {
    driverMap.set(d.driver_number, d.name_acronym ?? d.full_name);
  }

  const countMap = new Map<number, number>();
  let fastestStop: PitStopData | null = null;

  for (const stop of pitStops) {
    countMap.set(stop.driver_number, (countMap.get(stop.driver_number) ?? 0) + 1);
    if (stop.pit_duration != null) {
      if (fastestStop == null || (fastestStop.pit_duration != null && stop.pit_duration < fastestStop.pit_duration)) {
        fastestStop = stop;
      }
    }
  }

  const stopsPerDriver: PitStopSummary[] = Array.from(countMap.entries())
    .map(([driverNumber, stopCount]) => ({
      driverNumber,
      driverName: driverMap.get(driverNumber) ?? `#${driverNumber}`,
      stopCount,
    }))
    .sort((a, b) => a.stopCount - b.stopCount);

  return { stopsPerDriver, fastestStop };
}

function formatDuration(seconds: number | undefined): string {
  if (seconds == null) return '-';
  return `${seconds.toFixed(3)}s`;
}

/**
 * PitStopTable displays sortable pit stop data with driver, lap, and duration.
 * Includes a summary showing stops per driver and fastest stop.
 */
export function PitStopTable({ pitStops, drivers, pageSize = 50 }: PitStopTableProps) {
  const [sortColumn, setSortColumn] = useState<PitStopSortColumn>('lap_number');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [page, setPage] = useState(1);

  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  const { stopsPerDriver, fastestStop } = useMemo(
    () => computePitStopSummary(pitStops, drivers),
    [pitStops, drivers]
  );

  // Sorted pit stops
  const sortedStops = useMemo(() => {
    const sorted = [...pitStops];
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
          cmp = (a.lap_number ?? 0) - (b.lap_number ?? 0);
          break;
        case 'pit_duration':
          cmp = (a.pit_duration ?? Infinity) - (b.pit_duration ?? Infinity);
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [pitStops, sortColumn, sortDirection, driverMap]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedStops.length / pageSize));
  const paginatedStops = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedStops.slice(start, start + pageSize);
  }, [sortedStops, page, pageSize]);

  const handleSort = (col: PitStopSortColumn) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection('asc');
    }
    setPage(1);
  };

  const sortIndicator = (col: PitStopSortColumn) => {
    if (sortColumn !== col) return '';
    return sortDirection === 'asc' ? ' \u25B2' : ' \u25BC';
  };

  if (pitStops.length === 0) {
    return (
      <div className="pit-stop-table-empty" role="status" aria-label="No pit stop data available">
        <p>No pit stop data available.</p>
      </div>
    );
  }

  return (
    <div className="pit-stop-table-container" aria-label="Pit stop data">
      {/* Pit Stop Summary */}
      <div className="pit-stop-summary" aria-label="Pit stop summary">
        <div className="pit-stop-summary__stats">
          {fastestStop && (
            <span className="pit-stop-summary__fastest" aria-label="Fastest pit stop">
              Fastest: {driverMap.get(fastestStop.driver_number)?.name_acronym ?? `#${fastestStop.driver_number}`}{' '}
              — {formatDuration(fastestStop.pit_duration)} (Lap {fastestStop.lap_number ?? '-'})
            </span>
          )}
        </div>
        <div className="pit-stop-summary__drivers" aria-label="Stops per driver">
          {stopsPerDriver.map((s) => (
            <span key={s.driverNumber} className="pit-stop-summary__driver-badge">
              {s.driverName}: {s.stopCount} stop{s.stopCount !== 1 ? 's' : ''}
            </span>
          ))}
        </div>
      </div>

      {/* Pit Stop Table */}
      <table role="grid" className="pit-stop-table">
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
              onClick={() => handleSort('pit_duration')}
              aria-sort={sortColumn === 'pit_duration' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              role="columnheader"
              style={{ cursor: 'pointer' }}
            >
              Duration{sortIndicator('pit_duration')}
            </th>
          </tr>
        </thead>
        <tbody>
          {paginatedStops.map((stop, idx) => {
            const driver = driverMap.get(stop.driver_number);
            const isFastest = fastestStop && stop === fastestStop;
            return (
              <tr
                key={`${stop.driver_number}-${stop.lap_number ?? idx}`}
                className={`pit-stop-row ${isFastest ? 'pit-stop-row--fastest' : ''}`}
                role="row"
                aria-label={`${driver?.name_acronym ?? stop.driver_number} pit stop at lap ${stop.lap_number ?? '-'}`}
              >
                <td style={{ color: driver?.team_colour ? `#${driver.team_colour.replace('#', '')}` : undefined }}>
                  {driver?.name_acronym ?? `#${stop.driver_number}`}
                </td>
                <td>{stop.lap_number ?? '-'}</td>
                <td className={isFastest ? 'fastest-duration' : ''}>
                  {formatDuration(stop.pit_duration)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Pagination */}
      {totalPages > 1 && (
        <nav className="pagination" aria-label="Pit stop table pagination">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            &larr; Prev
          </button>
          <span aria-live="polite">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            aria-label="Next page"
          >
            Next &rarr;
          </button>
        </nav>
      )}
    </div>
  );
}
