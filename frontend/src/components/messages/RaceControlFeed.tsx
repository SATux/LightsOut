import { useMemo, useState } from 'react';
import type { RaceControlMessage } from '../../api/types';

/** Category color and icon mappings for race control messages */
export const CATEGORY_STYLES: Record<string, { color: string; icon: string; label: string }> = {
  Flag: { color: '#FFD700', icon: '🏁', label: 'Flag' },
  SafetyCar: { color: '#FFA500', icon: '🚗', label: 'Safety Car' },
  Drs: { color: '#00BFFF', icon: '📡', label: 'DRS' },
  CarEvent: { color: '#B0B0B0', icon: '🏎️', label: 'Car Event' },
  Other: { color: '#CCCCCC', icon: 'ℹ️', label: 'Other' },
};

/** Get category style, falling back to 'Other' for unknown categories */
export function getCategoryStyle(category?: string): { color: string; icon: string; label: string } {
  if (!category) return CATEGORY_STYLES.Other;
  return CATEGORY_STYLES[category] ?? CATEGORY_STYLES.Other;
}

/** Flag-specific colors for distinct flag types */
export const FLAG_COLORS: Record<string, string> = {
  GREEN: '#00C853',
  YELLOW: '#FFD600',
  DOUBLE_YELLOW: '#FF8F00',
  RED: '#D50000',
  BLUE: '#2962FF',
  BLACK: '#000000',
  BLACK_AND_WHITE: '#616161',
  CHEQUERED: '#FFFFFF',
};

export function getFlagColor(flag?: string): string | undefined {
  if (!flag) return undefined;
  return FLAG_COLORS[flag.toUpperCase().replace(/ /g, '_')];
}

/**
 * Sort race control messages chronologically.
 * - Historical (isLive=false): non-decreasing timestamp order (oldest first)
 * - Live (isLive=true): non-increasing timestamp order (newest first)
 */
export function sortMessages(messages: RaceControlMessage[], isLive: boolean): RaceControlMessage[] {
  return [...messages].sort((a, b) => {
    const dateA = new Date(a.date).getTime();
    const dateB = new Date(b.date).getTime();
    return isLive ? dateB - dateA : dateA - dateB;
  });
}

export interface RaceControlFeedProps {
  messages: RaceControlMessage[];
  isLive?: boolean;
}

/**
 * Chronological race control message feed with color-coded categories and filtering.
 * Displays newest-first for live sessions, oldest-first for historical.
 */
export function RaceControlFeed({ messages, isLive = false }: RaceControlFeedProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [driverFilter, setDriverFilter] = useState<string>('all');

  // Get unique categories and driver numbers for filter options
  const categories = useMemo(() => {
    const cats = new Set(messages.map((m) => m.category ?? 'Other'));
    return Array.from(cats).sort();
  }, [messages]);

  const driverNumbers = useMemo(() => {
    const drivers = new Set(messages.filter((m) => m.driver_number).map((m) => m.driver_number!));
    return Array.from(drivers).sort((a, b) => a - b);
  }, [messages]);

  // Filter messages
  const filteredMessages = useMemo(() => {
    let filtered = messages;
    if (categoryFilter !== 'all') {
      filtered = filtered.filter((m) => (m.category ?? 'Other') === categoryFilter);
    }
    if (driverFilter !== 'all') {
      filtered = filtered.filter((m) => m.driver_number === Number(driverFilter));
    }
    return filtered;
  }, [messages, categoryFilter, driverFilter]);

  // Sort: newest-first for live, oldest-first for historical
  const sortedMessages = useMemo(() => {
    return sortMessages(filteredMessages, isLive);
  }, [filteredMessages, isLive]);

  return (
    <section aria-label="Race control message feed" className="race-control-feed">
      <div className="race-control-filters" role="group" aria-label="Message filters">
        <label htmlFor="category-filter">Category:</label>
        <select
          id="category-filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {getCategoryStyle(cat).label}
            </option>
          ))}
        </select>

        <label htmlFor="driver-filter">Driver:</label>
        <select
          id="driver-filter"
          value={driverFilter}
          onChange={(e) => setDriverFilter(e.target.value)}
          aria-label="Filter by driver"
        >
          <option value="all">All Drivers</option>
          {driverNumbers.map((num) => (
            <option key={num} value={num}>
              #{num}
            </option>
          ))}
        </select>
      </div>

      {sortedMessages.length === 0 ? (
        <p className="empty-state">No race control messages available</p>
      ) : (
        <ul className="message-list" aria-label="Race control messages list">
          {sortedMessages.map((msg, index) => {
            const style = getCategoryStyle(msg.category);
            const flagColor = getFlagColor(msg.flag);
            const borderColor = flagColor ?? style.color;
            const time = new Date(msg.date).toLocaleTimeString();

            return (
              <li
                key={`${msg.date}-${index}`}
                className="message-item"
                style={{ borderLeftColor: borderColor }}
                aria-label={`${style.label} message at ${time}`}
              >
                <span className="message-icon" aria-hidden="true">
                  {style.icon}
                </span>
                <span className="message-time">{time}</span>
                <span className="message-category" style={{ color: style.color }}>
                  {style.label}
                </span>
                {msg.flag && (
                  <span
                    className="message-flag"
                    style={{ color: flagColor }}
                    aria-label={`Flag: ${msg.flag}`}
                  >
                    {msg.flag}
                  </span>
                )}
                <span className="message-content">{msg.message ?? ''}</span>
                {msg.driver_number && (
                  <span className="message-driver" aria-label={`Driver ${msg.driver_number}`}>
                    #{msg.driver_number}
                  </span>
                )}
                {msg.lap_number && (
                  <span className="message-lap">Lap {msg.lap_number}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
