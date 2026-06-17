import { useState, useCallback } from 'react';
import { usePreferencesStore } from '../../store/preferencesStore';
import { put } from '../../api/client';
import './PollingConfig.css';

const FLAG_TYPES = ['Red', 'Yellow', 'Double Yellow', 'Safety Car', 'Virtual Safety Car', 'Blue', 'Green'];

const MIN_INTERVAL = 3;
const MAX_INTERVAL = 30;

/**
 * PollingConfig provides controls for the live polling interval
 * and flag notification preferences.
 */
export function PollingConfig() {
  const { preferences, setPollingInterval, updatePreferences } = usePreferencesStore();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const handleIntervalChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = parseInt(e.target.value, 10);
      if (!isNaN(value)) {
        setPollingInterval(value);
      }
    },
    [setPollingInterval]
  );

  const handleFlagToggle = useCallback(
    (flag: string) => {
      const current = preferences.flag_notifications;
      const updated = current.includes(flag)
        ? current.filter((f) => f !== flag)
        : [...current, flag];
      updatePreferences({ flag_notifications: updated });
    },
    [preferences.flag_notifications, updatePreferences]
  );

  const handleSelectAllFlags = useCallback(() => {
    updatePreferences({ flag_notifications: [...FLAG_TYPES] });
  }, [updatePreferences]);

  const handleDeselectAllFlags = useCallback(() => {
    updatePreferences({ flag_notifications: [] });
  }, [updatePreferences]);

  const handleSave = useCallback(async () => {
    setSaveStatus('saving');
    try {
      await put('/api/preferences', preferences);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  }, [preferences]);

  return (
    <div className="polling-config" aria-label="Polling and notification configuration">
      <h3 className="polling-config__title">Live Polling</h3>

      {/* Polling Interval Slider */}
      <div className="polling-config__field">
        <label className="polling-config__label" htmlFor="polling-interval">
          Polling Interval
          <span className="polling-config__value">
            {preferences.polling_interval_seconds}s
          </span>
        </label>
        <div className="polling-config__slider-container">
          <span className="polling-config__range-label">{MIN_INTERVAL}s</span>
          <input
            id="polling-interval"
            type="range"
            className="polling-config__slider"
            min={MIN_INTERVAL}
            max={MAX_INTERVAL}
            step={1}
            value={preferences.polling_interval_seconds}
            onChange={handleIntervalChange}
            aria-valuemin={MIN_INTERVAL}
            aria-valuemax={MAX_INTERVAL}
            aria-valuenow={preferences.polling_interval_seconds}
            aria-label={`Polling interval: ${preferences.polling_interval_seconds} seconds`}
          />
          <span className="polling-config__range-label">{MAX_INTERVAL}s</span>
        </div>
        <p className="polling-config__hint">
          Controls how frequently the dashboard fetches live session updates. Lower values provide more real-time data but increase network usage.
        </p>
      </div>

      <hr className="polling-config__divider" />

      <h3 className="polling-config__title">Flag Notifications</h3>
      <p className="polling-config__description">
        Choose which flag types trigger visual notifications during live sessions.
      </p>

      {/* Bulk select/deselect */}
      <div className="polling-config__bulk-actions">
        <button
          className="polling-config__bulk-btn"
          onClick={handleSelectAllFlags}
          aria-label="Enable all flag notifications"
        >
          Select All
        </button>
        <button
          className="polling-config__bulk-btn"
          onClick={handleDeselectAllFlags}
          aria-label="Disable all flag notifications"
        >
          Deselect All
        </button>
      </div>

      {/* Flag Checkboxes */}
      <div className="polling-config__flags" role="group" aria-label="Flag notification types">
        {FLAG_TYPES.map((flag) => (
          <label key={flag} className="polling-config__flag-item">
            <input
              type="checkbox"
              className="polling-config__checkbox"
              checked={preferences.flag_notifications.includes(flag)}
              onChange={() => handleFlagToggle(flag)}
              aria-label={`${flag} notifications ${preferences.flag_notifications.includes(flag) ? 'enabled' : 'disabled'}`}
            />
            <span className={`polling-config__flag-badge polling-config__flag-badge--${flag.toLowerCase().replace(/\s+/g, '-')}`}>
              {flag}
            </span>
          </label>
        ))}
      </div>

      {/* Save Button */}
      <button
        className="polling-config__save-btn"
        onClick={handleSave}
        disabled={saveStatus === 'saving'}
        aria-label="Save polling and notification settings"
      >
        {saveStatus === 'saving' && 'Saving...'}
        {saveStatus === 'saved' && 'Saved'}
        {saveStatus === 'error' && 'Error - Retry'}
        {saveStatus === 'idle' && 'Save Settings'}
      </button>
    </div>
  );
}
