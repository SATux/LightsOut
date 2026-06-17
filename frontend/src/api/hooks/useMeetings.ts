import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { MeetingInfo } from '../types';

export interface UseMeetingsParams {
  year?: number;
}

export function useMeetings(params?: UseMeetingsParams): UseApiQueryResult<MeetingInfo> {
  return useApiQuery<MeetingInfo, UseMeetingsParams>('/api/meetings', params);
}
