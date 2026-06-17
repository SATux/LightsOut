import type { LocationData } from '../api/types';

/**
 * Given an array of LocationData entries (potentially multiple per driver),
 * returns a Map with exactly one entry per driver_number — the latest one
 * (i.e., the last occurrence in the array for that driver).
 *
 * This mirrors the deduplication logic used in TrackMap's `latestLocationByDriver` useMemo.
 */
export function getLatestLocationPerDriver(
  locationData: LocationData[]
): Map<number, LocationData> {
  const map = new Map<number, LocationData>();
  for (const loc of locationData) {
    map.set(loc.driver_number, loc);
  }
  return map;
}
