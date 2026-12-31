jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

import axios, { AxiosAdapter, AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import {
  createApiClient,
  resolveDefaultApiBaseUrl,
  resolveWsUrl,
  setOnUnauthorizedListener,
} from '../api/client';
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  setTokenStorageBackend,
} from '../api/tokenStorage';
import { shouldRedirectUnauthenticatedTab } from '../utils/navigation';

function makeAxiosError(
  status: number,
  config: InternalAxiosRequestConfig,
  message = `Request failed with status code ${status}`
): AxiosError {
  return new AxiosError(message, String(status), config, {}, {
    status,
    statusText: status === 401 ? 'Unauthorized' : 'Error',
    data: { message },
    headers: {},
    config,
  } as AxiosResponse);
}

describe('mobile API client production URL & single-flight 401 refresh', () => {
  const originalEnv = { ...process.env };
  let store: Map<string, string>;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    store = new Map<string, string>();
    setTokenStorageBackend({
      getItemAsync: async (k) => store.get(k) ?? null,
      setItemAsync: async (k, v) => {
        store.set(k, v);
      },
      deleteItemAsync: async (k) => {
        store.delete(k);
      },
    });
    setOnUnauthorizedListener(null);
    await setTokens('expired-token-v1', 'refresh-v1');
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('resolves HTTPS API & WSS WebSocket URLs for rikkei-avatar.online including EXPO_PUBLIC_API_BASE_URL fallback', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://rikkei-avatar.online/api/v1/';
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    expect(resolveDefaultApiBaseUrl()).toBe('https://rikkei-avatar.online/api/v1');
    expect(resolveWsUrl()).toBe('wss://rikkei-avatar.online/ws-logistics');

    delete process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://rikkei-avatar.online/api/v1';
    expect(resolveDefaultApiBaseUrl()).toBe('https://rikkei-avatar.online/api/v1');
    expect(resolveWsUrl()).toBe('wss://rikkei-avatar.online/ws-logistics');
  });

  it('coalesces concurrent 401 refreshes and reuses rotated access token for late in-flight requests without burning refresh token', async () => {
    let validRefreshToken = 'refresh-v1';
    let refreshCalls = 0;

    const postSpy = jest.spyOn(axios, 'post').mockImplementation(async (_url, body) => {
      refreshCalls += 1;
      const reqBody = body as { refreshToken?: string };
      await new Promise((r) => setTimeout(r, 20));
      if (reqBody.refreshToken === validRefreshToken) {
        validRefreshToken = 'refresh-v2';
        return {
          status: 200,
          data: {
            data: {
              accessToken: 'fresh-token-v2',
              refreshToken: 'refresh-v2',
              userId: 5,
              username: 'shop01',
              fullName: 'Shop Demo',
              roles: ['ROLE_MERCHANT'],
            },
          },
        } as AxiosResponse;
      }
      throw new Error('Refresh token revoked or already used');
    });

    const client = createApiClient('https://rikkei-avatar.online/api/v1');
    const adapter: AxiosAdapter = async (config) => {
      if (config.headers?.Authorization === 'Bearer fresh-token-v2') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { ok: true },
        };
      }
      throw makeAxiosError(401, config);
    };
    client.defaults.adapter = adapter;

    const unauthSpy = jest.fn();
    setOnUnauthorizedListener(unauthSpy);

    const [r1, r2] = await Promise.all([
      client.get('/orders'),
      client.get('/dashboard/overview'),
    ]);

    // Simulate a sequential late in-flight request carrying the pre-rotation Bearer header
    const lateReq = await client.request({
      url: '/notifications/unread-count',
      method: 'get',
      headers: { Authorization: 'Bearer expired-token-v1' },
    });
    // Also force an explicit 401 response where header already carried expired-token-v1 while storage holds fresh-token-v2
    const syntheticLateConfig = {
      url: '/wallet',
      method: 'get',
      headers: new axios.AxiosHeaders({ Authorization: 'Bearer expired-token-v1' }),
    } as InternalAxiosRequestConfig;
    // Bypass request interceptor by simulating response rejection directly with expired-token-v1 header:
    const responseInterceptor = (client.interceptors.response as unknown as {
      handlers: Array<{ rejected?: (err: unknown) => Promise<unknown> }>;
    }).handlers[0].rejected!;
    const recoveredLate = await responseInterceptor(makeAxiosError(401, syntheticLateConfig));

    postSpy.mockRestore();

    expect(refreshCalls).toBe(1);
    expect(unauthSpy).not.toHaveBeenCalled();
    expect(r1.data.ok).toBe(true);
    expect(r2.data.ok).toBe(true);
    expect(lateReq.data.ok).toBe(true);
    expect((recoveredLate as AxiosResponse).data.ok).toBe(true);
    expect(await getAccessToken()).toBe('fresh-token-v2');
    expect(await getRefreshToken()).toBe('refresh-v2');
  });

  it('redirects unauthenticated users out of protected tabs while allowing guest access on track tab', () => {
    expect(shouldRedirectUnauthenticatedTab(true, null, ['(tabs)', 'dashboard'])).toBe(false);
    expect(shouldRedirectUnauthenticatedTab(false, null, ['(tabs)', 'track'])).toBe(false);
    expect(shouldRedirectUnauthenticatedTab(false, null, ['(tabs)', 'orders'])).toBe(true);
    expect(shouldRedirectUnauthenticatedTab(false, null, ['(tabs)', 'dashboard'])).toBe(true);
    expect(shouldRedirectUnauthenticatedTab(false, { userId: 1 }, ['(tabs)', 'dashboard'])).toBe(false);
  });
});
