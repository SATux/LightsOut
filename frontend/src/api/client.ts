import axios from 'axios';
import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import type { APIResponse } from './types';

const baseURL = import.meta.env.VITE_API_BASE_URL ?? '';

const apiClient = axios.create({
  baseURL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Response interceptor that extracts the data from the standard API envelope.
 * The interceptor passes through the full AxiosResponse so callers can access
 * both the envelope and raw response details when needed.
 */
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    // Let callers handle errors via try/catch
    return Promise.reject(error);
  }
);

/**
 * GET request helper that returns the typed API envelope.
 */
export async function get<T>(
  url: string,
  params?: Record<string, unknown>,
  config?: AxiosRequestConfig
): Promise<APIResponse<T>> {
  const response = await apiClient.get<APIResponse<T>>(url, { params, ...config });
  return response.data;
}

/**
 * POST request helper.
 */
export async function post<T>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig
): Promise<APIResponse<T>> {
  const response = await apiClient.post<APIResponse<T>>(url, data, config);
  return response.data;
}

/**
 * PUT request helper.
 */
export async function put<T>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig
): Promise<APIResponse<T>> {
  const response = await apiClient.put<APIResponse<T>>(url, data, config);
  return response.data;
}

/**
 * DELETE request helper.
 */
export async function del<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<APIResponse<T>> {
  const response = await apiClient.delete<APIResponse<T>>(url, config);
  return response.data;
}

export default apiClient;
