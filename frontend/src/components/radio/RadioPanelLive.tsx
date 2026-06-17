import { useTeamRadio, useDrivers } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { useLiveDataStore } from '../../store/liveDataStore';
import { TeamRadioList } from './TeamRadioList';

/**
 * RadioPanelLive wraps the TeamRadioList for the live dashboard.
 * During live sessions, it merges radio data from the live data store
 * with any previously fetched data.
 */
export function RadioPanelLive() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const isLive = useSessionStore((s) => s.isLive);
  const sessionKey = currentSession?.session_key ?? 0;

  const { data: radioData, loading, error } = useTeamRadio({ session_key: sessionKey });
  const { data: drivers } = useDrivers({ session_key: sessionKey });

  // Live team radio from polling store
  const liveTeamRadio = useLiveDataStore((s) => s.teamRadio);

  // Merge: use API data as base, append any live entries not already present
  const mergedRadio = (() => {
    const base = radioData ?? [];
    if (!isLive || liveTeamRadio.length === 0) return base;
    // Simple dedup by recording_url
    const existing = new Set(base.map((r) => r.recording_url));
    const newEntries = liveTeamRadio.filter((r) => !existing.has(r.recording_url));
    return [...base, ...newEntries];
  })();

  if (loading) {
    return (
      <section aria-label="Team Radio Panel" className="radio-panel-live">
        <h2>Team Radio</h2>
        <p role="status">Loading team radio...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-label="Team Radio Panel" className="radio-panel-live">
        <h2>Team Radio</h2>
        <p role="alert">Error loading radio: {error}</p>
      </section>
    );
  }

  return (
    <section aria-label="Team Radio Panel" className="radio-panel-live">
      <h2>Team Radio</h2>
      <TeamRadioList radioData={mergedRadio} drivers={drivers ?? []} />
    </section>
  );
}
