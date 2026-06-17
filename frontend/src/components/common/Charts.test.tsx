import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LineChart } from './LineChart';
import { AreaChart } from './AreaChart';
import { BarChart } from './BarChart';
import { ScatterPlot } from './ScatterPlot';

// Mock recharts' ResponsiveContainer since jsdom has no layout engine
vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="responsive-container" style={{ width: 800, height: 400 }}>
        {children}
      </div>
    ),
  };
});

const sampleData = [
  { time: 0, speed: 200, throttle: 80 },
  { time: 1, speed: 250, throttle: 90 },
  { time: 2, speed: 220, throttle: 70 },
  { time: 3, speed: 300, throttle: 100 },
];

describe('LineChart', () => {
  it('renders with aria label and export buttons', () => {
    render(
      <LineChart
        data={sampleData}
        xAxis={{ dataKey: 'time', label: 'Time' }}
        yAxis={{ dataKey: 'speed', label: 'Speed', unit: 'km/h' }}
        series={[{ dataKey: 'speed', name: 'Speed', color: '#e10600' }]}
        ariaLabel="Speed chart"
      />
    );

    expect(screen.getByLabelText('Speed chart')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as PNG')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as SVG')).toBeInTheDocument();
  });

  it('renders with dual y-axes', () => {
    const { container } = render(
      <LineChart
        data={sampleData}
        xAxis={{ dataKey: 'time' }}
        yAxis={{ dataKey: 'speed', label: 'Speed', unit: 'km/h' }}
        yAxisRight={{ dataKey: 'throttle', label: 'Throttle', unit: '%' }}
        series={[
          { dataKey: 'speed', name: 'Speed', color: '#e10600', yAxisId: 'left' },
          { dataKey: 'throttle', name: 'Throttle', color: '#00e106', yAxisId: 'right' },
        ]}
      />
    );

    expect(container.querySelector('.chart-line')).toBeInTheDocument();
  });

  it('renders with brush enabled', () => {
    render(
      <LineChart
        data={sampleData}
        xAxis={{ dataKey: 'time' }}
        yAxis={{ dataKey: 'speed' }}
        series={[{ dataKey: 'speed', name: 'Speed' }]}
        brush={{ enabled: true }}
      />
    );

    expect(screen.getByLabelText('Line chart')).toBeInTheDocument();
  });
});

describe('AreaChart', () => {
  it('renders with aria label and export buttons', () => {
    render(
      <AreaChart
        data={sampleData}
        xAxis={{ dataKey: 'time', label: 'Time' }}
        yAxis={{ dataKey: 'speed', label: 'Speed' }}
        series={[{ dataKey: 'speed', name: 'Speed', color: '#8884d8' }]}
        ariaLabel="Speed area chart"
      />
    );

    expect(screen.getByLabelText('Speed area chart')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as PNG')).toBeInTheDocument();
  });

  it('renders stacked areas', () => {
    const { container } = render(
      <AreaChart
        data={sampleData}
        xAxis={{ dataKey: 'time' }}
        yAxis={{ dataKey: 'speed' }}
        series={[
          { dataKey: 'speed', name: 'Speed', color: '#8884d8' },
          { dataKey: 'throttle', name: 'Throttle', color: '#82ca9d' },
        ]}
        stacked={true}
      />
    );

    expect(container.querySelector('.chart-area')).toBeInTheDocument();
  });
});

describe('BarChart', () => {
  it('renders with aria label and export buttons', () => {
    render(
      <BarChart
        data={sampleData}
        xAxis={{ dataKey: 'time', label: 'Time' }}
        yAxis={{ dataKey: 'speed', label: 'Speed' }}
        series={[{ dataKey: 'speed', name: 'Speed', color: '#e10600' }]}
        ariaLabel="Speed bar chart"
      />
    );

    expect(screen.getByLabelText('Speed bar chart')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as PNG')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as SVG')).toBeInTheDocument();
  });

  it('renders stacked bars', () => {
    const { container } = render(
      <BarChart
        data={sampleData}
        xAxis={{ dataKey: 'time' }}
        yAxis={{ dataKey: 'speed' }}
        series={[
          { dataKey: 'speed', name: 'Speed' },
          { dataKey: 'throttle', name: 'Throttle' },
        ]}
        stacked={true}
      />
    );

    expect(container.querySelector('.chart-bar')).toBeInTheDocument();
  });
});

describe('ScatterPlot', () => {
  const scatterData = [
    { speed: 200, throttle: 80 },
    { speed: 250, throttle: 90 },
    { speed: 300, throttle: 100 },
  ];

  it('renders with aria label and export buttons', () => {
    render(
      <ScatterPlot
        xAxisKey="speed"
        xAxisLabel="Speed"
        xAxisUnit="km/h"
        yAxisKey="throttle"
        yAxisLabel="Throttle"
        yAxisUnit="%"
        series={[{ name: 'Drivers', data: scatterData, color: '#e10600' }]}
        ariaLabel="Speed vs Throttle scatter"
      />
    );

    expect(screen.getByLabelText('Speed vs Throttle scatter')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as PNG')).toBeInTheDocument();
    expect(screen.getByLabelText('Export chart as SVG')).toBeInTheDocument();
  });

  it('renders multiple series', () => {
    const { container } = render(
      <ScatterPlot
        xAxisKey="speed"
        yAxisKey="throttle"
        series={[
          { name: 'Team A', data: scatterData.slice(0, 2), color: '#ff0000' },
          { name: 'Team B', data: scatterData.slice(1), color: '#0000ff' },
        ]}
      />
    );

    expect(container.querySelector('.chart-scatter')).toBeInTheDocument();
  });
});
