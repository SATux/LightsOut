import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { PitStopData } from '../types';

export interface UsePitStopsParams {
  session_key: number;
  driver_number?: number;
}

export function usePitStops(params: UsePitStopsParams): UseApiQueryResult<PitStopData> {
  return useApiQuery<PitStopData, UsePitStopsParams>('/api/pit', params, {
    enabled: params.session_key > 0,
  });
}
