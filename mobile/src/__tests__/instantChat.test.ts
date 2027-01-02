import {
  applyIncomingChatWsEventToThreads,
  canOpenOrderChat,
  isOrderChatWritable,
  mergeOrderChatMessages,
} from '../utils/instantChat';
import { Order, OrderChatMessage, OrderChatSession, OrderChatThreadSummary } from '../types';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 401,
    trackingCode: 'RKPCHAT401',
    merchantId: 10,
    senderName: 'Shop Mây',
    senderPhone: '0901111111',
    senderAddress: '10 Hoàng Cầu',
    receiverName: 'Khách',
    receiverPhone: '0902222222',
    receiverAddress: '20 Láng Hạ',
    itemName: 'Đồ ăn',
    itemValue: 150000,
    actualWeightGram: 500,
    volumetricWeightGram: 500,
    billableWeightGram: 500,
    shippingFee: 25000,
    insuranceFee: 0,
    totalFee: 25000,
    codAmount: 150000,
    paymentParty: 'SENDER',
    serviceType: 'INSTANT',
    routingCode: 'INSTANT',
    currentStatus: 'PICKED_UP',
    deliveryAttempts: 1,
    instantDriverId: 22,
    createdAt: '2027-01-01T10:00:00Z',
    updatedAt: '2027-01-01T10:15:00Z',
    ...overrides,
  };
}

describe('instantChat helpers', () => {
  it('allows opening chat only for assigned INSTANT orders by authorized users', () => {
    expect(canOpenOrderChat(makeOrder(), 10, ['ROLE_MERCHANT'])).toBe(true);
    expect(canOpenOrderChat(makeOrder(), 99, ['ROLE_MERCHANT'])).toBe(false);
    expect(canOpenOrderChat(makeOrder(), 99, ['ROLE_SUPPORT'])).toBe(true);
    expect(canOpenOrderChat(makeOrder({ instantDriverId: undefined }), 10, ['ROLE_MERCHANT'])).toBe(false);
    expect(canOpenOrderChat(makeOrder({ serviceType: 'STANDARD' }), 10, ['ROLE_MERCHANT'])).toBe(false);
  });

  it('closes chat writability as soon as order is completed/returned/cancelled', () => {
    const active = makeOrder({ currentStatus: 'PICKED_UP' });
    const sessionOpen: Partial<OrderChatSession> = { chatOpen: true, chatAvailable: true };
    expect(isOrderChatWritable(active, sessionOpen, 10)).toBe(true);

    expect(isOrderChatWritable(makeOrder({ currentStatus: 'DELIVERED' }), sessionOpen, 10)).toBe(false);
    expect(isOrderChatWritable(makeOrder({ currentStatus: 'RETURNED' }), sessionOpen, 10)).toBe(false);
    expect(isOrderChatWritable(makeOrder({ currentStatus: 'CANCELLED' }), sessionOpen, 10)).toBe(false);
    expect(isOrderChatWritable(active, { chatOpen: false, chatAvailable: true }, 10)).toBe(false);
  });

  it('deduplicates and merges messages by id', () => {
    const m1: OrderChatMessage = {
      id: 1,
      orderId: 401,
      trackingCode: 'RKPCHAT401',
      senderUserId: 10,
      senderRole: 'SHOP',
      senderName: 'Shop',
      content: 'Hello',
      createdAt: '2027-01-01T10:05:00Z',
      mine: true,
    };
    const m2: OrderChatMessage = {
      ...m1,
      id: 2,
      senderUserId: 22,
      senderRole: 'DRIVER',
      content: 'Đang giao',
      mine: false,
    };
    expect(mergeOrderChatMessages([m1], m1)).toHaveLength(1);
    expect(mergeOrderChatMessages([m1], m2).map((m) => m.id)).toEqual([1, 2]);
  });

  it('updates thread list and counts unread driver messages for Shop realtime feed', () => {
    const initial: OrderChatThreadSummary[] = [
      {
        orderId: 401,
        trackingCode: 'RKPCHAT401',
        currentStatus: 'PICKED_UP',
        chatOpen: true,
        driverId: 22,
        driverName: 'Tài xế Tuấn',
        shopId: 10,
        shopName: 'Shop Mây',
        messageCount: 0,
      },
    ];
    const next = applyIncomingChatWsEventToThreads(
      initial,
      {
        type: 'CHAT_MESSAGE',
        trackingCode: 'RKPCHAT401',
        chatOpen: true,
        message: {
          id: 99,
          orderId: 401,
          trackingCode: 'RKPCHAT401',
          senderUserId: 22,
          senderRole: 'DRIVER',
          senderName: 'Tài xế Tuấn',
          content: 'Mình đang qua shop',
          createdAt: '2027-01-02T10:00:00Z',
          mine: false,
        },
      },
      10
    );
    expect(next[0].lastMessage).toBe('Mình đang qua shop');
    expect(next[0].lastSenderRole).toBe('DRIVER');
    expect(next[0].messageCount).toBe(1);

    const closed = applyIncomingChatWsEventToThreads(
      next,
      {
        type: 'CHAT_CLOSED',
        trackingCode: 'RKPCHAT401',
        chatOpen: false,
        closedReason: 'Đã giao hàng',
      },
      10
    );
    expect(closed[0].chatOpen).toBe(false);
    expect(closed[0].closedReason).toBe('Đã giao hàng');
  });
});
