import { AppState, AppStateStatus } from 'react-native';
import { Client, IMessage, StompSubscription } from '@stomp/stompjs';
import { resolveWsUrl } from '../api/client';

export interface OrderRealtimeEvent {
  type?: string;
  trackingCode?: string;
  status?: string;
  message?: string;
  bagCode?: string;
  sealNumber?: string;
  driverName?: string;
  hubName?: string;
}

type EventListener = (event: OrderRealtimeEvent) => void;

class MobileWebSocketService {
  private client: Client | null = null;
  private readonly subscriptions = new Map<string, { stompSub?: StompSubscription; listeners: Set<EventListener> }>();
  private appStateSub: { remove: () => void } | null = null;

  connect() {
    if (this.client?.active) {
      return;
    }

    const client = new Client({
      brokerURL: resolveWsUrl(),
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      onConnect: () => {
        for (const [topic, entry] of this.subscriptions.entries()) {
          entry.stompSub = this.attachTopicSubscription(client, topic, entry.listeners);
        }
      },
      onStompError: (frame) => {
        console.warn('STOMP error:', frame.headers['message']);
      },
    });

    client.activate();
    this.client = client;

    if (!this.appStateSub) {
      this.appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
        if (state === 'active' && this.client && !this.client.connected) {
          this.client.activate();
        }
      });
    }
  }

  private attachTopicSubscription(client: Client, topic: string, listeners: Set<EventListener>): StompSubscription {
    return client.subscribe(topic, (msg: IMessage) => {
      try {
        const parsed = JSON.parse(msg.body) as OrderRealtimeEvent;
        listeners.forEach((cb) => cb(parsed));
      } catch {
        // Ignore malformed frame
      }
    });
  }

  subscribe(topic: string, listener: EventListener): () => void {
    this.connect();

    let entry = this.subscriptions.get(topic);
    if (!entry) {
      entry = { listeners: new Set() };
      this.subscriptions.set(topic, entry);
      if (this.client?.connected) {
        entry.stompSub = this.attachTopicSubscription(this.client, topic, entry.listeners);
      }
    }
    entry.listeners.add(listener);

    return () => {
      const target = this.subscriptions.get(topic);
      if (!target) return;
      target.listeners.delete(listener);
      if (target.listeners.size === 0) {
        target.stompSub?.unsubscribe();
        this.subscriptions.delete(topic);
      }
    };
  }

  disconnect() {
    this.appStateSub?.remove();
    this.appStateSub = null;
    this.subscriptions.clear();
    if (this.client) {
      this.client.deactivate();
      this.client = null;
    }
  }
}

export const webSocketService = new MobileWebSocketService();
