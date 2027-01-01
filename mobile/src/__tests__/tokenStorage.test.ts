const mockPlatform = { OS: 'android' as 'android' | 'ios' | 'web' };
const mockAsyncStore = new Map<string, string>();
const mockAsyncStorage = {
  getItem: jest.fn(async (k: string) => mockAsyncStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    mockAsyncStore.set(k, v);
  }),
  removeItem: jest.fn(async (k: string) => {
    mockAsyncStore.delete(k);
  }),
};
const mockSecureStore = {
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
};

jest.mock('expo-secure-store', () => mockSecureStore);
jest.mock('react-native', () => ({
  Platform: mockPlatform,
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: mockAsyncStorage,
}));

import {
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  getUserInfo,
  saveUserInfo,
  setTokenStorageBackend,
  setTokens,
} from '../api/tokenStorage';

describe('tokenStorage', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    setTokenStorageBackend({
      getItemAsync: async (k) => store.get(k) ?? null,
      setItemAsync: async (k, v) => {
        store.set(k, v);
      },
      deleteItemAsync: async (k) => {
        store.delete(k);
      },
    });
  });

  it('persists and clears accessToken, refreshToken, and user profile safely', async () => {
    await setTokens('acc-123', 'ref-456');
    await saveUserInfo({
      userId: 10,
      username: 'shipper01',
      fullName: 'Trần Bưu Tá',
      phoneNumber: '0901234567',
      email: 'shipper01@rikkei.vn',
      roles: ['ROLE_SHIPPER'],
    });

    expect(await getAccessToken()).toBe('acc-123');
    expect(await getRefreshToken()).toBe('ref-456');
    expect((await getUserInfo())?.username).toBe('shipper01');

    await clearAuthStorage();
    expect(await getAccessToken()).toBeNull();
    expect(await getRefreshToken()).toBeNull();
    expect(await getUserInfo()).toBeNull();
  });

  it('uses AsyncStorage fallback instead of SecureStore when Platform.OS === "web"', async () => {
    mockAsyncStore.clear();
    jest.clearAllMocks();
    mockPlatform.OS = 'web';

    try {
      let webTokenStorage: typeof import('../api/tokenStorage');
      jest.isolateModules(() => {
        webTokenStorage = require('../api/tokenStorage');
      });

      await webTokenStorage!.setTokens('web-acc-1', 'web-ref-1');
      expect(await webTokenStorage!.getAccessToken()).toBe('web-acc-1');
      expect(await webTokenStorage!.getRefreshToken()).toBe('web-ref-1');
      await webTokenStorage!.clearAuthStorage();
      expect(await webTokenStorage!.getAccessToken()).toBeNull();

      expect(mockAsyncStorage.setItem).toHaveBeenCalled();
      expect(mockAsyncStorage.getItem).toHaveBeenCalled();
      expect(mockAsyncStorage.removeItem).toHaveBeenCalled();
      expect(mockSecureStore.getItemAsync).not.toHaveBeenCalled();
      expect(mockSecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    } finally {
      mockPlatform.OS = 'android';
    }
  });
});
