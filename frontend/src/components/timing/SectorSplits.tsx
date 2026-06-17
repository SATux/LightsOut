import type { LapData } from '../../api/types';

export interface SectorSplitsProps {
  lap: LapData | null;
  sessionBestSectors?: { sector_1?: number; sector_2?: number; sector_3?: number };
  personalBestSectors?: { sector_1?: number; sector_2?: number; sector_3?: number };
}

function formatTime(seconds: number | undefined): string {
  if (seconds == null) return '-';
  return seconds.toFixed(3);
}

function getSectorClass(
  value: number | undefined,
  sessionBest: number | undefined,
  personalBest: number | undefined,
  isValid: boolean,
): string {
  if (!isValid) return 'sector-invalid';
  if (value == null) return '';
  if (sessionBest != null && value === sessionBest) return 'sector-session-best';
  if (personalBest != null && value === personalBest) return 'sector-personal-best';
  return '';
}

/**
 * SectorSplits displays sector 1, 2, 3 times for a selected lap with color coding.
 * - Purple: session best
 * - Green: personal best
 * - Grey/strikethrough: invalid lap
 */
export function SectorSplits({ lap, sessionBestSectors, personalBestSectors }: SectorSplitsProps) {
  if (!lap) {
    return (
      <div className="sector-splits-empty" role="status" aria-label="No sector data">
        <p>Select a lap to view sector splits.</p>
      </div>
    );
  }

  const sectors = [
    { label: 'Sector 1', value: lap.duration_sector_1, sessionBest: sessionBestSectors?.sector_1, personalBest: personalBestSectors?.sector_1 },
    { label: 'Sector 2', value: lap.duration_sector_2, sessionBest: sessionBestSectors?.sector_2, personalBest: personalBestSectors?.sector_2 },
    { label: 'Sector 3', value: lap.duration_sector_3, sessionBest: sessionBestSectors?.sector_3, personalBest: personalBestSectors?.sector_3 },
  ];

  return (
    <div className="sector-splits" aria-label="Sector splits display">
      <div className="sector-splits-header">
        <span>Driver #{lap.driver_number} — Lap {lap.lap_number}</span>
        {!lap.is_valid && <span className="invalid-badge" aria-label="Invalid lap">INVALID</span>}
      </div>
      <div className="sector-splits-grid">
        {sectors.map((sector) => (
          <div
            key={sector.label}
            className={`sector-split-cell ${getSectorClass(sector.value, sector.sessionBest, sector.personalBest, lap.is_valid)}`}
            aria-label={`${sector.label}: ${formatTime(sector.value)}`}
          >
            <span className="sector-label">{sector.label}</span>
            <span className="sector-time">{formatTime(sector.value)}</span>
          </div>
        ))}
      </div>
      <div className="sector-splits-legend">
        <span className="legend-item session-best">■ Session Best</span>
        <span className="legend-item personal-best">■ Personal Best</span>
        <span className="legend-item invalid">■ Invalid</span>
      </div>
    </div>
  );
}
