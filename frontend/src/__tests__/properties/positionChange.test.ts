import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { PositionData } from '../../api/types';
import { getPositionChange } from '../../components/position/StandingsTable';

/**
 * Property 12: Position Change Direction Detection
 *
 * For any two consecutive position entries for a driver, the gain/loss indicator
 * SHALL show green (gained) when position decreased numerically (moved up),
 * red (lost) when position increased numerically (moved down), and no indicator
 * when position is unchanged.
 *
 * **Validates: Requirements 6.5**
 */

// --- Arbitraries ---

const driverNumberArb = fc.integer({ min: 1, max: 99 });

// Generate a valid ISO-like date string with increasing timestamps
const dateArb = fc.integer({ min: 1700000000000, max: 1800000000000 }).map(
  (ts) => new Date(ts).toISOString()
);

// Generate a valid position (1 to 20, standard F1 grid size)
const positionArb = fc.integer({ min: 1, max: 20 });

// Generate two consecutive position entries for the same driver with distinct timestamps
const consecutivePositionsArb = fc.tuple(
  driverNumberArb,
  dateArb,
  dateArb,
  positionArb,
  positionArb
).filter(([, date1, date2]) => date1 !== date2)
  .map(([driverNumber, date1, date2, pos1, pos2]) => {
    // Ensure date ordering: date1 is earlier, date2 is later
    const [earlier, later] = date1 < date2 ? [date1, date2] : [date2, date1];
    const positions: PositionData[] = [
      { driver_number: driverNumber, date: earlier, position: pos1 },
      { driver_number: driverNumber, date: later, position: pos2 },
    ];
    return { driverNumber, positions, previousPosition: pos1, currentPosition: pos2 };
  });

// Generate a single position entry for a driver
const singlePositionArb = fc.tuple(driverNumberArb, dateArb, positionArb).map(
  ([driverNumber, date, position]) => ({
    driverNumber,
    positions: [{ driver_number: driverNumber, date, position }] as PositionData[],
  })
);

// Generate position entries where currentPosition < previousPosition (gained)
const gainedPositionsArb = fc.tuple(
  driverNumberArb,
  dateArb,
  dateArb,
  fc.integer({ min: 2, max: 20 }) // previous: at least 2 so current can be less
).filter(([, date1, date2]) => date1 !== date2)
  .chain(([driverNumber, date1, date2, previousPos]) => {
    const [earlier, later] = date1 < date2 ? [date1, date2] : [date2, date1];
    return fc.integer({ min: 1, max: previousPos - 1 }).map((currentPos) => ({
      driverNumber,
      positions: [
        { driver_number: driverNumber, date: earlier, position: previousPos },
        { driver_number: driverNumber, date: later, position: currentPos },
      ] as PositionData[],
    }));
  });

// Generate position entries where currentPosition > previousPosition (lost)
const lostPositionsArb = fc.tuple(
  driverNumberArb,
  dateArb,
  dateArb,
  fc.integer({ min: 1, max: 19 }) // previous: at most 19 so current can be more
).filter(([, date1, date2]) => date1 !== date2)
  .chain(([driverNumber, date1, date2, previousPos]) => {
    const [earlier, later] = date1 < date2 ? [date1, date2] : [date2, date1];
    return fc.integer({ min: previousPos + 1, max: 20 }).map((currentPos) => ({
      driverNumber,
      positions: [
        { driver_number: driverNumber, date: earlier, position: previousPos },
        { driver_number: driverNumber, date: later, position: currentPos },
      ] as PositionData[],
    }));
  });

// Generate position entries where currentPosition === previousPosition (unchanged)
const unchangedPositionsArb = fc.tuple(
  driverNumberArb,
  dateArb,
  dateArb,
  positionArb
).filter(([, date1, date2]) => date1 !== date2)
  .map(([driverNumber, date1, date2, position]) => {
    const [earlier, later] = date1 < date2 ? [date1, date2] : [date2, date1];
    return {
      driverNumber,
      positions: [
        { driver_number: driverNumber, date: earlier, position },
        { driver_number: driverNumber, date: later, position },
      ] as PositionData[],
    };
  });

describe('Property 12: Position Change Direction Detection', () => {
  it('returns "gained" when currentPosition < previousPosition (moved up)', () => {
    fc.assert(
      fc.property(gainedPositionsArb, ({ driverNumber, positions }) => {
        const result = getPositionChange(positions, driverNumber);
        expect(result).toBe('gained');
      }),
      { numRuns: 200 }
    );
  });

  it('returns "lost" when currentPosition > previousPosition (moved down)', () => {
    fc.assert(
      fc.property(lostPositionsArb, ({ driverNumber, positions }) => {
        const result = getPositionChange(positions, driverNumber);
        expect(result).toBe('lost');
      }),
      { numRuns: 200 }
    );
  });

  it('returns "unchanged" when currentPosition === previousPosition', () => {
    fc.assert(
      fc.property(unchangedPositionsArb, ({ driverNumber, positions }) => {
        const result = getPositionChange(positions, driverNumber);
        expect(result).toBe('unchanged');
      }),
      { numRuns: 200 }
    );
  });

  it('returns "unchanged" for a single position entry (no previous to compare)', () => {
    fc.assert(
      fc.property(singlePositionArb, ({ driverNumber, positions }) => {
        const result = getPositionChange(positions, driverNumber);
        expect(result).toBe('unchanged');
      }),
      { numRuns: 200 }
    );
  });

  it('correctly classifies any two consecutive positions based on numeric comparison', () => {
    fc.assert(
      fc.property(consecutivePositionsArb, ({ driverNumber, positions, previousPosition, currentPosition }) => {
        const result = getPositionChange(positions, driverNumber);

        if (currentPosition < previousPosition) {
          expect(result).toBe('gained');
        } else if (currentPosition > previousPosition) {
          expect(result).toBe('lost');
        } else {
          expect(result).toBe('unchanged');
        }
      }),
      { numRuns: 500 }
    );
  });

  it('ignores position entries from other drivers', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          driverNumberArb,
          // Ensure different driver number
          driverNumberArb.filter((n) => n > 1).map((n) => n - 1),
          dateArb,
          dateArb,
          positionArb,
          positionArb,
          positionArb
        ).filter(([d1, d2, date1, date2]) => d1 !== d2 && date1 !== date2),
        ([targetDriver, otherDriver, date1, date2, targetPos, otherPos1, otherPos2]) => {
          const [earlier, later] = date1 < date2 ? [date1, date2] : [date2, date1];
          // Target driver has only one entry, other driver has two
          const positions: PositionData[] = [
            { driver_number: targetDriver, date: earlier, position: targetPos },
            { driver_number: otherDriver, date: earlier, position: otherPos1 },
            { driver_number: otherDriver, date: later, position: otherPos2 },
          ];
          // Target driver has only one entry → unchanged
          const result = getPositionChange(positions, targetDriver);
          expect(result).toBe('unchanged');
        }
      ),
      { numRuns: 200 }
    );
  });
});
