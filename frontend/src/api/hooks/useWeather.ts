import { useApiQuery } from './useApiQuery';
import type { UseApiQueryResult } from './useApiQuery';
import type { WeatherData } from '../types';

export interface UseWeatherParams {
  session_key: number;
  date_gt?: string;
  date_lt?: string;
}

export function useWeather(params: UseWeatherParams): UseApiQueryResult<WeatherData> {
  return useApiQuery<WeatherData, UseWeatherParams>('/api/weather', params, {
    enabled: params.session_key > 0,
  });
}
