import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { authApi, notificationApi } from '../api/endpoints';
import { setOnUnauthorizedListener } from '../api/client';
import {
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  getUserInfo,
  isBiometricUnlockEnabled,
  saveUserInfo,
  setBiometricUnlockEnabled,
  setTokens,
} from '../api/tokenStorage';
import { AuthResponse, UserInfo } from '../types';
import { registerPushTokenForUser } from '../services/push';
import { webSocketService } from '../services/websocket';
import { deriveRoleFlags } from '../utils/roles';

interface AuthContextValue {
  user: UserInfo | null;
  loading: boolean;
  isLockedByBiometric: boolean;
  biometricEnabled: boolean;
  expoPushToken: string | null;
  loginWithCredentials: (identifier: string, password: string) => Promise<AuthResponse>;
  completeSessionFromAuth: (auth: AuthResponse) => Promise<void>;
  updateUser: (updated: UserInfo) => Promise<void>;
  unlockWithBiometric: () => Promise<boolean>;
  toggleBiometric: (enabled: boolean) => Promise<boolean>;
  logout: () => Promise<void>;
  hasRole: (role: string) => boolean;
  isShipper: boolean;
  isDriver: boolean;
  isAccountant: boolean;
  isInventoryManager: boolean;
  isAdmin: boolean;
  isInternalStaff: boolean;
  isMerchantOrCustomer: boolean;
  isManagerOrWarehouse: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [biometricEnabled, setBiometricEnabled] = useState<boolean>(false);
  const [isLockedByBiometric, setIsLockedByBiometric] = useState<boolean>(false);
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);

  useEffect(() => {
    setOnUnauthorizedListener(() => {
      setUser(null);
      setIsLockedByBiometric(false);
      webSocketService.disconnect();
    });

    bootstrapSession();
    return () => {
      setOnUnauthorizedListener(null);
    };
  }, []);

  const bootstrapSession = async () => {
    try {
      const [token, savedUser, bioPref] = await Promise.all([
        getAccessToken(),
        getUserInfo(),
        isBiometricUnlockEnabled(),
      ]);
      setBiometricEnabled(bioPref);

      if (token && savedUser) {
        setUser(savedUser);
        if (bioPref) {
          setIsLockedByBiometric(true);
        }
        // Xác thực lại thông tin người dùng hiện tại từ Backend nếu có mạng
        authApi
          .getMe()
          .then((me) => {
            setUser(me);
            saveUserInfo(me);
          })
          .catch(() => {
            // Keep cached user when offline; interceptor handles real 401 expiry
          });
        registerPushTokenForUser().then((t) => t && setExpoPushToken(t));
      }
    } finally {
      setLoading(false);
    }
  };

  const completeSessionFromAuth = async (auth: AuthResponse) => {
    if (auth.accessToken) {
      await setTokens(auth.accessToken, auth.refreshToken ?? null);
    }
    await saveUserInfo(auth);
    setUser(auth);
    setIsLockedByBiometric(false);
    const pushToken = await registerPushTokenForUser();
    if (pushToken) setExpoPushToken(pushToken);
  };

  const updateUser = async (updated: UserInfo) => {
    await saveUserInfo(updated);
    setUser(updated);
  };

  const loginWithCredentials = async (identifier: string, password: string) => {
    const auth = await authApi.login({ identifier, password });
    await completeSessionFromAuth(auth);
    return auth;
  };

  const unlockWithBiometric = async (): Promise<boolean> => {
    try {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!compatible || !enrolled) {
        setIsLockedByBiometric(false);
        return true;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Mở khóa ứng dụng Rikkei Post',
        cancelLabel: 'Dùng mật khẩu',
        disableDeviceFallback: false,
      });
      if (result.success) {
        setIsLockedByBiometric(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const toggleBiometric = async (enabled: boolean): Promise<boolean> => {
    if (enabled) {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!compatible || !enrolled) {
        return false;
      }
    }
    await setBiometricUnlockEnabled(enabled);
    setBiometricEnabled(enabled);
    return true;
  };

  const logout = async () => {
    try {
      const rToken = await getRefreshToken();
      if (expoPushToken) {
        await notificationApi.unregisterDeviceToken(expoPushToken).catch(() => {});
      }
      await authApi.logout(rToken).catch(() => {});
    } finally {
      await clearAuthStorage();
      webSocketService.disconnect();
      setExpoPushToken(null);
      setIsLockedByBiometric(false);
      setUser(null);
    }
  };

  const value = useMemo<AuthContextValue>(() => {
    const roles = user?.roles || [];
    const hasRole = (role: string) => roles.includes(role);
    const flags = deriveRoleFlags(roles);

    return {
      user,
      loading,
      isLockedByBiometric,
      biometricEnabled,
      expoPushToken,
      loginWithCredentials,
      completeSessionFromAuth,
      updateUser,
      unlockWithBiometric,
      toggleBiometric,
      logout,
      hasRole,
      ...flags,
    };
  }, [user, loading, isLockedByBiometric, biometricEnabled, expoPushToken]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được gọi bên trong AuthProvider');
  }
  return ctx;
}
