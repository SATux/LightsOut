/**
 * Telemetry data filtering utilities.
 *
 * Pure functions for filtering telemetry data points by time boundaries.
 */

export interface TelemetryDataPoint {
  date: string; // ISO timestamp
  driver_number: number;
  speed?: number;
  rpm?: number;
  throttle?: number;
  brake?: number;
  drs?: number;
  n_gear?: number;
}

/**
 * Filters telemetry data points to only those whose timestamps fall
 * within the specified lap boundaries (exclusive of boundaries themselves).
 *
 * A data point is included if: lapStart < point.date < lapEnd
 *
 * @param data - Array of telemetry data points with ISO date strings
 * @param lapStart - ISO timestamp representing the start of the lap (exclusive)
 * @param lapEnd - ISO timestamp representing the end of the lap (exclusive)
 * @returns Filtered array containing only data points within the lap boundaries
 */
export function filterByLapBoundaries(
  data: TelemetryDataPoint[],
  lapStart: string,
  lapEnd: string
): TelemetryDataPoint[] {
  const startTime = new Date(lapStart).getTime();
  const endTime = new Date(lapEnd).getTime();

  return data.filter((point) => {
    const pointTime = new Date(point.date).getTime();
    return pointTime > startTime && pointTime < endTime;
  });
}
