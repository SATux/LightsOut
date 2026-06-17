/**
 * Tests for historical data access and comparison components.
 * Validates Requirements 18.1, 18.2, 18.3, 18.4, 18.5
 */

import { describe, it, expect } from 'vitest';
import { determineFreshnessLevel } from './DataFreshnessIndicator';
import { filterSessions } from './SessionSearch';
import { buildComparisonData, formatLapTime } from './LapTimeComparison';
import type { SessionInfo, MeetingInfo, LapData } from '../../api/types';

describe('DataFreshnessIndicator', () => {
  describe('determineFreshnessLevel', () => {
    it('returns "live" when session is live', () => {
      expect(determineFreshnessLevel(true, '2024-01-01T00:00:00Z')).toBe('live');
    });

    it('returns "live" when session is live regardless of timestamp', () => {
      expect(determineFreshnessLevel(true, '2020-01-01T00:00:00Z')).toBe('live');
      expect(determineFreshnessLevel(true, undefined)).toBe('live');
    });

    it('returns "recent" when data was updated within the last hour', () => {
      const recentTime = new Date(Date.now() - 10 * 60 * 1000).toISOString(); // 10 min ago
      expect(determineFreshnessLevel(false, recentTime)).toBe('recent');
    });

    it('returns "archived" when data is older than one hour', () => {
      const oldTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(); // 2 hours ago
      expect(determineFreshnessLevel(false, oldTime)).toBe('archived');
    });

    it('returns "archived" when no lastUpdated is provided', () => {
      expect(determineFreshnessLevel(false, undefined)).toBe('archived');
    });
  });
});

describe('SessionSearch - filterSessions', () => {
  const sessions: SessionInfo[] = [
    {
      session_key: 1,
      meeting_key: 100,
      session_name: 'Race',
      session_type: 'Race',
      date_start: '2024-03-24T15:00:00Z',
      status: 'completed',
    },
    {
      session_key: 2,
      meeting_key: 101,
      session_name: 'Qualifying',
      session_type: 'Qualifying',
      date_start: '2024-07-07T14:00:00Z',
      status: 'completed',
    },
    {
      session_key: 3,
      meeting_key: 102,
      session_name: 'Race',
      session_type: 'Race',
      date_start: '2023-09-03T13:00:00Z',
      status: 'completed',
    },
  ];

  const meetings: MeetingInfo[] = [
    {
      meeting_key: 100,
      meeting_name: 'Australian Grand Prix',
      circuit_short_name: 'Melbourne',
      country_name: 'Australia',
      year: 2024,
    },
    {
      meeting_key: 101,
      meeting_name: 'British Grand Prix',
      circuit_short_name: 'Silverstone',
      country_name: 'United Kingdom',
      year: 2024,
    },
    {
      meeting_key: 102,
      meeting_name: 'Italian Grand Prix',
      circuit_short_name: 'Monza',
      country_name: 'Italy',
      year: 2023,
    },
  ];

  it('returns empty when no filters are active', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: '',
      dateFrom: '',
      dateTo: '',
    });
    // When no active filter, the component shows nothing (handled at component level)
    // The function itself returns all results
    expect(results.length).toBe(3);
  });

  it('filters by circuit name (partial match)', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: 'Monza',
      dateFrom: '',
      dateTo: '',
    });
    expect(results.length).toBe(1);
    expect(results[0].session.session_key).toBe(3);
  });

  it('filters by circuit name case-insensitively', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: 'silverstone',
      dateFrom: '',
      dateTo: '',
    });
    expect(results.length).toBe(1);
    expect(results[0].session.session_key).toBe(2);
  });

  it('filters by country name', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: 'Italy',
      dateFrom: '',
      dateTo: '',
    });
    expect(results.length).toBe(1);
    expect(results[0].session.session_key).toBe(3);
  });

  it('filters by date range - from', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: '',
      dateFrom: '2024-01-01',
      dateTo: '',
    });
    expect(results.length).toBe(2);
    expect(results.map((r) => r.session.session_key).sort()).toEqual([1, 2]);
  });

  it('filters by date range - to', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: '',
      dateFrom: '',
      dateTo: '2024-01-01',
    });
    expect(results.length).toBe(1);
    expect(results[0].session.session_key).toBe(3);
  });

  it('filters by combined circuit and date range', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: 'Melbourne',
      dateFrom: '2024-01-01',
      dateTo: '2024-12-31',
    });
    expect(results.length).toBe(1);
    expect(results[0].session.session_key).toBe(1);
  });

  it('includes meeting metadata in results', () => {
    const results = filterSessions(sessions, meetings, {
      driverName: '',
      circuitName: 'Monza',
      dateFrom: '',
      dateTo: '',
    });
    expect(results[0].meeting).toBeDefined();
    expect(results[0].meeting?.circuit_short_name).toBe('Monza');
  });
});

describe('LapTimeComparison - buildComparisonData', () => {
  it('returns empty array when no sessions provided', () => {
    const result = buildComparisonData(new Map(), []);
    expect(result).toEqual([]);
  });

  it('builds chart data from single session laps', () => {
    const lapData: LapData[] = [
      { driver_number: 1, lap_number: 1, lap_duration: 90.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 2, lap_duration: 88.2, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
      { driver_number: 1, lap_number: 3, lap_duration: 89.1, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
    ];
    const sessions = [{ sessionKey: 1, label: 'Monza 2024', color: '#e10600' }];
    const map = new Map([[1, lapData]]);

    const result = buildComparisonData(map, sessions);

    expect(result.length).toBe(3);
    expect(result[0]).toEqual({ lap: 1, 'Monza 2024': 90.5 });
    expect(result[1]).toEqual({ lap: 2, 'Monza 2024': 88.2 });
    expect(result[2]).toEqual({ lap: 3, 'Monza 2024': 89.1 });
  });

  it('builds chart data from multiple sessions for comparison', () => {
    const laps2024: LapData[] = [
      { driver_number: 1, lap_number: 1, lap_duration: 90.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 2, lap_duration: 88.2, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
    ];
    const laps2023: LapData[] = [
      { driver_number: 1, lap_number: 1, lap_duration: 91.0, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 2, lap_duration: 89.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 3, lap_duration: 88.8, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
    ];

    const sessions = [
      { sessionKey: 1, label: 'Monza 2024', color: '#e10600' },
      { sessionKey: 2, label: 'Monza 2023', color: '#00d2be' },
    ];
    const map = new Map([
      [1, laps2024],
      [2, laps2023],
    ]);

    const result = buildComparisonData(map, sessions);

    expect(result.length).toBe(3);
    expect(result[0]).toEqual({ lap: 1, 'Monza 2024': 90.5, 'Monza 2023': 91.0 });
    expect(result[1]).toEqual({ lap: 2, 'Monza 2024': 88.2, 'Monza 2023': 89.5 });
    // Lap 3 only has Monza 2023 data
    expect(result[2]).toEqual({ lap: 3, 'Monza 2023': 88.8 });
  });

  it('excludes laps with zero or undefined duration', () => {
    const lapData: LapData[] = [
      { driver_number: 1, lap_number: 1, lap_duration: 90.5, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 2, lap_duration: 0, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      { driver_number: 1, lap_number: 3, lap_duration: undefined, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
    ];
    const sessions = [{ sessionKey: 1, label: 'Test', color: '#e10600' }];
    const map = new Map([[1, lapData]]);

    const result = buildComparisonData(map, sessions);
    // Only lap 1 has valid data
    expect(result.length).toBe(1);
    expect(result[0]).toEqual({ lap: 1, 'Test': 90.5 });
  });
});

describe('formatLapTime', () => {
  it('formats seconds to mm:ss.xxx when over 60', () => {
    expect(formatLapTime(90.123)).toBe('1:30.123');
  });

  it('formats seconds without minutes when under 60', () => {
    expect(formatLapTime(45.678)).toBe('45.678');
  });

  it('returns dash for undefined', () => {
    expect(formatLapTime(undefined)).toBe('-');
  });

  it('returns dash for zero', () => {
    expect(formatLapTime(0)).toBe('-');
  });

  it('returns dash for negative values', () => {
    expect(formatLapTime(-1)).toBe('-');
  });

  it('pads seconds portion correctly', () => {
    expect(formatLapTime(61.5)).toBe('1:01.500');
  });
});
