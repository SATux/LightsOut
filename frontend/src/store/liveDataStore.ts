import { create } from 'zustand';
import type {
  CarDataPoint,
  LapData,
  PositionData,
  IntervalData,
  WeatherData,
  RaceControlMessage,
  TeamRadioData,
  LocationData,
  LiveUpdateResponse,
} from '../api/types';

export interface LiveDataState {
  /** Telemetry data accumulated during the live session */
  carData: CarDataPoint[];
  /** Lap data accumulated during the live session */
  laps: LapData[];
  /** Latest position entries per driver */
  positions: PositionData[];
  /** Latest interval entries per driver */
  intervals: IntervalData[];
  /** Weather data accumulated */
  weather: WeatherData[];
  /** Race control messages accumulated */
  raceControl: RaceControlMessage[];
  /** Team radio entries accumulated */
  teamRadio: TeamRadioData[];
  /** Location data for track visualization */
  location: LocationData[];
  /** Current session status from live updates */
  sessionStatus: string;
  /** Current lap number (for race sessions) */
  currentLap: number | null;
  /** Session elapsed time in seconds or formatted string */
  elapsedTime: number | null;
  /** Timestamp of the last poll used as `since` for delta queries */
  lastPollTimestamp: string | null;
}

export interface LiveDataActions {
  /** Apply incremental updates from a poll cycle */
  applyUpdate: (update: LiveUpdateResponse) => void;
  /** Reset all live data (e.g., on session change or session end) */
  reset: () => void;
  /** Set the last poll timestamp */
  setLastPollTimestamp: (ts: string) => void;
}

export type LiveDataStore = LiveDataState & LiveDataActions;

const INITIAL_STATE: LiveDataState = {
  carData: [],
  laps: [],
  positions: [],
  intervals: [],
  weather: [],
  raceControl: [],
  teamRadio: [],
  location: [],
  sessionStatus: 'inactive',
  currentLap: null,
  elapsedTime: null,
  lastPollTimestamp: null,
};

/**
 * Merges new position data with existing, keeping only the latest per driver.
 */
function mergePositions(existing: PositionData[], incoming: PositionData[]): PositionData[] {
  const map = new Map<number, PositionData>();
  for (const p of existing) {
    map.set(p.driver_number, p);
  }
  for (const p of incoming) {
    const current = map.get(p.driver_number);
    if (!current || p.date > current.date) {
      map.set(p.driver_number, p);
    }
  }
  return Array.from(map.values());
}

/**
 * Merges new interval data with existing, keeping only the latest per driver.
 */
function mergeIntervals(existing: IntervalData[], incoming: IntervalData[]): IntervalData[] {
  const map = new Map<number, IntervalData>();
  for (const i of existing) {
    map.set(i.driver_number, i);
  }
  for (const i of incoming) {
    const current = map.get(i.driver_number);
    if (!current || i.date > current.date) {
      map.set(i.driver_number, i);
    }
  }
  return Array.from(map.values());
}

/**
 * Merges new location data, keeping only the latest position per driver.
 */
function mergeLocation(existing: LocationData[], incoming: LocationData[]): LocationData[] {
  const map = new Map<number, LocationData>();
  for (const l of existing) {
    map.set(l.driver_number, l);
  }
  for (const l of incoming) {
    const current = map.get(l.driver_number);
    if (!current || l.date > current.date) {
      map.set(l.driver_number, l);
    }
  }
  return Array.from(map.values());
}

/** Cap accumulated arrays to prevent unbounded memory growth. */
const MAX_CAR_DATA = 5000;
const MAX_WEATHER = 500;

export const useLiveDataStore = create<LiveDataStore>((set) => ({
  ...INITIAL_STATE,

  applyUpdate: (update: LiveUpdateResponse) =>
    set((state) => {
      // Append new car data, trimming oldest if exceeds cap
      let newCarData = [...state.carData, ...update.car_data];
      if (newCarData.length > MAX_CAR_DATA) {
        newCarData = newCarData.slice(newCarData.length - MAX_CAR_DATA);
      }

      // Merge laps: update existing or append new
      const lapsMap = new Map<string, LapData>();
      for (const lap of state.laps) {
        lapsMap.set(`${lap.driver_number}-${lap.lap_number}`, lap);
      }
      for (const lap of update.laps) {
        lapsMap.set(`${lap.driver_number}-${lap.lap_number}`, lap);
      }
      const newLaps = Array.from(lapsMap.values());

      // Weather: append and cap
      let newWeather = [...state.weather, ...update.weather];
      if (newWeather.length > MAX_WEATHER) {
        newWeather = newWeather.slice(newWeather.length - MAX_WEATHER);
      }

      // Race control: append (no dedup needed, chronological)
      const newRaceControl = [...state.raceControl, ...update.race_control];

      // Team radio: append
      const newTeamRadio = [...state.teamRadio, ...update.team_radio];

      return {
        carData: newCarData,
        laps: newLaps,
        positions: mergePositions(state.positions, update.positions),
        intervals: mergeIntervals(state.intervals, update.intervals),
        weather: newWeather,
        raceControl: newRaceControl,
        teamRadio: newTeamRadio,
        location: mergeLocation(state.location, update.location),
        sessionStatus: update.session_status ?? state.sessionStatus,
        currentLap: update.current_lap ?? state.currentLap,
        elapsedTime: update.elapsed_time ?? state.elapsedTime,
      };
    }),

  reset: () => set(INITIAL_STATE),

  setLastPollTimestamp: (ts: string) => set({ lastPollTimestamp: ts }),
}));
