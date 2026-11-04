import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { loginResponseSchema, type LoginResponse } from '@ems/shared';

/** The access token lives in memory only; the refresh token is an httpOnly cookie. */
let accessToken: string | null = null;
let onAuthLost: (() => void) | null = null;

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const setAuthLostHandler = (handler: () => void) => {
  onAuthLost = handler;
};

/** Shared HTTP client. In development Vite proxies /api to the server. */
export const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

async function requestRefresh(): Promise<LoginResponse | null> {
  try {
    const response = await axios.post('/api/auth/refresh', null, { withCredentials: true });
    const session = loginResponseSchema.parse(response.data);
    accessToken = session.accessToken;
    return session;
  } catch {
    accessToken = null;
    return null;
  }
}

// The refresh cookie is single-use, so only one refresh may run at a time. Concurrent callers
// (React StrictMode's double effect, several failing requests) share the same request.
let refreshing: Promise<LoginResponse | null> | null = null;

/** Exchanges the refresh cookie for a new access token. Returns null when there is no valid session. */
export function refreshSession(): Promise<LoginResponse | null> {
  refreshing ??= requestRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const isAuthCall = config?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && config && !config._retried && !isAuthCall) {
      config._retried = true;
      const session = await refreshSession();
      if (session) {
        config.headers.Authorization = `Bearer ${session.accessToken}`;
        return api(config);
      }
      onAuthLost?.();
    }
    return Promise.reject(error);
  },
);
