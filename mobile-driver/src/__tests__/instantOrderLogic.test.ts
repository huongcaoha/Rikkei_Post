import {
  calculateCommissionBreakdown,
  calculateInstantCashFlow,
  computeHaversineRoadKm,
  formatVnd,
  getRequiredWalletBalance,
  hasSufficientWalletBalance,
  initialOfferState,
  mergeUserSessionWithProfile,
  offerReducer,
} from '../services/instantOrderLogic';
import { AuthResponse, OrderOfferPayload } from '../types';

const sampleOffer: OrderOfferPayload = {
  orderId: 101,
  trackingCode: 'RKP261223000101',
  pickupAddress: '12 Duy Tân, Cầu Giấy, Hà Nội',
  pickupLat: 21.0313,
  pickupLng: 105.7826,
  dropoffAddress: '54 Liễu Giai, Ba Đình, Hà Nội',
  dropoffLat: 21.0321,
  dropoffLng: 105.8145,
  distanceKm: 4.5,
  shippingFee: 50000,
  driverCommissionAmount: 10000,
  driverNetAmount: 40000,
  paymentMethod: 'ONLINE',
  timeoutSeconds: 20,
};

describe('calculateCommissionBreakdown', () => {
  it('computes +80% wallet delta and 20% commission for ONLINE orders', () => {
    const res = calculateCommissionBreakdown(50000, 0.2, 'ONLINE');
    expect(res.shippingFee).toBe(50000);
    expect(res.commissionAmount).toBe(10000);
    expect(res.driverNetAmount).toBe(40000);
    expect(res.paymentMethod).toBe('ONLINE');
    expect(res.walletDelta).toBe(40000);
  });

  it('computes +80% wallet delta for WALLET orders', () => {
    const res = calculateCommissionBreakdown(100000, 0.2, 'WALLET');
    expect(res.commissionAmount).toBe(20000);
    expect(res.driverNetAmount).toBe(80000);
    expect(res.walletDelta).toBe(80000);
  });

  it('computes -20% wallet delta for CASH orders (case-insensitive)', () => {
    const res = calculateCommissionBreakdown(50000, 0.2, ' cash ');
    expect(res.commissionAmount).toBe(10000);
    expect(res.driverNetAmount).toBe(40000);
    expect(res.paymentMethod).toBe('CASH');
    expect(res.walletDelta).toBe(-10000);
  });

  it('handles rounding and invalid negative fees safely', () => {
    const rounded = calculateCommissionBreakdown(22503, 0.2, 'CASH');
    expect(rounded.commissionAmount).toBe(4501);
    expect(rounded.driverNetAmount).toBe(18002);
    expect(rounded.walletDelta).toBe(-4501);

    const neg = calculateCommissionBreakdown(-10000, 0.2, 'ONLINE');
    expect(neg.shippingFee).toBe(0);
    expect(neg.commissionAmount).toBe(0);
    expect(neg.driverNetAmount).toBe(0);
    expect(neg.walletDelta).toBe(0);
  });
});

describe('hasSufficientWalletBalance (>= 20% gate)', () => {
  it('returns true when wallet balance equals or exceeds 20% commission', () => {
    expect(getRequiredWalletBalance(50000, 0.2)).toBe(10000);
    expect(hasSufficientWalletBalance(10000, 50000, 0.2)).toBe(true);
    expect(hasSufficientWalletBalance(150000, 50000, 0.2)).toBe(true);
  });

  it('returns false when wallet balance is below 20% commission or NaN', () => {
    expect(hasSufficientWalletBalance(9999, 50000, 0.2)).toBe(false);
    expect(hasSufficientWalletBalance(-5000, 50000, 0.2)).toBe(false);
    expect(hasSufficientWalletBalance(Number.NaN, 50000, 0.2)).toBe(false);
  });
});

describe('offerReducer (20s countdown & state machine)', () => {
  it('starts OFFERING with 20s countdown and expires after 20 TICKs', () => {
    let state = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
    });
    expect(state.status).toBe('OFFERING');
    expect(state.remainingSeconds).toBe(20);
    expect(state.offer?.orderId).toBe(101);

    for (let i = 0; i < 19; i++) {
      state = offerReducer(state, { type: 'TICK' });
      expect(state.status).toBe('OFFERING');
      expect(state.remainingSeconds).toBe(19 - i);
    }

    // 20th tick reaches 0 and transitions to EXPIRED
    state = offerReducer(state, { type: 'TICK' });
    expect(state.status).toBe('EXPIRED');
    expect(state.remainingSeconds).toBe(0);

    // Further ticks are no-ops
    const afterExpired = offerReducer(state, { type: 'TICK' });
    expect(afterExpired).toEqual(state);
  });

  it('transitions OFFERING -> ACCEPTING -> CONFIRMED', () => {
    let state = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
    });
    state = offerReducer(state, { type: 'ACCEPT' });
    expect(state.status).toBe('ACCEPTING');

    state = offerReducer(state, {
      type: 'CONFIRMED',
      orderId: 101,
      trackingCode: 'RKP261223000101',
    });
    expect(state.status).toBe('CONFIRMED');
    expect(state.confirmedTrackingCode).toBe('RKP261223000101');
  });

  it('transitions OFFERING -> ACCEPTING -> FAILED with reason', () => {
    let state = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
    });
    state = offerReducer(state, { type: 'ACCEPT' });
    state = offerReducer(state, {
      type: 'FAILED',
      orderId: 101,
      reason: 'Số dư ví không đủ 20% hoa hồng',
    });
    expect(state.status).toBe('FAILED');
    expect(state.errorMessage).toBe('Số dư ví không đủ 20% hoa hồng');
  });

  it('transitions OFFERING -> REJECTED and RESET restores initialOfferState', () => {
    let state = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
    });
    state = offerReducer(state, { type: 'REJECT' });
    expect(state.status).toBe('REJECTED');
    expect(state.remainingSeconds).toBe(0);

    state = offerReducer(state, { type: 'RESET' });
    expect(state).toEqual(initialOfferState);
  });

  it('ignores EXPIRE/CONFIRMED/FAILED for a different orderId', () => {
    const offering = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
    });
    const ignoredExpire = offerReducer(offering, { type: 'EXPIRE', orderId: 999 });
    expect(ignoredExpire.status).toBe('OFFERING');

    const matchedExpire = offerReducer(offering, { type: 'EXPIRE', orderId: 101 });
    expect(matchedExpire.status).toBe('EXPIRED');
  });

  it('catches up countdown accurately via SYNC_CLOCK across background / screen-off pause', () => {
    const t0 = 1_700_000_000_000;
    let state = offerReducer(initialOfferState, {
      type: 'OFFER_RECEIVED',
      payload: sampleOffer,
      nowMs: t0,
    });
    expect(state.remainingSeconds).toBe(20);
    expect(state.expiresAtMs).toBe(t0 + 20_000);

    // Simulate screen off for 12s then wake up -> remaining immediately snaps to 8s
    state = offerReducer(state, { type: 'SYNC_CLOCK', nowMs: t0 + 12_000 });
    expect(state.status).toBe('OFFERING');
    expect(state.remainingSeconds).toBe(8);

    // Simulate another 9s passing (21s total elapsed) -> EXPIRED
    state = offerReducer(state, { type: 'SYNC_CLOCK', nowMs: t0 + 21_000 });
    expect(state.status).toBe('EXPIRED');
    expect(state.remainingSeconds).toBe(0);
  });
});

describe('utility helpers', () => {
  it('formats VND and computes Haversine x1.3 road distance', () => {
    expect(formatVnd(50000)).toContain('50');
    expect(formatVnd(null)).toBe('0 đ');
    const km = computeHaversineRoadKm(21.0313, 105.7826, 21.0321, 105.8145);
    expect(km).toBeGreaterThan(3.5);
    expect(km).toBeLessThan(6.0);
  });
});

describe('mergeUserSessionWithProfile (session bootstrap regression)', () => {
  const savedUser: AuthResponse = {
    accessToken: 'jwt-access-123',
    refreshToken: 'jwt-refresh-456',
    tokenType: 'Bearer',
    userId: 42,
    username: 'driver42',
    fullName: 'Old Name',
    roles: ['ROLE_INSTANT_DRIVER'],
    approvalStatus: 'APPROVED',
  };

  it('preserves accessToken and refreshToken when /auth/me returns accessToken: null', () => {
    const meResponse: AuthResponse = {
      accessToken: null,
      refreshToken: null,
      userId: 42,
      username: 'driver42',
      fullName: 'Nguyễn Văn Tài',
      phoneNumber: '0901234567',
      roles: ['ROLE_INSTANT_DRIVER'],
      approvalStatus: 'APPROVED',
    };

    const merged = mergeUserSessionWithProfile(savedUser, meResponse, 'fallback-token');
    expect(merged.accessToken).toBe('jwt-access-123');
    expect(merged.refreshToken).toBe('jwt-refresh-456');
    expect(merged.fullName).toBe('Nguyễn Văn Tài');
    expect(merged.phoneNumber).toBe('0901234567');
  });

  it('falls back to stored token when savedUser is null and /auth/me returns null tokens', () => {
    const meResponse: AuthResponse = {
      accessToken: null,
      refreshToken: null,
      userId: 42,
      username: 'driver42',
      fullName: 'Nguyễn Văn Tài',
      roles: ['ROLE_INSTANT_DRIVER'],
      approvalStatus: 'APPROVED',
    };

    const merged = mergeUserSessionWithProfile(null, meResponse, 'stored-token-789');
    expect(merged.accessToken).toBe('stored-token-789');
    expect(merged.refreshToken).toBeNull();
  });
});

describe('calculateInstantCashFlow (COD Advance at Shop & Collection at Receiver)', () => {
  it('COD > shippingFee & SENDER pays CASH: driver advances (COD - ship) to Shop and collects COD from Receiver', () => {
    const res = calculateInstantCashFlow(200000, 30000, 'SENDER', 'CASH');
    expect(res.advanceToShopCash).toBe(170000);
    expect(res.collectFromShopCash).toBe(0);
    expect(res.collectFromReceiverCash).toBe(200000);
  });

  it('COD > 0 & RECEIVER pays CASH: driver advances full COD to Shop and collects (COD + ship) from Receiver', () => {
    const res = calculateInstantCashFlow(200000, 30000, 'RECEIVER', 'CASH');
    expect(res.advanceToShopCash).toBe(200000);
    expect(res.collectFromShopCash).toBe(0);
    expect(res.collectFromReceiverCash).toBe(230000);
  });

  it('0 COD & SENDER pays CASH: driver advances 0 and collects shippingFee from Shop', () => {
    const res = calculateInstantCashFlow(0, 25000, 'SENDER', 'CASH');
    expect(res.advanceToShopCash).toBe(0);
    expect(res.collectFromShopCash).toBe(25000);
    expect(res.collectFromReceiverCash).toBe(0);
  });
});
