import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { UserInfo } from '../types';

const ACCESS_TOKEN_KEY = 'rkp_access_token';
const REFRESH_TOKEN_KEY = 'rkp_refresh_token';
const USER_KEY = 'rkp_user_json';
const BIOMETRIC_ENABLED_KEY = 'rkp_biometric_enabled';

export interface SecureStorageBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const webFallbackBackend: SecureStorageBackend = {
  getItemAsync: (k) => AsyncStorage.getItem(k),
  setItemAsync: (k, v) => AsyncStorage.setItem(k, v),
  deleteItemAsync: (k) => AsyncStorage.removeItem(k),
};

let storageBackend: SecureStorageBackend =
  Platform.OS === 'web' ? webFallbackBackend : SecureStore;

export function setTokenStorageBackend(customBackend: SecureStorageBackend) {
  storageBackend = customBackend;
}

export async function getAccessToken(): Promise<string | null> {
  return storageBackend.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return storageBackend.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setTokens(accessToken: string | null, refreshToken?: string | null): Promise<void> {
  if (accessToken) {
    await storageBackend.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  } else {
    await storageBackend.deleteItemAsync(ACCESS_TOKEN_KEY);
  }
  if (refreshToken !== undefined) {
    if (refreshToken) {
      await storageBackend.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
    } else {
      await storageBackend.deleteItemAsync(REFRESH_TOKEN_KEY);
    }
  }
}

export async function saveUserInfo(user: UserInfo | null): Promise<void> {
  if (user) {
    await storageBackend.setItemAsync(USER_KEY, JSON.stringify(user));
  } else {
    await storageBackend.deleteItemAsync(USER_KEY);
  }
}

export async function getUserInfo(): Promise<UserInfo | null> {
  const raw = await storageBackend.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserInfo;
  } catch {
    return null;
  }
}

export async function clearAuthStorage(): Promise<void> {
  await Promise.all([
    storageBackend.deleteItemAsync(ACCESS_TOKEN_KEY),
    storageBackend.deleteItemAsync(REFRESH_TOKEN_KEY),
    storageBackend.deleteItemAsync(USER_KEY),
  ]);
}

export async function isBiometricUnlockEnabled(): Promise<boolean> {
  const val = await storageBackend.getItemAsync(BIOMETRIC_ENABLED_KEY);
  return val === 'true';
}

export async function setBiometricUnlockEnabled(enabled: boolean): Promise<void> {
  await storageBackend.setItemAsync(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
}
