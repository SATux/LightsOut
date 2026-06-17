import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { SessionInfo } from '../types';

export interface UseSessionsParams {
  year?: number;
  meeting_key?: number;
  session_type?: string;
}

export function useSessions(params?: UseSessionsParams): UseApiQueryResult<SessionInfo> {
  return useApiQuery<SessionInfo, UseSessionsParams>('/api/sessions', params);
}
