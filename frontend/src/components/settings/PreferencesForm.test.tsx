import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PreferencesForm } from './PreferencesForm';
import { usePreferencesStore } from '../../store/preferencesStore';

// Mock the API client
vi.mock('../../api/client', () => ({
  put: vi.fn().mockResolvedValue({ data: [], metadata: { last_updated: new Date().toISOString(), is_stale: false, page: 1, page_size: 1 }, error: null }),
}));

describe('PreferencesForm', () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      preferences: {
        favorite_drivers: [1, 44],
        favorite_teams: ['McLaren'],
        favorite_tracks: ['Monza'],
        default_view_mode: 'dashboard',
        theme: 'dark',
        default_session_type: 'Race',
        polling_interval_seconds: 5,
        flag_notifications: ['Red', 'Yellow', 'Safety Car'],
      },
    });
  });

  it('renders all form sections', () => {
    render(<PreferencesForm />);

    expect(screen.getByText('Favorites')).toBeInTheDocument();
    expect(screen.getByText('Display Preferences')).toBeInTheDocument();
    expect(screen.getByLabelText(/Favorite Drivers/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Favorite Teams/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Favorite Tracks/)).toBeInTheDocument();
  });

  it('pre-fills inputs with current preferences', () => {
    render(<PreferencesForm />);

    const driversInput = screen.getByLabelText(/Favorite Drivers/) as HTMLInputElement;
    expect(driversInput.value).toBe('1, 44');

    const teamsInput = screen.getByLabelText(/Favorite Teams/) as HTMLInputElement;
    expect(teamsInput.value).toBe('McLaren');

    const tracksInput = screen.getByLabelText(/Favorite Tracks/) as HTMLInputElement;
    expect(tracksInput.value).toBe('Monza');
  });

  it('updates view mode selection', () => {
    render(<PreferencesForm />);

    const viewModeSelect = screen.getByLabelText('Select default view mode');
    fireEvent.change(viewModeSelect, { target: { value: 'chart' } });

    expect(usePreferencesStore.getState().preferences.default_view_mode).toBe('chart');
  });

  it('updates theme selection', () => {
    render(<PreferencesForm />);

    const themeSelect = screen.getByLabelText('Select theme');
    fireEvent.change(themeSelect, { target: { value: 'light' } });

    expect(usePreferencesStore.getState().preferences.theme).toBe('light');
  });

  it('updates default session type', () => {
    render(<PreferencesForm />);

    const sessionSelect = screen.getByLabelText('Select default session type');
    fireEvent.change(sessionSelect, { target: { value: 'Qualifying' } });

    expect(usePreferencesStore.getState().preferences.default_session_type).toBe('Qualifying');
  });

  it('saves favorites on button click', async () => {
    const { put } = await import('../../api/client');
    render(<PreferencesForm />);

    const saveBtn = screen.getByLabelText('Save favorites');
    fireEvent.click(saveBtn);

    // Should show saving state
    expect(screen.getByText('Saving...')).toBeInTheDocument();

    // Wait for async save to complete
    await vi.waitFor(() => {
      expect(put).toHaveBeenCalled();
    });
  });
});
