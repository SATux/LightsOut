import { useMemo } from 'react';
import { useLocation, useDrivers } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { useLiveDataStore } from '../../store/liveDataStore';
import { TrackMap } from './TrackMap';
import type { Coordinate } from './TrackMap';

/**
 * TrackMapLive wraps the TrackMap component for use on the live dashboard.
 * It sources car positions from the live data store (updated each poll cycle)
 * and the track outline from the initial location data fetch.
 */
export function TrackMapLive() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const isLive = useSessionStore((s) => s.isLive);
  const sessionKey = currentSession?.session_key ?? 0;

  // Fetch all location data to build the track outline (from a reference driver)
  const { data: locationData, loading, error } = useLocation({ session_key: sessionKey });

  // Fetch drivers for markers
  const { data: drivers } = useDrivers({ session_key: sessionKey });

  // Live location data from the polling store
  const liveLocation = useLiveDataStore((s) => s.location);
  const livePositions = useLiveDataStore((s) => s.positions);
  const liveIntervals = useLiveDataStore((s) => s.intervals);

  // Build track coordinates from the first driver's location data
  const trackCoordinates: Coordinate[] = useMemo(() => {
    if (!locationData || locationData.length === 0) return [];
    // Use the first driver's data to draw the track outline
    const firstDriver = locationData[0]?.driver_number;
    if (!firstDriver) return [];
    const driverLocs = locationData.filter((l) => l.driver_number === firstDriver);
    return driverLocs.map((l) => ({ x: l.x, y: l.y }));
  }, [locationData]);

  // Use live location if available, fall back to fetched data
  const currentLocations = isLive && liveLocation.length > 0 ? liveLocation : (locationData ?? []);

  if (loading) {
    return (
      <div className="track-map-live" role="status" aria-label="Track visualization loading">
        Loading track visualization...
      </div>
    );
  }

  if (error) {
    return (
      <div className="track-map-live" role="alert" aria-label="Track visualization error">
        Error loading track: {error}
      </div>
    );
  }

  return (
    <TrackMap
      trackCoordinates={trackCoordinates}
      locationData={currentLocations}
      drivers={drivers ?? []}
      positions={isLive ? livePositions : undefined}
      intervals={isLive ? liveIntervals : undefined}
    />
  );
}
