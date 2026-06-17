import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import type { MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent, WheelEvent as ReactWheelEvent } from 'react';
import { CarMarker } from './CarMarker';
import type { LocationData, DriverInfo, PositionData, IntervalData, CarDataPoint } from '../../api/types';
import './TrackMap.css';

// --- Utility functions ---

export interface Coordinate {
  x: number;
  y: number;
}

/**
 * Generates an SVG path "d" attribute from a sequence of coordinates.
 * Uses "M" for the first point and "L" for subsequent points, then closes the path with "Z".
 */
export function generateTrackPath(coordinates: Coordinate[]): string {
  if (coordinates.length === 0) return '';
  if (coordinates.length === 1) return `M ${coordinates[0].x} ${coordinates[0].y}`;

  const parts: string[] = [`M ${coordinates[0].x} ${coordinates[0].y}`];
  for (let i = 1; i < coordinates.length; i++) {
    parts.push(`L ${coordinates[i].x} ${coordinates[i].y}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Calculates a viewBox from coordinate bounds with padding.
 */
export function calculateViewBox(
  coordinates: Coordinate[],
  padding = 50
): { x: number; y: number; width: number; height: number } {
  if (coordinates.length === 0) {
    return { x: 0, y: 0, width: 1000, height: 1000 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const coord of coordinates) {
    if (coord.x < minX) minX = coord.x;
    if (coord.y < minY) minY = coord.y;
    if (coord.x > maxX) maxX = coord.x;
    if (coord.y > maxY) maxY = coord.y;
  }

  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + 2 * padding,
    height: maxY - minY + 2 * padding,
  };
}

// --- Overlay types ---

export interface CornerOverlay {
  number: number;
  x: number;
  y: number;
}

export interface DRSZone {
  id: string;
  detectionX: number;
  detectionY: number;
  activationX: number;
  activationY: number;
  endX: number;
  endY: number;
}

export interface PitLaneOverlay {
  entryX: number;
  entryY: number;
  exitX: number;
  exitY: number;
}

export interface StartFinishOverlay {
  x: number;
  y: number;
  angle?: number;
}

export interface TrackMapProps {
  /** Location data for building the track outline (from a reference lap) */
  trackCoordinates: Coordinate[];
  /** Latest location data per driver */
  locationData: LocationData[];
  /** Driver info for names and team colors */
  drivers: DriverInfo[];
  /** Current position data per driver */
  positions?: PositionData[];
  /** Interval data per driver */
  intervals?: IntervalData[];
  /** Telemetry data for speed info per driver */
  carData?: CarDataPoint[];
  /** Circuit overlay data */
  corners?: CornerOverlay[];
  drsZones?: DRSZone[];
  pitLane?: PitLaneOverlay;
  startFinish?: StartFinishOverlay;
}

interface Transform {
  x: number;
  y: number;
  scale: number;
}

/**
 * SVG Track Map component that renders a 2D circuit visualization with car positions.
 * Supports zoom/pan via mouse wheel + drag and touch gestures.
 */
export function TrackMap({
  trackCoordinates,
  locationData,
  drivers,
  positions = [],
  intervals = [],
  carData = [],
  corners = [],
  drsZones = [],
  pitLane,
  startFinish,
}: TrackMapProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, scale: 1 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTouchDistance = useRef<number | null>(null);

  // Generate the track outline path
  const trackPath = useMemo(() => generateTrackPath(trackCoordinates), [trackCoordinates]);

  // Calculate viewBox
  const viewBox = useMemo(() => calculateViewBox(trackCoordinates), [trackCoordinates]);

  // Build a map of latest position per driver
  const latestPositionByDriver = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of positions) {
      map.set(p.driver_number, p.position);
    }
    return map;
  }, [positions]);

  // Build a map of gap to leader per driver
  const gapByDriver = useMemo(() => {
    const map = new Map<number, number>();
    for (const i of intervals) {
      if (i.gap_to_leader != null) {
        map.set(i.driver_number, i.gap_to_leader);
      }
    }
    return map;
  }, [intervals]);

  // Build a map of latest speed per driver
  const speedByDriver = useMemo(() => {
    const map = new Map<number, number>();
    for (const d of carData) {
      if (d.speed != null) {
        // Always keep the latest entry (assuming chronological order)
        map.set(d.driver_number, d.speed);
      }
    }
    return map;
  }, [carData]);

  // Build driver lookup
  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  // Get latest location per driver
  const latestLocationByDriver = useMemo(() => {
    const map = new Map<number, LocationData>();
    for (const loc of locationData) {
      map.set(loc.driver_number, loc);
    }
    return map;
  }, [locationData]);

  // --- Zoom/Pan handlers ---

  const handleWheel = useCallback((e: ReactWheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const scaleFactor = e.deltaY > 0 ? 0.9 : 1.1;
    setTransform((prev) => {
      const newScale = Math.max(0.5, Math.min(10, prev.scale * scaleFactor));
      return { ...prev, scale: newScale };
    });
  }, []);

  const handleMouseDown = useCallback((e: ReactMouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return; // Only left click
    setIsPanning(true);
    panStart.current = { x: e.clientX - transform.x, y: e.clientY - transform.y };
  }, [transform.x, transform.y]);

  const handleMouseMove = useCallback(
    (e: ReactMouseEvent<SVGSVGElement>) => {
      if (!isPanning) return;
      setTransform((prev) => ({
        ...prev,
        x: e.clientX - panStart.current.x,
        y: e.clientY - panStart.current.y,
      }));
    },
    [isPanning]
  );

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  // Touch handlers for pinch-to-zoom and panning
  const handleTouchStart = useCallback((e: ReactTouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      setIsPanning(true);
      panStart.current = {
        x: e.touches[0].clientX - transform.x,
        y: e.touches[0].clientY - transform.y,
      };
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      lastTouchDistance.current = Math.hypot(dx, dy);
    }
  }, [transform.x, transform.y]);

  const handleTouchMove = useCallback(
    (e: ReactTouchEvent<SVGSVGElement>) => {
      if (e.touches.length === 1 && isPanning) {
        setTransform((prev) => ({
          ...prev,
          x: e.touches[0].clientX - panStart.current.x,
          y: e.touches[0].clientY - panStart.current.y,
        }));
      } else if (e.touches.length === 2 && lastTouchDistance.current != null) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const distance = Math.hypot(dx, dy);
        const scaleFactor = distance / lastTouchDistance.current;
        lastTouchDistance.current = distance;
        setTransform((prev) => ({
          ...prev,
          scale: Math.max(0.5, Math.min(10, prev.scale * scaleFactor)),
        }));
      }
    },
    [isPanning]
  );

  const handleTouchEnd = useCallback(() => {
    setIsPanning(false);
    lastTouchDistance.current = null;
  }, []);

  // Prevent default on wheel to enable zooming
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (e: Event) => e.preventDefault();
    svg.addEventListener('wheel', handler, { passive: false });
    return () => svg.removeEventListener('wheel', handler);
  }, []);

  const viewBoxStr = `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`;

  if (trackCoordinates.length === 0) {
    return (
      <div className="track-map-empty" role="status" aria-label="No track data available">
        <p>No track data available. Select a session with location data to view the circuit map.</p>
      </div>
    );
  }

  return (
    <div className="track-map-container" aria-label="Track Map">
      <svg
        ref={svgRef}
        viewBox={viewBoxStr}
        width="100%"
        height="100%"
        style={{ minHeight: 400, cursor: isPanning ? 'grabbing' : 'grab' }}
        aria-label="Circuit track visualization"
        role="img"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
          {/* Track outline */}
          <path
            d={trackPath}
            fill="none"
            stroke="#444444"
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="track-outline"
          />
          {/* Track center line */}
          <path
            d={trackPath}
            fill="none"
            stroke="#888888"
            strokeWidth={1}
            strokeDasharray="4 4"
            className="track-centerline"
          />

          {/* DRS Zones */}
          {drsZones.map((zone) => (
            <g key={zone.id} className="drs-zone-overlay">
              <line
                x1={zone.detectionX}
                y1={zone.detectionY}
                x2={zone.activationX}
                y2={zone.activationY}
                stroke="#00ff00"
                strokeWidth={3}
                strokeDasharray="6 3"
                opacity={0.6}
              />
              <line
                x1={zone.activationX}
                y1={zone.activationY}
                x2={zone.endX}
                y2={zone.endY}
                stroke="#00ff00"
                strokeWidth={4}
                opacity={0.7}
              />
              <text
                x={zone.activationX}
                y={zone.activationY - 10}
                fontSize={7}
                fill="#00ff00"
                textAnchor="middle"
              >
                DRS
              </text>
            </g>
          ))}

          {/* Pit Lane */}
          {pitLane && (
            <g className="pit-lane-overlay">
              <circle cx={pitLane.entryX} cy={pitLane.entryY} r={5} fill="#ffaa00" stroke="#fff" strokeWidth={1} />
              <text x={pitLane.entryX} y={pitLane.entryY - 8} fontSize={6} fill="#ffaa00" textAnchor="middle">
                PIT IN
              </text>
              <circle cx={pitLane.exitX} cy={pitLane.exitY} r={5} fill="#00aaff" stroke="#fff" strokeWidth={1} />
              <text x={pitLane.exitX} y={pitLane.exitY - 8} fontSize={6} fill="#00aaff" textAnchor="middle">
                PIT OUT
              </text>
            </g>
          )}

          {/* Start/Finish Line */}
          {startFinish && (
            <g className="start-finish-overlay">
              <line
                x1={startFinish.x - 10}
                y1={startFinish.y}
                x2={startFinish.x + 10}
                y2={startFinish.y}
                stroke="#ffffff"
                strokeWidth={3}
                transform={startFinish.angle ? `rotate(${startFinish.angle}, ${startFinish.x}, ${startFinish.y})` : undefined}
              />
              <text
                x={startFinish.x}
                y={startFinish.y - 12}
                fontSize={7}
                fill="#ffffff"
                textAnchor="middle"
                fontWeight="bold"
              >
                S/F
              </text>
            </g>
          )}

          {/* Corner Numbers */}
          {corners.map((corner) => (
            <g key={corner.number} className="corner-overlay">
              <circle cx={corner.x} cy={corner.y} r={6} fill="none" stroke="#aaaaaa" strokeWidth={0.8} />
              <text
                x={corner.x}
                y={corner.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={5}
                fill="#aaaaaa"
              >
                {corner.number}
              </text>
            </g>
          ))}

          {/* Car Markers */}
          {Array.from(latestLocationByDriver.entries()).map(([driverNum, loc]) => {
            const driver = driverMap.get(driverNum);
            if (!driver) return null;

            return (
              <CarMarker
                key={driverNum}
                x={loc.x}
                y={loc.y}
                driverNumber={driverNum}
                driverName={driver.full_name}
                teamColor={driver.team_colour ? `#${driver.team_colour}` : '#ffffff'}
                speed={speedByDriver.get(driverNum)}
                position={latestPositionByDriver.get(driverNum)}
                gapToLeader={gapByDriver.get(driverNum)}
              />
            );
          })}
        </g>
      </svg>
    </div>
  );
}
