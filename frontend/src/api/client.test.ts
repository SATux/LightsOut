import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { APIResponse } from './types';

// We test the helper functions by mocking the underlying apiClient instance.
// Since client.ts creates the instance at module level, we mock the axios module
// so that create() returns our controlled mock.
const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockDelete = vi.fn();

vi.mock('axios', () => ({
  default: {
    create: () => ({
      get: mockGet,
      post: mockPost,
      put: mockPut,
      delete: mockDelete,
      interceptors: {
        response: { use: vi.fn() },
        request: { use: vi.fn() },
      },
    }),
  },
}));

// Import after mock setup
const { get, post, put, del } = await import('./client');

describe('API Client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('get', () => {
    it('should call axios get and return the response data', async () => {
      const mockResponse: APIResponse<{ id: number }> = {
        data: [{ id: 1 }],
        metadata: {
          is_live: false,
          last_updated: '2024-01-01T00:00:00Z',
          is_stale: false,
          page: 1,
          page_size: 100,
        },
        error: null,
      };

      mockGet.mockResolvedValue({ data: mockResponse });

      const result = await get<{ id: number }>('/api/test', { key: 'value' });

      expect(mockGet).toHaveBeenCalledWith('/api/test', {
        params: { key: 'value' },
      });
      expect(result).toEqual(mockResponse);
    });

    it('should propagate errors from axios', async () => {
      mockGet.mockRejectedValue(new Error('Network Error'));

      await expect(get('/api/fail')).rejects.toThrow('Network Error');
    });
  });

  describe('post', () => {
    it('should call axios post and return the response data', async () => {
      const mockResponse: APIResponse<{ id: number }> = {
        data: [{ id: 2 }],
        metadata: {
          is_live: false,
          last_updated: '2024-01-01T00:00:00Z',
          is_stale: false,
          page: 1,
          page_size: 100,
        },
        error: null,
      };

      mockPost.mockResolvedValue({ data: mockResponse });

      const result = await post<{ id: number }>('/api/test', { name: 'foo' });

      expect(mockPost).toHaveBeenCalledWith('/api/test', { name: 'foo' }, undefined);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('put', () => {
    it('should call axios put and return the response data', async () => {
      const mockResponse: APIResponse<{ id: number }> = {
        data: [{ id: 3 }],
        metadata: {
          is_live: false,
          last_updated: '2024-01-01T00:00:00Z',
          is_stale: false,
          page: 1,
          page_size: 100,
        },
        error: null,
      };

      mockPut.mockResolvedValue({ data: mockResponse });

      const result = await put<{ id: number }>('/api/test', { name: 'bar' });

      expect(mockPut).toHaveBeenCalledWith('/api/test', { name: 'bar' }, undefined);
      expect(result).toEqual(mockResponse);
    });
  });

  describe('del', () => {
    it('should call axios delete and return the response data', async () => {
      const mockResponse: APIResponse<{ id: number }> = {
        data: [],
        metadata: {
          is_live: false,
          last_updated: '2024-01-01T00:00:00Z',
          is_stale: false,
          page: 1,
          page_size: 100,
        },
        error: null,
      };

      mockDelete.mockResolvedValue({ data: mockResponse });

      const result = await del<{ id: number }>('/api/test');

      expect(mockDelete).toHaveBeenCalledWith('/api/test', undefined);
      expect(result).toEqual(mockResponse);
    });
  });
});
