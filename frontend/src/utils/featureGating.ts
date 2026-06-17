/**
 * Feature gating utility based on API key state.
 *
 * Determines which features are available in the UI based on whether a valid
 * OpenF1 API key is configured. Premium features (live telemetry, live location,
 * high-frequency polling) require a valid API key.
 */

export interface FeatureFlags {
  sessions: boolean;
  meetings: boolean;
  laps: boolean;
  intervals: boolean;
  positions: boolean;
  pit_stops: boolean;
  stints: boolean;
  weather: boolean;
  race_control: boolean;
  team_radio: boolean;
  preferences: boolean;
  admin: boolean;
  live_telemetry: boolean;
  live_location: boolean;
  high_frequency_polling: boolean;
}

/** Features that are always available regardless of API key state. */
export const BASE_FEATURES = [
  'sessions',
  'meetings',
  'laps',
  'intervals',
  'positions',
  'pit_stops',
  'stints',
  'weather',
  'race_control',
  'team_radio',
  'preferences',
  'admin',
] as const;

/** Features that require a valid (non-empty) API key. */
export const PREMIUM_FEATURES = [
  'live_telemetry',
  'live_location',
  'high_frequency_polling',
] as const;

/**
 * Determine which features are enabled based on API key state.
 *
 * @param apiKey - The configured API key, or null/undefined if not configured.
 * @returns A FeatureFlags object mapping feature names to their enabled state.
 *   Base features are always enabled. Premium features require a valid (non-empty) API key.
 */
export function getEnabledFeatures(apiKey: string | null | undefined): FeatureFlags {
  const hasValidKey = apiKey != null && apiKey.length > 0;

  return {
    // Base features - always enabled
    sessions: true,
    meetings: true,
    laps: true,
    intervals: true,
    positions: true,
    pit_stops: true,
    stints: true,
    weather: true,
    race_control: true,
    team_radio: true,
    preferences: true,
    admin: true,
    // Premium features - require valid API key
    live_telemetry: hasValidKey,
    live_location: hasValidKey,
    high_frequency_polling: hasValidKey,
  };
}

/**
 * Check if a specific feature is enabled based on API key state.
 *
 * @param featureName - The feature to check.
 * @param apiKey - The configured API key, or null/undefined if not configured.
 * @returns True if the feature is enabled, false otherwise.
 */
export function isFeatureEnabled(
  featureName: keyof FeatureFlags,
  apiKey: string | null | undefined
): boolean {
  return getEnabledFeatures(apiKey)[featureName];
}
