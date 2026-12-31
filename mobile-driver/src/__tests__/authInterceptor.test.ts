// Mock native Expo / React Native modules so api.ts loads cleanly under Node Jest
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { hostUri: '192.168.1.10:8081' } },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

import axios, { AxiosAdapter, AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import {
  coreApiClient,
  dispatchApiClient,
  safeAsyncCall,
  setOnUnauthorizedListener,
} from '../services/api';
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  setTokenStorageBackend,
} from '../services/tokenStorage';

function makeAxiosError(
  status: number,
  config: InternalAxiosRequestConfig,
  message = `Request failed with status code ${status}`
): AxiosError {
  const res = {
    status,
    statusText: status === 401 ? 'Unauthorized' : 'Error',
    data: { message },
    headers: {},
    config,
  } as AxiosResponse;
  return new AxiosError(message, String(status), config, {}, res);
}

describe('mobile-driver Axios 401 & concurrent refresh regression tests', () => {
  let store: Map<string, string>;

  beforeEach(async () => {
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
    await setTokens('expired-access-token', 'refresh-token-v1');
  });

  it('coalesces simultaneous 401 refreshes across coreApiClient and dispatchApiClient into a single /auth/refresh call', async () => {
    let validRefreshToken = 'refresh-token-v1';
    let refreshCalls = 0;

    // Mock global axios.post used by /auth/refresh
    const postSpy = jest.spyOn(axios, 'post').mockImplementation(async (_url, body) => {
      refreshCalls += 1;
      const reqBody = body as { refreshToken?: string };
      // Delay slightly so both clients overlap in flight
      await new Promise((r) => setTimeout(r, 25));
      if (reqBody.refreshToken === validRefreshToken) {
        validRefreshToken = 'refresh-token-v2'; // Server rotates and revokes v1
        return {
          status: 200,
          data: {
            data: {
              accessToken: 'fresh-access-token',
              refreshToken: 'refresh-token-v2',
              userId: 10,
              username: '0901234567',
              fullName: 'Nguyen Van Driver',
              roles: ['ROLE_INSTANT_DRIVER'],
            },
          },
        } as AxiosResponse;
      }
      throw new Error('Refresh token revoked or already used');
    });

    const coreAdapter: AxiosAdapter = async (config) => {
      if (config.headers?.Authorization === 'Bearer fresh-access-token') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { data: { availableBalance: 500000 } },
        };
      }
      throw makeAxiosError(401, config);
    };

    const dispatchAdapter: AxiosAdapter = async (config) => {
      if (config.headers?.Authorization === 'Bearer fresh-access-token') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { orders: [{ orderId: 77 }] },
        };
      }
      throw makeAxiosError(401, config);
    };

    coreApiClient.defaults.adapter = coreAdapter;
    dispatchApiClient.defaults.adapter = dispatchAdapter;

    const unauthSpy = jest.fn();
    setOnUnauthorizedListener(unauthSpy);

    const [walletRes, waitingRes] = await Promise.all([
      coreApiClient.get('/billing/wallet'),
      dispatchApiClient.get('/api/v1/driver/waiting-orders'),
    ]);

    postSpy.mockRestore();

    expect(refreshCalls).toBe(1);
    expect(unauthSpy).not.toHaveBeenCalled();
    expect(walletRes.data.data.availableBalance).toBe(500000);
    expect(waitingRes.data.orders[0].orderId).toBe(77);
    expect(await getAccessToken()).toBe('fresh-access-token');
    expect(await getRefreshToken()).toBe('refresh-token-v2');
  });

  it('catches 401 rejections cleanly in safeAsyncCall instead of crashing with Uncaught in promise', async () => {
    const throwingFn = async () => {
      throw makeAxiosError(401, { headers: {} } as InternalAxiosRequestConfig);
    };

    const result = await safeAsyncCall(throwingFn, null);
    expect(result).toBeNull();
  });

  it('logs out cleanly once and returns 401 when refresh token itself is rejected', async () => {
    const postSpy = jest.spyOn(axios, 'post').mockRejectedValue(
      new Error('Refresh token revoked')
    );

    const adapter401: AxiosAdapter = async (config) => {
      throw makeAxiosError(401, config);
    };
    coreApiClient.defaults.adapter = adapter401;

    const unauthSpy = jest.fn();
    setOnUnauthorizedListener(unauthSpy);

    const res = await safeAsyncCall(() => coreApiClient.get('/auth/me'), null);
    postSpy.mockRestore();

    expect(res).toBeNull();
    expect(unauthSpy).toHaveBeenCalledTimes(1);
    expect(await getAccessToken()).toBeNull();
    expect(await getRefreshToken()).toBeNull();
  });
});
