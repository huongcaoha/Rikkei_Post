import { Order } from '../types';

export interface InstantRatingDisplay {
  rating: number;
  isDefault: boolean;
  averageRating: number;
  ratingCount: number;
}

export function canRateInstantDriverOrder(
  order?: Partial<Order> | null,
  currentUserId?: number | null,
  roles?: string[] | null
): boolean {
  if (!order) return false;
  if (order.serviceType !== 'INSTANT') return false;
  if (order.currentStatus !== 'DELIVERED') return false;
  if (!order.instantDriverId) return false;
  if (order.driverRatingIsDefault === false || Boolean(order.driverRatedAt)) return false;

  const list = roles || [];
  const isStaff = list.includes('ROLE_ADMIN') || list.includes('ROLE_SUPPORT');
  const isOwner = currentUserId != null && order.merchantId === currentUserId;
  return isStaff || isOwner;
}

export function getEffectiveInstantRatingDisplay(
  order?: Partial<Order> | null
): InstantRatingDisplay {
  const isDefault = Boolean(
    order && order.driverRatingIsDefault !== false && !order.driverRatedAt
  );
  const rawRating = Number(order?.driverRating ?? 5);
  const rating =
    Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
      ? Math.round(rawRating)
      : 5;
  const rawAvg = Number(order?.instantDriverAverageRating ?? 5);
  const averageRating =
    Number.isFinite(rawAvg) && rawAvg >= 1 && rawAvg <= 5 ? rawAvg : 5;
  const ratingCount = Number(order?.instantDriverRatingCount ?? 0) || 0;

  return {
    rating,
    isDefault,
    averageRating,
    ratingCount,
  };
}

export function validateRatingInput(
  rating: number,
  comment?: string | null
): { rating: number; comment?: string } {
  const num = Number(rating);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw new Error('Số sao đánh giá phải từ 1 đến 5.');
  }
  const trimmed = (comment ?? '').trim().slice(0, 1000);
  return {
    rating: num,
    ...(trimmed ? { comment: trimmed } : {}),
  };
}
