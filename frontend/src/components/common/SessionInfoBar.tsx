import { useLiveDataStore } from '../../store/liveDataStore';
import { useSessionStore } from '../../store/sessionStore';

/**
 * Formats elapsed time in seconds to a human-readable string (HH:MM:SS or MM:SS).
 */
export function formatElapsedTime(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '--:--';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Displays session elapsed time, current lap, and session status
 * during a live session. Shows contextual information based on session type.
 */
export function SessionInfoBar() {
  const currentSession = useSessionStore((s) => s.currentSession);
  const isLive = useSessionStore((s) => s.isLive);
  const sessionStatus = useLiveDataStore((s) => s.sessionStatus);
  const currentLap = useLiveDataStore((s) => s.currentLap);
  const elapsedTime = useLiveDataStore((s) => s.elapsedTime);

  if (!currentSession) return null;

  const isRace = currentSession.session_type === 'Race' || currentSession.session_type === 'Sprint';

  return (
    <div
      className="session-info-bar"
      role="region"
      aria-label="Session information"
    >
      {/* Session Name & Status */}
      <div className="session-info-bar__session">
        <span className="session-info-bar__name">{currentSession.session_name}</span>
        <span className={`session-info-bar__status session-info-bar__status--${sessionStatus}`}>
          {sessionStatus === 'live' && '● LIVE'}
          {sessionStatus === 'completed' && '✓ Completed'}
          {sessionStatus === 'inactive' && '○ Inactive'}
          {!['live', 'completed', 'inactive'].includes(sessionStatus) && sessionStatus}
        </span>
      </div>

      {/* Elapsed Time */}
      {isLive && (
        <div className="session-info-bar__elapsed" aria-label="Session elapsed time">
          <span className="session-info-bar__label">Elapsed</span>
          <span className="session-info-bar__value">{formatElapsedTime(elapsedTime)}</span>
        </div>
      )}

      {/* Current Lap (for race sessions) */}
      {isLive && isRace && currentLap !== null && (
        <div className="session-info-bar__lap" aria-label={`Current lap: ${currentLap}`}>
          <span className="session-info-bar__label">Lap</span>
          <span className="session-info-bar__value">{currentLap}</span>
        </div>
      )}

      {/* Time Remaining (for timed sessions like Practice/Qualifying) */}
      {isLive && !isRace && currentSession.date_end && (
        <TimeRemaining endTime={currentSession.date_end} />
      )}
    </div>
  );
}

interface TimeRemainingProps {
  endTime: string;
}

function TimeRemaining({ endTime }: TimeRemainingProps) {
  const endDate = new Date(endTime);
  const now = new Date();
  const remainingSeconds = Math.max(0, Math.floor((endDate.getTime() - now.getTime()) / 1000));

  return (
    <div className="session-info-bar__remaining" aria-label="Time remaining">
      <span className="session-info-bar__label">Remaining</span>
      <span className="session-info-bar__value">{formatElapsedTime(remainingSeconds)}</span>
    </div>
  );
}
