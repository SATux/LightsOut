import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { CarDataPoint } from '../types';

export interface UseTelemetryParams {
  session_key: number;
  driver_number?: number;
  lap_number?: number;
  date_gt?: string;
  date_lt?: string;
}

export function useTelemetry(params: UseTelemetryParams): UseApiQueryResult<CarDataPoint> {
  return useApiQuery<CarDataPoint, UseTelemetryParams>('/api/car_data', params, {
    enabled: params.session_key > 0,
  });
}
