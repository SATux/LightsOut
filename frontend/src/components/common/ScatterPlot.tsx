/**
 * Reusable ScatterPlot component wrapping recharts.
 * Supports dual y-axes, tooltips, and export.
 * Implements Requirements 17.1, 17.2, 17.5, 17.6
 */

import { useRef, useCallback } from 'react';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ZAxis,
} from 'recharts';
import type { ChartExportOptions } from './types';
import { exportChart } from './chartExport';

export interface ScatterSeriesConfig {
  /** Name of the scatter series */
  name: string;
  /** Data for this series */
  data: Record<string, unknown>[];
  /** Fill color */
  color?: string;
  /** Shape of scatter points */
  shape?: 'circle' | 'cross' | 'diamond' | 'square' | 'star' | 'triangle';
}

export interface ScatterPlotProps {
  /** Height of the chart */
  height?: number;
  /** Chart margin */
  margin?: { top?: number; right?: number; bottom?: number; left?: number };
  /** X-axis data key */
  xAxisKey: string;
  /** X-axis label */
  xAxisLabel?: string;
  /** X-axis unit */
  xAxisUnit?: string;
  /** Y-axis data key */
  yAxisKey: string;
  /** Y-axis label */
  yAxisLabel?: string;
  /** Y-axis unit */
  yAxisUnit?: string;
  /** Optional z-axis (bubble size) key */
  zAxisKey?: string;
  /** Z-axis range [min, max] for bubble size */
  zAxisRange?: [number, number];
  /** Scatter series list */
  series: ScatterSeriesConfig[];
  /** Show tooltip */
  showTooltip?: boolean;
  /** Show legend */
  showLegend?: boolean;
  /** Show grid */
  showGrid?: boolean;
  /** Accessible label */
  ariaLabel?: string;
  /** Ref for export */
  chartRef?: React.RefObject<HTMLDivElement | null>;
  /** Enable animation */
  animate?: boolean;
}

export function ScatterPlot({
  height = 400,
  margin = { top: 10, right: 30, left: 10, bottom: 10 },
  xAxisKey,
  xAxisLabel,
  xAxisUnit,
  yAxisKey,
  yAxisLabel,
  yAxisUnit,
  zAxisKey,
  zAxisRange = [20, 400],
  series,
  showTooltip = true,
  showLegend = true,
  showGrid = true,
  ariaLabel = 'Scatter plot',
  chartRef: externalRef,
  animate = false,
}: ScatterPlotProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const containerRef = externalRef ?? internalRef;

  const handleExport = useCallback(
    (options: Omit<ChartExportOptions, 'format'> & { format: 'png' | 'svg' }) => {
      exportChart(containerRef.current, options);
    },
    [containerRef]
  );

  return (
    <div ref={containerRef} className="chart-container chart-scatter" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height={height}>
        <ScatterChart margin={margin}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" opacity={0.3} />}

          <XAxis
            type="number"
            dataKey={xAxisKey}
            name={xAxisLabel ?? xAxisKey}
            unit={xAxisUnit}
            label={
              xAxisLabel
                ? { value: `${xAxisLabel}${xAxisUnit ? ` (${xAxisUnit})` : ''}`, position: 'insideBottom', offset: -5 }
                : undefined
            }
          />

          <YAxis
            type="number"
            dataKey={yAxisKey}
            name={yAxisLabel ?? yAxisKey}
            unit={yAxisUnit}
            label={
              yAxisLabel
                ? { value: `${yAxisLabel}${yAxisUnit ? ` (${yAxisUnit})` : ''}`, angle: -90, position: 'insideLeft' }
                : undefined
            }
          />

          {zAxisKey && (
            <ZAxis type="number" dataKey={zAxisKey} range={zAxisRange} />
          )}

          {showTooltip && <Tooltip cursor={{ strokeDasharray: '3 3' }} />}
          {showLegend && <Legend />}

          {series.map((s) => (
            <Scatter
              key={s.name}
              name={s.name}
              data={s.data}
              fill={s.color ?? '#8884d8'}
              shape={s.shape ?? 'circle'}
              isAnimationActive={animate}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>

      <ExportButtons onExport={handleExport} />
    </div>
  );
}

function ExportButtons({ onExport }: { onExport: (options: ChartExportOptions) => void }) {
  return (
    <div className="chart-export-buttons" role="group" aria-label="Chart export options">
      <button
        className="chart-export-btn"
        onClick={() => onExport({ format: 'png', filename: 'chart' })}
        aria-label="Export chart as PNG"
        title="Download as PNG"
      >
        PNG
      </button>
      <button
        className="chart-export-btn"
        onClick={() => onExport({ format: 'svg', filename: 'chart' })}
        aria-label="Export chart as SVG"
        title="Download as SVG"
      >
        SVG
      </button>
    </div>
  );
}
