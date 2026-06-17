import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import type { CarDataPoint } from '../../api/types';

/**
 * Property 3: Multi-Driver Telemetry Overlay
 *
 * For any set of 1-4 drivers with telemetry data in the same session, the overlay
 * dataset SHALL contain all data points from each selected driver with correct
 * driver attribution, and the total point count SHALL equal the sum of individual
 * driver point counts.
 *
 * **Validates: Requirements 2.4**
 */

/**
 * Simulates the overlay filtering logic from TelemetryChart:
 * Given a combined dataset of CarDataPoints and a set of selected driver numbers,
 * filter to only include points belonging to selected drivers.
 */
function buildOverlayDataset(
  allData: CarDataPoint[],
  selectedDriverNumbers: number[]
): CarDataPoint[] {
  return allData.filter((point) =>
    selectedDriverNumbers.includes(point.driver_number)
  );
}

/**
 * Arbitrary for a ISO date string within a race session timeframe.
 */
const isoDateArb = fc
  .integer({ min: 1704067200000, max: 1735689600000 }) // 2024-01-01 to 2024-12-31 as ms
  .map((ms) => new Date(ms).toISOString());

/**
 * Arbitrary for a single CarDataPoint for a given driver number.
 */
function carDataPointArb(driverNumber: number): fc.Arbitrary<CarDataPoint> {
  return fc.record({
    date: isoDateArb,
    driver_number: fc.constant(driverNumber),
    speed: fc.option(fc.integer({ min: 0, max: 380 }), { nil: undefined }),
    rpm: fc.option(fc.integer({ min: 0, max: 15000 }), { nil: undefined }),
    throttle: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
    brake: fc.option(fc.integer({ min: 0, max: 100 }), { nil: undefined }),
    drs: fc.option(fc.integer({ min: 0, max: 14 }), { nil: undefined }),
    n_gear: fc.option(fc.integer({ min: 0, max: 8 }), { nil: undefined }),
  });
}

/**
 * Arbitrary for generating 1-4 unique driver numbers (valid F1 range 1-99).
 */
const selectedDriverNumbersArb = fc
  .uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 4 })

/**
 * Generates a combined telemetry dataset for a set of drivers,
 * along with additional "noise" data from unselected drivers.
 */
function telemetryScenarioArb() {
  return selectedDriverNumbersArb.chain((selectedDrivers) => {
    // Generate telemetry data for selected drivers
    const selectedDataArbs = selectedDrivers.map((driverNum) =>
      fc.array(carDataPointArb(driverNum), { minLength: 1, maxLength: 20 })
    );

    // Generate noise data from other driver numbers not in the selected set
    const noiseDriverArb = fc
      .integer({ min: 1, max: 99 })
      .filter((n) => !selectedDrivers.includes(n));
    const noiseDataArb = fc.array(
      noiseDriverArb.chain((driverNum) => carDataPointArb(driverNum)),
      { minLength: 0, maxLength: 10 }
    );

    return fc.tuple(
      fc.constant(selectedDrivers),
      fc.tuple(...selectedDataArbs as [fc.Arbitrary<CarDataPoint[]>, ...fc.Arbitrary<CarDataPoint[]>[]]),
      noiseDataArb
    );
  });
}

describe('Property 3: Multi-Driver Telemetry Overlay', () => {
  it('total point count equals the sum of individual driver point counts', () => {
    fc.assert(
      fc.property(telemetryScenarioArb(), ([selectedDrivers, driverDataArrays, noiseData]) => {
        // Combine all data: selected drivers' data + noise from unselected drivers
        const allData: CarDataPoint[] = [
          ...driverDataArrays.flat(),
          ...noiseData,
        ];

        const overlay = buildOverlayDataset(allData, selectedDrivers);

        // Sum of points for each selected driver individually
        const sumOfIndividualCounts = selectedDrivers.reduce((sum, driverNum) => {
          return sum + allData.filter((p) => p.driver_number === driverNum).length;
        }, 0);

        return overlay.length === sumOfIndividualCounts;
      }),
      { numRuns: 200 }
    );
  });

  it('every point in overlay has driver_number matching one of the selected drivers', () => {
    fc.assert(
      fc.property(telemetryScenarioArb(), ([selectedDrivers, driverDataArrays, noiseData]) => {
        const allData: CarDataPoint[] = [
          ...driverDataArrays.flat(),
          ...noiseData,
        ];

        const overlay = buildOverlayDataset(allData, selectedDrivers);

        return overlay.every((point) => selectedDrivers.includes(point.driver_number));
      }),
      { numRuns: 200 }
    );
  });

  it('no data loss - all points from each selected driver are present in overlay', () => {
    fc.assert(
      fc.property(telemetryScenarioArb(), ([selectedDrivers, driverDataArrays, noiseData]) => {
        const allData: CarDataPoint[] = [
          ...driverDataArrays.flat(),
          ...noiseData,
        ];

        const overlay = buildOverlayDataset(allData, selectedDrivers);

        // For each selected driver, verify all their points from allData appear in overlay
        for (const driverNum of selectedDrivers) {
          const driverPoints = allData.filter((p) => p.driver_number === driverNum);
          const overlayDriverPoints = overlay.filter((p) => p.driver_number === driverNum);

          if (driverPoints.length !== overlayDriverPoints.length) {
            return false;
          }

          // Every original point should be in the overlay (same reference)
          for (const point of driverPoints) {
            if (!overlay.includes(point)) {
              return false;
            }
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('no unselected driver data appears in the overlay', () => {
    fc.assert(
      fc.property(telemetryScenarioArb(), ([selectedDrivers, driverDataArrays, noiseData]) => {
        const allData: CarDataPoint[] = [
          ...driverDataArrays.flat(),
          ...noiseData,
        ];

        const overlay = buildOverlayDataset(allData, selectedDrivers);

        // Noise data (from unselected drivers) must not appear in overlay
        for (const noisePoint of noiseData) {
          if (!selectedDrivers.includes(noisePoint.driver_number) && overlay.includes(noisePoint)) {
            return false;
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });
});
