/**
 * Reusable LineChart component wrapping recharts.
 * Supports dual y-axes, tooltips, brushing (time range selection), and export.
 * Implements Requirements 17.1, 17.2, 17.5, 17.6, 17.7
 */

import { useRef, useCallback } from 'react';
import {
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Brush,
} from 'recharts';
import type { ChartBaseProps, ChartExportOptions } from './types';
import { exportChart } from './chartExport';

export interface LineChartProps extends ChartBaseProps {
  /** Curve type for lines */
  curveType?: 'linear' | 'monotone' | 'step' | 'basis';
  /** Show dots on data points */
  showDots?: boolean;
  /** Enable animation */
  animate?: boolean;
}

export function LineChart({
  data,
  height = 400,
  margin = { top: 10, right: 30, left: 10, bottom: 10 },
  xAxis,
  yAxis,
  yAxisRight,
  series,
  showTooltip = true,
  showLegend = true,
  showGrid = true,
  brush,
  ariaLabel = 'Line chart',
  chartRef: externalRef,
  curveType = 'monotone',
  showDots = false,
  animate = false,
}: LineChartProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const containerRef = externalRef ?? internalRef;

  const handleExport = useCallback(
    (options: Omit<ChartExportOptions, 'format'> & { format: 'png' | 'svg' }) => {
      exportChart(containerRef.current, options);
    },
    [containerRef]
  );

  return (
    <div ref={containerRef} className="chart-container chart-line" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height={height}>
        <RechartsLineChart data={data} margin={margin}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" opacity={0.3} />}

          <XAxis
            dataKey={xAxis.dataKey}
            label={xAxis.label ? { value: xAxis.label, position: 'insideBottom', offset: -5 } : undefined}
            tickFormatter={xAxis.tickFormatter}
          />

          <YAxis
            yAxisId="left"
            label={
              yAxis.label
                ? { value: `${yAxis.label}${yAxis.unit ? ` (${yAxis.unit})` : ''}`, angle: -90, position: 'insideLeft' }
                : undefined
            }
            domain={yAxis.domain}
            tickFormatter={yAxis.tickFormatter}
          />

          {yAxisRight && (
            <YAxis
              yAxisId="right"
              orientation="right"
              label={
                yAxisRight.label
                  ? { value: `${yAxisRight.label}${yAxisRight.unit ? ` (${yAxisRight.unit})` : ''}`, angle: 90, position: 'insideRight' }
                  : undefined
              }
              domain={yAxisRight.domain}
              tickFormatter={yAxisRight.tickFormatter}
            />
          )}
          {!yAxisRight && <YAxis yAxisId="right" orientation="right" hide />}

          {showTooltip && <Tooltip />}
          {showLegend && <Legend />}

          {series.map((s) => (
            <Line
              key={s.dataKey}
              type={curveType}
              dataKey={s.dataKey}
              name={s.name ?? s.dataKey}
              stroke={s.color ?? '#8884d8'}
              strokeDasharray={s.strokeDasharray}
              yAxisId={s.yAxisId ?? 'left'}
              dot={showDots}
              connectNulls
              isAnimationActive={animate}
            />
          ))}

          {brush?.enabled && (
            <Brush
              dataKey={brush.dataKey ?? xAxis.dataKey}
              height={brush.height ?? 30}
              stroke={brush.stroke ?? 'var(--accent-color, #e10600)'}
            />
          )}
        </RechartsLineChart>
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
