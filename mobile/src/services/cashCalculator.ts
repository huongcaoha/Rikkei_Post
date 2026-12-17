import { Order } from '../types';

/**
 * Chuẩn hóa mã vận đơn / mã bao tải khi quét barcode/QR hoặc nhập tay trên thiết bị di động.
 * Hỗ trợ trích xuất tự động từ QR URL (VD: https://rikkeipost.vn/track/RKP261216372694),
 * JSON payload hoặc chuỗi văn bản có chứa mã vận đơn.
 */
export function normalizeTrackingCode(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const nested = parsed?.trackingCode || parsed?.code || parsed?.bagCode;
      if (typeof nested === 'string' && nested.trim()) {
        return normalizeTrackingCode(nested);
      }
    } catch {
      // Fallback sang regex bên dưới
    }
  }

  const knownMatch = /\b((?:RKP|BAG|DSP|MNF)[A-Z0-9_-]{3,})\b/i.exec(trimmed);
  if (knownMatch) {
    return knownMatch[1].toUpperCase();
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const withoutQuery = trimmed.split(/[?#]/)[0].replace(/\/+$/, '');
    const lastSeg = withoutQuery.split('/').pop();
    if (lastSeg) {
      return lastSeg.trim().toUpperCase();
    }
  }

  return trimmed.toUpperCase();
}

/**
 * Kiểm tra đơn có bắt buộc bật cảnh báo thu tiền ship từ Shop ngay lúc bưu tá quét lấy hàng hay không.
 * Điều kiện: không thu COD (<= 0), Shop trả cước (SENDER), có phí > 0, và chưa thu phí trước đó.
 */
export function requiresShopPickupFeeConfirmation(order: Pick<Order, 'codAmount' | 'paymentParty' | 'totalFee' | 'isPickupFeeCollected' | 'currentStatus'>): boolean {
  const zeroCod = (order.codAmount || 0) <= 0;
  const senderPays = order.paymentParty === 'SENDER';
  const hasFee = (order.totalFee || 0) > 0;
  const notYetCollected = !order.isPickupFeeCollected;
  return zeroCod && senderPays && hasFee && notYetCollected && order.currentStatus === 'CREATED';
}

/**
 * Tính tổng tiền bưu tá cần thu trực tiếp từ người nhận tại điểm giao hàng:
 * - Nếu khách trả cước (RECEIVER): COD + totalFee
 * - Nếu Shop trả cước (SENDER): chỉ thu COD (cước sẽ trừ vào ví Shop nếu có COD, hoặc đã thu lúc lấy nếu 0đ COD)
 */
export function computeExpectedCustomerCollection(order: Pick<Order, 'codAmount' | 'paymentParty' | 'totalFee'>): number {
  const cod = Math.max(0, order.codAmount || 0);
  const receiverFee = order.paymentParty === 'RECEIVER' ? Math.max(0, order.totalFee || 0) : 0;
  return cod + receiverFee;
}

/**
 * Tính số tiền thực nhận cộng vào Ví Shop ngay khi giao thành công (DELIVERED):
 * - Nếu có COD & SENDER trả cước (chưa thu lúc lấy): COD - totalFee
 * - Nếu có COD & RECEIVER trả cước: giữ nguyên COD (không trừ phí của Shop)
 * - Nếu không có COD: 0 đ
 */
export function computeShopNetWalletCredit(
  order: Pick<Order, 'codAmount' | 'paymentParty' | 'totalFee' | 'isPickupFeeCollected'>
): number {
  const cod = Math.max(0, order.codAmount || 0);
  if (cod <= 0) return 0;
  if (order.paymentParty === 'SENDER' && !order.isPickupFeeCollected) {
    return Math.max(0, cod - Math.max(0, order.totalFee || 0));
  }
  return cod;
}

export function formatVnd(amount?: number | null): string {
  return `${Math.round(amount || 0).toLocaleString('vi-VN')} đ`;
}

export function isHighValueOrder(order: Pick<Order, 'itemValue' | 'codAmount'>): boolean {
  return (order.itemValue || 0) >= 2_000_000 || (order.codAmount || 0) >= 2_000_000;
}

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const INELIGIBLE_BAG_ORDER_STATUSES = [
  'IN_TRANSIT',
  'DELIVERING',
  'DELIVERED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
] as const;

export type BagOrderValidationResult =
  | { ok: true }
  | { ok: false; title: string; message: string };

export function validateOrderForBagDraft(
  order: Pick<Order, 'trackingCode' | 'assignedPostOfficeId' | 'postOfficeName' | 'currentStatus'>,
  effectiveOriginId: number | null | undefined,
  originWarehouseName?: string | null
): BagOrderValidationResult {
  const code = normalizeTrackingCode(order.trackingCode);
  if (!effectiveOriginId) {
    return {
      ok: false,
      title: 'Thiếu bưu cục đóng bao',
      message: 'Vui lòng chọn Kho / Bưu cục xuất phát trước khi quét đơn vào bao.',
    };
  }
  if (!order.assignedPostOfficeId) {
    return {
      ok: false,
      title: 'Không xác định bưu cục',
      message: `Đơn hàng [${code}] chưa xác định được bưu cục/kho hiện tại, không thể đóng vào bao.`,
    };
  }
  if (order.assignedPostOfficeId !== effectiveOriginId) {
    const orderPo = order.postOfficeName || `Bưu cục #${order.assignedPostOfficeId}`;
    const bagPo = originWarehouseName || `Bưu cục #${effectiveOriginId}`;
    return {
      ok: false,
      title: 'Sai bưu cục',
      message: `Đơn hàng [${code}] hiện đang thuộc [${orderPo}], KHÔNG khớp với bưu cục đóng bao [${bagPo}].`,
    };
  }
  if ((INELIGIBLE_BAG_ORDER_STATUSES as readonly string[]).includes(order.currentStatus)) {
    return {
      ok: false,
      title: 'Trạng thái không hợp lệ',
      message: `Đơn hàng [${code}] đang ở trạng thái [${order.currentStatus}], không thể đóng vào bao tải.`,
    };
  }
  return { ok: true };
}

export function canShipperCompleteReturn(
  order: Pick<Order, 'currentStatus' | 'deliveryAttempts'>
): boolean {
  if (order.currentStatus === 'RETURNING') return true;
  if (order.currentStatus === 'AT_SORTING_HUB' && (order.deliveryAttempts ?? 0) >= 3) {
    return true;
  }
  return false;
}

/**
 * Chuẩn hóa số điện thoại để tạo URI tel: an toàn cho thao tác gọi 1 chạm.
 */
export function buildTelUrl(phone?: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (digits.length < 3) return null;
  return `tel:${hasPlus ? `+${digits}` : digits}`;
}

export function isDriverBagAwaitingPickup(status?: string | null): boolean {
  return status === 'SEALED' || status === 'ASSIGNED_TO_DRIVER';
}

export function isDriverBagInTransit(status?: string | null): boolean {
  return status === 'IN_TRANSIT';
}

export function isDriverBagDeliveredToHub(status?: string | null): boolean {
  return status === 'ARRIVED_AT_HUB' || status === 'UNSEALED' || status === 'RECEIVED';
}

export interface DeliveryCashConfirmPrompt {
  requiresCashConfirm: boolean;
  totalToCollect: number;
  title: string;
  message: string;
}

export function buildDeliveryCashConfirmPrompt(
  order: Pick<Order, 'trackingCode' | 'codAmount' | 'paymentParty' | 'totalFee'>
): DeliveryCashConfirmPrompt {
  const cod = Math.max(0, order.codAmount || 0);
  const fee = order.paymentParty === 'RECEIVER' ? Math.max(0, order.totalFee || 0) : 0;
  const totalToCollect = cod + fee;

  if (totalToCollect <= 0) {
    return {
      requiresCashConfirm: false,
      totalToCollect: 0,
      title: 'Xác nhận hoàn thành đơn hàng',
      message: `Đơn hàng [${order.trackingCode}] thu khách 0 đ. Xác nhận đã giao thành công cho khách hàng?`,
    };
  }

  const parts: string[] = [];
  if (cod > 0) parts.push(`COD ${formatVnd(cod)}`);
  if (fee > 0) parts.push(`tiền ship ${formatVnd(fee)}`);
  const detail = parts.join(' + ');

  return {
    requiresCashConfirm: true,
    totalToCollect,
    title: 'Xác nhận đã thu tiền chưa?',
    message: `Đơn hàng [${order.trackingCode}] cần thu ${formatVnd(totalToCollect)} (${detail}). Bạn đã thu đủ tiền từ khách hàng chưa?`,
  };
}

/**
 * Cộng/trừ số ngày trên chuỗi YYYY-MM-DD theo lịch địa phương (không lệch UTC).
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  base.setDate(base.getDate() + deltaDays);
  return formatLocalDate(base);
}

/**
 * Định dạng YYYY-MM-DD thành DD/MM/YYYY để hiển thị trên UI.
 */
export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return 'Tất cả ngày';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function toIsoDateParts(year: number, month1Based: number, day: number): string {
  const clampedDay = Math.min(Math.max(1, day), getDaysInMonth(year, month1Based));
  return `${year}-${String(month1Based).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}
