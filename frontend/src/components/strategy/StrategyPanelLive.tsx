import { StrategyPanel } from './StrategyPanel';

/**
 * StrategyPanelLive is a wrapper for StrategyPanel used in the live dashboard.
 * The StrategyPanel already reads from the session store and fetches data
 * from the backend, which is updated by the polling service during live sessions.
 */
export function StrategyPanelLive() {
  return <StrategyPanel />;
}
