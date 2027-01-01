import { Order, OrderChatMessage, OrderChatSession } from '../types';

const TERMINAL_ORDER_STATUSES = new Set([
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
  'COMPLETED',
  'RETURNED_TO_SENDER',
]);

export function canOpenOrderChat(
  order?: Partial<Order> | null,
  currentUserId?: number | null,
  roles?: string[] | null
): boolean {
  if (!order) return false;
  if (order.serviceType !== 'INSTANT') return false;
  if (!order.instantDriverId) return false;

  const list = roles || [];
  const isAuditor = list.includes('ROLE_ADMIN') || list.includes('ROLE_SUPPORT');
  const isShop = currentUserId != null && order.merchantId === currentUserId;
  const isDriver = currentUserId != null && order.instantDriverId === currentUserId;
  return isShop || isDriver || isAuditor;
}

export function isOrderChatWritable(
  order?: Partial<Order> | null,
  session?: Partial<OrderChatSession> | null,
  currentUserId?: number | null
): boolean {
  if (!order || order.serviceType !== 'INSTANT' || !order.instantDriverId) {
    return false;
  }
  const statusUpper = String(order.currentStatus || '').trim().toUpperCase();
  const dispatchUpper = String(order.instantDispatchStatus || '').trim().toUpperCase();
  if (TERMINAL_ORDER_STATUSES.has(statusUpper) || TERMINAL_ORDER_STATUSES.has(dispatchUpper)) {
    return false;
  }
  if (session?.chatOpen === false) {
    return false;
  }
  if (currentUserId != null) {
    return order.merchantId === currentUserId || order.instantDriverId === currentUserId;
  }
  return true;
}

export function mergeOrderChatMessages(
  existing: OrderChatMessage[],
  incoming: OrderChatMessage | OrderChatMessage[] | null | undefined,
  currentUserId?: number | null
): OrderChatMessage[] {
  if (!incoming) return existing;
  const list = Array.isArray(incoming) ? incoming : [incoming];
  if (list.length === 0) return existing;
  const map = new Map<number, OrderChatMessage>();
  for (const m of existing) {
    if (m && typeof m.id === 'number') {
      map.set(m.id, m);
    }
  }
  for (const m of list) {
    if (m && typeof m.id === 'number') {
      const normalizedMine =
        typeof m.mine === 'boolean' && currentUserId == null
          ? m.mine
          : currentUserId != null
            ? m.senderUserId === currentUserId
            : Boolean(m.mine);
      map.set(m.id, { ...m, mine: normalizedMine });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}
