import { useLiveDashboard } from '../../hooks/useLiveDashboard';
import { ConnectivityIndicator } from '../common/ConnectivityIndicator';
import { SessionInfoBar } from '../common/SessionInfoBar';
import { SessionSelector } from '../sessions/SessionSelector';
import { useSessionStore } from '../../store/sessionStore';
import { DashboardGrid } from '../layout/DashboardGrid';
import { TelemetryPanel } from '../telemetry/TelemetryPanel';
import { TimingPanel } from '../timing/TimingPanel';
import { TrackMapLive } from '../track/TrackMapLive';
import { PositionPanel } from '../position/PositionPanel';
import { StrategyPanelLive } from '../strategy/StrategyPanelLive';
import { WeatherPanel } from '../weather/WeatherPanel';
import { MessagesPanel } from '../messages/MessagesPanel';
import { RadioPanelLive } from '../radio/RadioPanelLive';

/**
 * Live session page with the responsive dashboard grid layout.
 * Wires the polling hook to the backend live updates endpoint and
 * propagates live data to all dashboard panels without full page refresh.
 */
export function LivePage() {
  const { connectionStatus, lastPollTime } = useLiveDashboard();
  const currentSession = useSessionStore((s) => s.currentSession);

  // Panel content map provides the actual content for each panel slot.
  const panelContent: Record<string, React.ReactNode> = {
    timing: <TimingPanel />,
    telemetry: <TelemetryPanel />,
    track: <TrackMapLive />,
    position: <PositionPanel />,
    strategy: <StrategyPanelLive />,
    weather: <WeatherPanel />,
    messages: <MessagesPanel />,
    radio: <RadioPanelLive />,
  };

  const panelSkeletonVariants: Record<string, 'default' | 'chart' | 'table'> = {
    timing: 'table',
    telemetry: 'chart',
    track: 'chart',
    position: 'table',
    strategy: 'chart',
    weather: 'chart',
    messages: 'default',
    radio: 'default',
  };

  return (
    <div className="live-page">
      <div className="live-page__header">
        <h2 className="live-page__title">Live Session</h2>
        <ConnectivityIndicator status={connectionStatus} lastPollTime={lastPollTime} />
      </div>
      <SessionSelector />
      <SessionInfoBar />
      {currentSession ? (
        <DashboardGrid
          panelContent={panelContent}
          panelSkeletonVariants={panelSkeletonVariants}
        />
      ) : (
        <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
          <p style={{ fontSize: '16px', marginBottom: '8px' }}>No session selected</p>
          <p style={{ fontSize: '14px' }}>Use the selector above to pick a season, event, and session to view live data.</p>
        </div>
      )}
    </div>
  );
}
