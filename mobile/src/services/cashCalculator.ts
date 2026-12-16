import { Order } from '../types';

/**
 * Chuẩn hóa mã vận đơn khi quét barcode/QR hoặc nhập tay trên thiết bị di động.
 */
export function normalizeTrackingCode(raw: string): string {
  return raw.trim().toUpperCase();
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
