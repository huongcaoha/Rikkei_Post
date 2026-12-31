import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  ApiResponse,
  AuthResponse,
  CompleteOrderPodRequest,
  CompleteReturnOrderRequest,
  CreatePayOsTopupRequest,
  DemandHotspotZone,
  DispatchRouteResponse,
  DriverCancelOrderResponse,
  DriverEarningsStatsResponse,
  DriverOrderHistoryItem,
  DriverStatusResponse,
  EarningsPeriod,
  EmployeeProfileDto,
  InitiateReturnOrderRequest,
  InstantDriverAttendanceDto,
  LivenessChallengeResponse,
  LoginRequest,
  PageResponse,
  PayOsTopupResponse,
  RegisterInstantDriverRequest,
  WaitingOrderSummary,
  WalletResponse,
  WalletTransactionResponse,
  WithdrawWalletRequest,
} from '../types';
import {
  clearAuthStorage,
  getAccessToken,
  getRefreshToken,
  saveUserInfo,
  setTokens,
} from './tokenStorage';

function resolveExpoHostIp(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;
  if (!hostUri) return null;
  const host = hostUri.split(':')[0]?.trim();
  return host || null;
}

export function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const expoHost = resolveExpoHostIp();
  if (expoHost) {
    return `http://${expoHost}:8080/api/v1`;
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8080/api/v1';
  }
  return 'http://localhost:8080/api/v1';
}

export function resolveDispatchHttpUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_DISPATCH_HTTP_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const expoHost = resolveExpoHostIp();
  if (expoHost) {
    return `http://${expoHost}:8085`;
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8085';
  }
  return 'http://localhost:8085';
}

type UnauthorizedListener = () => void;
let onUnauthorizedCallback: UnauthorizedListener | null = null;
// Shared single-flight refresh lock across BOTH coreApiClient and dispatchApiClient
// so simultaneous 401s do not race and invalidate rotated refresh tokens.
let sharedRefreshPromise: Promise<string | null> | null = null;

export function setOnUnauthorizedListener(cb: UnauthorizedListener | null) {
  onUnauthorizedCallback = cb;
}

export async function safeAsyncCall<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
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

async function refreshAccessTokenSingleFlight(
  authBaseUrl: string,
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
      const refreshRes = await axios.post<ApiResponse<AuthResponse>>(
        `${authBaseUrl}/auth/refresh`,
        { refreshToken: rToken }
      );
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

function attachAuthInterceptors(client: AxiosInstance, authBaseUrl: string): AxiosInstance {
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
        url.includes('/auth/register-instant-driver');

      if (error.response?.status === 401 && originalConfig && !originalConfig._retry && !isAuthEndpoint) {
        originalConfig._retry = true;
        try {
          const failedToken = extractBearerToken(originalConfig.headers);
          const newAccessToken = await refreshAccessTokenSingleFlight(authBaseUrl, failedToken);
          if (newAccessToken && originalConfig.headers) {
            originalConfig.headers.Authorization = `Bearer ${newAccessToken}`;
            return client(originalConfig);
          }
        } catch {
          // Fall through to logout
        }

        await clearAuthStorage();
        onUnauthorizedCallback?.();
      }

      return Promise.reject(error);
    }
  );

  return client;
}

export const coreApiClient: AxiosInstance = attachAuthInterceptors(
  axios.create({
    baseURL: resolveApiBaseUrl(),
    timeout: 20000,
    headers: { 'Content-Type': 'application/json' },
  }),
  resolveApiBaseUrl()
);

export const dispatchApiClient: AxiosInstance = attachAuthInterceptors(
  axios.create({
    baseURL: resolveDispatchHttpUrl(),
    timeout: 20000,
    headers: { 'Content-Type': 'application/json' },
  }),
  resolveApiBaseUrl()
);

// --- Spring Boot Core REST Methods ---

export async function registerInstantDriver(
  payload: RegisterInstantDriverRequest
): Promise<AuthResponse> {
  const res = await coreApiClient.post<ApiResponse<AuthResponse>>(
    '/auth/register-instant-driver',
    payload
  );
  return res.data.data;
}

export async function checkDriverStatus(identifier: string): Promise<DriverStatusResponse> {
  const res = await coreApiClient.get<ApiResponse<DriverStatusResponse>>(
    '/auth/instant-driver/status',
    { params: { identifier } }
  );
  return res.data.data;
}

export async function login(payload: LoginRequest): Promise<AuthResponse> {
  const res = await coreApiClient.post<ApiResponse<AuthResponse>>('/auth/login', payload);
  return res.data.data;
}

export async function getMe(): Promise<AuthResponse> {
  const res = await coreApiClient.get<ApiResponse<AuthResponse>>('/auth/me');
  return res.data.data;
}

export async function logout(refreshToken?: string | null): Promise<void> {
  await coreApiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
}

export async function getWalletSummary(): Promise<WalletResponse> {
  const res = await coreApiClient.get<ApiResponse<WalletResponse>>('/billing/wallet');
  return res.data.data;
}

export async function createPayOsTopup(
  payload: CreatePayOsTopupRequest
): Promise<PayOsTopupResponse> {
  const res = await coreApiClient.post<ApiResponse<PayOsTopupResponse>>(
    '/billing/wallet/payos/create',
    payload
  );
  return res.data.data;
}

export async function getPayOsTopupStatus(topupCode: string): Promise<PayOsTopupResponse> {
  const res = await coreApiClient.get<ApiResponse<PayOsTopupResponse>>(
    `/billing/wallet/payos/status/${encodeURIComponent(topupCode)}`
  );
  return res.data.data;
}

export async function getDriverOrderHistory(params?: {
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  size?: number;
}): Promise<PageResponse<DriverOrderHistoryItem>> {
  const cleanParams: Record<string, string | number> = {
    page: params?.page ?? 0,
    size: params?.size ?? 20,
  };
  if (params?.status && params.status !== 'ALL') {
    cleanParams.status = params.status;
  }
  if (params?.startDate) {
    cleanParams.startDate = params.startDate;
  }
  if (params?.endDate) {
    cleanParams.endDate = params.endDate;
  }
  const res = await coreApiClient.get<ApiResponse<PageResponse<DriverOrderHistoryItem>>>(
    '/orders/instant-driver/history',
    { params: cleanParams }
  );
  return res.data.data;
}

export async function getDriverEarningsStats(params?: {
  period?: EarningsPeriod;
  date?: string;
}): Promise<DriverEarningsStatsResponse> {
  const cleanParams: Record<string, string> = {
    period: params?.period ?? 'MONTH',
  };
  if (params?.date) {
    cleanParams.date = params.date;
  }
  const res = await coreApiClient.get<ApiResponse<DriverEarningsStatsResponse>>(
    '/billing/wallet/driver-earnings-stats',
    { params: cleanParams }
  );
  return res.data.data;
}

export async function withdrawWallet(
  payload: WithdrawWalletRequest
): Promise<WalletTransactionResponse> {
  const res = await coreApiClient.post<ApiResponse<WalletTransactionResponse>>(
    '/billing/wallet/withdraw',
    payload
  );
  return res.data.data;
}

export async function updateWalletBank(
  bankName: string,
  bankAccountNumber: string,
  bankAccountHolder: string
): Promise<WalletResponse> {
  const res = await coreApiClient.put<ApiResponse<WalletResponse>>('/billing/wallet/bank', null, {
    params: { bankName, bankAccountNumber, bankAccountHolder },
  });
  return res.data.data;
}

export async function getWalletTransactions(
  page: number = 0,
  size: number = 25
): Promise<PageResponse<WalletTransactionResponse>> {
  const res = await coreApiClient.get<ApiResponse<PageResponse<WalletTransactionResponse>>>(
    '/billing/wallet/transactions',
    { params: { page, size } }
  );
  return res.data.data;
}

export async function getMyProfile(): Promise<EmployeeProfileDto> {
  const res = await coreApiClient.get<ApiResponse<EmployeeProfileDto>>('/staff/me/profile');
  return res.data.data;
}

export async function updateMyProfile(
  userId: number,
  payload: Partial<EmployeeProfileDto>
): Promise<EmployeeProfileDto> {
  const res = await coreApiClient.put<ApiResponse<EmployeeProfileDto>>(
    `/staff/${userId}/profile`,
    payload
  );
  return res.data.data;
}

// --- Go Dispatch REST Methods ---

export async function getWaitingOrders(
  lat?: number,
  lng?: number,
  radiusKm: number = 50
): Promise<WaitingOrderSummary[]> {
  const res = await dispatchApiClient.get<{ orders?: WaitingOrderSummary[] }>(
    '/api/v1/driver/waiting-orders',
    {
      params: {
        ...(typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : {}),
        radiusKm,
      },
    }
  );
  return Array.isArray(res.data?.orders) ? res.data.orders : [];
}

export async function getDemandHotspots(
  lat?: number,
  lng?: number,
  radiusKm: number = 20
): Promise<DemandHotspotZone[]> {
  const res = await dispatchApiClient.get<{ zones?: DemandHotspotZone[] }>(
    '/api/v1/driver/hotspots',
    {
      params: {
        ...(typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : {}),
        radiusKm,
      },
    }
  );
  return Array.isArray(res.data?.zones) ? res.data.zones : [];
}

export async function claimWaitingOrder(orderId: number): Promise<{
  order?: Record<string, unknown>;
  offer?: Record<string, unknown>;
}> {
  const res = await dispatchApiClient.post<{
    order?: Record<string, unknown>;
    offer?: Record<string, unknown>;
  }>(`/api/v1/driver/orders/${orderId}/claim`);
  return res.data;
}

export async function getActiveInstantDriverOrder(): Promise<DriverOrderHistoryItem | null> {
  const res = await coreApiClient.get<ApiResponse<DriverOrderHistoryItem | null>>(
    '/orders/instant-driver/active'
  );
  return res.data.data ?? null;
}

export async function cancelDriverOrder(
  orderId: number,
  reason: string
): Promise<DriverCancelOrderResponse> {
  const res = await dispatchApiClient.post<DriverCancelOrderResponse>(
    `/api/v1/driver/orders/${orderId}/cancel`,
    { reason: reason.trim() }
  );
  return res.data;
}

export async function pickupOrder(orderId: number): Promise<unknown> {
  const res = await dispatchApiClient.post(`/api/v1/driver/orders/${orderId}/pickup`);
  return res.data;
}

export async function completeOrder(
  orderId: number,
  payload: CompleteOrderPodRequest
): Promise<unknown> {
  const res = await dispatchApiClient.post(
    `/api/v1/driver/orders/${orderId}/complete`,
    payload
  );
  return res.data;
}

export async function initiateReturnOrder(
  orderId: number,
  payload: InitiateReturnOrderRequest
): Promise<unknown> {
  const res = await dispatchApiClient.post(
    `/api/v1/driver/orders/${orderId}/return-initiate`,
    payload
  );
  return res.data;
}

export async function completeReturnOrder(
  orderId: number,
  payload: CompleteReturnOrderRequest
): Promise<unknown> {
  const res = await dispatchApiClient.post(
    `/api/v1/driver/orders/${orderId}/return-complete`,
    payload
  );
  return res.data;
}

export async function getRoute(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): Promise<DispatchRouteResponse> {
  const res = await dispatchApiClient.get<DispatchRouteResponse>('/api/v1/dispatch/route', {
    params: { originLat, originLng, destLat, destLng },
  });
  return res.data;
}

export async function getInstantDriverTodayAttendance(): Promise<InstantDriverAttendanceDto | null> {
  const res = await coreApiClient.get<ApiResponse<InstantDriverAttendanceDto | null>>(
    '/attendance/instant-driver/today'
  );
  return res.data.data ?? null;
}

export async function getAttendanceLivenessChallenge(): Promise<LivenessChallengeResponse> {
  const res = await coreApiClient.get<ApiResponse<LivenessChallengeResponse>>(
    '/attendance/liveness/challenge'
  );
  return res.data.data;
}

export async function submitInstantDriverFaceCheckIn(payload: {
  photoBase64: string;
  lat: number;
  lng: number;
  livenessChallengeId?: string;
  livenessFrames?: string[];
  notes?: string;
}): Promise<InstantDriverAttendanceDto> {
  const res = await coreApiClient.post<ApiResponse<InstantDriverAttendanceDto>>(
    '/attendance/instant-driver/check-in',
    payload
  );
  return res.data.data;
}

export async function uploadMediaImage(
  uri: string,
  category: 'pod' | 'signature' | 'driver-docs' | 'mobile' = 'mobile',
  isPublicDriverDoc = false,
  base64Data?: string | null
): Promise<string> {
  // Prefer JSON base64 async upload for authenticated driver flows (POD / return) to bypass Android FormData/Axios boundary quirks
  if (base64Data && base64Data.trim().length > 0 && !isPublicDriverDoc) {
    try {
      const b64Res = await coreApiClient.post<ApiResponse<{ url: string }>>(
        '/media/upload-base64-async',
        { base64Data: base64Data.trim(), category },
        { timeout: 30000 }
      );
      const b64Url = b64Res.data?.data?.url;
      if (b64Url) {
        return b64Url;
      }
    } catch (b64Err) {
      const status = (b64Err as { response?: { status?: number } })?.response?.status;
      if (status && status !== 404 && status !== 405) {
        throw b64Err;
      }
    }
  }

  const rawTail = uri.split('/').pop()?.split('?')[0] || '';
  const match = /\.(jpg|jpeg|png|webp|gif)$/i.exec(rawTail);
  const ext = match ? match[1].toLowerCase() : 'jpg';
  const safeExt = ext === 'jpeg' ? 'jpg' : ext;
  const filename = match ? rawTail : `photo_${Date.now()}.${safeExt}`;
  const mimeType =
    safeExt === 'png' ? 'image/png' : safeExt === 'webp' ? 'image/webp' : 'image/jpeg';

  const formData = new FormData();
  formData.append('file', {
    uri,
    name: filename,
    type: mimeType,
  } as unknown as Blob);

  const asyncEndpoint = isPublicDriverDoc
    ? '/media/upload-driver-doc-async'
    : `/media/upload-async?category=${encodeURIComponent(category)}`;
  const syncEndpoint = isPublicDriverDoc
    ? '/media/upload-driver-doc'
    : `/media/upload?category=${encodeURIComponent(category)}`;

  const baseUrl = resolveApiBaseUrl();

  const sendWithNativeFetch = async (
    endpoint: string,
    hasRetriedAuth = false
  ): Promise<string | undefined> => {
    const activeToken = await getAccessToken();
    const headers: Record<string, string> = {};
    if (activeToken && !isPublicDriverDoc) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
    const resp = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (resp.status === 401 && !isPublicDriverDoc && !hasRetriedAuth) {
      try {
        const refreshedToken = await refreshAccessTokenSingleFlight(baseUrl, activeToken);
        if (refreshedToken) {
          return sendWithNativeFetch(endpoint, true);
        }
      } catch {
        // Fall through to clear auth storage and propagate failure
      }
      await clearAuthStorage();
      onUnauthorizedCallback?.();
    }
    const text = await resp.text();
    let parsed: ApiResponse<{ url: string }> | null = null;
    try {
      parsed = JSON.parse(text) as ApiResponse<{ url: string }>;
    } catch {
      parsed = null;
    }
    if (!resp.ok) {
      const errObj = new Error(parsed?.message || `Upload thất bại (${resp.status})`) as Error & {
        status?: number;
      };
      errObj.status = resp.status;
      throw errObj;
    }
    return parsed?.data?.url;
  };

  let uploadedUrl: string | undefined;
  try {
    uploadedUrl = await sendWithNativeFetch(asyncEndpoint);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 404 || status === 405) {
      uploadedUrl = await sendWithNativeFetch(syncEndpoint);
    } else {
      throw err;
    }
  }

  if (!uploadedUrl) {
    throw new Error('Không nhận được đường dẫn ảnh Cloudinary từ máy chủ.');
  }
  return uploadedUrl;
}

export function extractApiErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi kết nối'): string {
  const anyErr = err as { response?: { data?: { message?: string; error?: string } }; message?: string };
  const rawMsg =
    anyErr?.response?.data?.message ||
    anyErr?.response?.data?.error ||
    anyErr?.message ||
    fallback;
  if (rawMsg === 'Network Error') {
    return `Network Error (${resolveApiBaseUrl()}) - Kiểm tra kết nối Internet hoặc máy chủ API`;
  }
  return rawMsg;
}
