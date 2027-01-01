import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ActiveInstantOrder, AuthResponse } from '../types';

const ACCESS_TOKEN_KEY = 'rkp_driver_access_token';
const REFRESH_TOKEN_KEY = 'rkp_driver_refresh_token';
const USER_KEY = 'rkp_driver_user_json';
const PENDING_IDENTIFIER_KEY = 'rkp_driver_pending_identifier';
const ACTIVE_ORDER_KEY = 'rkp_driver_active_order_json';
const ACTIVE_ORDERS_KEY = 'rkp_driver_active_orders_json';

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

export async function saveUserInfo(user: AuthResponse | null): Promise<void> {
  if (user) {
    await storageBackend.setItemAsync(USER_KEY, JSON.stringify(user));
  } else {
    await storageBackend.deleteItemAsync(USER_KEY);
  }
}

export async function getUserInfo(): Promise<AuthResponse | null> {
  const raw = await storageBackend.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthResponse;
  } catch {
    return null;
  }
}

export async function savePendingIdentifier(identifier: string | null): Promise<void> {
  if (identifier) {
    await AsyncStorage.setItem(PENDING_IDENTIFIER_KEY, identifier);
  } else {
    await AsyncStorage.removeItem(PENDING_IDENTIFIER_KEY);
  }
}

export async function getPendingIdentifier(): Promise<string | null> {
  return AsyncStorage.getItem(PENDING_IDENTIFIER_KEY);
}

export async function saveActiveOrder(order: ActiveInstantOrder | null): Promise<void> {
  if (order) {
    await AsyncStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(order));
  } else {
    await AsyncStorage.removeItem(ACTIVE_ORDER_KEY);
  }
}

export async function getActiveOrder(): Promise<ActiveInstantOrder | null> {
  const orders = await getActiveOrders();
  return orders[0] ?? null;
}

export async function saveActiveOrders(orders: ActiveInstantOrder[]): Promise<void> {
  if (!orders || orders.length === 0) {
    await Promise.all([
      AsyncStorage.removeItem(ACTIVE_ORDERS_KEY),
      AsyncStorage.removeItem(ACTIVE_ORDER_KEY),
    ]);
    return;
  }
  await Promise.all([
    AsyncStorage.setItem(ACTIVE_ORDERS_KEY, JSON.stringify(orders)),
    AsyncStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(orders[0])),
  ]);
}

export async function getActiveOrders(): Promise<ActiveInstantOrder[]> {
  const rawList = await AsyncStorage.getItem(ACTIVE_ORDERS_KEY);
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is ActiveInstantOrder =>
            Boolean(item && typeof item.orderId === 'number')
        );
      }
    } catch {
      // Fallback to single order key
    }
  }
  const rawSingle = await AsyncStorage.getItem(ACTIVE_ORDER_KEY);
  if (!rawSingle) return [];
  try {
    const single = JSON.parse(rawSingle) as ActiveInstantOrder;
    return single && typeof single.orderId === 'number' ? [single] : [];
  } catch {
    return [];
  }
}

export async function clearAuthStorage(): Promise<void> {
  await Promise.all([
    storageBackend.deleteItemAsync(ACCESS_TOKEN_KEY),
    storageBackend.deleteItemAsync(REFRESH_TOKEN_KEY),
    storageBackend.deleteItemAsync(USER_KEY),
    AsyncStorage.removeItem(PENDING_IDENTIFIER_KEY),
  ]);
}
