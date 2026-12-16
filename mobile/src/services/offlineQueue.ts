import AsyncStorage from '@react-native-async-storage/async-storage';

const OFFLINE_QUEUE_KEY = 'rkp_offline_queue_v1';

export type OfflineActionType = 'COMPLETE_DELIVERY' | 'SCAN_PICKUP' | 'DELIVERY_FAILURE';

export interface OfflineQueueItem<T = any> {
  id: string;
  action: OfflineActionType;
  payload: T;
  createdAt: string;
  retryCount: number;
  lastError?: string;
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

let queueStorage: KeyValueStorage = AsyncStorage;

export function setOfflineQueueStorage(custom: KeyValueStorage) {
  queueStorage = custom;
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  const raw = await queueStorage.getItem(OFFLINE_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineAction<T>(action: OfflineActionType, payload: T): Promise<OfflineQueueItem<T>> {
  const current = await getOfflineQueue();
  const entry: OfflineQueueItem<T> = {
    id: `${action}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    action,
    payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  };
  current.push(entry);
  await queueStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(current));
  return entry;
}

export async function flushOfflineQueue(
  executor: (item: OfflineQueueItem) => Promise<void>
): Promise<{ succeeded: number; failed: number; remaining: OfflineQueueItem[] }> {
  const items = await getOfflineQueue();
  if (items.length === 0) {
    return { succeeded: 0, failed: 0, remaining: [] };
  }

  let succeeded = 0;
  let failed = 0;
  const remaining: OfflineQueueItem[] = [];

  for (const item of items) {
    try {
      await executor(item);
      succeeded++;
    } catch (err: any) {
      failed++;
      remaining.push({
        ...item,
        retryCount: item.retryCount + 1,
        lastError: err?.message || 'Network sync error',
      });
    }
  }

  await queueStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return { succeeded, failed, remaining };
}
