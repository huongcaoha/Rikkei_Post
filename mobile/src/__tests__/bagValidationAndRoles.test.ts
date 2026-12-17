import {
  buildDeliveryCashConfirmPrompt,
  buildTelUrl,
  canShipperCompleteReturn,
  formatDisplayDate,
  formatLocalDate,
  getDaysInMonth,
  INELIGIBLE_BAG_ORDER_STATUSES,
  isDriverBagAwaitingPickup,
  isDriverBagDeliveredToHub,
  isDriverBagInTransit,
  normalizeTrackingCode,
  shiftIsoDate,
  toIsoDateParts,
  validateOrderForBagDraft,
} from '../services/cashCalculator';
import {
  canAccessHubPayroll,
  canAssignTruckDriver,
  canCreateDispatch,
  canCreateVoucher,
  canHubScanInboundBag,
  canInboundOrder,
  canManageRoutes,
  canManageStaffList,
  canOptimizeVrpRoute,
  canRunSmartDispatch,
  deriveRoleFlags,
  isPureBackofficeOrderHidden,
} from '../utils/roles';

describe('R1 & R2 Bag Validation, Tracking Normalization, Local Date & Return Rules', () => {
  describe('validateOrderForBagDraft', () => {
    it('rejects missing origin warehouse', () => {
      const res = validateOrderForBagDraft(
        {
          trackingCode: 'RKP2612170001',
          assignedPostOfficeId: 2,
          postOfficeName: 'Bưu cục The Pride',
          currentStatus: 'IN_WAREHOUSE',
        },
        null,
        null
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.title).toContain('Thiếu');
      }
    });

    it('rejects order with null/undetermined assignedPostOfficeId', () => {
      const res = validateOrderForBagDraft(
        {
          trackingCode: 'RKP2612170002',
          assignedPostOfficeId: undefined,
          postOfficeName: undefined,
          currentStatus: 'CREATED',
        },
        2,
        'Bưu cục The Pride'
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.message).toContain('RKP2612170002');
        expect(res.message).toContain('chưa xác định');
      }
    });

    it('rejects order whose assignedPostOfficeId differs from bag origin warehouse (Hai Bà Trưng vs The Pride)', () => {
      const res = validateOrderForBagDraft(
        {
          trackingCode: 'RKP2612170003',
          assignedPostOfficeId: 3,
          postOfficeName: 'Bưu cục Hai Bà Trưng',
          currentStatus: 'IN_WAREHOUSE',
        },
        2,
        'Bưu cục The Pride'
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.title).toBe('Sai bưu cục');
        expect(res.message).toContain('Bưu cục Hai Bà Trưng');
        expect(res.message).toContain('Bưu cục The Pride');
      }
    });

    it.each([...INELIGIBLE_BAG_ORDER_STATUSES])('rejects ineligible order status [%s]', (badStatus) => {
      const res = validateOrderForBagDraft(
        {
          trackingCode: 'RKP2612170004',
          assignedPostOfficeId: 2,
          postOfficeName: 'Bưu cục The Pride',
          currentStatus: badStatus,
        },
        2,
        'Bưu cục The Pride'
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.message).toContain(badStatus);
      }
    });

    it.each(['CREATED', 'PICKED_UP', 'AT_SORTING_HUB', 'IN_WAREHOUSE', 'DELIVERY_FAILED'])(
      'accepts matching post office and eligible status [%s]',
      (goodStatus) => {
        const res = validateOrderForBagDraft(
          {
            trackingCode: 'https://rikkeipost.vn/track/RKP2612170005?src=qr',
            assignedPostOfficeId: 2,
            postOfficeName: 'Bưu cục The Pride',
            currentStatus: goodStatus,
          },
          2,
          'Bưu cục The Pride'
        );
        expect(res).toEqual({ ok: true });
      }
    );

    it('detects duplicate normalized draft tracking code regardless of QR URL vs raw form', () => {
      const existingDraft = [normalizeTrackingCode('RKP2612170099')];
      const scannedNormalized = normalizeTrackingCode('https://rikkeipost.vn/track/rkp2612170099?src=qr');
      expect(existingDraft.includes(scannedNormalized)).toBe(true);
    });
  });

  describe('normalizeTrackingCode', () => {
    it.each([
      ['https://rikkeipost.vn/track/RKP2612170001?src=qr', 'RKP2612170001'],
      ['  rkp2612170001  ', 'RKP2612170001'],
      ['https://rikkeipost.vn/bag/BAG2612170088', 'BAG2612170088'],
      ['{"bagCode":"bag-261217-01"}', 'BAG-261217-01'],
      ['{"trackingCode":"RKP99887766"}', 'RKP99887766'],
      ['', ''],
    ])('normalizes %p -> %p', (raw, expected) => {
      expect(normalizeTrackingCode(raw)).toBe(expected);
    });
  });

  describe('formatLocalDate', () => {
    it('formats local YYYY-MM-DD without UTC midnight drift (e.g. 01:30 local time)', () => {
      const earlyMorningLocal = new Date(2026, 11, 17, 1, 30, 0);
      expect(formatLocalDate(earlyMorningLocal)).toBe('2026-12-17');

      const janFirstLocal = new Date(2026, 0, 1, 0, 5, 0);
      expect(formatLocalDate(janFirstLocal)).toBe('2026-01-01');
    });
  });

  describe('canShipperCompleteReturn', () => {
    it('allows RETURNING regardless of attempt count and AT_SORTING_HUB with >= 3 attempts', () => {
      expect(canShipperCompleteReturn({ currentStatus: 'RETURNING', deliveryAttempts: 1 })).toBe(true);
      expect(canShipperCompleteReturn({ currentStatus: 'AT_SORTING_HUB', deliveryAttempts: 3 })).toBe(true);
      expect(canShipperCompleteReturn({ currentStatus: 'AT_SORTING_HUB', deliveryAttempts: 4 })).toBe(true);
    });

    it('rejects DELIVERY_FAILED (even >= 3 attempts), AT_SORTING_HUB < 3 attempts, and CREATED / DELIVERED', () => {
      expect(canShipperCompleteReturn({ currentStatus: 'DELIVERY_FAILED', deliveryAttempts: 0 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'DELIVERY_FAILED', deliveryAttempts: 2 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'DELIVERY_FAILED', deliveryAttempts: 3 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'DELIVERY_FAILED', deliveryAttempts: 4 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'AT_SORTING_HUB', deliveryAttempts: 2 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'CREATED', deliveryAttempts: 0 })).toBe(false);
      expect(canShipperCompleteReturn({ currentStatus: 'DELIVERED', deliveryAttempts: 1 })).toBe(false);
    });
  });

  describe('buildTelUrl & driver bag status helpers', () => {
    it('builds safe tel: URLs and rejects blank/invalid values', () => {
      expect(buildTelUrl('0367 508 795')).toBe('tel:0367508795');
      expect(buildTelUrl('+84 367-508-795')).toBe('tel:+84367508795');
      expect(buildTelUrl('   ')).toBeNull();
      expect(buildTelUrl(null)).toBeNull();
      expect(buildTelUrl('abc')).toBeNull();
    });

    it('partitions driver bag lifecycle cleanly so scan button hides after IN_TRANSIT / arrival', () => {
      expect(isDriverBagAwaitingPickup('SEALED')).toBe(true);
      expect(isDriverBagAwaitingPickup('ASSIGNED_TO_DRIVER')).toBe(true);
      expect(isDriverBagAwaitingPickup('IN_TRANSIT')).toBe(false);

      expect(isDriverBagInTransit('IN_TRANSIT')).toBe(true);
      expect(isDriverBagInTransit('ARRIVED_AT_HUB')).toBe(false);

      expect(isDriverBagDeliveredToHub('ARRIVED_AT_HUB')).toBe(true);
      expect(isDriverBagDeliveredToHub('UNSEALED')).toBe(true);
      expect(isDriverBagDeliveredToHub('IN_TRANSIT')).toBe(false);
    });
  });

  describe('buildDeliveryCashConfirmPrompt', () => {
    it('requires explicit cash confirmation when COD or receiver shipping fee > 0', () => {
      const codAndFee = buildDeliveryCashConfirmPrompt({
        trackingCode: 'RKP2612170001',
        codAmount: 200000,
        paymentParty: 'RECEIVER',
        totalFee: 32000,
      });
      expect(codAndFee.requiresCashConfirm).toBe(true);
      expect(codAndFee.totalToCollect).toBe(232000);
      expect(codAndFee.message).toContain('COD');
      expect(codAndFee.message).toContain('tiền ship');

      const feeOnly = buildDeliveryCashConfirmPrompt({
        trackingCode: 'RKP2612170002',
        codAmount: 0,
        paymentParty: 'RECEIVER',
        totalFee: 32000,
      });
      expect(feeOnly.requiresCashConfirm).toBe(true);
      expect(feeOnly.totalToCollect).toBe(32000);
      expect(feeOnly.message).toContain('tiền ship');

      const senderPaidZeroCod = buildDeliveryCashConfirmPrompt({
        trackingCode: 'RKP2612170003',
        codAmount: 0,
        paymentParty: 'SENDER',
        totalFee: 32000,
      });
      expect(senderPaidZeroCod.requiresCashConfirm).toBe(false);
      expect(senderPaidZeroCod.totalToCollect).toBe(0);
    });
  });

  describe('date filter helpers (shiftIsoDate, formatDisplayDate, toIsoDateParts)', () => {
    it('shifts dates across month boundaries and formats DD/MM/YYYY cleanly', () => {
      expect(shiftIsoDate('2026-12-01', -1)).toBe('2026-11-30');
      expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
      expect(formatDisplayDate('2026-12-17')).toBe('17/12/2026');
      expect(formatDisplayDate(null)).toBe('Tất cả ngày');
      expect(getDaysInMonth(2024, 2)).toBe(29);
      expect(getDaysInMonth(2026, 2)).toBe(28);
      expect(toIsoDateParts(2026, 2, 31)).toBe('2026-02-28');
    });
  });
});

describe('R3 Role Capability Matrix (mobile/src/utils/roles.ts)', () => {
  const matrix: Array<{
    role: string;
    createDispatch: boolean;
    manageStaff: boolean;
    assignDriver: boolean;
    createVoucher: boolean;
    hubPayroll: boolean;
    inboundOrder: boolean;
    hubScanBag: boolean;
    optimizeVrp: boolean;
    manageRoutes: boolean;
    smartDispatch: boolean;
    hideOrderTab: boolean;
  }> = [
    {
      role: 'ROLE_ADMIN',
      createDispatch: true,
      manageStaff: true,
      assignDriver: true,
      createVoucher: true,
      hubPayroll: true,
      inboundOrder: true,
      hubScanBag: true,
      optimizeVrp: true,
      manageRoutes: true,
      smartDispatch: true,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_BRANCH_MANAGER',
      createDispatch: true,
      manageStaff: true,
      assignDriver: true,
      createVoucher: true,
      hubPayroll: true,
      inboundOrder: true,
      hubScanBag: true,
      optimizeVrp: true,
      manageRoutes: true,
      smartDispatch: true,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_POST_OFFICE_MANAGER',
      createDispatch: true,
      manageStaff: true,
      assignDriver: true,
      createVoucher: true,
      hubPayroll: true,
      inboundOrder: true,
      hubScanBag: true,
      optimizeVrp: true,
      manageRoutes: true,
      smartDispatch: true,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_WAREHOUSE_STAFF',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: true,
      hubPayroll: false,
      inboundOrder: true,
      hubScanBag: true,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_DISPATCHER',
      createDispatch: true,
      manageStaff: false,
      assignDriver: true,
      createVoucher: false,
      hubPayroll: false,
      inboundOrder: true,
      hubScanBag: true,
      optimizeVrp: true,
      manageRoutes: true,
      smartDispatch: false,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_SHIPPER',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: false,
      hubPayroll: false,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: true,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_TRUCK_DRIVER',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: false,
      hubPayroll: false,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_ACCOUNTANT',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: true,
      hubPayroll: true,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: true,
    },
    {
      role: 'ROLE_INVENTORY_MANAGER',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: true,
      hubPayroll: false,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: true,
    },
    {
      role: 'ROLE_MERCHANT',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: false,
      hubPayroll: false,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: false,
    },
    {
      role: 'ROLE_SECURITY_GUARD',
      createDispatch: false,
      manageStaff: false,
      assignDriver: false,
      createVoucher: false,
      hubPayroll: false,
      inboundOrder: false,
      hubScanBag: false,
      optimizeVrp: false,
      manageRoutes: false,
      smartDispatch: false,
      hideOrderTab: false,
    },
  ];

  it.each(matrix)('verifies all permissions for $role', (row) => {
    const user = { roles: [row.role] };
    expect(canCreateDispatch(user)).toBe(row.createDispatch);
    expect(canManageStaffList(user)).toBe(row.manageStaff);
    expect(canAssignTruckDriver(user)).toBe(row.assignDriver);
    expect(canCreateVoucher(user)).toBe(row.createVoucher);
    expect(canAccessHubPayroll(user)).toBe(row.hubPayroll);
    expect(canInboundOrder(user)).toBe(row.inboundOrder);
    expect(canHubScanInboundBag(user)).toBe(row.hubScanBag);
    expect(canOptimizeVrpRoute(user)).toBe(row.optimizeVrp);
    expect(canManageRoutes(user)).toBe(row.manageRoutes);
    expect(canRunSmartDispatch(user)).toBe(row.smartDispatch);
    expect(isPureBackofficeOrderHidden(user)).toBe(row.hideOrderTab);
  });

  it('derives dispatcher and security flags properly', () => {
    const disp = deriveRoleFlags(['ROLE_DISPATCHER']);
    expect(disp.isManagerOrWarehouse).toBe(true);
    expect(disp.isInternalStaff).toBe(true);
    expect(disp.isMerchantOrCustomer).toBe(false);

    const sec = deriveRoleFlags(['ROLE_SECURITY_GUARD']);
    expect(sec.isInternalStaff).toBe(true);
    expect(sec.isMerchantOrCustomer).toBe(false);
    expect(sec.isManagerOrWarehouse).toBe(false);

    // Hybrid Accountant + Merchant keeps order tab visible
    expect(isPureBackofficeOrderHidden(['ROLE_ACCOUNTANT', 'ROLE_MERCHANT'])).toBe(false);
  });
});
