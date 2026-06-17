import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { RaceControlMessage } from '../types';

export interface UseRaceControlParams {
  session_key: number;
  category?: string;
  driver_number?: number;
}

export function useRaceControl(params: UseRaceControlParams): UseApiQueryResult<RaceControlMessage> {
  return useApiQuery<RaceControlMessage, UseRaceControlParams>('/api/race_control', params, {
    enabled: params.session_key > 0,
  });
}
