jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const mockPlatform = { OS: 'android' as 'android' | 'ios' | 'web' };
jest.mock('react-native', () => ({
  Platform: mockPlatform,
}));

import axios, { AxiosAdapter, AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import apiClient from '../api/client';
import { mediaApi } from '../api/endpoints';
import { getAccessToken, setTokens, setTokenStorageBackend } from '../api/tokenStorage';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeAxiosError(
  status: number,
  config: InternalAxiosRequestConfig,
  message = `Request failed with status code ${status}`
): AxiosError {
  return new AxiosError(message, String(status), config, {}, {
    status,
    statusText: String(status),
    data: { message },
    headers: {},
    config,
  } as AxiosResponse);
}

describe('mediaApi.uploadImageUri', () => {
  let store: Map<string, string>;
  let originalAdapter: AxiosAdapter | undefined;
  let originalBaseURL: string | undefined;
  let originalFetch: typeof globalThis.fetch;
  let originalXhr: typeof globalThis.XMLHttpRequest | undefined;
  let originalFormData: typeof globalThis.FormData;

  beforeEach(async () => {
    mockPlatform.OS = 'android';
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
    await setTokens('access-token-1', 'refresh-token-1');

    originalAdapter = apiClient.defaults.adapter as AxiosAdapter | undefined;
    originalBaseURL = apiClient.defaults.baseURL;
    apiClient.defaults.baseURL = 'https://rikkei-avatar.online/api/v1';

    originalFetch = globalThis.fetch;
    originalXhr = globalThis.XMLHttpRequest;
    originalFormData = globalThis.FormData;
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    apiClient.defaults.baseURL = originalBaseURL;
    globalThis.fetch = originalFetch;
    if (originalXhr === undefined) {
      delete (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest;
    } else {
      globalThis.XMLHttpRequest = originalXhr;
    }
    globalThis.FormData = originalFormData;
    jest.restoreAllMocks();
  });

  it('uses /media/upload-base64-async fast path when base64Data is provided', async () => {
    const capturedCalls: Array<{ url?: string; body?: any }> = [];
    apiClient.defaults.adapter = async (config) => {
      capturedCalls.push({
        url: config.url,
        body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
      });
      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: {
          success: true,
          data: { url: 'https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/pod_123.jpg' },
        },
      };
    };

    const url = await mediaApi.uploadImageUri('file:///tmp/pod.jpg', 'pod', TINY_PNG_BASE64);

    expect(url).toBe('https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/pod_123.jpg');
    expect(capturedCalls).toHaveLength(1);
    expect(capturedCalls[0].url).toBe('/media/upload-base64-async');
    expect(capturedCalls[0].body).toEqual({
      base64Data: TINY_PNG_BASE64,
      category: 'pod',
    });
  });

  it('supports data: URI and falls back on 404 to Expo bytes FormData on native without forcing Content-Type', async () => {
    const appendedParts: Array<{ key: string; value: any; filename?: string }> = [];
    class FakeFormData {
      append(key: string, value: any, filename?: string) {
        appendedParts.push({ key, value, filename });
      }
    }
    globalThis.FormData = FakeFormData as unknown as typeof FormData;

    apiClient.defaults.adapter = async (config) => {
      throw makeAxiosError(404, config);
    };

    const fetchCalls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls.push({ url: String(input), init });
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            data: { url: 'https://res.cloudinary.com/demo/image/upload/rikkei-post/return/ret.png' },
          }),
      } as Response;
    }) as unknown as typeof fetch;

    const url = await mediaApi.uploadImageUri(`data:image/png;base64,${TINY_PNG_BASE64}`, 'return');

    expect(url).toBe('https://res.cloudinary.com/demo/image/upload/rikkei-post/return/ret.png');
    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0].url).toBe('https://rikkei-avatar.online/api/v1/media/upload-async?category=return');
    const headers = fetchCalls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer access-token-1');
    expect(headers['Content-Type']).toBeUndefined();

    expect(appendedParts).toHaveLength(1);
    expect(appendedParts[0].key).toBe('file');
    expect(appendedParts[0].value.type).toBe('image/png');
    expect(appendedParts[0].value.name).toMatch(/\.png$/);
    expect(typeof appendedParts[0].value.bytes).toBe('function');
    const bytes = await appendedParts[0].value.bytes();
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(0);
  });

  it('fetches URI as Blob on Platform.OS === "web" and uploads multipart without [object Object]', async () => {
    mockPlatform.OS = 'web';
    const appendedParts: Array<{ key: string; value: any; filename?: string }> = [];
    class FakeFormData {
      append(key: string, value: any, filename?: string) {
        appendedParts.push({ key, value, filename });
      }
    }
    globalThis.FormData = FakeFormData as unknown as typeof FormData;

    const webBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(input);
      if (urlStr.startsWith('blob:')) {
        return {
          ok: true,
          status: 200,
          blob: async () => webBlob,
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            data: { url: 'https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/web.png' },
          }),
      } as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const url = await mediaApi.uploadImageUri('blob:https://rikkei-avatar.online/12345.png', 'pod');

    expect(url).toBe('https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/web.png');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(appendedParts).toHaveLength(1);
    expect(appendedParts[0].value).toBeInstanceOf(Blob);
    expect(appendedParts[0].filename).toBe('12345.png');
  });

  it('uploads native URI-only via XMLHttpRequest without Content-Type override, retries on 401 refresh, and falls back on 404', async () => {
    mockPlatform.OS = 'android';
    const appendedParts: Array<{ key: string; value: any }> = [];
    class FakeFormData {
      append(key: string, value: any) {
        appendedParts.push({ key, value });
      }
    }
    globalThis.FormData = FakeFormData as unknown as typeof FormData;

    const postSpy = jest.spyOn(axios, 'post').mockResolvedValueOnce({
      status: 200,
      data: {
        data: {
          accessToken: 'refreshed-access-token',
          refreshToken: 'refresh-token-2',
          userId: 1,
          username: 'shipper01',
          fullName: 'Shipper 01',
          roles: ['ROLE_SHIPPER'],
        },
      },
    } as AxiosResponse);

    const xhrLog: Array<{
      method: string;
      url: string;
      headers: Record<string, string>;
      timeout: number;
    }> = [];

    let attempt = 0;
    class MockXMLHttpRequest {
      status = 0;
      responseText = '';
      timeout = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      private method = '';
      private url = '';
      private headers: Record<string, string> = {};

      open(method: string, url: string) {
        this.method = method;
        this.url = url;
      }

      setRequestHeader(key: string, value: string) {
        this.headers[key] = value;
      }

      send(_body: any) {
        attempt += 1;
        xhrLog.push({
          method: this.method,
          url: this.url,
          headers: { ...this.headers },
          timeout: this.timeout,
        });
        if (attempt === 1) {
          this.status = 401;
          this.responseText = JSON.stringify({ message: 'Unauthorized' });
        } else if (attempt === 2) {
          this.status = 404;
          this.responseText = JSON.stringify({ message: 'Not Found' });
        } else {
          this.status = 200;
          this.responseText = JSON.stringify({
            success: true,
            data: { url: 'https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/native_xhr.jpg' },
          });
        }
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = MockXMLHttpRequest as unknown as typeof XMLHttpRequest;

    const url = await mediaApi.uploadImageUri('file:///storage/emulated/0/pod_photo.jpg', 'pod');

    expect(url).toBe('https://res.cloudinary.com/demo/image/upload/rikkei-post/pod/native_xhr.jpg');
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(await getAccessToken()).toBe('refreshed-access-token');
    expect(xhrLog).toHaveLength(3);

    expect(xhrLog[0].url).toBe('https://rikkei-avatar.online/api/v1/media/upload-async?category=pod');
    expect(xhrLog[0].headers.Authorization).toBe('Bearer access-token-1');
    expect(xhrLog[1].headers.Authorization).toBe('Bearer refreshed-access-token');
    expect(xhrLog[2].url).toBe('https://rikkei-avatar.online/api/v1/media/upload?category=pod');
    expect(xhrLog[2].headers.Authorization).toBe('Bearer refreshed-access-token');

    for (const entry of xhrLog) {
      expect(entry.timeout).toBe(30000);
      expect(Object.keys(entry.headers).map((k) => k.toLowerCase())).not.toContain('content-type');
    }

    expect(appendedParts[0].value).toEqual({
      uri: 'file:///storage/emulated/0/pod_photo.jpg',
      name: 'pod_photo.jpg',
      type: 'image/jpeg',
    });
  });

  it('rejects images larger than 10MB before uploading', async () => {
    const adapterSpy = jest.fn();
    apiClient.defaults.adapter = adapterSpy as unknown as AxiosAdapter;

    // Each 'QUFB' block decodes to 3 bytes ('AAA')
    const oversizedBase64 = 'QUFB'.repeat(Math.ceil((10 * 1024 * 1024) / 3) + 1);

    await expect(
      mediaApi.uploadImageUri('file:///tmp/huge.jpg', 'pod', oversizedBase64)
    ).rejects.toThrow(/10MB/);
    expect(adapterSpy).not.toHaveBeenCalled();

    mockPlatform.OS = 'web';
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      blob: async () => ({ size: 10 * 1024 * 1024 + 1 } as Blob),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(
      mediaApi.uploadImageUri('blob:https://rikkei-avatar.online/huge.jpg', 'pod')
    ).rejects.toThrow(/10MB/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('propagates backend errors instead of falling back to local file:// URI', async () => {
    apiClient.defaults.adapter = async (config) => {
      throw makeAxiosError(500, config, 'Cloudinary upload error');
    };

    await expect(
      mediaApi.uploadImageUri('file:///tmp/pod.jpg', 'pod', TINY_PNG_BASE64)
    ).rejects.toThrow(/500|Cloudinary/);
  });
});
