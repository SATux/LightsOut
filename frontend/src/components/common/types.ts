/**
 * Shared types for reusable chart and table components.
 */

export type SortDirection = 'asc' | 'desc';

export interface ChartExportOptions {
  filename?: string;
  format: 'png' | 'svg';
  width?: number;
  height?: number;
  backgroundColor?: string;
}

export interface AxisConfig {
  dataKey: string;
  label?: string;
  unit?: string;
  domain?: [number | 'auto', number | 'auto'];
  tickFormatter?: (value: unknown) => string;
}

export interface SeriesConfig {
  dataKey: string;
  name?: string;
  color?: string;
  strokeDasharray?: string;
  yAxisId?: 'left' | 'right';
}

export interface BrushConfig {
  /** Enable brushing for time range selection */
  enabled: boolean;
  /** Data key used for brush display */
  dataKey?: string;
  /** Height of brush component */
  height?: number;
  /** Brush stroke color */
  stroke?: string;
}

export interface ChartBaseProps {
  /** Chart data array */
  data: Record<string, unknown>[];
  /** Width of chart (defaults to 100% via ResponsiveContainer) */
  width?: number | string;
  /** Height of chart */
  height?: number;
  /** Chart margin */
  margin?: { top?: number; right?: number; bottom?: number; left?: number };
  /** X-axis configuration */
  xAxis: AxisConfig;
  /** Left Y-axis configuration */
  yAxis: AxisConfig;
  /** Right Y-axis configuration (dual y-axes) */
  yAxisRight?: AxisConfig;
  /** Series configurations */
  series: SeriesConfig[];
  /** Show tooltip */
  showTooltip?: boolean;
  /** Show legend */
  showLegend?: boolean;
  /** Show grid */
  showGrid?: boolean;
  /** Brush (time range selection) config */
  brush?: BrushConfig;
  /** Accessible label */
  ariaLabel?: string;
  /** Ref for export functionality */
  chartRef?: React.RefObject<HTMLDivElement | null>;
}

export interface ColumnDef<T> {
  /** Unique key for the column */
  key: string;
  /** Display header */
  header: string;
  /** Accessor function to get cell value from row */
  accessor: (row: T) => unknown;
  /** Whether column is sortable */
  sortable?: boolean;
  /** Whether column is filterable */
  filterable?: boolean;
  /** Custom cell renderer */
  render?: (value: unknown, row: T) => React.ReactNode;
  /** Custom sort comparator */
  comparator?: (a: T, b: T) => number;
  /** Column width */
  width?: string;
}

export interface TableProps<T> {
  /** Table data */
  data: T[];
  /** Column definitions */
  columns: ColumnDef<T>[];
  /** Configurable page size (default 25) */
  pageSize?: number;
  /** Page size options */
  pageSizeOptions?: number[];
  /** Unique row key extractor */
  getRowKey: (row: T, index: number) => string;
  /** Row click handler */
  onRowClick?: (row: T) => void;
  /** Row class name generator */
  getRowClassName?: (row: T) => string;
  /** Accessible label */
  ariaLabel?: string;
  /** Show filter row */
  showFilters?: boolean;
}
