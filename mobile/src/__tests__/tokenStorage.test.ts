jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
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
});
