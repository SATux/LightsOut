import { useMemo } from 'react';
import type { RaceControlMessage } from '../../api/types';
import { getFlagColor } from './RaceControlFeed';

/** Track status derived from the latest flag-type race control message */
export interface TrackStatus {
  flag: string;
  color: string;
  label: string;
  since: string;
}

/** Known track statuses and their display labels */
const TRACK_STATUS_LABELS: Record<string, string> = {
  GREEN: 'Track Clear',
  YELLOW: 'Yellow Flag',
  DOUBLE_YELLOW: 'Double Yellow',
  RED: 'Red Flag',
  BLUE: 'Blue Flag',
  CHEQUERED: 'Session Ended',
  BLACK: 'Black Flag',
};

/**
 * Derive the current track status from the latest flag message in the feed.
 */
export function getCurrentTrackStatus(messages: RaceControlMessage[]): TrackStatus | null {
  // Find the most recent flag message (sorted by date descending)
  const flagMessages = messages
    .filter((m) => m.flag && m.category === 'Flag')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (flagMessages.length === 0) return null;

  const latest = flagMessages[0];
  const normalizedFlag = (latest.flag ?? '').toUpperCase().replace(/ /g, '_');
  const color = getFlagColor(latest.flag) ?? '#00C853';
  const label =
    TRACK_STATUS_LABELS[normalizedFlag] ??
    latest.flag?.replace(/_/g, ' ') ??
    'Unknown';

  return {
    flag: latest.flag!,
    color,
    label,
    since: latest.date,
  };
}

/**
 * Determine if a Safety Car status is active from race control messages.
 */
export function getSafetyCarStatus(messages: RaceControlMessage[]): string | null {
  const scMessages = messages
    .filter((m) => m.category === 'SafetyCar')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (scMessages.length === 0) return null;

  const latest = scMessages[0];
  const msg = (latest.message ?? '').toLowerCase();

  if (msg.includes('virtual safety car')) {
    return 'VSC';
  }
  if (msg.includes('safety car in this lap') || msg.includes('safety car deployed')) {
    return 'Safety Car';
  }
  if (msg.includes('ending') || msg.includes('in this lap')) {
    return null;
  }

  return null;
}

export interface TrackStatusBannerProps {
  messages: RaceControlMessage[];
}

/**
 * Persistent track status banner visible from all dashboard views.
 * Shows the current flag/safety car status with appropriate color coding.
 */
export function TrackStatusBanner({ messages }: TrackStatusBannerProps) {
  const trackStatus = useMemo(() => getCurrentTrackStatus(messages), [messages]);
  const safetyCarStatus = useMemo(() => getSafetyCarStatus(messages), [messages]);

  // Show nothing if no status or just green
  const displayStatus = safetyCarStatus ?? trackStatus;
  if (!displayStatus && !trackStatus) return null;

  const status = trackStatus;
  if (!status) return null;

  // Don't show banner for green flag (all clear)
  const isGreen = status.flag.toUpperCase().replace(/ /g, '_') === 'GREEN' && !safetyCarStatus;
  if (isGreen) return null;

  const label = safetyCarStatus ?? status.label;
  const color = safetyCarStatus
    ? '#FFA500' // Orange for safety car
    : status.color;

  return (
    <div
      className="track-status-banner"
      style={{ backgroundColor: `${color}33`, borderColor: color }}
      role="status"
      aria-live="polite"
      aria-label={`Current track status: ${label}`}
    >
      <span className="banner-indicator" style={{ backgroundColor: color }} aria-hidden="true" />
      <span className="banner-label" style={{ color }}>
        {label}
      </span>
      {status.since && (
        <span className="banner-time">
          Since {new Date(status.since).toLocaleTimeString()}
        </span>
      )}
    </div>
  );
}
