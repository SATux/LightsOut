import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { PositionData } from '../types';

export interface UsePositionsParams {
  session_key: number;
  driver_number?: number;
}

export function usePositions(params: UsePositionsParams): UseApiQueryResult<PositionData> {
  return useApiQuery<PositionData, UsePositionsParams>('/api/position', params, {
    enabled: params.session_key > 0,
  });
}
