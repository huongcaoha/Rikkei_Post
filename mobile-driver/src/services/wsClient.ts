import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { OrderChatMessage, OrderOfferPayload } from '../types';
import { getAccessToken } from './tokenStorage';

export type WsIncomingMessage =
  | { type: 'ORDER_OFFER'; payload: OrderOfferPayload }
  | { type: 'OFFER_EXPIRED'; orderId: number }
  | {
      type: 'OFFER_CONFIRMED';
      orderId: number;
      trackingCode?: string;
      order?: OrderOfferPayload;
    }
  | { type: 'OFFER_FAILED'; orderId: number; reason?: string }
  | { type: 'ORDER_CANCELLED'; orderId: number; reason?: string }
  | { type: 'DRIVER_LOCKED'; orderId?: number; reason?: string }
  | { type: 'WAITING_ORDERS_UPDATED' }
  | {
      type: 'ORDER_CHAT_MESSAGE';
      orderId: number;
      trackingCode?: string;
      chatOpen?: boolean;
      message?: OrderChatMessage;
    }
  | {
      type: 'ORDER_CHAT_CLOSED';
      orderId: number;
      trackingCode?: string;
      chatOpen?: boolean;
      closedReason?: string;
    };

export type WsConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED';

export function resolveDispatchWsUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_DISPATCH_WS_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;
  const expoHost = hostUri?.split(':')[0]?.trim();
  if (expoHost) {
    return `ws://${expoHost}:8085/ws/driver`;
  }
  if (Platform.OS === 'android') {
    return 'ws://10.0.2.2:8085/ws/driver';
  }
  return 'ws://localhost:8085/ws/driver';
}

type MessageListener = (msg: WsIncomingMessage) => void;
type StatusListener = (status: WsConnectionStatus) => void;

export class DriverWsClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private shouldStayConnected = false;
  private connectEpoch = 0;
  private openingPromise: Promise<void> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private status: WsConnectionStatus = 'DISCONNECTED';
  private messageListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();

  constructor(private readonly tokenGetter: () => Promise<string | null> = getAccessToken) {}

  getStatus(): WsConnectionStatus {
    return this.status;
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(next: WsConnectionStatus) {
    this.status = next;
    this.statusListeners.forEach((cb) => cb(next));
  }

  connect(token: string) {
    if (!token) return;
    this.token = token;
    this.shouldStayConnected = true;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.clearReconnectTimer();
    void this.openSocket();
  }

  private detachSocketHandlers(socket: WebSocket | null) {
    if (!socket) return;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
  }

  disconnect() {
    this.shouldStayConnected = false;
    this.connectEpoch += 1;
    this.openingPromise = null;
    this.clearReconnectTimer();
    this.reconnectAttempt = 0;
    if (this.ws) {
      const existing = this.ws;
      this.ws = null;
      this.detachSocketHandlers(existing);
      try {
        existing.close(1000, 'Driver went offline');
      } catch {
        // ignore close error
      }
    }
    this.setStatus('DISCONNECTED');
  }

  sendGpsPing(lat: number, lng: number, online: boolean = true): boolean {
    return this.sendJson({
      type: 'GPS_PING',
      lat,
      lng,
      online,
    });
  }

  sendOfferResponse(orderId: number, accepted: boolean): boolean {
    return this.sendJson({
      type: 'OFFER_RESPONSE',
      orderId,
      accepted,
    });
  }

  private sendJson(payload: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  private openSocket(): Promise<void> {
    if (this.openingPromise) {
      return this.openingPromise;
    }
    if (!this.shouldStayConnected) {
      return Promise.resolve();
    }

    const epoch = this.connectEpoch;
    const run = (async () => {
      let latestToken: string | null = null;
      try {
        latestToken = await this.tokenGetter();
      } catch {
        latestToken = null;
      }

      if (!this.shouldStayConnected || this.connectEpoch !== epoch) {
        return;
      }

      const activeToken =
        latestToken && latestToken.trim().length > 0 ? latestToken.trim() : this.token;
      if (!activeToken) {
        return;
      }
      this.token = activeToken;

      if (
        this.ws &&
        (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      if (this.ws) {
        this.detachSocketHandlers(this.ws);
        this.ws = null;
      }

      this.setStatus('CONNECTING');

      const baseWsUrl = resolveDispatchWsUrl();
      const sep = baseWsUrl.includes('?') ? '&' : '?';
      const wsUrl = `${baseWsUrl}${sep}token=${encodeURIComponent(activeToken)}`;

      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.reconnectAttempt = 0;
        this.setStatus('CONNECTED');
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket) return;
        try {
          const raw = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (!raw || !raw.type) return;

          if (raw.type === 'ORDER_OFFER') {
            const offer: OrderOfferPayload = raw.payload ? raw.payload : raw;
            this.emitMessage({ type: 'ORDER_OFFER', payload: offer });
          } else if (raw.type === 'OFFER_EXPIRED') {
            this.emitMessage({ type: 'OFFER_EXPIRED', orderId: Number(raw.orderId) });
          } else if (raw.type === 'OFFER_CONFIRMED') {
            this.emitMessage({
              type: 'OFFER_CONFIRMED',
              orderId: Number(raw.orderId),
              trackingCode: raw.trackingCode,
              order: raw.order ? (raw.order as OrderOfferPayload) : undefined,
            });
          } else if (raw.type === 'OFFER_FAILED') {
            this.emitMessage({
              type: 'OFFER_FAILED',
              orderId: Number(raw.orderId),
              reason: raw.reason,
            });
          } else if (raw.type === 'ORDER_CANCELLED') {
            this.emitMessage({
              type: 'ORDER_CANCELLED',
              orderId: Number(raw.orderId),
              reason: raw.reason,
            });
          } else if (raw.type === 'DRIVER_LOCKED') {
            this.emitMessage({
              type: 'DRIVER_LOCKED',
              orderId: raw.orderId ? Number(raw.orderId) : undefined,
              reason: raw.reason,
            });
          } else if (raw.type === 'WAITING_ORDERS_UPDATED') {
            this.emitMessage({ type: 'WAITING_ORDERS_UPDATED' });
          } else if (raw.type === 'ORDER_CHAT_MESSAGE') {
            this.emitMessage({
              type: 'ORDER_CHAT_MESSAGE',
              orderId: Number(raw.orderId),
              trackingCode: raw.trackingCode,
              chatOpen: typeof raw.chatOpen === 'boolean' ? raw.chatOpen : true,
              message: raw.message ? (raw.message as OrderChatMessage) : undefined,
            });
          } else if (raw.type === 'ORDER_CHAT_CLOSED') {
            this.emitMessage({
              type: 'ORDER_CHAT_CLOSED',
              orderId: Number(raw.orderId),
              trackingCode: raw.trackingCode,
              chatOpen: false,
              closedReason: raw.closedReason,
            });
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      socket.onerror = () => {
        if (this.ws !== socket) return;
        // onclose handles reconnect
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.ws = null;
        this.setStatus('DISCONNECTED');
        if (this.shouldStayConnected) {
          this.scheduleReconnect();
        }
      };
    })().finally(() => {
      if (this.connectEpoch === epoch) {
        this.openingPromise = null;
      }
    });

    this.openingPromise = run;
    return run;
  }

  private emitMessage(msg: WsIncomingMessage) {
    this.messageListeners.forEach((cb) => cb(msg));
  }

  private scheduleReconnect() {
    this.clearReconnectTimer();
    const delayMs = Math.min(15000, 1500 * Math.pow(1.5, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      if (this.shouldStayConnected) {
        void this.openSocket();
      }
    }, delayMs);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export const driverWsClient = new DriverWsClient();
