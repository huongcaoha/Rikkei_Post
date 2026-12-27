import { AuthResponse, OrderOfferPayload, PaymentMethod } from '../types';

export const DEFAULT_COMMISSION_RATE = 0.2;
export const DEFAULT_OFFER_TIMEOUT_SECONDS = 20;
export const LOW_WALLET_WARNING_THRESHOLD_VND = 20000;

export interface CommissionBreakdown {
  shippingFee: number;
  commissionRate: number;
  commissionAmount: number;
  driverNetAmount: number;
  paymentMethod: PaymentMethod | string;
  /**
   * Net change to driver's wallet after completing the order:
   * - ONLINE / WALLET: +80% (driverNetAmount)
   * - CASH: -20% (-commissionAmount) because driver already collected cash from recipient/sender
   */
  walletDelta: number;
}

export function calculateCommissionBreakdown(
  shippingFee: number,
  commissionRate: number = DEFAULT_COMMISSION_RATE,
  paymentMethod: PaymentMethod | string = 'ONLINE'
): CommissionBreakdown {
  const safeFee = Number.isFinite(shippingFee) ? Math.max(0, Math.round(shippingFee)) : 0;
  const safeRate =
    Number.isFinite(commissionRate) && commissionRate >= 0 && commissionRate <= 1
      ? commissionRate
      : DEFAULT_COMMISSION_RATE;

  const commissionAmount = Math.round(safeFee * safeRate);
  const driverNetAmount = Math.max(0, safeFee - commissionAmount);
  const normalizedMethod = String(paymentMethod || 'ONLINE').trim().toUpperCase();

  const walletDelta = normalizedMethod === 'CASH' ? -commissionAmount : driverNetAmount;

  return {
    shippingFee: safeFee,
    commissionRate: safeRate,
    commissionAmount,
    driverNetAmount,
    paymentMethod: normalizedMethod,
    walletDelta,
  };
}

export interface InstantCashFlowBreakdown {
  codAmount: number;
  shippingFee: number;
  paymentParty: 'SENDER' | 'RECEIVER';
  paymentMethod: string;
  /** Tiền mặt Shipper ứng trả trước cho Shop lúc lấy hàng */
  advanceToShopCash: number;
  /** Tiền mặt Shipper thu thêm của Shop lúc lấy hàng (nếu Shop trả ship) */
  collectFromShopCash: number;
  /** Tiền mặt Shipper thu từ Khách lúc giao hàng */
  collectFromReceiverCash: number;
}

/**
 * Cơ chế COD đơn Hỏa tốc:
 * - Shipper tự ứng trước tiền COD cho Shop khi lấy hàng (nếu Shop trả cước thì cấn trừ/thu thêm cước tại Shop).
 * - Khi giao cho Khách: thu lại COD đã ứng; nếu Khách trả cước thì thu thêm tiền cước.
 */
export function calculateInstantCashFlow(
  codAmount: number | undefined | null,
  shippingFee: number,
  paymentParty?: string | null,
  paymentMethod?: string | null
): InstantCashFlowBreakdown {
  const safeCod = Number.isFinite(Number(codAmount)) ? Math.max(0, Math.round(Number(codAmount))) : 0;
  const safeFee = Number.isFinite(shippingFee) ? Math.max(0, Math.round(shippingFee)) : 0;
  const party: 'SENDER' | 'RECEIVER' =
    String(paymentParty || 'SENDER').trim().toUpperCase() === 'RECEIVER' ? 'RECEIVER' : 'SENDER';
  const method = String(paymentMethod || 'CASH').trim().toUpperCase();
  const isCash = method === 'CASH';

  let advanceToShopCash = 0;
  let collectFromShopCash = 0;
  let collectFromReceiverCash = 0;

  if (party === 'SENDER') {
    if (isCash) {
      if (safeCod >= safeFee) {
        advanceToShopCash = safeCod - safeFee;
      } else {
        collectFromShopCash = safeFee - safeCod;
      }
    } else {
      advanceToShopCash = safeCod;
    }
    collectFromReceiverCash = safeCod;
  } else {
    advanceToShopCash = safeCod;
    collectFromReceiverCash = safeCod + (isCash ? safeFee : 0);
  }

  return {
    codAmount: safeCod,
    shippingFee: safeFee,
    paymentParty: party,
    paymentMethod: method,
    advanceToShopCash,
    collectFromShopCash,
    collectFromReceiverCash,
  };
}

export function getRequiredWalletBalance(
  shippingFee: number,
  commissionRate: number = DEFAULT_COMMISSION_RATE
): number {
  const { commissionAmount } = calculateCommissionBreakdown(shippingFee, commissionRate, 'CASH');
  return commissionAmount;
}

export function hasSufficientWalletBalance(
  availableBalance: number,
  shippingFee: number,
  commissionRate: number = DEFAULT_COMMISSION_RATE
): boolean {
  if (!Number.isFinite(availableBalance)) return false;
  const required = getRequiredWalletBalance(shippingFee, commissionRate);
  return availableBalance >= required;
}

export type OfferStatus =
  | 'IDLE'
  | 'OFFERING'
  | 'ACCEPTING'
  | 'CONFIRMED'
  | 'FAILED'
  | 'REJECTED'
  | 'EXPIRED';

export interface OfferState {
  status: OfferStatus;
  offer: OrderOfferPayload | null;
  remainingSeconds: number;
  expiresAtMs?: number | null;
  errorMessage: string | null;
  confirmedTrackingCode: string | null;
}

export type OfferAction =
  | { type: 'OFFER_RECEIVED'; payload: OrderOfferPayload; nowMs?: number }
  | { type: 'TICK' }
  | { type: 'SYNC_CLOCK'; nowMs?: number }
  | { type: 'EXPIRE'; orderId?: number }
  | { type: 'ACCEPT' }
  | { type: 'REJECT' }
  | { type: 'CONFIRMED'; trackingCode?: string; orderId?: number }
  | { type: 'FAILED'; reason?: string; orderId?: number }
  | { type: 'RESET' };

export const initialOfferState: OfferState = {
  status: 'IDLE',
  offer: null,
  remainingSeconds: 0,
  expiresAtMs: null,
  errorMessage: null,
  confirmedTrackingCode: null,
};

export function resolveOfferDeadlineMs(
  timeoutSeconds: number,
  expiresAt?: string,
  nowMs: number = Date.now()
): number {
  if (expiresAt) {
    const parsed = Date.parse(expiresAt);
    if (Number.isFinite(parsed) && parsed > nowMs && parsed - nowMs <= timeoutSeconds * 1000 + 5000) {
      return parsed;
    }
  }
  return nowMs + timeoutSeconds * 1000;
}

export function offerReducer(state: OfferState, action: OfferAction): OfferState {
  switch (action.type) {
    case 'OFFER_RECEIVED': {
      const timeout =
        action.payload.timeoutSeconds && action.payload.timeoutSeconds > 0
          ? Math.round(action.payload.timeoutSeconds)
          : DEFAULT_OFFER_TIMEOUT_SECONDS;
      const nowMs = action.nowMs ?? Date.now();
      return {
        status: 'OFFERING',
        offer: action.payload,
        remainingSeconds: timeout,
        expiresAtMs: resolveOfferDeadlineMs(timeout, action.payload.expiresAt, nowMs),
        errorMessage: null,
        confirmedTrackingCode: null,
      };
    }

    case 'SYNC_CLOCK': {
      if (state.status !== 'OFFERING' || !state.expiresAtMs) {
        return state;
      }
      const nowMs = action.nowMs ?? Date.now();
      const nextRemaining = Math.max(0, Math.ceil((state.expiresAtMs - nowMs) / 1000));
      if (nextRemaining <= 0) {
        return {
          ...state,
          status: 'EXPIRED',
          remainingSeconds: 0,
        };
      }
      if (nextRemaining === state.remainingSeconds) {
        return state;
      }
      return {
        ...state,
        remainingSeconds: nextRemaining,
      };
    }

    case 'TICK': {
      if (state.status !== 'OFFERING') {
        return state;
      }
      if (state.remainingSeconds <= 1) {
        return {
          ...state,
          status: 'EXPIRED',
          remainingSeconds: 0,
        };
      }
      return {
        ...state,
        remainingSeconds: state.remainingSeconds - 1,
      };
    }

    case 'EXPIRE': {
      if (
        action.orderId !== undefined &&
        state.offer &&
        state.offer.orderId !== action.orderId
      ) {
        return state;
      }
      if (state.status !== 'OFFERING' && state.status !== 'ACCEPTING') {
        return state;
      }
      return {
        ...state,
        status: 'EXPIRED',
        remainingSeconds: 0,
      };
    }

    case 'ACCEPT': {
      if (state.status !== 'OFFERING' || !state.offer) {
        return state;
      }
      return {
        ...state,
        status: 'ACCEPTING',
        errorMessage: null,
      };
    }

    case 'REJECT': {
      if (state.status !== 'OFFERING' || !state.offer) {
        return state;
      }
      return {
        ...state,
        status: 'REJECTED',
        remainingSeconds: 0,
      };
    }

    case 'CONFIRMED': {
      if (
        action.orderId !== undefined &&
        state.offer &&
        state.offer.orderId !== action.orderId
      ) {
        return state;
      }
      return {
        ...state,
        status: 'CONFIRMED',
        remainingSeconds: 0,
        errorMessage: null,
        confirmedTrackingCode: action.trackingCode ?? state.offer?.trackingCode ?? null,
      };
    }

    case 'FAILED': {
      if (
        action.orderId !== undefined &&
        state.offer &&
        state.offer.orderId !== action.orderId
      ) {
        return state;
      }
      return {
        ...state,
        status: 'FAILED',
        remainingSeconds: 0,
        errorMessage: action.reason || 'Không thể nhận đơn hàng này',
      };
    }

    case 'RESET': {
      return initialOfferState;
    }

    default:
      return state;
  }
}

export function mergeUserSessionWithProfile(
  savedUser: AuthResponse | null,
  me: AuthResponse,
  fallbackAccessToken?: string | null
): AuthResponse {
  return {
    ...(savedUser || {}),
    ...me,
    accessToken: me.accessToken || savedUser?.accessToken || fallbackAccessToken || null,
    refreshToken: me.refreshToken || savedUser?.refreshToken || null,
  };
}

export function formatVnd(amount: number | null | undefined): string {
  const value = Number.isFinite(amount as number) ? Math.round(Number(amount)) : 0;
  return `${value.toLocaleString('vi-VN')} đ`;
}

export function computeHaversineRoadKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadKm = R * c * 1.3;
  return Math.round(roadKm * 100) / 100;
}
