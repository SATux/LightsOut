import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { RaceControlMessage } from '../../api/types';
import { sortMessages } from '../../components/messages/RaceControlFeed';

/**
 * Property 15: Chronological Message Ordering
 *
 * For any list of race control messages with timestamps, the message feed
 * SHALL display them in strictly non-decreasing timestamp order (oldest first
 * for historical, newest first for live feed prepend).
 *
 * **Validates: Requirements 9.1**
 */

// --- Arbitraries ---

const categoryArb = fc.constantFrom('Flag', 'SafetyCar', 'Drs', 'CarEvent', 'Other', undefined);

const flagArb = fc.constantFrom('GREEN', 'YELLOW', 'RED', 'DOUBLE_YELLOW', 'BLUE', undefined);

const driverNumberArb = fc.oneof(
  fc.constant(undefined),
  fc.integer({ min: 1, max: 99 })
);

const lapNumberArb = fc.oneof(
  fc.constant(undefined),
  fc.integer({ min: 1, max: 70 })
);

// Generate a valid ISO timestamp within a realistic race window
const dateArb = fc.integer({ min: 1700000000000, max: 1800000000000 }).map(
  (ts) => new Date(ts).toISOString()
);

// Generate a single race control message with a random timestamp
const raceControlMessageArb: fc.Arbitrary<RaceControlMessage> = fc.record({
  date: dateArb,
  category: categoryArb,
  flag: flagArb,
  message: fc.string({ minLength: 0, maxLength: 50 }),
  driver_number: driverNumberArb,
  lap_number: lapNumberArb,
  scope: fc.constantFrom('Track', 'Sector', 'Driver', undefined),
});

// Generate a list of race control messages (1 to 50)
const messagesListArb = fc.array(raceControlMessageArb, { minLength: 1, maxLength: 50 });

// Generate messages with potentially identical timestamps to test stability
const messagesWithDuplicateTimestampsArb = fc.tuple(
  dateArb,
  fc.array(raceControlMessageArb, { minLength: 2, maxLength: 10 })
).map(([sharedDate, msgs]) => {
  // Make some messages share the same timestamp
  return msgs.map((msg, i) => (i % 2 === 0 ? { ...msg, date: sharedDate } : msg));
});

describe('Property 15: Chronological Message Ordering', () => {
  it('historical mode: sorted messages are in non-decreasing timestamp order', () => {
    fc.assert(
      fc.property(messagesListArb, (messages) => {
        const sorted = sortMessages(messages, false);

        // Verify non-decreasing order (oldest first)
        for (let i = 1; i < sorted.length; i++) {
          const prevTime = new Date(sorted[i - 1].date).getTime();
          const currTime = new Date(sorted[i].date).getTime();
          expect(currTime).toBeGreaterThanOrEqual(prevTime);
        }
      }),
      { numRuns: 300 }
    );
  });

  it('live mode: sorted messages are in non-increasing timestamp order (newest first)', () => {
    fc.assert(
      fc.property(messagesListArb, (messages) => {
        const sorted = sortMessages(messages, true);

        // Verify non-increasing order (newest first)
        for (let i = 1; i < sorted.length; i++) {
          const prevTime = new Date(sorted[i - 1].date).getTime();
          const currTime = new Date(sorted[i].date).getTime();
          expect(currTime).toBeLessThanOrEqual(prevTime);
        }
      }),
      { numRuns: 300 }
    );
  });

  it('sorting preserves all original messages (no messages lost or added)', () => {
    fc.assert(
      fc.property(messagesListArb, fc.boolean(), (messages, isLive) => {
        const sorted = sortMessages(messages, isLive);

        // Same length
        expect(sorted.length).toBe(messages.length);

        // Every original message appears in sorted output
        for (const msg of messages) {
          expect(sorted).toContainEqual(msg);
        }
      }),
      { numRuns: 300 }
    );
  });

  it('sorting does not mutate the original array', () => {
    fc.assert(
      fc.property(messagesListArb, fc.boolean(), (messages, isLive) => {
        const originalCopy = [...messages];
        sortMessages(messages, isLive);

        // Original array unchanged
        expect(messages).toEqual(originalCopy);
      }),
      { numRuns: 200 }
    );
  });

  it('handles messages with duplicate timestamps without error', () => {
    fc.assert(
      fc.property(messagesWithDuplicateTimestampsArb, fc.boolean(), (messages, isLive) => {
        const sorted = sortMessages(messages, isLive);

        expect(sorted.length).toBe(messages.length);

        // Still maintains ordering invariant
        for (let i = 1; i < sorted.length; i++) {
          const prevTime = new Date(sorted[i - 1].date).getTime();
          const currTime = new Date(sorted[i].date).getTime();
          if (isLive) {
            expect(currTime).toBeLessThanOrEqual(prevTime);
          } else {
            expect(currTime).toBeGreaterThanOrEqual(prevTime);
          }
        }
      }),
      { numRuns: 200 }
    );
  });

  it('single message: trivially ordered regardless of mode', () => {
    fc.assert(
      fc.property(raceControlMessageArb, fc.boolean(), (message, isLive) => {
        const sorted = sortMessages([message], isLive);
        expect(sorted.length).toBe(1);
        expect(sorted[0]).toEqual(message);
      }),
      { numRuns: 100 }
    );
  });

  it('empty list returns empty result', () => {
    expect(sortMessages([], false)).toEqual([]);
    expect(sortMessages([], true)).toEqual([]);
  });
});
