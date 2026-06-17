import { useRaceControl } from '../../api/hooks';
import { useSessionStore } from '../../store/sessionStore';
import { usePreferencesStore } from '../../store/preferencesStore';
import { RaceControlFeed } from './RaceControlFeed';
import { FlagNotification } from './FlagNotification';
import { TrackStatusBanner } from './TrackStatusBanner';

/**
 * Main race control messages panel.
 * Combines the message feed, flag notifications, and track status banner.
 */
export function MessagesPanel() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const isLive = useSessionStore((s) => s.isLive);
  const enabledFlags = usePreferencesStore((s) => s.preferences.flag_notifications);

  const sessionKey = currentSession?.session_key ?? 0;
  const { data: messages, loading, error } = useRaceControl({ session_key: sessionKey });

  if (loading) {
    return (
      <section aria-label="Race Control Messages Panel" className="messages-panel">
        <h2>Race Control</h2>
        <p className="loading-state" role="status">Loading race control messages...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-label="Race Control Messages Panel" className="messages-panel">
        <h2>Race Control</h2>
        <p className="error-state" role="alert">Failed to load messages: {error}</p>
      </section>
    );
  }

  const messageData = messages ?? [];

  return (
    <section aria-label="Race Control Messages Panel" className="messages-panel">
      <h2>Race Control</h2>

      <TrackStatusBanner messages={messageData} />

      {isLive && (
        <FlagNotification
          messages={messageData}
          enabledFlags={enabledFlags}
        />
      )}

      <RaceControlFeed messages={messageData} isLive={isLive} />
    </section>
  );
}
