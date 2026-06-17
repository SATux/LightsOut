import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PollingConfig } from './PollingConfig';
import { usePreferencesStore } from '../../store/preferencesStore';

// Mock the API client
vi.mock('../../api/client', () => ({
  put: vi.fn().mockResolvedValue({ data: [], metadata: { last_updated: new Date().toISOString(), is_stale: false, page: 1, page_size: 1 }, error: null }),
}));

describe('PollingConfig', () => {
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

  it('renders polling interval slider and flag notifications', () => {
    render(<PollingConfig />);

    expect(screen.getByText('Live Polling')).toBeInTheDocument();
    expect(screen.getByText('Flag Notifications')).toBeInTheDocument();
    expect(screen.getByText('5s')).toBeInTheDocument();
  });

  it('updates polling interval when slider changes', () => {
    render(<PollingConfig />);

    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '10' } });

    expect(usePreferencesStore.getState().preferences.polling_interval_seconds).toBe(10);
  });

  it('displays current flag notification selections', () => {
    render(<PollingConfig />);

    const redCheckbox = screen.getAllByRole('checkbox').find(
      (el) => el.getAttribute('aria-label')?.includes('Red')
    ) as HTMLInputElement;
    expect(redCheckbox.checked).toBe(true);

    const blueCheckbox = screen.getAllByRole('checkbox').find(
      (el) => el.getAttribute('aria-label')?.includes('Blue')
    ) as HTMLInputElement;
    expect(blueCheckbox.checked).toBe(false);
  });

  it('toggles a flag notification', () => {
    render(<PollingConfig />);

    // Blue is not currently enabled
    const blueCheckbox = screen.getAllByRole('checkbox').find(
      (el) => el.getAttribute('aria-label')?.includes('Blue')
    ) as HTMLInputElement;

    fireEvent.click(blueCheckbox);
    expect(usePreferencesStore.getState().preferences.flag_notifications).toContain('Blue');

    // Toggle it off again
    fireEvent.click(blueCheckbox);
    expect(usePreferencesStore.getState().preferences.flag_notifications).not.toContain('Blue');
  });

  it('selects all flags when Select All is clicked', () => {
    render(<PollingConfig />);

    const selectAllBtn = screen.getByLabelText('Enable all flag notifications');
    fireEvent.click(selectAllBtn);

    const flags = usePreferencesStore.getState().preferences.flag_notifications;
    expect(flags).toContain('Red');
    expect(flags).toContain('Blue');
    expect(flags).toContain('Green');
    expect(flags.length).toBe(7);
  });

  it('deselects all flags when Deselect All is clicked', () => {
    render(<PollingConfig />);

    const deselectAllBtn = screen.getByLabelText('Disable all flag notifications');
    fireEvent.click(deselectAllBtn);

    expect(usePreferencesStore.getState().preferences.flag_notifications).toEqual([]);
  });

  it('saves settings on button click', async () => {
    const { put } = await import('../../api/client');
    render(<PollingConfig />);

    const saveBtn = screen.getByLabelText('Save polling and notification settings');
    fireEvent.click(saveBtn);

    expect(screen.getByText('Saving...')).toBeInTheDocument();

    await vi.waitFor(() => {
      expect(put).toHaveBeenCalled();
    });
  });
});
