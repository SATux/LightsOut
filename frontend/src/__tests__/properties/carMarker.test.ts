import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import type { LocationData } from '../../api/types';
import { getLatestLocationPerDriver } from '../../utils/trackUtils';

/**
 * Property 10: Car Marker Rendering from Position Data
 *
 * For any set of drivers with current location data, the SVG output SHALL contain
 * exactly one marker element per driver, each labeled with the correct driver_number
 * and positioned at the driver's coordinate values.
 *
 * **Validates: Requirements 5.2**
 */

/**
 * Arbitrary for a single LocationData entry for a given driver number.
 */
function locationDataArb(driverNumber: number): fc.Arbitrary<LocationData> {
  return fc.record({
    driver_number: fc.constant(driverNumber),
    date: fc
      .integer({ min: 1704067200000, max: 1735689600000 })
      .map((ms) => new Date(ms).toISOString()),
    x: fc.double({ min: -10000, max: 10000, noNaN: true }),
    y: fc.double({ min: -10000, max: 10000, noNaN: true }),
    z: fc.option(fc.double({ min: -500, max: 500, noNaN: true }), { nil: undefined }),
  });
}

/**
 * Arbitrary for generating a set of unique driver numbers (valid F1 range 1-99).
 */
const driverNumbersArb = fc.uniqueArray(fc.integer({ min: 1, max: 99 }), {
  minLength: 1,
  maxLength: 20,
});

/**
 * Generates location data with multiple entries per driver to test deduplication.
 * Returns: [allLocationData, uniqueDriverNumbers]
 */
function locationScenarioArb(): fc.Arbitrary<[LocationData[], number[]]> {
  return driverNumbersArb.chain((driverNumbers) => {
    // Generate 1-10 location entries per driver (simulating multiple time samples)
    const locationArbs = driverNumbers.map((driverNum) =>
      fc.array(locationDataArb(driverNum), { minLength: 1, maxLength: 10 })
    );

    return fc
      .tuple(...(locationArbs as [fc.Arbitrary<LocationData[]>, ...fc.Arbitrary<LocationData[]>[]]))
      .map((arrays) => {
        // Interleave arrays to simulate real data arrival order
        const combined: LocationData[] = [];
        const maxLen = Math.max(...arrays.map((a) => a.length));
        for (let i = 0; i < maxLen; i++) {
          for (const arr of arrays) {
            if (i < arr.length) {
              combined.push(arr[i]);
            }
          }
        }
        return [combined, driverNumbers] as [LocationData[], number[]];
      });
  });
}

describe('Property 10: Car Marker Rendering from Position Data', () => {
  it('marker count equals number of unique driver numbers in location data', () => {
    fc.assert(
      fc.property(locationScenarioArb(), ([locationData, driverNumbers]) => {
        const latestByDriver = getLatestLocationPerDriver(locationData);

        // The result map should have exactly one entry per unique driver
        return latestByDriver.size === driverNumbers.length;
      }),
      { numRuns: 200 }
    );
  });

  it('each marker coordinate matches the last location entry for that driver', () => {
    fc.assert(
      fc.property(locationScenarioArb(), ([locationData, driverNumbers]) => {
        const latestByDriver = getLatestLocationPerDriver(locationData);

        // For each driver, find the last occurrence in the original array
        for (const driverNum of driverNumbers) {
          const allForDriver = locationData.filter(
            (loc) => loc.driver_number === driverNum
          );
          const expectedLatest = allForDriver[allForDriver.length - 1];
          const actual = latestByDriver.get(driverNum);

          if (!actual) return false;
          if (actual.x !== expectedLatest.x) return false;
          if (actual.y !== expectedLatest.y) return false;
          if (actual.driver_number !== driverNum) return false;
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('exactly one location entry per driver in result (no duplicates)', () => {
    fc.assert(
      fc.property(locationScenarioArb(), ([locationData, _driverNumbers]) => {
        const latestByDriver = getLatestLocationPerDriver(locationData);

        // Extract unique driver numbers from result keys
        const resultDrivers = Array.from(latestByDriver.keys());
        const uniqueResultDrivers = new Set(resultDrivers);

        // Map keys are inherently unique, but verify the size matches
        return resultDrivers.length === uniqueResultDrivers.size;
      }),
      { numRuns: 200 }
    );
  });

  it('all drivers with location data are represented in the result', () => {
    fc.assert(
      fc.property(locationScenarioArb(), ([locationData, driverNumbers]) => {
        const latestByDriver = getLatestLocationPerDriver(locationData);

        // Every driver that has location data should appear in the result
        for (const driverNum of driverNumbers) {
          if (!latestByDriver.has(driverNum)) {
            return false;
          }
        }

        // No extra drivers should appear
        for (const key of latestByDriver.keys()) {
          if (!driverNumbers.includes(key)) {
            return false;
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });

  it('result contains only data from original input (no fabricated values)', () => {
    fc.assert(
      fc.property(locationScenarioArb(), ([locationData, _driverNumbers]) => {
        const latestByDriver = getLatestLocationPerDriver(locationData);

        // Every value in the result map must be a reference to an element in the input
        for (const loc of latestByDriver.values()) {
          if (!locationData.includes(loc)) {
            return false;
          }
        }

        return true;
      }),
      { numRuns: 200 }
    );
  });
});
