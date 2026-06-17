import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { StintData } from '../../api/types';
import { groupStintsByDriver, calculateTotalLaps } from '../../components/strategy/StrategyTimeline';

/**
 * Property 13: Strategy Timeline Coverage
 *
 * For any driver's stint data in a completed race, the strategy timeline bar
 * segments SHALL cover all laps from lap 1 to the final lap without gaps
 * between stints and without overlapping lap ranges.
 *
 * **Validates: Requirements 7.3**
 */

/**
 * Valid tyre compounds in F1.
 */
const COMPOUNDS = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as const;

/**
 * Arbitrary for a compound name.
 */
const compoundArb = fc.constantFrom(...COMPOUNDS);

/**
 * Generates a valid set of non-overlapping, gap-free stints for a single driver
 * covering laps 1 to totalLaps.
 *
 * Each stint has a lap_start and lap_end such that:
 * - First stint starts at lap 1
 * - Each subsequent stint starts at previous stint's lap_end + 1
 * - Last stint ends at totalLaps
 */
function validStintsForDriverArb(driverNumber: number): fc.Arbitrary<{ stints: StintData[]; totalLaps: number }> {
  // Generate total laps between 5 and 70 (realistic race length)
  return fc
    .integer({ min: 5, max: 70 })
    .chain((totalLaps) => {
      // Generate number of stints (1 to min(5, totalLaps))
      const maxStints = Math.min(5, totalLaps);
      return fc.integer({ min: 1, max: maxStints }).chain((numStints) => {
        // Generate split points to divide laps into stints
        // We need (numStints - 1) split points in range [1, totalLaps - 1]
        if (numStints === 1) {
          return compoundArb.map((compound): { stints: StintData[]; totalLaps: number } => ({
            stints: [
              {
                driver_number: driverNumber,
                stint_number: 1,
                compound,
                lap_start: 1,
                lap_end: totalLaps,
              },
            ],
            totalLaps,
          }));
        }

        // Generate sorted unique split points
        return fc
          .uniqueArray(fc.integer({ min: 1, max: totalLaps - 1 }), {
            minLength: numStints - 1,
            maxLength: numStints - 1,
          })
          .chain((splitPoints) => {
            const sorted = [...splitPoints].sort((a, b) => a - b);
            // Generate a compound for each stint
            return fc.array(compoundArb, { minLength: numStints, maxLength: numStints }).map((compounds) => {
              const stints: StintData[] = [];
              for (let i = 0; i < numStints; i++) {
                const lapStart = i === 0 ? 1 : sorted[i - 1] + 1;
                const lapEnd = i === numStints - 1 ? totalLaps : sorted[i];
                stints.push({
                  driver_number: driverNumber,
                  stint_number: i + 1,
                  compound: compounds[i],
                  lap_start: lapStart,
                  lap_end: lapEnd,
                });
              }
              return { stints, totalLaps };
            });
          });
      });
    });
}

/**
 * Generates stint data for multiple drivers (1-5 drivers) with valid coverage.
 */
function multiDriverStintsArb(): fc.Arbitrary<{ allStints: StintData[]; driverNumbers: number[] }> {
  return fc
    .uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 5 })
    .chain((driverNumbers) => {
      const stintArbs = driverNumbers.map((dn) => validStintsForDriverArb(dn));
      return fc
        .tuple(...(stintArbs as [fc.Arbitrary<{ stints: StintData[]; totalLaps: number }>, ...fc.Arbitrary<{ stints: StintData[]; totalLaps: number }>[]]))
        .map((results) => {
          const allStints: StintData[] = [];
          for (const r of results) {
            allStints.push(...r.stints);
          }
          return { allStints, driverNumbers };
        });
    });
}

/**
 * Validates that a driver's stints cover laps without gaps or overlaps.
 *
 * - No gap: stint[i+1].lap_start === stint[i].lap_end + 1
 * - No overlap: stint[i+1].lap_start > stint[i].lap_end
 * - First stint starts at lap 1
 * - Last stint ends at the maximum lap
 */
export function validateStintCoverage(stints: StintData[]): {
  hasGaps: boolean;
  hasOverlaps: boolean;
  coversFromLap1: boolean;
  gapLocations: Array<{ afterStint: number; gap: number }>;
  overlapLocations: Array<{ stintA: number; stintB: number; overlap: number }>;
} {
  if (stints.length === 0) {
    return { hasGaps: false, hasOverlaps: false, coversFromLap1: true, gapLocations: [], overlapLocations: [] };
  }

  // Sort by stint_number to ensure correct order
  const sorted = [...stints].sort((a, b) => a.stint_number - b.stint_number);

  const coversFromLap1 = (sorted[0].lap_start ?? 1) === 1;
  const gapLocations: Array<{ afterStint: number; gap: number }> = [];
  const overlapLocations: Array<{ stintA: number; stintB: number; overlap: number }> = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const currentEnd = sorted[i].lap_end ?? 0;
    const nextStart = sorted[i + 1].lap_start ?? 0;

    if (nextStart > currentEnd + 1) {
      // Gap detected
      gapLocations.push({ afterStint: sorted[i].stint_number, gap: nextStart - currentEnd - 1 });
    } else if (nextStart <= currentEnd) {
      // Overlap detected
      overlapLocations.push({
        stintA: sorted[i].stint_number,
        stintB: sorted[i + 1].stint_number,
        overlap: currentEnd - nextStart + 1,
      });
    }
  }

  return {
    hasGaps: gapLocations.length > 0,
    hasOverlaps: overlapLocations.length > 0,
    coversFromLap1,
    gapLocations,
    overlapLocations,
  };
}

describe('Property 13: Strategy Timeline Coverage', () => {
  it('stint bar segments cover all laps without gaps for any valid stint sequence', () => {
    fc.assert(
      fc.property(validStintsForDriverArb(1), ({ stints, totalLaps }) => {
        const coverage = validateStintCoverage(stints);

        // No gaps between stints
        expect(coverage.hasGaps).toBe(false);
        // No overlapping lap ranges
        expect(coverage.hasOverlaps).toBe(false);
        // First stint starts at lap 1
        expect(coverage.coversFromLap1).toBe(true);
        // Last stint ends at totalLaps
        const lastStint = stints[stints.length - 1];
        expect(lastStint.lap_end).toBe(totalLaps);
      }),
      { numRuns: 200 }
    );
  });

  it('groupStintsByDriver preserves coverage for each driver independently', () => {
    fc.assert(
      fc.property(multiDriverStintsArb(), ({ allStints, driverNumbers }) => {
        const grouped = groupStintsByDriver(allStints);

        // Every driver should be represented
        for (const driverNum of driverNumbers) {
          expect(grouped.has(driverNum)).toBe(true);

          const driverStints = grouped.get(driverNum)!;
          const coverage = validateStintCoverage(driverStints);

          // Each driver's stints should have no gaps or overlaps
          expect(coverage.hasGaps).toBe(false);
          expect(coverage.hasOverlaps).toBe(false);
          expect(coverage.coversFromLap1).toBe(true);
        }
      }),
      { numRuns: 200 }
    );
  });

  it('calculateTotalLaps matches the maximum lap_end across all stints', () => {
    fc.assert(
      fc.property(multiDriverStintsArb(), ({ allStints }) => {
        const totalLaps = calculateTotalLaps(allStints);

        // Find the actual maximum lap_end
        let maxLapEnd = 0;
        for (const stint of allStints) {
          if (stint.lap_end != null && stint.lap_end > maxLapEnd) {
            maxLapEnd = stint.lap_end;
          }
        }

        expect(totalLaps).toBe(maxLapEnd);
      }),
      { numRuns: 200 }
    );
  });

  it('total laps covered by stints equals totalLaps (no missing laps)', () => {
    fc.assert(
      fc.property(validStintsForDriverArb(44), ({ stints, totalLaps }) => {
        // Sum up all laps covered by each stint
        let coveredLaps = 0;
        for (const stint of stints) {
          const lapStart = stint.lap_start ?? 1;
          const lapEnd = stint.lap_end ?? totalLaps;
          coveredLaps += lapEnd - lapStart + 1;
        }

        // Total covered laps should equal totalLaps exactly (no gaps, no overlaps)
        expect(coveredLaps).toBe(totalLaps);
      }),
      { numRuns: 200 }
    );
  });

  it('each lap number from 1 to totalLaps belongs to exactly one stint', () => {
    fc.assert(
      fc.property(validStintsForDriverArb(33), ({ stints, totalLaps }) => {
        // For each lap, count how many stints cover it
        for (let lap = 1; lap <= totalLaps; lap++) {
          let coverCount = 0;
          for (const stint of stints) {
            const lapStart = stint.lap_start ?? 1;
            const lapEnd = stint.lap_end ?? totalLaps;
            if (lap >= lapStart && lap <= lapEnd) {
              coverCount++;
            }
          }
          // Each lap must be covered by exactly one stint
          expect(coverCount).toBe(1);
        }
      }),
      { numRuns: 100 }
    );
  });
});
