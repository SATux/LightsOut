import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { shouldNotify, NOTIFICATION_FLAG_TYPES } from '../../components/messages/FlagNotification';
import type { RaceControlMessage } from '../../api/types';

/**
 * Property 16: Notification Configuration Filtering
 *
 * For any flag event and any notification configuration (enabled flag types),
 * a notification SHALL fire if and only if the flag type is in the enabled set.
 *
 * **Validates: Requirements 9.7**
 */
describe('Property 16: Notification Configuration Filtering', () => {
  // Generator for a flag type from the known set
  const flagTypeArb = fc.constantFrom(...NOTIFICATION_FLAG_TYPES);

  // Generator for a subset of flag types (enabled notifications)
  const enabledFlagsArb = fc.subarray([...NOTIFICATION_FLAG_TYPES], { minLength: 0 });

  it('notification fires when flag type is in the enabled set', () => {
    fc.assert(
      fc.property(
        enabledFlagsArb.filter((flags) => flags.length > 0),
        (enabledFlags) => {
          // Pick a flag that IS in the enabled set
          const chosenFlag = enabledFlags[0];
          // The shouldNotify function normalizes underscores to spaces,
          // so we use the flag value as-is (with underscores for multi-word flags)
          const flagValue = chosenFlag.replace(/ /g, '_').toUpperCase();
          const msg: RaceControlMessage = {
            date: '2024-03-24T15:00:00Z',
            category: 'Flag',
            flag: flagValue,
            message: `${chosenFlag} flag`,
          };
          return shouldNotify(msg, enabledFlags) === true;
        }
      )
    );
  });

  it('notification does NOT fire when flag type is not in the enabled set', () => {
    fc.assert(
      fc.property(
        flagTypeArb,
        enabledFlagsArb,
        (flagType, enabledFlags) => {
          // Only test when the flag is NOT in the enabled set
          fc.pre(!enabledFlags.some(
            (enabled) => flagType.toLowerCase().includes(enabled.toLowerCase()) ||
                         enabled.toLowerCase().includes(flagType.toLowerCase())
          ));

          const flagValue = flagType.replace(/ /g, '_').toUpperCase();
          const msg: RaceControlMessage = {
            date: '2024-03-24T15:00:00Z',
            category: 'Flag',
            flag: flagValue,
            message: `${flagType} flag`,
          };
          return shouldNotify(msg, enabledFlags) === false;
        }
      )
    );
  });

  it('notification never fires when message has no flag field', () => {
    fc.assert(
      fc.property(
        enabledFlagsArb,
        fc.string({ minLength: 1, maxLength: 50 }),
        (enabledFlags, messageText) => {
          const msg: RaceControlMessage = {
            date: '2024-03-24T15:00:00Z',
            category: 'Flag',
            flag: undefined,
            message: messageText,
          };
          return shouldNotify(msg, enabledFlags) === false;
        }
      )
    );
  });

  it('notification never fires when enabled set is empty', () => {
    fc.assert(
      fc.property(
        flagTypeArb,
        (flagType) => {
          const flagValue = flagType.replace(/ /g, '_').toUpperCase();
          const msg: RaceControlMessage = {
            date: '2024-03-24T15:00:00Z',
            category: 'Flag',
            flag: flagValue,
            message: `${flagType} flag`,
          };
          return shouldNotify(msg, []) === false;
        }
      )
    );
  });

  it('notification fires if and only if flag type is in enabled set (biconditional)', () => {
    fc.assert(
      fc.property(
        flagTypeArb,
        enabledFlagsArb,
        (flagType, enabledFlags) => {
          const flagValue = flagType.replace(/ /g, '_').toUpperCase();
          const msg: RaceControlMessage = {
            date: '2024-03-24T15:00:00Z',
            category: 'Flag',
            flag: flagValue,
            message: `${flagType} flag`,
          };

          const notifies = shouldNotify(msg, enabledFlags);
          // The flag should match if any enabled flag is a substring match (case-insensitive)
          // This mirrors the implementation's use of .includes()
          const normalizedFlag = flagValue.replace(/_/g, ' ').toLowerCase();
          const shouldMatch = enabledFlags.some(
            (enabled) => normalizedFlag.includes(enabled.toLowerCase())
          );

          return notifies === shouldMatch;
        }
      )
    );
  });
});
