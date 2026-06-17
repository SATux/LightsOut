import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { DriverInfo } from '../types';

export interface UseDriversParams {
  session_key: number;
}

export function useDrivers(params: UseDriversParams): UseApiQueryResult<DriverInfo> {
  return useApiQuery<DriverInfo, UseDriversParams>('/api/drivers', params, {
    enabled: params.session_key > 0,
  });
}
