import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { LapData } from '../../api/types';

/**
 * Property 5: Sector Times Invariant
 *
 * For any lap with non-null sector durations (sector_1, sector_2, sector_3)
 * and a non-null total lap_duration, the sum of the three sector durations
 * equals the total lap duration within a tolerance of ±0.01 seconds.
 *
 * **Validates: Requirements 3.2**
 */

const TOLERANCE = 0.01;

/**
 * Checks whether the sector times invariant holds for a given lap.
 * Returns true if:
 * - Any sector or lap_duration is null/undefined (invariant is vacuously true), OR
 * - The sum of sector durations equals lap_duration within ±0.01s
 *
 * Returns false if all values are present but the sum deviates beyond tolerance.
 */
export function checkSectorTimesInvariant(lap: LapData): boolean {
  if (
    lap.lap_duration == null ||
    lap.duration_sector_1 == null ||
    lap.duration_sector_2 == null ||
    lap.duration_sector_3 == null
  ) {
    // Invariant is vacuously satisfied when any value is missing
    return true;
  }

  const sectorSum =
    lap.duration_sector_1 + lap.duration_sector_2 + lap.duration_sector_3;
  return Math.abs(sectorSum - lap.lap_duration) <= TOLERANCE;
}

// --- Arbitraries ---

// Generate a realistic sector duration (5s to 60s, with decimal precision)
const sectorDurationArb = fc.double({
  min: 5.0,
  max: 60.0,
  noNaN: true,
  noDefaultInfinity: true,
});

// Generate a LapData object where sectors sum exactly to lap_duration (consistent data)
const consistentLapArb = fc
  .tuple(
    fc.integer({ min: 1, max: 99 }), // driver_number
    fc.integer({ min: 1, max: 80 }), // lap_number
    sectorDurationArb, // sector 1
    sectorDurationArb, // sector 2
    sectorDurationArb // sector 3
  )
  .map(([driverNumber, lapNumber, s1, s2, s3]): LapData => {
    const lapDuration = s1 + s2 + s3;
    return {
      driver_number: driverNumber,
      lap_number: lapNumber,
      lap_duration: lapDuration,
      duration_sector_1: s1,
      duration_sector_2: s2,
      duration_sector_3: s3,
      is_pit_out_lap: false,
      is_personal_best: false,
      is_valid: true,
    };
  });

// Generate a LapData object where sectors are within tolerance of lap_duration
// Use a slightly tighter offset range to account for floating-point addition imprecision
const withinToleranceLapArb = fc
  .tuple(
    fc.integer({ min: 1, max: 99 }),
    fc.integer({ min: 1, max: 80 }),
    sectorDurationArb,
    sectorDurationArb,
    sectorDurationArb,
    fc.double({ min: -0.009, max: 0.009, noNaN: true, noDefaultInfinity: true })
  )
  .map(([driverNumber, lapNumber, s1, s2, s3, offset]): LapData => {
    // Compute sector sum explicitly and add offset to ensure invariant holds within tolerance
    const sectorSum = s1 + s2 + s3;
    const lapDuration = sectorSum + offset;
    return {
      driver_number: driverNumber,
      lap_number: lapNumber,
      lap_duration: lapDuration,
      duration_sector_1: s1,
      duration_sector_2: s2,
      duration_sector_3: s3,
      is_pit_out_lap: false,
      is_personal_best: false,
      is_valid: true,
    };
  });

// Generate a LapData object with a violation (sum deviates beyond tolerance)
const violatingLapArb = fc
  .tuple(
    fc.integer({ min: 1, max: 99 }),
    fc.integer({ min: 1, max: 80 }),
    sectorDurationArb,
    sectorDurationArb,
    sectorDurationArb,
    fc.oneof(
      fc.double({ min: 0.02, max: 5.0, noNaN: true, noDefaultInfinity: true }),
      fc.double({ min: -5.0, max: -0.02, noNaN: true, noDefaultInfinity: true })
    )
  )
  .map(([driverNumber, lapNumber, s1, s2, s3, offset]): LapData => {
    const lapDuration = s1 + s2 + s3 + offset;
    return {
      driver_number: driverNumber,
      lap_number: lapNumber,
      lap_duration: lapDuration,
      duration_sector_1: s1,
      duration_sector_2: s2,
      duration_sector_3: s3,
      is_pit_out_lap: false,
      is_personal_best: false,
      is_valid: true,
    };
  });

// Generate a LapData with at least one null sector/duration
const nullFieldLapArb = fc
  .tuple(
    fc.integer({ min: 1, max: 99 }),
    fc.integer({ min: 1, max: 80 }),
    fc.option(sectorDurationArb, { nil: undefined }),
    fc.option(sectorDurationArb, { nil: undefined }),
    fc.option(sectorDurationArb, { nil: undefined }),
    fc.option(sectorDurationArb, { nil: undefined })
  )
  .filter(([, , s1, s2, s3, dur]) => {
    // At least one must be undefined
    return s1 === undefined || s2 === undefined || s3 === undefined || dur === undefined;
  })
  .map(([driverNumber, lapNumber, s1, s2, s3, dur]): LapData => ({
    driver_number: driverNumber,
    lap_number: lapNumber,
    lap_duration: dur,
    duration_sector_1: s1,
    duration_sector_2: s2,
    duration_sector_3: s3,
    is_pit_out_lap: false,
    is_personal_best: false,
    is_valid: true,
  }));

describe('Property 5: Sector Times Invariant', () => {
  it('sectors that sum exactly to lap_duration satisfy the invariant', () => {
    fc.assert(
      fc.property(consistentLapArb, (lap) => {
        expect(checkSectorTimesInvariant(lap)).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it('sectors within ±0.01s tolerance of lap_duration satisfy the invariant', () => {
    fc.assert(
      fc.property(withinToleranceLapArb, (lap) => {
        expect(checkSectorTimesInvariant(lap)).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it('sectors deviating beyond ±0.01s from lap_duration violate the invariant', () => {
    fc.assert(
      fc.property(violatingLapArb, (lap) => {
        expect(checkSectorTimesInvariant(lap)).toBe(false);
      }),
      { numRuns: 200 }
    );
  });

  it('laps with any null sector/duration are vacuously valid', () => {
    fc.assert(
      fc.property(nullFieldLapArb, (lap) => {
        expect(checkSectorTimesInvariant(lap)).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it('the difference between sector sum and lap_duration is bounded by tolerance', () => {
    fc.assert(
      fc.property(
        fc
          .tuple(
            fc.integer({ min: 1, max: 99 }),
            fc.integer({ min: 1, max: 80 }),
            sectorDurationArb,
            sectorDurationArb,
            sectorDurationArb,
            sectorDurationArb
          )
          .map(([driverNumber, lapNumber, s1, s2, s3, dur]): LapData => ({
            driver_number: driverNumber,
            lap_number: lapNumber,
            lap_duration: dur,
            duration_sector_1: s1,
            duration_sector_2: s2,
            duration_sector_3: s3,
            is_pit_out_lap: false,
            is_personal_best: false,
            is_valid: true,
          })),
        (lap) => {
          const sectorSum =
            lap.duration_sector_1! + lap.duration_sector_2! + lap.duration_sector_3!;
          const diff = Math.abs(sectorSum - lap.lap_duration!);
          const result = checkSectorTimesInvariant(lap);

          if (diff <= TOLERANCE) {
            expect(result).toBe(true);
          } else {
            expect(result).toBe(false);
          }
        }
      ),
      { numRuns: 500 }
    );
  });
});
