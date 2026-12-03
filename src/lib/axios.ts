import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_URL = 'https://api.blaffa.net';

// Create axios instance with base URL
const api = axios.create({
  baseURL: API_URL,
  timeout: 60000, // 60 seconds timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // If the error is 401 and we haven't tried to refresh yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // If we're already refreshing, add the request to the queue
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;
      let sentRefresh: string | null = null;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        sentRefresh = refreshToken;
        if (!refreshToken) {
          // No refresh token available, redirect to login
          localStorage.removeItem('accessToken');
          window.location.href = '/login';
          return Promise.reject(error);
        }

        // Try to refresh the token
        const response = await axios.post(
          `${API_URL}/auth/refresh`,
          { refresh: refreshToken },
          { headers: { 'Content-Type': 'application/json' } }
        );

        const { access, refresh: newRefresh } = response.data;

        // Update tokens in localStorage
        localStorage.setItem('accessToken', access);
        if (newRefresh) {
          localStorage.setItem('refreshToken', newRefresh);
        }

        // Update the Authorization header
        api.defaults.headers.common.Authorization = `Bearer ${access}`;
        originalRequest.headers.Authorization = `Bearer ${access}`;

        // Process the queue
        processQueue(null, access);

        // Retry the original request
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError);
        // Déconnexion uniquement si le serveur refuse vraiment la session (401).
        // Coupure réseau, délai dépassé ou erreur serveur : on garde la session.
        const refused = axios.isAxiosError(refreshError)
          && refreshError.response?.status === 401
          && refreshError.config?.url?.endsWith('/auth/refresh');
        if (refused && localStorage.getItem('refreshToken') === sentRefresh) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // If it's a GET request and hasn't been retried yet, retry in background
    if (originalRequest.method?.toLowerCase() === 'get') {
        const isRetry = (originalRequest as any)._isRetry;
        if (!isRetry) {
            console.log(`[API] Request failed or timed out. Retrying in background: ${originalRequest.url}`);
            // Trigger background retry
            const backgroundRequest = { ...originalRequest, timeout: 120000, _isRetry: true } as any;
            api(backgroundRequest).catch(err => {
                console.error(`[API] Background retry failed for: ${originalRequest.url}`, err);
            });
        }
    }

    // For other errors, just reject
    return Promise.reject(error);
  }
);

export const isConnectionError = (error: unknown): boolean => {
  if (!error) return false;
  if (axios.isAxiosError(error)) {
    return !error.response || error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED';
  }
  return false;
};

export default api;