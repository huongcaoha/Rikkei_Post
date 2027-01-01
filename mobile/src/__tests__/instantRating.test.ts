import {
  canRateInstantDriverOrder,
  getEffectiveInstantRatingDisplay,
  validateRatingInput,
} from '../utils/instantRating';
import { Order } from '../types';

function makeInstantOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 101,
    trackingCode: 'RKP270101',
    merchantId: 10,
    senderName: 'Shop A',
    senderPhone: '0901111111',
    senderAddress: '10 Hoàng Cầu',
    receiverName: 'Khách B',
    receiverPhone: '0902222222',
    receiverAddress: '20 Cầu Giấy',
    itemName: 'Đơn Hỏa tốc',
    itemValue: 200000,
    actualWeightGram: 500,
    volumetricWeightGram: 500,
    billableWeightGram: 500,
    shippingFee: 20000,
    insuranceFee: 0,
    totalFee: 20000,
    codAmount: 200000,
    paymentParty: 'SENDER',
    serviceType: 'INSTANT',
    routingCode: 'INSTANT',
    currentStatus: 'DELIVERED',
    deliveryAttempts: 1,
    instantDriverId: 55,
    instantDriverName: 'Nguyễn Văn Tài',
    createdAt: '2027-01-01T10:00:00Z',
    updatedAt: '2027-01-01T10:30:00Z',
    ...overrides,
  };
}

describe('instantRating helpers', () => {
  it('defaults unrated delivered INSTANT orders to 5 stars', () => {
    const order = makeInstantOrder();
    expect(getEffectiveInstantRatingDisplay(order)).toEqual({
      rating: 5,
      isDefault: true,
      averageRating: 5,
      ratingCount: 0,
    });
    expect(canRateInstantDriverOrder(order, 10, ['ROLE_MERCHANT'])).toBe(true);
    expect(canRateInstantDriverOrder(order, 99, ['ROLE_SUPPORT'])).toBe(true);
    expect(canRateInstantDriverOrder(order, 99, ['ROLE_MERCHANT'])).toBe(false);
  });

  it('disables re-rating after explicit rating is saved', () => {
    const rated = makeInstantOrder({
      driverRating: 4,
      driverRatingIsDefault: false,
      driverRatedAt: '2027-01-01T11:00:00Z',
      driverRatingComment: 'Giao nhanh',
      instantDriverAverageRating: 4.8,
      instantDriverRatingCount: 12,
    });
    expect(getEffectiveInstantRatingDisplay(rated)).toEqual({
      rating: 4,
      isDefault: false,
      averageRating: 4.8,
      ratingCount: 12,
    });
    expect(canRateInstantDriverOrder(rated, 10, ['ROLE_MERCHANT'])).toBe(false);
  });

  it('validates 1..5 stars and trims comment to 1000 chars', () => {
    expect(() => validateRatingInput(0, 'bad')).toThrow();
    expect(() => validateRatingInput(6, 'too high')).toThrow();
    expect(validateRatingInput(5, '  Rất tốt  ')).toEqual({
      rating: 5,
      comment: 'Rất tốt',
    });
  });
});
