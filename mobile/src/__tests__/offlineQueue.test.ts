import {
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueue,
  setOfflineQueueStorage,
} from '../services/offlineQueue';

describe('offlineQueue sync engine', () => {
  const mem = new Map<string, string>();

  beforeEach(() => {
    mem.clear();
    setOfflineQueueStorage({
      getItem: async (k) => mem.get(k) ?? null,
      setItem: async (k, v) => {
        mem.set(k, v);
      },
    });
  });

  it('queues actions and flushes succeeded ones while retaining failures for retry', async () => {
    await enqueueOfflineAction('COMPLETE_DELIVERY', { trackingCode: 'RKP001' });
    await enqueueOfflineAction('COMPLETE_DELIVERY', { trackingCode: 'RKP002' });

    expect((await getOfflineQueue()).length).toBe(2);

    const res = await flushOfflineQueue(async (item) => {
      if (item.payload.trackingCode === 'RKP002') {
        throw new Error('Temporary 503');
      }
    });

    expect(res.succeeded).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.remaining.length).toBe(1);
    expect(res.remaining[0].payload.trackingCode).toBe('RKP002');
    expect(res.remaining[0].retryCount).toBe(1);
  });
});
