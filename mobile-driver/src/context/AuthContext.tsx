import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkDriverStatus,
  getMe,
  login as apiLogin,
  logout as apiLogout,
  registerInstantDriver as apiRegisterInstantDriver,
  setOnUnauthorizedListener,
} from '../services/api';
import {
  clearAuthStorage,
  getAccessToken,
  getPendingIdentifier,
  getRefreshToken,
  getUserInfo,
  saveActiveOrder,
  savePendingIdentifier,
  saveUserInfo,
  setTokens,
} from '../services/tokenStorage';
import { driverWsClient } from '../services/wsClient';
import { mergeUserSessionWithProfile } from '../services/instantOrderLogic';
import { isHttp404Error } from '../services/driverAppHelpers';
import {
  AuthResponse,
  DriverStatusResponse,
  RegisterInstantDriverRequest,
} from '../types';

interface AuthContextValue {
  user: AuthResponse | null;
  pendingStatus: DriverStatusResponse | null;
  pendingIdentifier: string | null;
  loading: boolean;
  isApprovedDriver: boolean;
  loginWithCredentials: (identifier: string, password: string) => Promise<AuthResponse>;
  registerInstantDriver: (payload: RegisterInstantDriverRequest) => Promise<AuthResponse>;
  refreshPendingStatus: (identifierOverride?: string) => Promise<DriverStatusResponse | null>;
  refreshUser: () => Promise<AuthResponse | null>;
  clearPendingGate: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthResponse | null>(null);
  const [pendingIdentifier, setPendingIdentifier] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<DriverStatusResponse | null>(null);
  const pendingIdentifierRef = useRef<string | null>(null);
  pendingIdentifierRef.current = pendingIdentifier;
  const userRef = useRef<AuthResponse | null>(null);
  userRef.current = user;
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    setOnUnauthorizedListener(() => {
      driverWsClient.disconnect();
      setUser(null);
    });
    bootstrapSession();
    return () => {
      setOnUnauthorizedListener(null);
    };
  }, []);

  const bootstrapSession = async () => {
    try {
      const [token, savedUser, savedPendingId] = await Promise.all([
        getAccessToken(),
        getUserInfo(),
        getPendingIdentifier(),
      ]);

      if (savedPendingId) {
        setPendingIdentifier(savedPendingId);
        try {
          const st = await checkDriverStatus(savedPendingId);
          setPendingStatus(st);
        } catch {
          // Ignore network error during bootstrap
        }
      }

      if (token && savedUser) {
        setUser(savedUser);
        getMe()
          .then((me) => {
            const merged = mergeUserSessionWithProfile(savedUser, me, token);
            setUser(merged);
            saveUserInfo(merged);
          })
          .catch(() => {
            // Keep cached user when offline
          });
      }
    } finally {
      setLoading(false);
    }
  };

  const loginWithCredentials = async (
    identifier: string,
    password: string
  ): Promise<AuthResponse> => {
    try {
      const auth = await apiLogin({ identifier, password });
      if (auth.approvalStatus && auth.approvalStatus !== 'APPROVED') {
        await savePendingIdentifier(identifier);
        setPendingIdentifier(identifier);
        setPendingStatus({
          userId: auth.userId,
          username: auth.username,
          fullName: auth.fullName,
          approvalStatus: auth.approvalStatus,
          rejectionReason: auth.rejectionReason,
          isActive: false,
        });
        return auth;
      }

      if (auth.accessToken) {
        await setTokens(auth.accessToken, auth.refreshToken ?? null);
      }
      await saveUserInfo(auth);
      await savePendingIdentifier(null);
      setPendingIdentifier(null);
      setPendingStatus(null);
      setUser(auth);
      return auth;
    } catch (err: unknown) {
      // If backend rejects login because driver is PENDING_APPROVAL or REJECTED,
      // check instant-driver/status so we can route cleanly to PendingApproval screen.
      try {
        const status = await checkDriverStatus(identifier);
        if (
          status &&
          (status.approvalStatus === 'PENDING_APPROVAL' ||
            status.approvalStatus === 'REJECTED')
        ) {
          await savePendingIdentifier(identifier);
          setPendingIdentifier(identifier);
          setPendingStatus(status);
          return {
            accessToken: null,
            refreshToken: null,
            userId: status.userId,
            username: status.username,
            fullName: status.fullName,
            roles: ['ROLE_INSTANT_DRIVER'],
            approvalStatus: status.approvalStatus,
            rejectionReason: status.rejectionReason,
          };
        }
      } catch {
        // Ignore fallback lookup error and throw original login error
      }
      throw err;
    }
  };

  const registerInstantDriver = async (
    payload: RegisterInstantDriverRequest
  ): Promise<AuthResponse> => {
    const res = await apiRegisterInstantDriver(payload);
    const resolvedId = (payload.username || payload.phoneNumber).trim();
    await savePendingIdentifier(resolvedId);
    setPendingIdentifier(resolvedId);
    setPendingStatus({
      userId: res.userId,
      username: res.username,
      fullName: res.fullName,
      approvalStatus: res.approvalStatus || 'PENDING_APPROVAL',
      rejectionReason: res.rejectionReason,
      isActive: false,
    });
    return res;
  };

  const refreshPendingStatus = useCallback(async (
    identifierOverride?: string
  ): Promise<DriverStatusResponse | null> => {
    const target = (identifierOverride ?? pendingIdentifierRef.current ?? '').trim();
    if (!target) return null;
    if (pendingIdentifierRef.current !== target) {
      await savePendingIdentifier(target);
      setPendingIdentifier(target);
    }
    try {
      const st = await checkDriverStatus(target);
      setPendingStatus(st);
      return st;
    } catch (err) {
      if (isHttp404Error(err)) {
        setPendingStatus(null);
      }
      throw err;
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthResponse | null> => {
    try {
      const [token, savedUser] = await Promise.all([getAccessToken(), getUserInfo()]);
      if (!token) return null;
      const current = userRef.current || savedUser;
      const me = await getMe();
      const merged = mergeUserSessionWithProfile(current, me, token);
      setUser(merged);
      await saveUserInfo(merged);
      return merged;
    } catch {
      // Interceptor clears storage & triggers logout on fatal 401;
      // prevent fire-and-forget callers (e.g. void refreshUser()) from throwing uncaught promise errors.
      return null;
    }
  }, []);

  const clearPendingGate = useCallback(async () => {
    await savePendingIdentifier(null);
    setPendingIdentifier(null);
    setPendingStatus(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      const rToken = await getRefreshToken();
      await apiLogout(rToken).catch(() => {});
    } finally {
      driverWsClient.disconnect();
      await clearAuthStorage();
      await saveActiveOrder(null);
      setUser(null);
      setPendingIdentifier(null);
      setPendingStatus(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const isApprovedDriver = Boolean(
      user &&
        user.accessToken &&
        (!user.approvalStatus || user.approvalStatus === 'APPROVED')
    );

    return {
      user,
      pendingStatus,
      pendingIdentifier,
      loading,
      isApprovedDriver,
      loginWithCredentials,
      registerInstantDriver,
      refreshPendingStatus,
      refreshUser,
      clearPendingGate,
      logout,
    };
  }, [user, pendingStatus, pendingIdentifier, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được gọi bên trong AuthProvider');
  }
  return ctx;
}
