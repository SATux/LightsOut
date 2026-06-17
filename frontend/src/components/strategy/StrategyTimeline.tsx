import { useMemo } from 'react';
import type { StintData, DriverInfo } from '../../api/types';
import { StintBar } from './StintBar';
import { COMPOUND_COLORS } from './StintBar';

export interface StrategyTimelineProps {
  /** All stint data for the session */
  stints: StintData[];
  /** Driver information for displaying names and colors */
  drivers: DriverInfo[];
  /** Total laps in the session (for proportional bar widths) */
  totalLaps?: number;
}

/**
 * Groups stints by driver number and sorts each group by stint_number.
 */
export function groupStintsByDriver(stints: StintData[]): Map<number, StintData[]> {
  const groups = new Map<number, StintData[]>();
  for (const stint of stints) {
    const existing = groups.get(stint.driver_number) ?? [];
    existing.push(stint);
    groups.set(stint.driver_number, existing);
  }
  // Sort each driver's stints by stint_number
  for (const [key, val] of groups) {
    groups.set(key, val.sort((a, b) => a.stint_number - b.stint_number));
  }
  return groups;
}

/**
 * Calculate the total laps from stint data if not provided.
 */
export function calculateTotalLaps(stints: StintData[]): number {
  let maxLap = 0;
  for (const stint of stints) {
    if (stint.lap_end != null && stint.lap_end > maxLap) {
      maxLap = stint.lap_end;
    }
  }
  return maxLap || 1;
}

/**
 * StrategyTimeline renders a horizontal bar chart showing tyre compound
 * usage per driver across the session. Each driver gets a row with
 * color-coded stint segments.
 */
export function StrategyTimeline({ stints, drivers, totalLaps: totalLapsProp }: StrategyTimelineProps) {
  const stintsByDriver = useMemo(() => groupStintsByDriver(stints), [stints]);

  const totalLaps = useMemo(() => {
    if (totalLapsProp && totalLapsProp > 0) return totalLapsProp;
    return calculateTotalLaps(stints);
  }, [stints, totalLapsProp]);

  const driverMap = useMemo(() => {
    const map = new Map<number, DriverInfo>();
    for (const d of drivers) {
      map.set(d.driver_number, d);
    }
    return map;
  }, [drivers]);

  // Order drivers by their position (or alphabetically by acronym)
  const orderedDriverNumbers = useMemo(() => {
    const numbers = Array.from(stintsByDriver.keys());
    numbers.sort((a, b) => {
      const driverA = driverMap.get(a);
      const driverB = driverMap.get(b);
      const nameA = driverA?.name_acronym ?? `${a}`;
      const nameB = driverB?.name_acronym ?? `${b}`;
      return nameA.localeCompare(nameB);
    });
    return numbers;
  }, [stintsByDriver, driverMap]);

  if (stints.length === 0) {
    return (
      <div className="strategy-timeline-empty" role="status" aria-label="No strategy data available">
        <p>No tyre strategy data available.</p>
      </div>
    );
  }

  return (
    <div className="strategy-timeline" aria-label="Tyre strategy timeline">
      {/* Legend */}
      <div className="strategy-timeline__legend" aria-label="Compound legend">
        {Object.entries(COMPOUND_COLORS).map(([compound, color]) => (
          <span key={compound} className="strategy-timeline__legend-item">
            <span
              className="strategy-timeline__legend-swatch"
              style={{
                display: 'inline-block',
                width: '12px',
                height: '12px',
                backgroundColor: color,
                borderRadius: '2px',
                marginRight: '4px',
                border: compound === 'HARD' ? '1px solid #666' : 'none',
              }}
              aria-hidden="true"
            />
            {compound.charAt(0) + compound.slice(1).toLowerCase()}
          </span>
        ))}
      </div>

      {/* Lap axis header */}
      <div className="strategy-timeline__header" style={{ display: 'flex', marginBottom: '4px' }}>
        <div style={{ width: '80px', flexShrink: 0, fontSize: '11px', color: '#aaa' }}>Driver</div>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#888' }}>
          <span>Lap 1</span>
          <span>Lap {totalLaps}</span>
        </div>
      </div>

      {/* Driver rows */}
      <div className="strategy-timeline__rows">
        {orderedDriverNumbers.map((driverNumber) => {
          const driverStints = stintsByDriver.get(driverNumber) ?? [];
          const driver = driverMap.get(driverNumber);
          return (
            <div
              key={driverNumber}
              className="strategy-timeline__row"
              style={{ display: 'flex', alignItems: 'center', marginBottom: '4px' }}
            >
              <div
                className="strategy-timeline__driver-label"
                style={{
                  width: '80px',
                  flexShrink: 0,
                  fontSize: '12px',
                  fontWeight: 'bold',
                  color: driver?.team_colour ? `#${driver.team_colour.replace('#', '')}` : '#ccc',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={driver?.full_name ?? `Driver #${driverNumber}`}
              >
                {driver?.name_acronym ?? `#${driverNumber}`}
              </div>
              <div style={{ flex: 1 }}>
                <StintBar stints={driverStints} totalLaps={totalLaps} height={20} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
