import { useState, useCallback } from 'react';
import { usePreferencesStore } from '../../store/preferencesStore';
import { put } from '../../api/client';
import type { UserPreferences } from '../../api/types';
import './PreferencesForm.css';

const SESSION_TYPES = ['Race', 'Qualifying', 'Sprint', 'Sprint Qualifying', 'Practice 1', 'Practice 2', 'Practice 3'];
const VIEW_MODES = ['dashboard', 'chart', 'table'];
const THEMES = ['dark', 'light'];

/**
 * PreferencesForm allows users to configure favorite drivers, teams, tracks,
 * and display preferences (view mode, theme, default session type).
 */
export function PreferencesForm() {
  const { preferences, updatePreferences } = usePreferencesStore();

  // Local state for text inputs (comma-separated)
  const [driverInput, setDriverInput] = useState(
    preferences.favorite_drivers.join(', ')
  );
  const [teamInput, setTeamInput] = useState(
    preferences.favorite_teams.join(', ')
  );
  const [trackInput, setTrackInput] = useState(
    preferences.favorite_tracks.join(', ')
  );
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const handleSave = useCallback(async () => {
    setSaveStatus('saving');

    // Parse comma-separated driver numbers
    const drivers = driverInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map((s) => parseInt(s, 10))
      .filter((n) => !isNaN(n) && n > 0 && n <= 99);

    // Parse comma-separated team names
    const teams = teamInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Parse comma-separated track names
    const tracks = trackInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const updated: Partial<UserPreferences> = {
      favorite_drivers: drivers,
      favorite_teams: teams,
      favorite_tracks: tracks,
    };

    updatePreferences(updated);

    // Persist to backend
    try {
      const fullPreferences = { ...preferences, ...updated };
      await put('/api/preferences', fullPreferences);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  }, [driverInput, teamInput, trackInput, preferences, updatePreferences]);

  const handleViewModeChange = useCallback(
    (mode: string) => {
      updatePreferences({ default_view_mode: mode });
    },
    [updatePreferences]
  );

  const handleThemeChange = useCallback(
    (theme: string) => {
      updatePreferences({ theme });
      document.documentElement.setAttribute('data-theme', theme);
    },
    [updatePreferences]
  );

  const handleSessionTypeChange = useCallback(
    (sessionType: string) => {
      updatePreferences({ default_session_type: sessionType });
    },
    [updatePreferences]
  );

  return (
    <div className="preferences-form" aria-label="User preferences form">
      <h3 className="preferences-form__title">Favorites</h3>

      {/* Favorite Drivers */}
      <div className="preferences-form__field">
        <label
          className="preferences-form__label"
          htmlFor="favorite-drivers"
        >
          Favorite Drivers
          <span className="preferences-form__hint">Enter driver numbers separated by commas (e.g., 1, 44, 16)</span>
        </label>
        <input
          id="favorite-drivers"
          type="text"
          className="preferences-form__input"
          value={driverInput}
          onChange={(e) => setDriverInput(e.target.value)}
          placeholder="1, 44, 16, 4"
          aria-describedby="drivers-hint"
        />
      </div>

      {/* Favorite Teams */}
      <div className="preferences-form__field">
        <label
          className="preferences-form__label"
          htmlFor="favorite-teams"
        >
          Favorite Teams
          <span className="preferences-form__hint">Enter team names separated by commas</span>
        </label>
        <input
          id="favorite-teams"
          type="text"
          className="preferences-form__input"
          value={teamInput}
          onChange={(e) => setTeamInput(e.target.value)}
          placeholder="Red Bull Racing, McLaren, Ferrari"
        />
      </div>

      {/* Favorite Tracks */}
      <div className="preferences-form__field">
        <label
          className="preferences-form__label"
          htmlFor="favorite-tracks"
        >
          Favorite Tracks
          <span className="preferences-form__hint">Enter circuit names separated by commas</span>
        </label>
        <input
          id="favorite-tracks"
          type="text"
          className="preferences-form__input"
          value={trackInput}
          onChange={(e) => setTrackInput(e.target.value)}
          placeholder="Monza, Silverstone, Spa-Francorchamps"
        />
      </div>

      {/* Save Favorites Button */}
      <button
        className="preferences-form__save-btn"
        onClick={handleSave}
        disabled={saveStatus === 'saving'}
        aria-label="Save favorites"
      >
        {saveStatus === 'saving' && 'Saving...'}
        {saveStatus === 'saved' && 'Saved'}
        {saveStatus === 'error' && 'Error - Retry'}
        {saveStatus === 'idle' && 'Save Favorites'}
      </button>

      <hr className="preferences-form__divider" />

      <h3 className="preferences-form__title">Display Preferences</h3>

      {/* Default View Mode */}
      <div className="preferences-form__field">
        <label className="preferences-form__label" htmlFor="view-mode-select">
          Default View Mode
        </label>
        <select
          id="view-mode-select"
          className="preferences-form__select"
          value={preferences.default_view_mode}
          onChange={(e) => handleViewModeChange(e.target.value)}
          aria-label="Select default view mode"
        >
          {VIEW_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Theme Selection */}
      <div className="preferences-form__field">
        <label className="preferences-form__label" htmlFor="theme-select">
          Theme
        </label>
        <select
          id="theme-select"
          className="preferences-form__select"
          value={preferences.theme}
          onChange={(e) => handleThemeChange(e.target.value)}
          aria-label="Select theme"
        >
          {THEMES.map((theme) => (
            <option key={theme} value={theme}>
              {theme.charAt(0).toUpperCase() + theme.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Default Session Type */}
      <div className="preferences-form__field">
        <label className="preferences-form__label" htmlFor="session-type-select">
          Default Session Type
        </label>
        <select
          id="session-type-select"
          className="preferences-form__select"
          value={preferences.default_session_type}
          onChange={(e) => handleSessionTypeChange(e.target.value)}
          aria-label="Select default session type"
        >
          {SESSION_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
