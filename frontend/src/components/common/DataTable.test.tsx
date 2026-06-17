import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DataTable } from './DataTable';
import type { ColumnDef } from './types';

interface TestRow {
  id: number;
  name: string;
  value: number;
  category: string;
}

const testData: TestRow[] = [
  { id: 1, name: 'Alpha', value: 30, category: 'A' },
  { id: 2, name: 'Beta', value: 10, category: 'B' },
  { id: 3, name: 'Gamma', value: 20, category: 'A' },
  { id: 4, name: 'Delta', value: 50, category: 'C' },
  { id: 5, name: 'Epsilon', value: 40, category: 'B' },
];

const columns: ColumnDef<TestRow>[] = [
  { key: 'name', header: 'Name', accessor: (r) => r.name },
  { key: 'value', header: 'Value', accessor: (r) => r.value },
  { key: 'category', header: 'Category', accessor: (r) => r.category },
];

describe('DataTable', () => {
  it('renders all rows and columns', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
      />
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.getByText('Gamma')).toBeInTheDocument();
    expect(screen.getByText('Delta')).toBeInTheDocument();
    expect(screen.getByText('Epsilon')).toBeInTheDocument();
  });

  it('sorts by column ascending then descending on click', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        showFilters={false}
      />
    );

    // Click the "Value" column header to sort ascending
    fireEvent.click(screen.getByText('Value'));

    const rows = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    // First row should be Beta (value=10) after ascending sort
    expect(rows[0]).toHaveTextContent('Beta');
    expect(rows[0]).toHaveTextContent('10');

    // Click again for descending
    fireEvent.click(screen.getByText(/Value/));
    const rowsDesc = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    expect(rowsDesc[0]).toHaveTextContent('Delta');
    expect(rowsDesc[0]).toHaveTextContent('50');
  });

  it('filters rows by text input', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        showFilters={true}
      />
    );

    const filterInput = screen.getByPlaceholderText('Filter Name...');
    fireEvent.change(filterInput, { target: { value: 'alph' } });

    // Only Alpha should be visible
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.queryByText('Beta')).not.toBeInTheDocument();
  });

  it('paginates data with configurable page size', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        pageSize={2}
        showFilters={false}
      />
    );

    // Should show "Page 1 of 3" with 5 items and page size 2
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 - 2 of 5 rows')).toBeInTheDocument();

    // Only 2 rows shown
    const rows = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    expect(rows).toHaveLength(2);
  });

  it('navigates pages', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        pageSize={2}
        showFilters={false}
      />
    );

    // Go to next page
    fireEvent.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();

    // Go to last page
    fireEvent.click(screen.getByLabelText('Last page'));
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();

    // Only 1 row on last page
    const rows = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    expect(rows).toHaveLength(1);
  });

  it('handles page size change', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        pageSize={2}
        pageSizeOptions={[2, 5, 10]}
        showFilters={false}
      />
    );

    const select = screen.getByLabelText('Rows per page');
    fireEvent.change(select, { target: { value: '5' } });

    // All rows visible on one page
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
    const rows = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    expect(rows).toHaveLength(5);
  });

  it('calls onRowClick when a row is clicked', () => {
    const handleClick = vi.fn();
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        onRowClick={handleClick}
        showFilters={false}
      />
    );

    const rows = screen.getAllByRole('row').filter((r) => r.className.includes('data-row'));
    fireEvent.click(rows[0]);
    expect(handleClick).toHaveBeenCalledWith(testData[0]);
  });

  it('renders empty state when no data', () => {
    render(
      <DataTable
        data={[]}
        columns={columns}
        getRowKey={(_, i) => String(i)}
      />
    );

    expect(screen.getByText('No data available')).toBeInTheDocument();
  });

  it('supports custom cell renderers', () => {
    const customColumns: ColumnDef<TestRow>[] = [
      {
        key: 'name',
        header: 'Name',
        accessor: (r) => r.name,
        render: (val) => <strong data-testid="custom-cell">{String(val)}</strong>,
      },
    ];

    render(
      <DataTable
        data={testData.slice(0, 1)}
        columns={customColumns}
        getRowKey={(r) => String(r.id)}
        showFilters={false}
      />
    );

    const cell = screen.getByTestId('custom-cell');
    expect(cell.tagName).toBe('STRONG');
    expect(cell).toHaveTextContent('Alpha');
  });

  it('has correct ARIA attributes for sorted columns', () => {
    render(
      <DataTable
        data={testData}
        columns={columns}
        getRowKey={(r) => String(r.id)}
        showFilters={false}
      />
    );

    const nameHeader = screen.getByText('Name');
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');

    fireEvent.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
  });
});
