import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { TeamRadioData } from '../types';

export interface UseTeamRadioParams {
  session_key: number;
  driver_number?: number;
}

export function useTeamRadio(params: UseTeamRadioParams): UseApiQueryResult<TeamRadioData> {
  return useApiQuery<TeamRadioData, UseTeamRadioParams>('/api/team_radio', params, {
    enabled: params.session_key > 0,
  });
}
