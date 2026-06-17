/**
 * Reusable DataTable component with sorting, text filtering, and pagination.
 * Implements Requirement 17.4: column sorting, text filtering, and configurable page size.
 */

import { useState, useMemo, useCallback } from 'react';
import type { SortDirection, TableProps } from './types';

interface SortState {
  column: string | null;
  direction: SortDirection;
}

export function DataTable<T>({
  data,
  columns,
  pageSize: initialPageSize = 25,
  pageSizeOptions = [10, 25, 50, 100],
  getRowKey,
  onRowClick,
  getRowClassName,
  ariaLabel = 'Data table',
  showFilters = true,
}: TableProps<T>) {
  const [sort, setSort] = useState<SortState>({ column: null, direction: 'asc' });
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  // Filter data
  const filteredData = useMemo(() => {
    if (!showFilters) return data;

    const activeFilters = Object.entries(filters).filter(([, value]) => value.trim() !== '');
    if (activeFilters.length === 0) return data;

    return data.filter((row) => {
      return activeFilters.every(([colKey, filterValue]) => {
        const column = columns.find((c) => c.key === colKey);
        if (!column) return true;
        const cellValue = column.accessor(row);
        if (cellValue == null) return false;
        return String(cellValue).toLowerCase().includes(filterValue.toLowerCase());
      });
    });
  }, [data, filters, columns, showFilters]);

  // Sort data
  const sortedData = useMemo(() => {
    if (!sort.column) return filteredData;

    const column = columns.find((c) => c.key === sort.column);
    if (!column) return filteredData;

    const sorted = [...filteredData];
    sorted.sort((a, b) => {
      if (column.comparator) {
        const cmp = column.comparator(a, b);
        return sort.direction === 'asc' ? cmp : -cmp;
      }

      const valA = column.accessor(a);
      const valB = column.accessor(b);

      // Handle null/undefined
      if (valA == null && valB == null) return 0;
      if (valA == null) return sort.direction === 'asc' ? 1 : -1;
      if (valB == null) return sort.direction === 'asc' ? -1 : 1;

      let cmp = 0;
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA - valB;
      } else {
        cmp = String(valA).localeCompare(String(valB));
      }

      return sort.direction === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [filteredData, sort, columns]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, page, pageSize]);

  // Ensure page is valid when data changes
  const effectivePage = Math.min(page, totalPages);
  if (effectivePage !== page) {
    setPage(effectivePage);
  }

  const handleSort = useCallback((columnKey: string) => {
    setSort((prev) => {
      if (prev.column === columnKey) {
        return { column: columnKey, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { column: columnKey, direction: 'asc' };
    });
    setPage(1);
  }, []);

  const handleFilterChange = useCallback((columnKey: string, value: string) => {
    setFilters((prev) => ({ ...prev, [columnKey]: value }));
    setPage(1);
  }, []);

  const handlePageSizeChange = useCallback((newSize: number) => {
    setPageSize(newSize);
    setPage(1);
  }, []);

  const sortIndicator = (columnKey: string): string => {
    if (sort.column !== columnKey) return '';
    return sort.direction === 'asc' ? ' \u25B2' : ' \u25BC';
  };

  return (
    <div className="data-table-container" aria-label={ariaLabel}>
      <div className="data-table-wrapper">
        <table role="grid" className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  role="columnheader"
                  aria-sort={
                    sort.column === col.key
                      ? sort.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  style={{ cursor: col.sortable !== false ? 'pointer' : 'default', width: col.width }}
                  onClick={() => col.sortable !== false && handleSort(col.key)}
                >
                  {col.header}{col.sortable !== false ? sortIndicator(col.key) : ''}
                </th>
              ))}
            </tr>
            {showFilters && (
              <tr className="filter-row" role="row">
                {columns.map((col) => (
                  <th key={`filter-${col.key}`} className="filter-cell">
                    {col.filterable !== false ? (
                      <input
                        type="text"
                        className="column-filter"
                        placeholder={`Filter ${col.header}...`}
                        value={filters[col.key] ?? ''}
                        onChange={(e) => handleFilterChange(col.key, e.target.value)}
                        aria-label={`Filter by ${col.header}`}
                      />
                    ) : null}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="empty-row">
                  No data available
                </td>
              </tr>
            ) : (
              paginatedData.map((row, index) => {
                const rowKey = getRowKey(row, (page - 1) * pageSize + index);
                const rowClassName = getRowClassName?.(row) ?? '';
                return (
                  <tr
                    key={rowKey}
                    className={`data-row ${rowClassName} ${onRowClick ? 'clickable' : ''}`}
                    onClick={() => onRowClick?.(row)}
                    role="row"
                    tabIndex={onRowClick ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }}
                  >
                    {columns.map((col) => {
                      const value = col.accessor(row);
                      return (
                        <td key={col.key}>
                          {col.render ? col.render(value, row) : formatCellValue(value)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination controls */}
      <nav className="data-table-pagination" aria-label="Table pagination">
        <div className="pagination-info">
          <span aria-live="polite">
            Showing {sortedData.length === 0 ? 0 : (page - 1) * pageSize + 1}
            {' '}-{' '}
            {Math.min(page * pageSize, sortedData.length)} of {sortedData.length} rows
            {filteredData.length !== data.length && ` (filtered from ${data.length})`}
          </span>
        </div>

        <div className="pagination-controls">
          <label htmlFor="page-size-select" className="page-size-label">
            Rows per page:
          </label>
          <select
            id="page-size-select"
            value={pageSize}
            onChange={(e) => handlePageSizeChange(Number(e.target.value))}
            className="page-size-select"
            aria-label="Rows per page"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>

          <button
            onClick={() => setPage(1)}
            disabled={page <= 1}
            aria-label="First page"
            className="pagination-btn"
          >
            &laquo;
          </button>
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            aria-label="Previous page"
            className="pagination-btn"
          >
            &lsaquo;
          </button>
          <span className="page-indicator" aria-live="polite">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            aria-label="Next page"
            className="pagination-btn"
          >
            &rsaquo;
          </button>
          <button
            onClick={() => setPage(totalPages)}
            disabled={page >= totalPages}
            aria-label="Last page"
            className="pagination-btn"
          >
            &raquo;
          </button>
        </div>
      </nav>
    </div>
  );
}

function formatCellValue(value: unknown): string {
  if (value == null) return '-';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : value.toFixed(3);
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}
