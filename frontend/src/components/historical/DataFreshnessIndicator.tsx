/**
 * DataFreshnessIndicator component.
 * Displays a colored dot indicating data freshness:
 * - Green: live data
 * - Amber: recently cached data (within last hour)
 * - Grey: archived/historical data
 *
 * Implements Requirement 18.4
 */

import './historical.css';

export type FreshnessLevel = 'live' | 'recent' | 'archived';

export interface DataFreshnessIndicatorProps {
  /** The freshness level to display */
  level: FreshnessLevel;
  /** Optional label text */
  label?: string;
  /** Optional timestamp to display alongside */
  lastUpdated?: string;
}

/**
 * Determines freshness level from metadata.
 * - live: session is currently live (is_live === true)
 * - recent: cached data fetched within the last hour
 * - archived: older cached/historical data
 */
export function determineFreshnessLevel(
  isLive: boolean,
  lastUpdated?: string
): FreshnessLevel {
  if (isLive) return 'live';

  if (!lastUpdated) return 'archived';

  const updatedTime = new Date(lastUpdated).getTime();
  const now = Date.now();
  const oneHourMs = 60 * 60 * 1000;

  if (now - updatedTime < oneHourMs) return 'recent';
  return 'archived';
}

const FRESHNESS_LABELS: Record<FreshnessLevel, string> = {
  live: 'Live',
  recent: 'Recent cache',
  archived: 'Archived',
};

export function DataFreshnessIndicator({
  level,
  label,
  lastUpdated,
}: DataFreshnessIndicatorProps) {
  const displayLabel = label ?? FRESHNESS_LABELS[level];
  const formattedTime = lastUpdated
    ? new Date(lastUpdated).toLocaleString()
    : undefined;

  return (
    <span
      className={`freshness-indicator freshness-indicator--${level}`}
      aria-label={`Data freshness: ${displayLabel}${formattedTime ? `, last updated ${formattedTime}` : ''}`}
      title={formattedTime ? `Last updated: ${formattedTime}` : displayLabel}
    >
      <span className="freshness-indicator__dot" aria-hidden="true" />
      <span className="freshness-indicator__label">{displayLabel}</span>
      {level === 'live' && (
        <span className="freshness-indicator__pulse" aria-hidden="true" />
      )}
    </span>
  );
}
