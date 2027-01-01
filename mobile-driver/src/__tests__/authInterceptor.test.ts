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
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { Platform } from 'react-native';
import {
  coreApiClient,
  decodeBase64ToUint8Array,
  dispatchApiClient,
  safeAsyncCall,
  setOnUnauthorizedListener,
  uploadMediaImage,
} from '../services/api';
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  setTokenStorageBackend,
} from '../services/tokenStorage';
import { DriverWsClient } from '../services/wsClient';

function loadRealExpoConvertFormData(): {
  convertFormDataAsync: (
    formData: FormData,
    boundary?: string
  ) => Promise<{ body: Uint8Array; boundary: string }>;
} {
  const loadTsModule = (filePath: string, customRequire: (id: string) => unknown) => {
    const source = fs.readFileSync(filePath, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    });
    const mod = { exports: {} as Record<string, unknown> };
    const fn = new Function('exports', 'require', 'module', outputText);
    fn(mod.exports, customRequire, mod);
    return mod.exports;
  };

  const expoSrcRoot = path.resolve(__dirname, '../../node_modules/expo/src');
  const blobUtilsMod = loadTsModule(path.join(expoSrcRoot, 'utils/blobUtils.ts'), require);
  return loadTsModule(path.join(expoSrcRoot, 'winter/fetch/convertFormData.ts'), (id) => {
    if (id.endsWith('blobUtils')) return blobUtilsMod;
    return require(id);
  }) as {
    convertFormDataAsync: (
      formData: FormData,
      boundary?: string
    ) => Promise<{ body: Uint8Array; boundary: string }>;
  };
}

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

  it('refreshes expired token on 401 and retries POD photo upload in uploadMediaImage', async () => {
    const postSpy = jest.spyOn(axios, 'post').mockResolvedValue({
      status: 200,
      data: {
        data: {
          accessToken: 'fresh-upload-token',
          refreshToken: 'refresh-token-v2',
          userId: 10,
          username: '0901234567',
          fullName: 'Nguyen Van Driver',
          roles: ['ROLE_INSTANT_DRIVER'],
        },
      },
    } as AxiosResponse);

    const fetchMock = jest.fn(async (_url: string, init?: { headers?: Record<string, string> }) => {
      const authHeader = init?.headers?.Authorization;
      if (authHeader === 'Bearer fresh-upload-token') {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ data: { url: 'https://cdn.example.com/pod-final.jpg' } }),
        };
      }
      return {
        ok: false,
        status: 401,
        text: async () => JSON.stringify({ message: 'Unauthorized' }),
      };
    });

    const originalFetch = globalThis.fetch;
    const originalFormData = globalThis.FormData;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
    (globalThis as unknown as { FormData: unknown }).FormData = class MockFormData {
      append() {}
    };

    try {
      const uploadedUrl = await uploadMediaImage('file:///tmp/pod.jpg', 'pod', false);
      expect(uploadedUrl).toBe('https://cdn.example.com/pod-final.jpg');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(await getAccessToken()).toBe('fresh-upload-token');
    } finally {
      postSpy.mockRestore();
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
      (globalThis as unknown as { FormData: unknown }).FormData = originalFormData;
    }
  });

  it('serializes public driver-doc base64 upload via real Expo convertFormDataAsync without Unsupported FormDataPart implementation', async () => {
    const { convertFormDataAsync } = loadRealExpoConvertFormData();

    // 1x1 PNG pixel in base64
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    let capturedSerializedBody = '';
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> | undefined;

    class IterableFormData {
      private parts: [string, unknown, string?][] = [];
      append(name: string, value: unknown, filename?: string) {
        this.parts.push([name, value, filename]);
      }
      *entries() {
        for (const [name, value] of this.parts) {
          yield [name, value];
        }
      }
    }

    // Confirm real Expo convertFormDataAsync indeed rejects legacy RN { uri, name, type } parts
    const legacyFormData = new IterableFormData();
    legacyFormData.append('file', { uri: 'file:///tmp/old.jpg', name: 'old.jpg', type: 'image/jpeg' });
    await expect(convertFormDataAsync(legacyFormData as unknown as FormData)).rejects.toThrow(
      'Unsupported FormDataPart implementation'
    );

    const fetchMock = jest.fn(
      async (url: string, init?: { headers?: Record<string, string>; body?: FormData }) => {
        capturedUrl = url;
        capturedHeaders = init?.headers;
        // Run the REAL Expo SDK 58 Winter fetch FormData serializer
        const converted = await convertFormDataAsync(init?.body as FormData);
        capturedSerializedBody = new TextDecoder().decode(converted.body);
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              data: { url: 'https://res.cloudinary.com/demo/image/upload/cccd-back.jpg' },
            }),
        };
      }
    );

    const originalFetch = globalThis.fetch;
    const originalFormData = globalThis.FormData;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
    (globalThis as unknown as { FormData: unknown }).FormData = IterableFormData;
    (Platform as { OS: string }).OS = 'android';

    try {
      const uploadedUrl = await uploadMediaImage(
        'file:///storage/emulated/0/DCIM/cccd-back.jpg',
        'driver-docs',
        true,
        pngBase64
      );

      expect(uploadedUrl).toBe('https://res.cloudinary.com/demo/image/upload/cccd-back.jpg');
      expect(capturedUrl).toContain('/media/upload-driver-doc-async');
      expect(capturedHeaders?.Authorization).toBeUndefined();
      expect(capturedSerializedBody).toContain('content-disposition: form-data; name="file"; filename="cccd-back.jpg"');
      expect(capturedSerializedBody).toContain('content-type: image/jpeg');
    } finally {
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
      (globalThis as unknown as { FormData: unknown }).FormData = originalFormData;
      (Platform as { OS: string }).OS = 'android';
    }
  });

  it('derives image/png and image/gif MIME types and filenames from data URI headers first', async () => {
    const capturedParts: { filename?: string; mime?: string }[] = [];

    class InspectFormData {
      append(_name: string, value: { name?: string; type?: string }) {
        capturedParts.push({ filename: value?.name, mime: value?.type });
      }
      entries() {
        return [].values();
      }
    }

    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({ data: { url: 'https://res.cloudinary.com/demo/image/upload/doc.png' } }),
    }));

    const originalFetch = globalThis.fetch;
    const originalFormData = globalThis.FormData;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
    (globalThis as unknown as { FormData: unknown }).FormData = InspectFormData;
    (Platform as { OS: string }).OS = 'android';

    try {
      await uploadMediaImage(
        'data:image/png;base64,iVBORw0KGgo=',
        'driver-docs',
        true
      );
      await uploadMediaImage(
        'file:///tmp/ignored-extension.jpg',
        'driver-docs',
        true,
        'data:image/gif;base64,R0lGODlhAQABAAAAACw='
      );

      expect(capturedParts[0].mime).toBe('image/png');
      expect(capturedParts[0].filename).toMatch(/\.png$/);
      expect(capturedParts[1].mime).toBe('image/gif');
      expect(capturedParts[1].filename).toMatch(/\.gif$/);
    } finally {
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
      (globalThis as unknown as { FormData: unknown }).FormData = originalFormData;
    }
  });

  it('uploads Blob on Platform.OS = web for both base64 and blob URI inputs', async () => {
    const appendedBlobs: { value: unknown; filename?: string }[] = [];

    class WebFormData {
      append(_name: string, value: unknown, filename?: string) {
        appendedBlobs.push({ value, filename });
      }
    }

    const fetchMock = jest.fn(async (url: string) => {
      if (url.startsWith('blob:')) {
        return {
          ok: true,
          status: 200,
          blob: async () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
        };
      }
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({ data: { url: 'https://res.cloudinary.com/demo/image/upload/web.webp' } }),
      };
    });

    const originalFetch = globalThis.fetch;
    const originalFormData = globalThis.FormData;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
    (globalThis as unknown as { FormData: unknown }).FormData = WebFormData;
    (Platform as { OS: string }).OS = 'web';

    try {
      const url1 = await uploadMediaImage(
        'blob:http://localhost:8081/123',
        'driver-docs',
        true,
        'data:image/webp;base64,UklGRh4AAABXRUJQ'
      );
      const url2 = await uploadMediaImage(
        'blob:http://localhost:8081/456',
        'driver-docs',
        true
      );

      expect(url1).toBe('https://res.cloudinary.com/demo/image/upload/web.webp');
      expect(url2).toBe('https://res.cloudinary.com/demo/image/upload/web.webp');
      expect(appendedBlobs).toHaveLength(2);
      expect(appendedBlobs[0].value).toBeInstanceOf(Blob);
      expect((appendedBlobs[0].value as Blob).type).toBe('image/webp');
      expect(appendedBlobs[0].filename).toMatch(/\.webp$/);
      expect(appendedBlobs[1].value).toBeInstanceOf(Blob);
    } finally {
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
      (globalThis as unknown as { FormData: unknown }).FormData = originalFormData;
      (Platform as { OS: string }).OS = 'android';
    }
  });

  it('rejects images larger than 10MB client-side before sending any upload request', async () => {
    const oversizedBytes = 10 * 1024 * 1024 + 3;
    const oversizedBase64 = Buffer.alloc(oversizedBytes, 0x41).toString('base64');
    const fetchMock = jest.fn();

    const originalFetch = globalThis.fetch;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;

    try {
      await expect(
        uploadMediaImage('file:///tmp/huge.jpg', 'driver-docs', true, oversizedBase64)
      ).rejects.toThrow('10MB');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(decodeBase64ToUint8Array('AQID').length).toBe(3);
    } finally {
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
    }
  });

  it('propagates network/timeout errors from /media/upload-base64-async immediately without duplicate multipart retry', async () => {
    const fetchMock = jest.fn();
    const originalFetch = globalThis.fetch;
    (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;

    const originalAdapter = coreApiClient.defaults.adapter;
    const timeoutErr = new Error('timeout of 30000ms exceeded');
    const base64Adapter: AxiosAdapter = async () => {
      throw timeoutErr;
    };
    coreApiClient.defaults.adapter = base64Adapter;

    try {
      await expect(
        uploadMediaImage('file:///tmp/pod.jpg', 'pod', false, 'AQIDBA==')
      ).rejects.toThrow('timeout of 30000ms exceeded');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      coreApiClient.defaults.adapter = originalAdapter;
      (globalThis as unknown as { fetch: unknown }).fetch = originalFetch;
    }
  });
});

describe('DriverWsClient async token refresh & cancellation guards (MD-3)', () => {
  it('reads refreshed access token on reconnect and aborts cleanly if disconnect() is called while awaiting token', async () => {
    jest.useFakeTimers();

    const createdSockets: Array<{
      url: string;
      readyState: number;
      onopen: (() => void) | null;
      onclose: (() => void) | null;
      onerror: (() => void) | null;
      onmessage: ((e: { data: string }) => void) | null;
      close: jest.Mock;
      send: jest.Mock;
    }> = [];

    class MockWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = MockWebSocket.CONNECTING;
      onopen: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      close = jest.fn(() => {
        this.readyState = MockWebSocket.CLOSED;
      });
      send = jest.fn();
      constructor(public url: string) {
        createdSockets.push(this);
      }
    }

    const originalWebSocket = globalThis.WebSocket;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = MockWebSocket;

    try {
      // 1. Token refresh on reconnect
      let currentToken = 'token-initial';
      const client = new DriverWsClient(async () => currentToken);

      client.connect('token-initial');
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(1);
      expect(createdSockets[0].url).toContain('token=token-initial');

      // Rotate token and simulate socket drop -> reconnect should pick up rotated token
      currentToken = 'token-refreshed';
      createdSockets[0].readyState = MockWebSocket.CLOSED;
      createdSockets[0].onclose?.();

      jest.advanceTimersByTime(2000);
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(2);
      expect(createdSockets[1].url).toContain('token=token-refreshed');
      client.disconnect();

      // 2. Disconnect cancellation while token lookup is pending
      let resolvePendingToken!: (val: string | null) => void;
      const pendingClient = new DriverWsClient(
        () =>
          new Promise<string | null>((resolve) => {
            resolvePendingToken = resolve;
          })
      );
      pendingClient.connect('token-1');
      // Concurrent connect while openSocket is awaiting must not spawn duplicate sockets
      pendingClient.connect('token-1');
      pendingClient.disconnect();

      resolvePendingToken('token-1');
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(2);
    } finally {
      jest.useRealTimers();
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = originalWebSocket;
    }
  });

  it('ignores stale socket.onclose after disconnect() followed immediately by connect(newToken)', async () => {
    jest.useFakeTimers();

    const createdSockets: Array<{
      url: string;
      readyState: number;
      onopen: (() => void) | null;
      onclose: (() => void) | null;
      onerror: (() => void) | null;
      onmessage: ((e: { data: string }) => void) | null;
      close: jest.Mock;
      send: jest.Mock;
    }> = [];

    class MockWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = MockWebSocket.CONNECTING;
      onopen: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      close = jest.fn(() => {
        this.readyState = MockWebSocket.CLOSED;
      });
      send = jest.fn();
      constructor(public url: string) {
        createdSockets.push(this);
      }
    }

    const originalWebSocket = globalThis.WebSocket;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = MockWebSocket;

    try {
      let currentToken = 'tok-1';
      const client = new DriverWsClient(async () => currentToken);

      client.connect('tok-1');
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(1);
      const staleSocket = createdSockets[0];
      const capturedStaleOnClose = staleSocket.onclose;
      expect(capturedStaleOnClose).toBeTruthy();

      // Disconnect then immediately connect with new token before stale socket fires async onclose
      currentToken = 'tok-2';
      client.disconnect();
      expect(staleSocket.onclose).toBeNull();

      client.connect('tok-2');
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(2);
      const activeSocket = createdSockets[1];
      activeSocket.readyState = MockWebSocket.OPEN;
      activeSocket.onopen?.();
      expect(client.getStatus()).toBe('CONNECTED');

      // Even if an external runtime invokes the previously captured stale onclose handler,
      // the active socket must remain CONNECTED and no reconnect should be scheduled.
      capturedStaleOnClose?.();
      expect(client.getStatus()).toBe('CONNECTED');

      jest.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
      expect(createdSockets).toHaveLength(2);
      expect(client.getStatus()).toBe('CONNECTED');

      client.disconnect();
    } finally {
      jest.useRealTimers();
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = originalWebSocket;
    }
  });
});
