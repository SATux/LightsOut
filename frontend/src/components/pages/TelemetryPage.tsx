import { SessionSelector } from '../sessions/SessionSelector';
import { TelemetryPanel } from '../telemetry/TelemetryPanel';
import { useSessionStore } from '../../store/sessionStore';

export function TelemetryPage() {
  const currentSession = useSessionStore((s) => s.currentSession);

  return (
    <div className="telemetry-page" style={{ padding: '16px' }}>
      <h2 style={{ marginBottom: '4px' }}>Telemetry</h2>
      <p style={{ fontSize: '14px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
        Car telemetry data and charts.
        {currentSession && (
          <span style={{ marginLeft: '8px', color: 'var(--color-text-secondary)' }}>
            — {currentSession.session_name} (Session {currentSession.session_key})
          </span>
        )}
      </p>
      <SessionSelector />
      {currentSession ? (
        <TelemetryPanel />
      ) : (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          Select a session above to view telemetry data.
        </div>
      )}
    </div>
  );
}
