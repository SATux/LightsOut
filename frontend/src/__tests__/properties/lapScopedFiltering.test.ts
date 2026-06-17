import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { filterByLapBoundaries } from '../../utils/telemetryFilters';
import type { TelemetryDataPoint } from '../../utils/telemetryFilters';

/**
 * Property 4: Lap-Scoped Data Filtering
 *
 * For any telemetry dataset and selected lap number, filtering by lap returns
 * only data points whose timestamps fall within that lap's start and end time
 * boundaries, with no points from other laps included.
 *
 * **Validates: Requirements 2.8**
 */
describe('Property 4: Lap-Scoped Data Filtering', () => {
  // Arbitrary for generating a telemetry data point with a specific date
  const dataPointWithDate = (dateStr: string): TelemetryDataPoint => ({
    date: dateStr,
    driver_number: 1,
    speed: 300,
    rpm: 12000,
    throttle: 100,
    brake: 0,
    drs: 0,
    n_gear: 8,
  });

  // Base epoch range: year 2023 to 2025 for realistic F1 timestamps
  const BASE_MIN = new Date('2023-01-01T00:00:00Z').getTime();
  const BASE_MAX = new Date('2025-12-31T23:59:59Z').getTime();

  // Generate lap boundaries as two ordered timestamps
  const lapBoundariesArb = fc
    .tuple(
      fc.integer({ min: BASE_MIN, max: BASE_MAX - 200000 }), // ensure room for end
      fc.integer({ min: 1000, max: 200000 }) // lap duration in ms (1s to 200s)
    )
    .map(([start, duration]) => ({
      lapStart: new Date(start).toISOString(),
      lapEnd: new Date(start + duration).toISOString(),
      startMs: start,
      endMs: start + duration,
    }));

  it('all returned records have timestamps strictly within lap boundaries', () => {
    fc.assert(
      fc.property(
        lapBoundariesArb,
        fc.array(fc.integer({ min: BASE_MIN, max: BASE_MAX }), {
          minLength: 0,
          maxLength: 50,
        }),
        ({ lapStart, lapEnd, startMs, endMs }, timestamps) => {
          const data = timestamps.map((ts) =>
            dataPointWithDate(new Date(ts).toISOString())
          );

          const result = filterByLapBoundaries(data, lapStart, lapEnd);

          // Every returned point must have timestamp > lapStart and < lapEnd
          for (const point of result) {
            const pointMs = new Date(point.date).getTime();
            expect(pointMs).toBeGreaterThan(startMs);
            expect(pointMs).toBeLessThan(endMs);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('no records within the boundaries are excluded', () => {
    fc.assert(
      fc.property(
        lapBoundariesArb,
        fc.array(fc.integer({ min: BASE_MIN, max: BASE_MAX }), {
          minLength: 0,
          maxLength: 50,
        }),
        ({ lapStart, lapEnd, startMs, endMs }, timestamps) => {
          const data = timestamps.map((ts) =>
            dataPointWithDate(new Date(ts).toISOString())
          );

          const result = filterByLapBoundaries(data, lapStart, lapEnd);

          // Count how many input points are actually within boundaries
          const expectedCount = timestamps.filter(
            (ts) => ts > startMs && ts < endMs
          ).length;

          // The result should contain exactly that many points
          expect(result.length).toBe(expectedCount);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('points exactly at lap boundaries are excluded', () => {
    fc.assert(
      fc.property(
        lapBoundariesArb,
        fc.array(fc.integer({ min: BASE_MIN, max: BASE_MAX }), {
          minLength: 1,
          maxLength: 20,
        }),
        ({ lapStart, lapEnd, startMs, endMs }, extraTimestamps) => {
          // Include points exactly at boundaries plus some random points
          const boundaryPoints = [
            dataPointWithDate(new Date(startMs).toISOString()),
            dataPointWithDate(new Date(endMs).toISOString()),
          ];
          const randomPoints = extraTimestamps.map((ts) =>
            dataPointWithDate(new Date(ts).toISOString())
          );
          const data = [...boundaryPoints, ...randomPoints];

          const result = filterByLapBoundaries(data, lapStart, lapEnd);

          // Boundary points should never be in the result
          for (const point of result) {
            const pointMs = new Date(point.date).getTime();
            expect(pointMs).not.toBe(startMs);
            expect(pointMs).not.toBe(endMs);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it('empty dataset returns empty result regardless of boundaries', () => {
    fc.assert(
      fc.property(lapBoundariesArb, ({ lapStart, lapEnd }) => {
        const result = filterByLapBoundaries([], lapStart, lapEnd);
        expect(result.length).toBe(0);
      }),
      { numRuns: 100 }
    );
  });

  it('result is a subset of the original data (no fabricated points)', () => {
    fc.assert(
      fc.property(
        lapBoundariesArb,
        fc.array(fc.integer({ min: BASE_MIN, max: BASE_MAX }), {
          minLength: 0,
          maxLength: 50,
        }),
        ({ lapStart, lapEnd }, timestamps) => {
          const data = timestamps.map((ts) =>
            dataPointWithDate(new Date(ts).toISOString())
          );

          const result = filterByLapBoundaries(data, lapStart, lapEnd);

          // Every result point must exist in the original data
          for (const point of result) {
            expect(data).toContain(point);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
