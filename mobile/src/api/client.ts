import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import {
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  saveUserInfo,
  setTokens,
} from './tokenStorage';
import { AuthResponse } from '../types';

export function resolveDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL || process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8080/api/v1';
  }
  return 'http://localhost:8080/api/v1';
}

export function resolveWsUrl(): string {
  const base = resolveDefaultApiBaseUrl().replace(/\/api\/v1$/, '');
  return base.replace(/^http/, 'ws') + '/ws-logistics';
}

type UnauthorizedListener = () => void;
let onUnauthorizedCallback: UnauthorizedListener | null = null;
let sharedRefreshPromise: Promise<string | null> | null = null;

export function setOnUnauthorizedListener(cb: UnauthorizedListener | null) {
  onUnauthorizedCallback = cb;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

function extractBearerToken(headers: unknown): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const h = headers as Record<string, unknown>;
  const raw =
    typeof h.Authorization === 'string'
      ? h.Authorization
      : typeof h.authorization === 'string'
        ? h.authorization
        : null;
  if (!raw || !raw.startsWith('Bearer ')) return null;
  return raw.slice(7).trim();
}

export async function triggerUnauthorizedLogout(): Promise<void> {
  await clearAuthStorage();
  onUnauthorizedCallback?.();
}

export async function refreshAccessTokenSingleFlight(
  baseURL: string,
  failedToken?: string | null
): Promise<string | null> {
  const currentToken = await getAccessToken();
  if (currentToken && failedToken && currentToken !== failedToken) {
    return currentToken;
  }

  if (!sharedRefreshPromise) {
    sharedRefreshPromise = (async () => {
      const rToken = await getRefreshToken();
      if (!rToken) return null;
      const refreshRes = await axios.post<{ data: AuthResponse }>(`${baseURL}/auth/refresh`, {
        refreshToken: rToken,
      });
      const auth = refreshRes.data?.data;
      if (!auth?.accessToken) return null;
      await setTokens(auth.accessToken, auth.refreshToken ?? rToken);
      await saveUserInfo(auth);
      return auth.accessToken;
    })().finally(() => {
      sharedRefreshPromise = null;
    });
  }

  return sharedRefreshPromise;
}

export function createApiClient(baseURL: string = resolveDefaultApiBaseUrl()): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: 20000,
    headers: { 'Content-Type': 'application/json' },
  });

  client.interceptors.request.use(async (config) => {
    const token = await getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalConfig = error.config as RetryableConfig | undefined;
      const url = originalConfig?.url || '';
      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/register') ||
        url.includes('/auth/verify-otp') ||
        url.includes('/auth/resend-otp') ||
        url.includes('/auth/oauth2');

      if (error.response?.status === 401 && originalConfig && !originalConfig._retry && !isAuthEndpoint) {
        originalConfig._retry = true;
        try {
          const failedToken = extractBearerToken(originalConfig.headers);
          const newAccessToken = await refreshAccessTokenSingleFlight(baseURL, failedToken);
          if (newAccessToken && originalConfig.headers) {
            originalConfig.headers.Authorization = `Bearer ${newAccessToken}`;
            return client(originalConfig);
          }
        } catch {
          // Fall through to logout
        }

        await triggerUnauthorizedLogout();
      }

      return Promise.reject(error);
    }
  );

  return client;
}

const apiClient = createApiClient();
export default apiClient;
