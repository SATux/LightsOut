import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { IntervalData } from '../types';

export interface UseIntervalsParams {
  session_key: number;
  driver_number?: number;
}

export function useIntervals(params: UseIntervalsParams): UseApiQueryResult<IntervalData> {
  return useApiQuery<IntervalData, UseIntervalsParams>('/api/intervals', params, {
    enabled: params.session_key > 0,
  });
}
