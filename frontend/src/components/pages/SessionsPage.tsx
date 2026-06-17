import { SessionSelector } from '../sessions/SessionSelector';
import { DriverList } from '../sessions/DriverList';
import './SessionsPage.css';

export function SessionsPage() {
  return (
    <div className="sessions-page">
      <h2 className="sessions-page__title">Sessions</h2>
      <p className="sessions-page__description">
        Browse and select race sessions by year, event, and session type.
      </p>
      <div className="sessions-page__layout">
        <aside className="sessions-page__selector">
          <SessionSelector />
        </aside>
        <section className="sessions-page__details">
          <DriverList />
        </section>
      </div>
    </div>
  );
}
