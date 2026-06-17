/**
 * Downsample a dataset preserving local peaks (LTTB-inspired algorithm).
 * Preserves first point, last point, and all local min/max values.
 *
 * For telemetry data that exceeds a target display resolution,
 * this ensures no visual peaks are lost in the downsampled output.
 */

export interface DataPoint {
  date: string;
  value: number;
}

/**
 * Find indices of local minima and maxima in the data.
 * A point is a local min/max if its value is strictly less than or greater than
 * both its immediate neighbors.
 */
export function findLocalPeaks(data: DataPoint[]): number[] {
  if (data.length <= 2) return [];

  const peaks: number[] = [];

  for (let i = 1; i < data.length - 1; i++) {
    const prev = data[i - 1].value;
    const curr = data[i].value;
    const next = data[i + 1].value;

    // Local maximum
    if (curr > prev && curr > next) {
      peaks.push(i);
    }
    // Local minimum
    else if (curr < prev && curr < next) {
      peaks.push(i);
    }
  }

  return peaks;
}

/**
 * Downsample a dataset preserving local peaks.
 *
 * Algorithm:
 * 1. If data fits within target, return as-is
 * 2. Find all local min/max peaks
 * 3. Always include first and last point
 * 4. Include all peaks
 * 5. If peaks + endpoints fit within target, fill remaining budget with evenly sampled points
 * 6. If peaks + endpoints exceed target, return peaks + endpoints (peaks are always preserved)
 *
 * The output size is <= targetSize when possible, but peaks are ALWAYS preserved
 * (if peaks alone exceed targetSize, all peaks are still included).
 */
export function downsamplePreservingPeaks(
  data: DataPoint[],
  targetSize: number
): DataPoint[] {
  // If data fits within target, return as-is
  if (data.length <= targetSize) return data;

  // Ensure targetSize is at least 2 (first + last)
  const effectiveTarget = Math.max(targetSize, 2);

  // Find all local min/max peaks
  const peakIndices = findLocalPeaks(data);

  // Build set of indices that must be included: first, last, and all peaks
  const mustInclude = new Set<number>();
  mustInclude.add(0); // first point
  mustInclude.add(data.length - 1); // last point
  for (const idx of peakIndices) {
    mustInclude.add(idx);
  }

  // If required points already fit within budget, fill remaining slots with evenly spaced points
  if (mustInclude.size <= effectiveTarget) {
    const remaining = effectiveTarget - mustInclude.size;

    if (remaining > 0) {
      // Add evenly spaced points from the data that aren't already included
      const step = data.length / (remaining + 1);
      for (let i = 1; i <= remaining; i++) {
        const idx = Math.round(step * i);
        if (idx >= 0 && idx < data.length) {
          mustInclude.add(idx);
        }
      }
    }
  }

  // Sort indices and build output
  const sortedIndices = Array.from(mustInclude).sort((a, b) => a - b);
  return sortedIndices.map((idx) => data[idx]);
}
