import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import {
  downsamplePreservingPeaks,
  findLocalPeaks,
} from '../../utils/downsample';
import type { DataPoint } from '../../utils/downsample';

/**
 * Property 23: Downsampling Preserves Peaks
 *
 * For any telemetry dataset exceeding a threshold number of points, the downsampled
 * output SHALL preserve all local minimum and maximum values from the original dataset,
 * and the output size SHALL be less than or equal to the target display resolution.
 * No peak value present in the original SHALL be absent from the downsampled result.
 *
 * **Validates: Requirements 22.2**
 */
describe('Property 23: Downsampling Preserves Peaks', () => {
  // Generator for a DataPoint with sequential dates
  const dataPointArb = (index: number): fc.Arbitrary<DataPoint> =>
    fc.integer({ min: -10000, max: 10000 }).map((value) => ({
      date: new Date(1700000000000 + index * 1000).toISOString(),
      value,
    }));

  // Generator for a dataset of DataPoints with sequential timestamps
  const datasetArb = (minSize: number, maxSize: number): fc.Arbitrary<DataPoint[]> =>
    fc.integer({ min: minSize, max: maxSize }).chain((size) =>
      fc.tuple(...Array.from({ length: size }, (_, i) => dataPointArb(i))).map(
        (points) => points
      )
    );

  it('preserves all local min/max values from the original in the downsampled output', () => {
    fc.assert(
      fc.property(
        datasetArb(5, 100),
        fc.integer({ min: 3, max: 50 }),
        (data, targetSize) => {
          // Find peaks in original data
          const peakIndices = findLocalPeaks(data);
          const peakValues = peakIndices.map((i) => data[i]);

          // Downsample
          const result = downsamplePreservingPeaks(data, targetSize);

          // Every peak from the original must be present in the result
          for (const peak of peakValues) {
            const found = result.some(
              (r) => r.date === peak.date && r.value === peak.value
            );
            if (!found) return false;
          }
          return true;
        }
      ),
      { numRuns: 200 }
    );
  });

  it('output size is less than or equal to target size when target < input size', () => {
    fc.assert(
      fc.property(
        datasetArb(10, 100),
        (data) => {
          // Use a target that's smaller than the data but large enough to fit peaks
          const peakCount = findLocalPeaks(data).length;
          // Target must be at least peakCount + 2 (endpoints) for the size constraint to apply
          const minTarget = peakCount + 2;
          const targetSize = Math.max(minTarget, Math.floor(data.length / 2));

          const result = downsamplePreservingPeaks(data, targetSize);

          // Output size should not exceed targetSize when all peaks fit within budget
          return result.length <= Math.max(targetSize, minTarget);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('returns input unchanged when input size <= target size', () => {
    fc.assert(
      fc.property(
        datasetArb(2, 50),
        (data) => {
          // Target is >= data length, so output should be identical to input
          const targetSize = data.length + 10;
          const result = downsamplePreservingPeaks(data, targetSize);

          if (result.length !== data.length) return false;

          for (let i = 0; i < data.length; i++) {
            if (result[i].date !== data[i].date || result[i].value !== data[i].value) {
              return false;
            }
          }
          return true;
        }
      ),
      { numRuns: 200 }
    );
  });

  it('always preserves first and last points when downsampling occurs', () => {
    fc.assert(
      fc.property(
        datasetArb(5, 100),
        fc.integer({ min: 2, max: 50 }),
        (data, targetSize) => {
          // Only test when downsampling actually occurs
          if (data.length <= targetSize) return true;

          const result = downsamplePreservingPeaks(data, targetSize);

          const first = data[0];
          const last = data[data.length - 1];

          const hasFirst =
            result[0].date === first.date && result[0].value === first.value;
          const hasLast =
            result[result.length - 1].date === last.date &&
            result[result.length - 1].value === last.value;

          return hasFirst && hasLast;
        }
      ),
      { numRuns: 200 }
    );
  });

  it('output maintains chronological order of the original dataset', () => {
    fc.assert(
      fc.property(
        datasetArb(5, 100),
        fc.integer({ min: 2, max: 50 }),
        (data, targetSize) => {
          const result = downsamplePreservingPeaks(data, targetSize);

          // Check that dates are in non-decreasing order
          for (let i = 1; i < result.length; i++) {
            if (result[i].date < result[i - 1].date) return false;
          }
          return true;
        }
      ),
      { numRuns: 200 }
    );
  });
});
