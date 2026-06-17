/**
 * TypeScript interfaces matching the backend Pydantic response models.
 * These types mirror the API contract defined in the design document.
 */

// --- Response Envelope ---

export interface ResponseMetadata {
  session_key?: number;
  is_live: boolean;
  last_updated: string;
  is_stale: boolean;
  total_count?: number;
  page: number;
  page_size: number;
}

export interface ErrorDetail {
  code: string;
  message: string;
}

export interface APIResponse<T> {
  data: T[];
  metadata: ResponseMetadata;
  error: ErrorDetail | null;
}

// --- Core Data Types ---

export interface CarDataPoint {
  date: string;
  driver_number: number;
  speed?: number;
  rpm?: number;
  throttle?: number;
  brake?: number;
  drs?: number;
  n_gear?: number;
}

export interface LapData {
  driver_number: number;
  lap_number: number;
  lap_duration?: number;
  duration_sector_1?: number;
  duration_sector_2?: number;
  duration_sector_3?: number;
  is_pit_out_lap: boolean;
  is_personal_best: boolean;
  is_valid: boolean;
}

export interface DriverInfo {
  driver_number: number;
  full_name: string;
  name_acronym?: string;
  team_name?: string;
  team_colour?: string;
  country_code?: string;
  headshot_url?: string;
}

export interface WeatherData {
  date: string;
  air_temperature?: number;
  track_temperature?: number;
  humidity?: number;
  wind_speed?: number;
  wind_direction?: number;
  pressure?: number;
  rainfall: boolean;
}

export interface MeetingInfo {
  meeting_key: number;
  meeting_name: string;
  meeting_official_name?: string;
  circuit_key?: number;
  circuit_short_name?: string;
  country_name?: string;
  year: number;
  date_start?: string;
}

export interface SessionInfo {
  session_key: number;
  meeting_key: number;
  session_name: string;
  session_type: string;
  date_start?: string;
  date_end?: string;
  status?: string;
}

export interface IntervalData {
  driver_number: number;
  date: string;
  gap_to_leader?: number;
  interval_to_ahead?: number;
}

export interface PositionData {
  driver_number: number;
  date: string;
  position: number;
}

export interface PitStopData {
  driver_number: number;
  date: string;
  pit_duration?: number;
  lap_number?: number;
}

export interface StintData {
  driver_number: number;
  stint_number: number;
  compound?: string;
  lap_start?: number;
  lap_end?: number;
  tyre_age_at_start?: number;
}

export interface RaceControlMessage {
  date: string;
  category?: string;
  flag?: string;
  message?: string;
  driver_number?: number;
  lap_number?: number;
  scope?: string;
}

export interface TeamRadioData {
  driver_number: number;
  date: string;
  recording_url: string;
}

export interface LocationData {
  driver_number: number;
  date: string;
  x: number;
  y: number;
  z?: number;
}

// --- Live Updates ---

export interface LiveUpdateResponse {
  car_data: CarDataPoint[];
  laps: LapData[];
  positions: PositionData[];
  intervals: IntervalData[];
  weather: WeatherData[];
  race_control: RaceControlMessage[];
  team_radio: TeamRadioData[];
  location: LocationData[];
  session_status?: string;
  current_lap?: number;
  elapsed_time?: number;
}

// --- User Preferences ---

export interface UserPreferences {
  favorite_drivers: number[];
  favorite_teams: string[];
  favorite_tracks: string[];
  default_view_mode: string;
  theme: string;
  default_session_type: string;
  polling_interval_seconds: number;
  flag_notifications: string[];
}

// --- Admin Types ---

export interface HealthInfo {
  status: string;
  uptime?: number;
  db_available: boolean;
  db_size_bytes?: number;
  polling_active: boolean;
  api_key_configured: boolean;
}

export interface CacheStats {
  total_sessions: number;
  total_size_bytes: number;
  oldest_entry?: string;
  newest_entry?: string;
}

export interface CachedSession {
  table: string;
  session_key: number;
  last_fetched: string;
  is_complete: boolean;
}

export interface PruningEvent {
  triggered_at: string;
  trigger_type: string;
  sessions_removed?: number[];
  data_removed_bytes?: number;
  new_db_size_bytes?: number;
}

export interface ApiKeyInfo {
  tier: string;
  configured_at?: string;
}

export interface RateLimitUsage {
  requests_last_second: number;
  requests_last_minute: number;
  max_per_second: number;
  max_per_minute: number;
}
