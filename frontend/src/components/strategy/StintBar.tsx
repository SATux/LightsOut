import type { StintData } from '../../api/types';

/**
 * Standard F1 tyre compound colors.
 */
export const COMPOUND_COLORS: Record<string, string> = {
  SOFT: '#e10600',
  MEDIUM: '#f5c518',
  HARD: '#ffffff',
  INTERMEDIATE: '#4eb85f',
  WET: '#0080ff',
};

/**
 * Get the display color for a tyre compound.
 */
export function getCompoundColor(compound?: string): string {
  if (!compound) return '#888888';
  return COMPOUND_COLORS[compound.toUpperCase()] ?? '#888888';
}

/**
 * Get the text color for readability on a compound background.
 */
export function getCompoundTextColor(compound?: string): string {
  if (!compound) return '#ffffff';
  const upper = compound.toUpperCase();
  // White and medium/yellow need dark text
  if (upper === 'HARD' || upper === 'MEDIUM') return '#000000';
  return '#ffffff';
}

export interface StintBarProps {
  /** Stints for a single driver, sorted by stint_number */
  stints: StintData[];
  /** Total laps in the session (used to calculate bar width proportions) */
  totalLaps: number;
  /** Optional height of the bar in pixels */
  height?: number;
}

/**
 * StintBar renders a horizontal bar with color-coded segments representing
 * each stint's tyre compound usage for a single driver.
 *
 * Colors: red=soft, yellow=medium, white=hard, green=intermediate, blue=wet
 */
export function StintBar({ stints, totalLaps, height = 24 }: StintBarProps) {
  if (stints.length === 0 || totalLaps <= 0) {
    return (
      <div
        className="stint-bar stint-bar--empty"
        style={{ height: `${height}px`, background: '#333' }}
        aria-label="No stint data"
        role="img"
      />
    );
  }

  return (
    <div
      className="stint-bar"
      style={{ display: 'flex', height: `${height}px`, width: '100%', borderRadius: '4px', overflow: 'hidden' }}
      role="img"
      aria-label={`Tyre strategy: ${stints.map((s) => s.compound ?? 'unknown').join(', ')}`}
    >
      {stints.map((stint) => {
        const lapStart = stint.lap_start ?? 1;
        const lapEnd = stint.lap_end ?? totalLaps;
        const stintLength = Math.max(1, lapEnd - lapStart + 1);
        const widthPercent = (stintLength / totalLaps) * 100;
        const bgColor = getCompoundColor(stint.compound);
        const textColor = getCompoundTextColor(stint.compound);

        return (
          <div
            key={stint.stint_number}
            className="stint-bar__segment"
            style={{
              width: `${widthPercent}%`,
              backgroundColor: bgColor,
              color: textColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              fontWeight: 'bold',
              minWidth: '16px',
              borderRight: '1px solid rgba(0,0,0,0.3)',
            }}
            title={`${stint.compound ?? 'Unknown'}: Laps ${lapStart}-${lapEnd} (${stintLength} laps)`}
            aria-label={`${stint.compound ?? 'Unknown'} compound, laps ${lapStart} to ${lapEnd}`}
          >
            {stintLength > 3 ? (stint.compound?.charAt(0) ?? '?') : ''}
          </div>
        );
      })}
    </div>
  );
}
