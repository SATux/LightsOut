import { useEffect, useState } from 'react';
import { PreferencesForm } from '../settings/PreferencesForm';
import { PollingConfig } from '../settings/PollingConfig';
import { usePreferencesStore } from '../../store/preferencesStore';
import { get } from '../../api/client';
import type { UserPreferences } from '../../api/types';
import './SettingsPage.css';

/**
 * SettingsPage loads user preferences from the backend on mount and
 * provides the preferences form and polling configuration components.
 */
export function SettingsPage() {
  const { updatePreferences } = usePreferencesStore();
  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  // Load preferences from backend on first render
  useEffect(() => {
    let cancelled = false;

    async function loadPreferences() {
      try {
        const response = await get<UserPreferences>('/api/preferences');
        if (!cancelled && response.data && response.data.length > 0) {
          updatePreferences(response.data[0]);
        }
        if (!cancelled) setLoadStatus('loaded');
      } catch {
        if (!cancelled) setLoadStatus('error');
      }
    }

    loadPreferences();
    return () => {
      cancelled = true;
    };
  }, [updatePreferences]);

  return (
    <div className="settings-page" aria-label="Settings page">
      <h2 className="settings-page__heading">Settings</h2>
      <p className="settings-page__description">
        Configure your dashboard preferences, favorites, and notification settings.
      </p>

      {loadStatus === 'loading' && (
        <div className="settings-page__loading" aria-busy="true" aria-label="Loading preferences">
          <div className="settings-page__skeleton" />
          <div className="settings-page__skeleton settings-page__skeleton--short" />
        </div>
      )}

      {loadStatus === 'error' && (
        <div className="settings-page__error" role="alert">
          <p>Unable to load preferences from server. Showing locally saved values.</p>
        </div>
      )}

      <div className="settings-page__panels">
        <PreferencesForm />
        <PollingConfig />
      </div>
    </div>
  );
}
