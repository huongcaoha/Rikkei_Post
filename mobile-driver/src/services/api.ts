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
  DriverActiveOrdersResponse,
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
  OrderChatMessage,
  OrderChatSession,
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

export async function getActiveInstantDriverOrders(): Promise<DriverActiveOrdersResponse> {
  const res = await coreApiClient.get<ApiResponse<DriverActiveOrdersResponse>>(
    '/orders/instant-driver/active-list'
  );
  return (
    res.data.data ?? {
      orders: [],
      activeCount: 0,
      maxActiveOrders: 1,
    }
  );
}

export async function getOrderChatSession(trackingCode: string): Promise<OrderChatSession> {
  const res = await coreApiClient.get<ApiResponse<OrderChatSession>>(
    `/orders/${encodeURIComponent(trackingCode)}/chat`
  );
  return res.data.data;
}

export async function sendOrderChatMessage(
  trackingCode: string,
  content: string
): Promise<OrderChatMessage> {
  const res = await coreApiClient.post<ApiResponse<OrderChatMessage>>(
    `/orders/${encodeURIComponent(trackingCode)}/chat/messages`,
    { content: content.trim() }
  );
  return res.data.data;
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

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 30000;

export function decodeBase64ToUint8Array(rawBase64: string): Uint8Array {
  const trimmed = rawBase64.trim();
  const commaIdx = trimmed.indexOf(',');
  const stripped =
    trimmed.startsWith('data:') && commaIdx !== -1 ? trimmed.slice(commaIdx + 1) : trimmed;
  const clean = stripped.replace(/[\r\n\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) {
    return new Uint8Array(0);
  }
  const normalized = clean.length % 4 === 0 ? clean : clean + '='.repeat(4 - (clean.length % 4));
  const len = normalized.length;
  let padding = 0;
  if (normalized.endsWith('==')) padding = 2;
  else if (normalized.endsWith('=')) padding = 1;

  const byteLength = Math.floor((len * 3) / 4) - padding;
  if (byteLength <= 0) {
    return new Uint8Array(0);
  }

  const bytes = new Uint8Array(byteLength);
  let outIdx = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(normalized[i] || 'A');
    const c2 = BASE64_ALPHABET.indexOf(normalized[i + 1] || 'A');
    const c3 = normalized[i + 2] === '=' ? 0 : BASE64_ALPHABET.indexOf(normalized[i + 2] || 'A');
    const c4 = normalized[i + 3] === '=' ? 0 : BASE64_ALPHABET.indexOf(normalized[i + 3] || 'A');
    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) {
      throw new Error('Dữ liệu ảnh base64 không hợp lệ.');
    }
    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (outIdx < byteLength) bytes[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < byteLength) bytes[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < byteLength) bytes[outIdx++] = triple & 0xff;
  }
  return bytes;
}

function resolveImageMimeAndFilename(
  uri: string,
  base64Data?: string | null
): { mimeType: string; safeExt: string; filename: string } {
  const b64Trimmed = base64Data?.trimStart() || '';
  const uriTrimmed = uri.trimStart();
  const dataHeaderSource = b64Trimmed.startsWith('data:')
    ? b64Trimmed
    : uriTrimmed.startsWith('data:')
      ? uriTrimmed
      : '';

  const dataMimeMatch = /^data:image\/(jpeg|jpg|png|webp|gif)\s*(?:;|,)/i.exec(dataHeaderSource);
  const rawTail = uriTrimmed.startsWith('data:') ? '' : uri.split('/').pop()?.split('?')[0] || '';
  const urlExtMatch = /\.(jpg|jpeg|png|webp|gif)$/i.exec(rawTail);

  let ext = 'jpg';
  if (dataMimeMatch) {
    ext = dataMimeMatch[1].toLowerCase();
  } else if (urlExtMatch) {
    ext = urlExtMatch[1].toLowerCase();
  }

  const safeExt = ext === 'jpeg' ? 'jpg' : ext;
  const mimeType =
    safeExt === 'png'
      ? 'image/png'
      : safeExt === 'webp'
        ? 'image/webp'
        : safeExt === 'gif'
          ? 'image/gif'
          : 'image/jpeg';

  const filename =
    !dataMimeMatch && urlExtMatch && rawTail ? rawTail : `photo_${Date.now()}.${safeExt}`;

  return { mimeType, safeExt, filename };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = UPLOAD_TIMEOUT_MS
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('Quá thời gian tải ảnh lên máy chủ (30 giây), vui lòng thử lại.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function uploadMediaImage(
  uri: string,
  category: 'pod' | 'signature' | 'driver-docs' | 'mobile' = 'mobile',
  isPublicDriverDoc = false,
  base64Data?: string | null
): Promise<string> {
  const trimmedBase64 = base64Data?.trim() || '';
  const uriTrimmed = uri.trim();
  const effectiveBase64 =
    trimmedBase64.length > 0
      ? trimmedBase64
      : uriTrimmed.startsWith('data:') && uriTrimmed.includes(';base64,')
        ? uriTrimmed
        : '';

  let decodedBytes: Uint8Array | null = null;
  if (effectiveBase64) {
    decodedBytes = decodeBase64ToUint8Array(effectiveBase64);
    if (decodedBytes.length === 0) {
      throw new Error('Dữ liệu ảnh trống, vui lòng chọn lại ảnh.');
    }
    if (decodedBytes.length > MAX_UPLOAD_IMAGE_BYTES) {
      throw new Error('Dung lượng ảnh vượt quá giới hạn tối đa 10MB, vui lòng chọn ảnh nhỏ hơn.');
    }
  }

  // Prefer JSON base64 async upload for authenticated driver flows (POD / return) to bypass Android FormData/Axios boundary quirks
  if (trimmedBase64.length > 0 && !isPublicDriverDoc) {
    try {
      const b64Res = await coreApiClient.post<ApiResponse<{ url: string }>>(
        '/media/upload-base64-async',
        { base64Data: trimmedBase64, category },
        { timeout: UPLOAD_TIMEOUT_MS }
      );
      const b64Url = b64Res.data?.data?.url;
      if (b64Url) {
        return b64Url;
      }
    } catch (b64Err) {
      const status = (b64Err as { response?: { status?: number } })?.response?.status;
      if (status !== 404 && status !== 405) {
        throw b64Err;
      }
    }
  }

  const { mimeType, filename } = resolveImageMimeAndFilename(uri, base64Data);

  const asyncEndpoint = isPublicDriverDoc
    ? '/media/upload-driver-doc-async'
    : `/media/upload-async?category=${encodeURIComponent(category)}`;
  const syncEndpoint = isPublicDriverDoc
    ? '/media/upload-driver-doc'
    : `/media/upload?category=${encodeURIComponent(category)}`;

  const baseUrl = resolveApiBaseUrl();

  const parseUploadResponse = (status: number, text: string): string | undefined => {
    let parsed: ApiResponse<{ url: string }> | null = null;
    try {
      parsed = JSON.parse(text) as ApiResponse<{ url: string }>;
    } catch {
      parsed = null;
    }
    if (status < 200 || status >= 300) {
      const errObj = new Error(parsed?.message || `Upload thất bại (${status})`) as Error & {
        status?: number;
      };
      errObj.status = status;
      throw errObj;
    }
    return parsed?.data?.url;
  };

  let cachedWebBlob: Blob | null = null;
  const resolveFormData = async (): Promise<FormData> => {
    const formData = new FormData();
    if (decodedBytes) {
      if (Platform.OS === 'web') {
        const blob = new Blob([decodedBytes.slice()], { type: mimeType });
        formData.append('file', blob, filename);
      } else {
        const partBytes = decodedBytes;
        formData.append(
          'file',
          {
            name: filename,
            type: mimeType,
            bytes: async () => partBytes,
          } as unknown as Blob
        );
      }
      return formData;
    }

    if (Platform.OS === 'web') {
      if (!cachedWebBlob) {
        const uriResp = await fetchWithTimeout(uri);
        if (!uriResp.ok) {
          throw new Error('Không thể đọc dữ liệu ảnh từ trình duyệt.');
        }
        const rawBlob = await uriResp.blob();
        if (rawBlob.size > MAX_UPLOAD_IMAGE_BYTES) {
          throw new Error(
            'Dung lượng ảnh vượt quá giới hạn tối đa 10MB, vui lòng chọn ảnh nhỏ hơn.'
          );
        }
        cachedWebBlob = rawBlob.type ? rawBlob : new Blob([rawBlob], { type: mimeType });
      }
      formData.append('file', cachedWebBlob, filename);
      return formData;
    }

    formData.append('file', {
      uri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);
    return formData;
  };

  const sendWithFetch = async (
    endpoint: string,
    hasRetriedAuth = false
  ): Promise<string | undefined> => {
    const formData = await resolveFormData();
    const activeToken = await getAccessToken();
    const headers: Record<string, string> = {};
    if (activeToken && !isPublicDriverDoc) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
    const resp = await fetchWithTimeout(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (resp.status === 401 && !isPublicDriverDoc && !hasRetriedAuth) {
      try {
        const refreshedToken = await refreshAccessTokenSingleFlight(baseUrl, activeToken);
        if (refreshedToken) {
          return sendWithFetch(endpoint, true);
        }
      } catch {
        // Fall through to clear auth storage and propagate failure
      }
      await clearAuthStorage();
      onUnauthorizedCallback?.();
    }
    const text = await resp.text();
    return parseUploadResponse(resp.status, text);
  };

  const sendWithNativeXhr = async (
    endpoint: string,
    hasRetriedAuth = false
  ): Promise<string | undefined> => {
    const formData = await resolveFormData();
    const activeToken = await getAccessToken();
    const result = await new Promise<{ status: number; responseText: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${baseUrl}${endpoint}`);
      xhr.timeout = UPLOAD_TIMEOUT_MS;
      if (activeToken && !isPublicDriverDoc) {
        xhr.setRequestHeader('Authorization', `Bearer ${activeToken}`);
      }
      xhr.onload = () => {
        resolve({ status: xhr.status, responseText: xhr.responseText || '' });
      };
      xhr.onerror = () => {
        reject(new Error('Network Error'));
      };
      xhr.ontimeout = () => {
        reject(new Error('Quá thời gian tải ảnh lên máy chủ (30 giây), vui lòng thử lại.'));
      };
      xhr.send(formData as unknown as XMLHttpRequestBodyInit);
    });

    if (result.status === 401 && !isPublicDriverDoc && !hasRetriedAuth) {
      try {
        const refreshedToken = await refreshAccessTokenSingleFlight(baseUrl, activeToken);
        if (refreshedToken) {
          return sendWithNativeXhr(endpoint, true);
        }
      } catch {
        // Fall through to clear auth storage and propagate failure
      }
      await clearAuthStorage();
      onUnauthorizedCallback?.();
    }

    return parseUploadResponse(result.status, result.responseText);
  };

  const useNativeXhr =
    !decodedBytes && Platform.OS !== 'web' && typeof XMLHttpRequest !== 'undefined';
  const sender = useNativeXhr ? sendWithNativeXhr : sendWithFetch;

  let uploadedUrl: string | undefined;
  try {
    uploadedUrl = await sender(asyncEndpoint);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 404 || status === 405) {
      uploadedUrl = await sender(syncEndpoint);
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
