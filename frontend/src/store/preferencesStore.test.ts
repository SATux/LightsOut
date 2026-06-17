import { describe, it, expect, beforeEach } from 'vitest';
import { usePreferencesStore } from './preferencesStore';

describe('preferencesStore', () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      preferences: {
        favorite_drivers: [],
        favorite_teams: [],
        favorite_tracks: [],
        default_view_mode: 'dashboard',
        theme: 'dark',
        default_session_type: 'Race',
        polling_interval_seconds: 5,
        flag_notifications: ['Red', 'Yellow', 'Safety Car'],
      },
    });
  });

  it('has correct default preferences', () => {
    const { preferences } = usePreferencesStore.getState();
    expect(preferences.theme).toBe('dark');
    expect(preferences.polling_interval_seconds).toBe(5);
    expect(preferences.default_view_mode).toBe('dashboard');
  });

  it('updates preferences partially', () => {
    usePreferencesStore.getState().updatePreferences({
      favorite_drivers: [1, 44, 16],
    });
    expect(usePreferencesStore.getState().preferences.favorite_drivers).toEqual([1, 44, 16]);
    // Other values remain unchanged
    expect(usePreferencesStore.getState().preferences.theme).toBe('dark');
  });

  it('sets polling interval clamped between 3 and 30', () => {
    usePreferencesStore.getState().setPollingInterval(1);
    expect(usePreferencesStore.getState().preferences.polling_interval_seconds).toBe(3);

    usePreferencesStore.getState().setPollingInterval(60);
    expect(usePreferencesStore.getState().preferences.polling_interval_seconds).toBe(30);

    usePreferencesStore.getState().setPollingInterval(10);
    expect(usePreferencesStore.getState().preferences.polling_interval_seconds).toBe(10);
  });

  it('toggles theme between dark and light', () => {
    usePreferencesStore.getState().toggleTheme();
    expect(usePreferencesStore.getState().preferences.theme).toBe('light');

    usePreferencesStore.getState().toggleTheme();
    expect(usePreferencesStore.getState().preferences.theme).toBe('dark');
  });
});
