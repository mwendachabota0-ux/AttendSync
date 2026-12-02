import { useCallback } from 'react';
import { useServerAuth } from './use-server-auth';

export function useServerAPI() {
  const { getAuthHeader } = useServerAuth();

  const request = useCallback(async (endpoint: string, options?: RequestInit) => {
    const authHeader = getAuthHeader();
    const isRawBody = typeof Blob !== 'undefined' && options?.body instanceof Blob;
    const headers: any = {
      ...(!isRawBody ? { 'Content-Type': 'application/json' } : {}),
      ...authHeader,
      ...( typeof options?.headers === 'object' ? options.headers : {})
    };
    // Remove undefined values
    Object.keys(headers).forEach(key => headers[key] === undefined && delete headers[key]);

    const response = await fetch(endpoint, {
      ...options,
      headers
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Unauthorized. Please log in again.');
      }
      const error = await response.json().catch(() => ({ error: 'Request failed' }));
      throw new Error(error.error || `Request failed: ${response.statusText}`);
    }

    return response.json();
  }, [getAuthHeader]);

  const get = useCallback(async (endpoint: string) => {
    return request(endpoint, { method: 'GET' });
  }, [request]);

  const post = useCallback(async (endpoint: string, data: any) => {
    return request(endpoint, { method: 'POST', body: JSON.stringify(data) });
  }, [request]);

  const patch = useCallback(async (endpoint: string, data: any) => {
    return request(endpoint, { method: 'PATCH', body: JSON.stringify(data) });
  }, [request]);

  const del = useCallback(async (endpoint: string) => {
    return request(endpoint, { method: 'DELETE' });
  }, [request]);

  return { request, get, post, patch, delete: del };
}
