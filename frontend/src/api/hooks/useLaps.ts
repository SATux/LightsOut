import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { LapData } from '../types';

export interface UseLapsParams {
  session_key: number;
  driver_number?: number;
  lap_number?: number;
}

export function useLaps(params: UseLapsParams): UseApiQueryResult<LapData> {
  return useApiQuery<LapData, UseLapsParams>('/api/laps', params, {
    enabled: params.session_key > 0,
  });
}
