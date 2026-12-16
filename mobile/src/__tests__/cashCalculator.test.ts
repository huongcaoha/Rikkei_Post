import {
  computeExpectedCustomerCollection,
  computeShopNetWalletCredit,
  formatVnd,
  isHighValueOrder,
  normalizeTrackingCode,
  requiresShopPickupFeeConfirmation,
} from '../services/cashCalculator';

describe('cashCalculator business rules', () => {
  it('requires shop pickup fee alert ONLY for CREATED 0-COD SENDER-pays orders', () => {
    expect(
      requiresShopPickupFeeConfirmation({
        codAmount: 0,
        paymentParty: 'SENDER',
        totalFee: 35000,
        isPickupFeeCollected: false,
        currentStatus: 'CREATED',
      })
    ).toBe(true);

    // Already collected -> false
    expect(
      requiresShopPickupFeeConfirmation({
        codAmount: 0,
        paymentParty: 'SENDER',
        totalFee: 35000,
        isPickupFeeCollected: true,
        currentStatus: 'CREATED',
      })
    ).toBe(false);

    // Has COD > 0 -> deducted from COD on delivery, so false at pickup
    expect(
      requiresShopPickupFeeConfirmation({
        codAmount: 250000,
        paymentParty: 'SENDER',
        totalFee: 35000,
        isPickupFeeCollected: false,
        currentStatus: 'CREATED',
      })
    ).toBe(false);

    // RECEIVER pays -> collected from customer on delivery, so false at pickup
    expect(
      requiresShopPickupFeeConfirmation({
        codAmount: 0,
        paymentParty: 'RECEIVER',
        totalFee: 35000,
        isPickupFeeCollected: false,
        currentStatus: 'CREATED',
      })
    ).toBe(false);
  });

  it('computes customer collection on delivery accurately for SENDER vs RECEIVER', () => {
    expect(computeExpectedCustomerCollection({ codAmount: 500000, paymentParty: 'RECEIVER', totalFee: 35000 })).toBe(535000);
    expect(computeExpectedCustomerCollection({ codAmount: 500000, paymentParty: 'SENDER', totalFee: 35000 })).toBe(500000);
    expect(computeExpectedCustomerCollection({ codAmount: 0, paymentParty: 'RECEIVER', totalFee: 25000 })).toBe(25000);
    expect(computeExpectedCustomerCollection({ codAmount: 0, paymentParty: 'SENDER', totalFee: 25000 })).toBe(0);
  });

  it('computes Shop wallet net credit accurately on delivery', () => {
    expect(
      computeShopNetWalletCredit({ codAmount: 500000, paymentParty: 'SENDER', totalFee: 35000, isPickupFeeCollected: false })
    ).toBe(465000);
    expect(
      computeShopNetWalletCredit({ codAmount: 500000, paymentParty: 'RECEIVER', totalFee: 35000, isPickupFeeCollected: false })
    ).toBe(500000);
    expect(
      computeShopNetWalletCredit({ codAmount: 0, paymentParty: 'SENDER', totalFee: 35000, isPickupFeeCollected: true })
    ).toBe(0);
  });

  it('normalizes tracking codes and checks high-value OTP threshold', () => {
    expect(normalizeTrackingCode(' rkp261216abc ')).toBe('RKP261216ABC');
    expect(isHighValueOrder({ itemValue: 2000000, codAmount: 0 })).toBe(true);
    expect(isHighValueOrder({ itemValue: 100000, codAmount: 1999999 })).toBe(false);
    expect(formatVnd(35000)).toContain('35');
  });
});
