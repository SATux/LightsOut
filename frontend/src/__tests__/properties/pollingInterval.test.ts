import { describe, it, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { usePreferencesStore } from '../../store/preferencesStore';

/**
 * Property 26: Polling Interval Bounds Validation
 *
 * For any user-provided polling interval value, the system SHALL accept values
 * in the range [3, 30] seconds and reject values outside this range, maintaining
 * the previous valid value on rejection.
 *
 * **Validates: Requirements 12.6**
 */
describe('Property 26: Polling Interval Bounds Validation', () => {
  beforeEach(() => {
    // Reset store to default state before each test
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

  it('accepts any value within [3, 30] and stores it', () => {
    fc.assert(
      fc.property(fc.integer({ min: 3, max: 30 }), (validInterval) => {
        const { setPollingInterval } = usePreferencesStore.getState();
        setPollingInterval(validInterval);

        const { preferences } = usePreferencesStore.getState();
        return preferences.polling_interval_seconds === validInterval;
      })
    );
  });

  it('rejects values below 3 and maintains the previous valid value', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 30 }),
        fc.integer({ max: 2 }),
        (validInterval, invalidInterval) => {
          const { setPollingInterval } = usePreferencesStore.getState();

          // Set a valid value first
          setPollingInterval(validInterval);
          const afterValid = usePreferencesStore.getState().preferences.polling_interval_seconds;

          // Try to set an invalid value below the range
          setPollingInterval(invalidInterval);
          const afterInvalid = usePreferencesStore.getState().preferences.polling_interval_seconds;

          // The value should remain unchanged
          return afterValid === validInterval && afterInvalid === validInterval;
        }
      )
    );
  });

  it('rejects values above 30 and maintains the previous valid value', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 30 }),
        fc.integer({ min: 31 }),
        (validInterval, invalidInterval) => {
          const { setPollingInterval } = usePreferencesStore.getState();

          // Set a valid value first
          setPollingInterval(validInterval);
          const afterValid = usePreferencesStore.getState().preferences.polling_interval_seconds;

          // Try to set an invalid value above the range
          setPollingInterval(invalidInterval);
          const afterInvalid = usePreferencesStore.getState().preferences.polling_interval_seconds;

          // The value should remain unchanged
          return afterValid === validInterval && afterInvalid === validInterval;
        }
      )
    );
  });
});
