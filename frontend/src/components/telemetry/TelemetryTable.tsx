import { useState, useMemo } from 'react';
import type { CarDataPoint } from '../../api/types';
import type { DriverSelection } from './TelemetryChart';

export interface TelemetryTableProps {
  data: CarDataPoint[];
  selectedDrivers: DriverSelection[];
  pageSize?: number;
}

type SortField = 'date' | 'driver_number' | 'speed' | 'rpm' | 'throttle' | 'brake' | 'drs' | 'n_gear';
type SortDirection = 'asc' | 'desc';

export function TelemetryTable({ data, selectedDrivers, pageSize = 50 }: TelemetryTableProps) {
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPage] = useState(0);

  const filteredData = useMemo(() => {
    const driverNumbers = new Set(selectedDrivers.map((d) => d.driverNumber));
    return data.filter((point) => driverNumbers.has(point.driver_number));
  }, [data, selectedDrivers]);

  const sortedData = useMemo(() => {
    const sorted = [...filteredData];
    sorted.sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      const numA = Number(aVal);
      const numB = Number(bVal);
      return sortDir === 'asc' ? numA - numB : numB - numA;
    });
    return sorted;
  }, [filteredData, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const pageData = sortedData.slice(page * pageSize, (page + 1) * pageSize);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(0);
  };

  const columns: { key: SortField; label: string }[] = [
    { key: 'date', label: 'Date' },
    { key: 'driver_number', label: 'Driver' },
    { key: 'speed', label: 'Speed (km/h)' },
    { key: 'rpm', label: 'RPM' },
    { key: 'throttle', label: 'Throttle (%)' },
    { key: 'brake', label: 'Brake (%)' },
    { key: 'drs', label: 'DRS' },
    { key: 'n_gear', label: 'Gear' },
  ];

  const getSortIndicator = (field: SortField) => {
    if (sortField !== field) return '';
    return sortDir === 'asc' ? ' ▲' : ' ▼';
  };

  const getDriverColor = (driverNumber: number) => {
    const driver = selectedDrivers.find((d) => d.driverNumber === driverNumber);
    return driver?.color ?? 'inherit';
  };

  if (filteredData.length === 0) {
    return (
      <div className="telemetry-table-empty" role="status" aria-label="No telemetry data available">
        <p>No telemetry data available.</p>
      </div>
    );
  }

  return (
    <div className="telemetry-table" aria-label="Telemetry data table">
      <div className="telemetry-table-scroll" style={{ overflowX: 'auto' }}>
        <table role="grid" aria-label="Telemetry data points">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  role="columnheader"
                  aria-sort={sortField === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  onClick={() => handleSort(col.key)}
                  style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  {col.label}{getSortIndicator(col.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageData.map((row, idx) => (
              <tr key={`${row.date}-${row.driver_number}-${idx}`}>
                <td>{row.date}</td>
                <td style={{ color: getDriverColor(row.driver_number), fontWeight: 'bold' }}>
                  {row.driver_number}
                </td>
                <td>{row.speed ?? '—'}</td>
                <td>{row.rpm ?? '—'}</td>
                <td>{row.throttle ?? '—'}</td>
                <td>{row.brake ?? '—'}</td>
                <td>{row.drs ?? '—'}</td>
                <td>{row.n_gear ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="telemetry-table-pagination" aria-label="Table pagination">
        <button
          onClick={() => setPage((p) => Math.max(0, p - 1))}
          disabled={page === 0}
          aria-label="Previous page"
        >
          ← Previous
        </button>
        <span>
          Page {page + 1} of {totalPages} ({sortedData.length} rows)
        </span>
        <button
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
          disabled={page >= totalPages - 1}
          aria-label="Next page"
        >
          Next →
        </button>
      </div>
    </div>
  );
}
