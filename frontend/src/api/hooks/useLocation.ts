import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { LocationData } from '../types';

export interface UseLocationParams {
  session_key: number;
  driver_number?: number;
  date_gt?: string;
  date_lt?: string;
}

export function useLocation(params: UseLocationParams): UseApiQueryResult<LocationData> {
  return useApiQuery<LocationData, UseLocationParams>('/api/location', params, {
    enabled: params.session_key > 0,
  });
}
