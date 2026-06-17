import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { StintData } from '../types';

export interface UseStintsParams {
  session_key: number;
  driver_number?: number;
}

export function useStints(params: UseStintsParams): UseApiQueryResult<StintData> {
  return useApiQuery<StintData, UseStintsParams>('/api/stints', params, {
    enabled: params.session_key > 0,
  });
}
