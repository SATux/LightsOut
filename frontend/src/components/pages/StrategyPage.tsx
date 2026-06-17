import { SessionSelector } from '../sessions/SessionSelector';
import { StrategyPanel } from '../strategy/StrategyPanel';
import { useSessionStore } from '../../store/sessionStore';

export function StrategyPage() {
  const currentSession = useSessionStore((s) => s.currentSession);

  return (
    <div className="strategy-page" style={{ padding: '16px' }}>
      <h2 style={{ marginBottom: '4px' }}>Strategy</h2>
      <p style={{ fontSize: '14px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
        Pit stop and tyre strategy analysis.
        {currentSession && (
          <span style={{ marginLeft: '8px', color: 'var(--color-text-secondary)' }}>
            — {currentSession.session_name} (Session {currentSession.session_key})
          </span>
        )}
      </p>
      <SessionSelector />
      {currentSession ? (
        <StrategyPanel />
      ) : (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          Select a session above to view strategy data.
        </div>
      )}
    </div>
  );
}
