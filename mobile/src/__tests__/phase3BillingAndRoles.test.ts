import { deriveRoleFlags } from '../utils/roles';
import { computeShopNetWalletCredit } from '../services/cashCalculator';

describe('Phase 3 Role Derivation & Finance Helpers', () => {
  it('classifies ROLE_ACCOUNTANT and ROLE_INVENTORY_MANAGER as internal staff instead of merchants', () => {
    const accountant = deriveRoleFlags(['ROLE_ACCOUNTANT']);
    expect(accountant.isAccountant).toBe(true);
    expect(accountant.isInternalStaff).toBe(true);
    expect(accountant.isMerchantOrCustomer).toBe(false);

    const inventory = deriveRoleFlags(['ROLE_INVENTORY_MANAGER']);
    expect(inventory.isInternalStaff).toBe(true);
    expect(inventory.isMerchantOrCustomer).toBe(false);

    const merchant = deriveRoleFlags(['ROLE_MERCHANT']);
    expect(merchant.isInternalStaff).toBe(false);
    expect(merchant.isMerchantOrCustomer).toBe(true);
  });

  it('computes Shop COD net wallet credit cleanly across SENDER and RECEIVER rules', () => {
    expect(
      computeShopNetWalletCredit({
        codAmount: 500000,
        paymentParty: 'SENDER',
        totalFee: 30000,
        isPickupFeeCollected: false,
      })
    ).toBe(470000);

    expect(
      computeShopNetWalletCredit({
        codAmount: 500000,
        paymentParty: 'RECEIVER',
        totalFee: 30000,
        isPickupFeeCollected: false,
      })
    ).toBe(500000);
  });
});
