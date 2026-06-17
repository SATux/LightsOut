import { describe, it, expect, beforeEach } from 'vitest';
import { useLiveDataStore } from './liveDataStore';
import type { LiveUpdateResponse } from '../api/types';

describe('liveDataStore', () => {
  beforeEach(() => {
    useLiveDataStore.getState().reset();
  });

  it('starts with empty state', () => {
    const state = useLiveDataStore.getState();
    expect(state.carData).toEqual([]);
    expect(state.laps).toEqual([]);
    expect(state.positions).toEqual([]);
    expect(state.intervals).toEqual([]);
    expect(state.weather).toEqual([]);
    expect(state.raceControl).toEqual([]);
    expect(state.teamRadio).toEqual([]);
    expect(state.location).toEqual([]);
    expect(state.sessionStatus).toBe('inactive');
    expect(state.currentLap).toBeNull();
    expect(state.elapsedTime).toBeNull();
  });

  it('applies an update with car data and laps', () => {
    const update: LiveUpdateResponse = {
      car_data: [
        { date: '2024-03-24T15:00:01Z', driver_number: 1, speed: 310 },
      ],
      laps: [
        { driver_number: 1, lap_number: 5, lap_duration: 82.5, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
      ],
      positions: [{ driver_number: 1, date: '2024-03-24T15:00:01Z', position: 1 }],
      intervals: [{ driver_number: 1, date: '2024-03-24T15:00:01Z', gap_to_leader: 0 }],
      weather: [{ date: '2024-03-24T15:00:01Z', rainfall: false }],
      race_control: [{ date: '2024-03-24T15:00:01Z', message: 'GREEN LIGHT' }],
      team_radio: [{ driver_number: 1, date: '2024-03-24T15:00:01Z', recording_url: 'http://example.com/radio.mp3' }],
      location: [{ driver_number: 1, date: '2024-03-24T15:00:01Z', x: 100, y: 200 }],
      session_status: 'live',
      current_lap: 5,
      elapsed_time: 1200,
    };

    useLiveDataStore.getState().applyUpdate(update);
    const state = useLiveDataStore.getState();

    expect(state.carData).toHaveLength(1);
    expect(state.carData[0].speed).toBe(310);
    expect(state.laps).toHaveLength(1);
    expect(state.positions).toHaveLength(1);
    expect(state.positions[0].position).toBe(1);
    expect(state.intervals).toHaveLength(1);
    expect(state.weather).toHaveLength(1);
    expect(state.raceControl).toHaveLength(1);
    expect(state.teamRadio).toHaveLength(1);
    expect(state.location).toHaveLength(1);
    expect(state.sessionStatus).toBe('live');
    expect(state.currentLap).toBe(5);
    expect(state.elapsedTime).toBe(1200);
  });

  it('merges position data keeping latest per driver', () => {
    const update1: LiveUpdateResponse = {
      car_data: [], laps: [], weather: [], race_control: [], team_radio: [], location: [],
      positions: [
        { driver_number: 1, date: '2024-03-24T15:00:01Z', position: 3 },
        { driver_number: 44, date: '2024-03-24T15:00:01Z', position: 1 },
      ],
      intervals: [],
      session_status: 'live', current_lap: 1, elapsed_time: 100,
    };

    useLiveDataStore.getState().applyUpdate(update1);

    const update2: LiveUpdateResponse = {
      car_data: [], laps: [], weather: [], race_control: [], team_radio: [], location: [],
      positions: [
        { driver_number: 1, date: '2024-03-24T15:00:06Z', position: 2 },
      ],
      intervals: [],
      session_status: 'live', current_lap: 1, elapsed_time: 105,
    };

    useLiveDataStore.getState().applyUpdate(update2);
    const state = useLiveDataStore.getState();

    // Should have 2 drivers
    expect(state.positions).toHaveLength(2);
    // Driver 1 should have updated position
    const driver1 = state.positions.find(p => p.driver_number === 1);
    expect(driver1?.position).toBe(2);
    // Driver 44 should retain original
    const driver44 = state.positions.find(p => p.driver_number === 44);
    expect(driver44?.position).toBe(1);
  });

  it('merges laps by driver_number + lap_number (dedup)', () => {
    const update1: LiveUpdateResponse = {
      car_data: [], positions: [], intervals: [], weather: [], race_control: [], team_radio: [], location: [],
      laps: [
        { driver_number: 1, lap_number: 3, lap_duration: 85.0, is_pit_out_lap: false, is_personal_best: false, is_valid: true },
      ],
      session_status: 'live', current_lap: 3, elapsed_time: 200,
    };

    useLiveDataStore.getState().applyUpdate(update1);

    // Update same lap with corrected duration
    const update2: LiveUpdateResponse = {
      car_data: [], positions: [], intervals: [], weather: [], race_control: [], team_radio: [], location: [],
      laps: [
        { driver_number: 1, lap_number: 3, lap_duration: 84.8, is_pit_out_lap: false, is_personal_best: true, is_valid: true },
      ],
      session_status: 'live', current_lap: 3, elapsed_time: 205,
    };

    useLiveDataStore.getState().applyUpdate(update2);
    const state = useLiveDataStore.getState();

    expect(state.laps).toHaveLength(1);
    expect(state.laps[0].lap_duration).toBe(84.8);
    expect(state.laps[0].is_personal_best).toBe(true);
  });

  it('handles session end transition', () => {
    const update: LiveUpdateResponse = {
      car_data: [], laps: [], positions: [], intervals: [], weather: [],
      race_control: [], team_radio: [], location: [],
      session_status: 'completed', current_lap: 57, elapsed_time: 5400,
    };

    useLiveDataStore.getState().applyUpdate(update);
    expect(useLiveDataStore.getState().sessionStatus).toBe('completed');
  });

  it('resets all state', () => {
    const update: LiveUpdateResponse = {
      car_data: [{ date: '2024-03-24T15:00:01Z', driver_number: 1, speed: 300 }],
      laps: [], positions: [], intervals: [], weather: [], race_control: [], team_radio: [], location: [],
      session_status: 'live', current_lap: 10, elapsed_time: 600,
    };

    useLiveDataStore.getState().applyUpdate(update);
    expect(useLiveDataStore.getState().carData).toHaveLength(1);

    useLiveDataStore.getState().reset();
    expect(useLiveDataStore.getState().carData).toEqual([]);
    expect(useLiveDataStore.getState().sessionStatus).toBe('inactive');
    expect(useLiveDataStore.getState().currentLap).toBeNull();
  });

  it('sets lastPollTimestamp', () => {
    const ts = '2024-03-24T15:01:00Z';
    useLiveDataStore.getState().setLastPollTimestamp(ts);
    expect(useLiveDataStore.getState().lastPollTimestamp).toBe(ts);
  });
});
