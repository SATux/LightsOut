import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { TrackMap, generateTrackPath, calculateViewBox } from './TrackMap';
import { CarMarker } from './CarMarker';
import type { LocationData, DriverInfo, PositionData, IntervalData, CarDataPoint } from '../../api/types';

// --- Unit tests for utility functions ---

describe('generateTrackPath', () => {
  it('returns empty string for empty coordinates', () => {
    expect(generateTrackPath([])).toBe('');
  });

  it('returns M command for single coordinate', () => {
    expect(generateTrackPath([{ x: 10, y: 20 }])).toBe('M 10 20');
  });

  it('generates closed path with M, L, and Z for multiple coordinates', () => {
    const coords = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const path = generateTrackPath(coords);
    expect(path).toBe('M 0 0 L 100 0 L 100 100 L 0 100 Z');
  });

  it('handles negative coordinates', () => {
    const coords = [
      { x: -50, y: -30 },
      { x: 50, y: 30 },
    ];
    const path = generateTrackPath(coords);
    expect(path).toBe('M -50 -30 L 50 30 Z');
  });
});

describe('calculateViewBox', () => {
  it('returns default viewBox for empty coordinates', () => {
    const vb = calculateViewBox([]);
    expect(vb).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });
  });

  it('calculates correct bounds with default padding', () => {
    const coords = [
      { x: 100, y: 200 },
      { x: 300, y: 400 },
    ];
    const vb = calculateViewBox(coords);
    // padding default = 50
    expect(vb.x).toBe(50); // 100 - 50
    expect(vb.y).toBe(150); // 200 - 50
    expect(vb.width).toBe(300); // (300 - 100) + 100
    expect(vb.height).toBe(300); // (400 - 200) + 100
  });

  it('applies custom padding', () => {
    const coords = [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
    ];
    const vb = calculateViewBox(coords, 10);
    expect(vb.x).toBe(-10);
    expect(vb.y).toBe(-10);
    expect(vb.width).toBe(120);
    expect(vb.height).toBe(120);
  });

  it('handles single point', () => {
    const coords = [{ x: 50, y: 60 }];
    const vb = calculateViewBox(coords, 20);
    expect(vb.x).toBe(30);
    expect(vb.y).toBe(40);
    expect(vb.width).toBe(40);
    expect(vb.height).toBe(40);
  });
});

// --- Component tests ---

const mockDrivers: DriverInfo[] = [
  { driver_number: 1, full_name: 'Max Verstappen', name_acronym: 'VER', team_name: 'Red Bull', team_colour: '3671C6' },
  { driver_number: 44, full_name: 'Lewis Hamilton', name_acronym: 'HAM', team_name: 'Mercedes', team_colour: '27F4D2' },
];

const mockLocationData: LocationData[] = [
  { driver_number: 1, date: '2024-03-24T15:00:01Z', x: 100, y: 200 },
  { driver_number: 44, date: '2024-03-24T15:00:01Z', x: 150, y: 250 },
];

const mockPositions: PositionData[] = [
  { driver_number: 1, date: '2024-03-24T15:00:01Z', position: 1 },
  { driver_number: 44, date: '2024-03-24T15:00:01Z', position: 2 },
];

const mockIntervals: IntervalData[] = [
  { driver_number: 1, date: '2024-03-24T15:00:01Z', gap_to_leader: 0 },
  { driver_number: 44, date: '2024-03-24T15:00:01Z', gap_to_leader: 1.234 },
];

const mockCarData: CarDataPoint[] = [
  { date: '2024-03-24T15:00:01Z', driver_number: 1, speed: 310 },
  { date: '2024-03-24T15:00:01Z', driver_number: 44, speed: 305 },
];

const mockTrackCoordinates = [
  { x: 0, y: 0 },
  { x: 200, y: 0 },
  { x: 200, y: 300 },
  { x: 0, y: 300 },
];

describe('TrackMap', () => {
  it('renders empty state when no track coordinates', () => {
    render(
      <TrackMap
        trackCoordinates={[]}
        locationData={[]}
        drivers={[]}
      />
    );
    expect(screen.getByText(/No track data available/)).toBeInTheDocument();
  });

  it('renders SVG with track outline when coordinates provided', () => {
    render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
      />
    );
    const svg = screen.getByRole('img', { name: /Circuit track visualization/ });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelector('.track-outline')).toBeInTheDocument();
  });

  it('renders car markers for each driver with location data', () => {
    render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={mockLocationData}
        drivers={mockDrivers}
        positions={mockPositions}
        intervals={mockIntervals}
        carData={mockCarData}
      />
    );
    // Should render 2 car markers
    const markers = screen.getAllByRole('img', { name: /Driver/ });
    expect(markers).toHaveLength(2);
  });

  it('renders corner overlays', () => {
    const corners = [
      { number: 1, x: 50, y: 50 },
      { number: 2, x: 150, y: 150 },
    ];
    const { container } = render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
        corners={corners}
      />
    );
    const cornerGroups = container.querySelectorAll('.corner-overlay');
    expect(cornerGroups).toHaveLength(2);
  });

  it('renders DRS zone overlays', () => {
    const drsZones = [
      { id: 'drs1', detectionX: 10, detectionY: 10, activationX: 30, activationY: 10, endX: 80, endY: 10 },
    ];
    const { container } = render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
        drsZones={drsZones}
      />
    );
    expect(container.querySelector('.drs-zone-overlay')).toBeInTheDocument();
  });

  it('renders pit lane overlay', () => {
    const pitLane = { entryX: 20, entryY: 280, exitX: 20, exitY: 20 };
    render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
        pitLane={pitLane}
      />
    );
    expect(screen.getByText('PIT IN')).toBeInTheDocument();
    expect(screen.getByText('PIT OUT')).toBeInTheDocument();
  });

  it('renders start/finish overlay', () => {
    const startFinish = { x: 100, y: 0 };
    render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
        startFinish={startFinish}
      />
    );
    expect(screen.getByText('S/F')).toBeInTheDocument();
  });

  it('supports zoom via wheel event', () => {
    const { container } = render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
      />
    );
    const svg = container.querySelector('svg')!;
    // Zoom in
    fireEvent.wheel(svg, { deltaY: -100 });
    // The transform should have scale > 1
    const g = svg.querySelector('g');
    expect(g?.getAttribute('transform')).toContain('scale(');
  });

  it('supports panning via mouse drag', () => {
    const { container } = render(
      <TrackMap
        trackCoordinates={mockTrackCoordinates}
        locationData={[]}
        drivers={[]}
      />
    );
    const svg = container.querySelector('svg')!;
    fireEvent.mouseDown(svg, { clientX: 100, clientY: 100, button: 0 });
    fireEvent.mouseMove(svg, { clientX: 150, clientY: 120 });
    fireEvent.mouseUp(svg);
    const g = svg.querySelector('g');
    expect(g?.getAttribute('transform')).toContain('translate(');
  });
});

describe('CarMarker', () => {
  it('renders marker with driver number', () => {
    render(
      <svg>
        <CarMarker
          x={100}
          y={200}
          driverNumber={1}
          driverName="Max Verstappen"
          teamColor="#3671C6"
        />
      </svg>
    );
    const marker = screen.getByRole('img', { name: /Driver 1 Max Verstappen/ });
    expect(marker).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('shows tooltip on hover', () => {
    render(
      <svg>
        <CarMarker
          x={100}
          y={200}
          driverNumber={44}
          driverName="Lewis Hamilton"
          teamColor="#27F4D2"
          speed={305}
          position={2}
          gapToLeader={1.234}
        />
      </svg>
    );
    const marker = screen.getByRole('img', { name: /Driver 44/ });
    fireEvent.mouseEnter(marker);

    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    expect(screen.getByText('Lewis Hamilton')).toBeInTheDocument();
    expect(screen.getByText('Speed: 305 km/h')).toBeInTheDocument();
    expect(screen.getByText('Position: P2')).toBeInTheDocument();
    expect(screen.getByText('Gap: +1.234s')).toBeInTheDocument();
  });

  it('hides tooltip on mouse leave', () => {
    render(
      <svg>
        <CarMarker
          x={100}
          y={200}
          driverNumber={1}
          driverName="Max Verstappen"
          teamColor="#3671C6"
          speed={310}
          position={1}
          gapToLeader={0}
        />
      </svg>
    );
    const marker = screen.getByRole('img', { name: /Driver 1/ });
    fireEvent.mouseEnter(marker);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    expect(screen.getByText('Leader')).toBeInTheDocument();

    fireEvent.mouseLeave(marker);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows tooltip on focus for keyboard accessibility', () => {
    render(
      <svg>
        <CarMarker
          x={100}
          y={200}
          driverNumber={16}
          driverName="Charles Leclerc"
          teamColor="#E8002D"
          speed={300}
          position={3}
          gapToLeader={2.5}
        />
      </svg>
    );
    const marker = screen.getByRole('img', { name: /Driver 16/ });
    fireEvent.focus(marker);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('displays N/A for missing data', () => {
    render(
      <svg>
        <CarMarker
          x={100}
          y={200}
          driverNumber={55}
          driverName="Carlos Sainz"
          teamColor="#E8002D"
        />
      </svg>
    );
    const marker = screen.getByRole('img', { name: /Driver 55/ });
    fireEvent.mouseEnter(marker);
    expect(screen.getByText('Speed: N/A')).toBeInTheDocument();
    expect(screen.getByText('Position: N/A')).toBeInTheDocument();
    expect(screen.getByText('Gap: N/A')).toBeInTheDocument();
  });
});
