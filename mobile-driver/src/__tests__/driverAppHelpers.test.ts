import {
  applyWsEventToActiveOrder,
  applyWsEventToActiveOrders,
  buildDriverMapStaticHtml,
  buildMapStatePayload,
  buildPayOsQrSvgData,
  canDriverClaimAdditionalOrder,
  computeBarHeightRatio,
  computeOrderNetEarning,
  formatPeriodTitle,
  getOrderHistoryStatusMeta,
  isDriverCancelLockedNow,
  isHttp404Error,
  isInstantOrderChatOpen,
  isPayOsTerminalStatus,
  mapHistoryOrderToActiveOrder,
  mapOfferPayloadToActiveOrder,
  mergeDriverChatMessages,
  normalizeActiveOrdersState,
  removeActiveOrderById,
  resolveApprovalDisplayStatus,
  resolveSelectedActiveOrder,
  serializeMapUpdateScript,
  shiftPeriodDate,
  shouldPollApprovalStatus,
  upsertActiveOrderList,
  validatePayOsTopupAmount,
  validateReturnFeeAmount,
} from '../services/driverAppHelpers';
import { OrderOfferPayload } from '../types';

const sampleOffer: OrderOfferPayload = {
  orderId: 501,
  trackingCode: 'RKP261224000501',
  pickupAddress: '10 Phạm Hùng, Nam Từ Liêm, Hà Nội',
  pickupLat: 21.0285,
  pickupLng: 105.7785,
  dropoffAddress: '88 Láng Hạ, Đống Đa, Hà Nội',
  dropoffLat: 21.0156,
  dropoffLng: 105.8142,
  senderName: 'Shop Hoa Tươi',
  senderPhone: '0911222333',
  receiverName: 'Anh Minh',
  receiverPhone: '0988777666',
  distanceKm: 5.2,
  shippingFee: 60000,
  driverCommissionAmount: 12000,
  driverNetAmount: 48000,
  paymentMethod: 'ONLINE',
  timeoutSeconds: 20,
};

describe('R2: Approval status sync helpers', () => {
  it('detects HTTP 404 errors cleanly', () => {
    expect(isHttp404Error({ response: { status: 404 } })).toBe(true);
    expect(isHttp404Error({ status: 404 })).toBe(true);
    expect(isHttp404Error({ response: { status: 500 } })).toBe(false);
    expect(isHttp404Error(new Error('Network Error'))).toBe(false);
  });

  it('retains APPROVED and REJECTED instead of falling back to PENDING_APPROVAL', () => {
    expect(
      resolveApprovalDisplayStatus(
        {
          userId: 1,
          username: 'driver1',
          fullName: 'Nguyen Van A',
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        false
      )
    ).toBe('APPROVED');

    expect(
      resolveApprovalDisplayStatus(
        {
          userId: 1,
          username: 'driver1',
          fullName: 'Nguyen Van A',
          approvalStatus: 'REJECTED',
          rejectionReason: 'Ảnh CCCD mờ',
          isActive: false,
        },
        false
      )
    ).toBe('REJECTED');

    expect(resolveApprovalDisplayStatus(null, true)).toBe('NOT_FOUND');
    expect(resolveApprovalDisplayStatus(null, false)).toBe('PENDING_APPROVAL');
  });

  it('polls only when status is PENDING_APPROVAL and target identifier is non-empty', () => {
    expect(shouldPollApprovalStatus('PENDING_APPROVAL', '0901234567')).toBe(true);
    expect(shouldPollApprovalStatus('PENDING_APPROVAL', '   ')).toBe(false);
    expect(shouldPollApprovalStatus('APPROVED', '0901234567')).toBe(false);
    expect(shouldPollApprovalStatus('REJECTED', '0901234567')).toBe(false);
    expect(shouldPollApprovalStatus('NOT_FOUND', '0901234567')).toBe(false);
  });
});

describe('R3: PayOS top-up validation & local SVG QR builder', () => {
  it('validates minimum 10,000 VND top-up amount', () => {
    expect(validatePayOsTopupAmount('100000')).toEqual({ valid: true, amount: 100000 });
    expect(validatePayOsTopupAmount(10000)).toEqual({ valid: true, amount: 10000 });
    expect(validatePayOsTopupAmount('9999').valid).toBe(false);
    expect(validatePayOsTopupAmount('abc').valid).toBe(false);
  });

  it('identifies PayOS terminal statuses', () => {
    expect(isPayOsTerminalStatus('COMPLETED')).toBe(true);
    expect(isPayOsTerminalStatus('CANCELLED')).toBe(true);
    expect(isPayOsTerminalStatus('EXPIRED')).toBe(true);
    expect(isPayOsTerminalStatus('PENDING')).toBe(false);
    expect(isPayOsTerminalStatus(null)).toBe(false);
  });

  it('builds a local SVG path matrix from an EMVCo VietQR payload without external APIs', () => {
    const sampleEmvQr =
      '00020101021238570010A00000072701270006970422011303923456789010208QRIBFTTA530370454061000005802VN62180814Nap vi TX 12346304ABCD';
    const svg = buildPayOsQrSvgData(sampleEmvQr);
    expect(svg).not.toBeNull();
    expect(svg!.size).toBeGreaterThan(20);
    expect(svg!.path.startsWith('M')).toBe(true);
    expect(svg!.path).toContain('h');
    expect(buildPayOsQrSvgData('')).toBeNull();
  });
});

describe('R4: DriverMapView static HTML & incremental state serialization', () => {
  it('builds static Leaflet HTML with multi-CDN & multi-tile fallback and MAP_READY protocol', () => {
    const html = buildDriverMapStaticHtml();
    expect(html).toContain('unpkg.com/leaflet@1.9.4');
    expect(html).toContain('cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4');
    expect(html).not.toContain('basemaps.cartocdn.com');
    expect(html).toContain('google.com/vt/lyrs=m');
    expect(html).toContain('tile.openstreetmap.org');
    expect(html).toContain('arcgisonline.com/ArcGIS/rest/services/World_Street_Map');
    expect(html).toContain('window.updateMapState');
    expect(html).toContain('textPopup(');
    expect(html).toContain("notifyParent({ type: 'MAP_READY' })");
    expect(html).toContain('recenter-btn');
    expect(html).toContain('<svg');
    expect(html).not.toContain('driver-core">TX<');
  });

  it('converts OSRM lnglat polyline to Leaflet latlng and serializes update script', () => {
    const payload = buildMapStatePayload({
      driverLocation: { lat: 21.0285, lng: 105.8542, label: 'Tài xế' },
      pickupLocation: { lat: 21.0313, lng: 105.7826, label: 'Shop' },
      dropoffLocation: { lat: 21.0156, lng: 105.8142, label: 'Khách' },
      polyline: [
        [105.7826, 21.0313],
        [105.8142, 21.0156],
      ],
      polylineOrder: 'lnglat',
    });

    expect(payload.route).toEqual([
      [21.0313, 105.7826],
      [21.0156, 105.8142],
    ]);

    const script = serializeMapUpdateScript(payload);
    expect(script).toContain('window.updateMapState');
    expect(script).toContain('21.0285');
    expect(script.endsWith('; true;')).toBe(true);
  });
});

describe('R5: WS cancel/auto-assign & return order helpers', () => {
  it('hydrates activeOrder from OFFER_CONFIRMED.order when auto-assigned from waiting queue', () => {
    const res = applyWsEventToActiveOrder(
      null,
      {
        type: 'OFFER_CONFIRMED',
        orderId: 501,
        trackingCode: 'RKP261224000501',
        order: sampleOffer,
      },
      null
    );

    expect(res.changed).toBe(true);
    expect(res.autoAssigned).toBe(true);
    expect(res.nextOrder?.orderId).toBe(501);
    expect(res.nextOrder?.status).toBe('ASSIGNED');
    expect(res.nextOrder?.pickupAddress).toBe(sampleOffer.pickupAddress);
  });

  it('clears activeOrder on matching ORDER_CANCELLED and ignores unrelated orderId', () => {
    const active = mapOfferPayloadToActiveOrder(sampleOffer);

    const unrelated = applyWsEventToActiveOrder(active, {
      type: 'ORDER_CANCELLED',
      orderId: 999,
      reason: 'Shop hủy đơn khác',
    });
    expect(unrelated.changed).toBe(false);
    expect(unrelated.nextOrder?.orderId).toBe(501);

    const matched = applyWsEventToActiveOrder(active, {
      type: 'ORDER_CANCELLED',
      orderId: 501,
      reason: 'Shop đã hủy đơn hàng',
    });
    expect(matched.changed).toBe(true);
    expect(matched.nextOrder).toBeNull();
    expect(matched.cancelReason).toBe('Shop đã hủy đơn hàng');
  });

  it('validates negotiated return fee (>= 0)', () => {
    expect(validateReturnFeeAmount('15000')).toEqual({ valid: true, amount: 15000 });
    expect(validateReturnFeeAmount('0')).toEqual({ valid: true, amount: 0 });
    expect(validateReturnFeeAmount('').valid).toBe(false);
    expect(validateReturnFeeAmount('   ').valid).toBe(false);
    expect(validateReturnFeeAmount('-5000').valid).toBe(false);
    expect(validateReturnFeeAmount('--').valid).toBe(false);
    expect(validateReturnFeeAmount('12..3').valid).toBe(false);
    expect(validateReturnFeeAmount('xyz').valid).toBe(false);
  });
});

describe('R6: Order history & earnings analytics helpers', () => {
  it('maps status badges and computes driver net earning accurately', () => {
    expect(getOrderHistoryStatusMeta('DELIVERED').label).toBe('Giao thành công');
    expect(getOrderHistoryStatusMeta('RETURNED').label).toBe('Đã hoàn hàng');
    expect(getOrderHistoryStatusMeta('CANCELLED').label).toBe('Đã hủy');

    expect(
      computeOrderNetEarning({ shippingFee: 50000, driverCommissionAmount: 10000 })
    ).toBe(40000);
    expect(computeOrderNetEarning({ shippingFee: 50000 })).toBe(40000);
  });

  it('shifts DAY/WEEK/MONTH/YEAR period dates safely including month-end clamping', () => {
    expect(shiftPeriodDate('2026-12-24', 'DAY', -1)).toBe('2026-12-23');
    expect(shiftPeriodDate('2026-12-24', 'WEEK', 1)).toBe('2026-12-31');
    expect(shiftPeriodDate('2026-01-31', 'MONTH', 1)).toBe('2026-02-28');
    expect(shiftPeriodDate('2026-12-24', 'YEAR', -1)).toBe('2025-12-24');

    expect(formatPeriodTitle('2026-12-24', 'DAY')).toBe('Ngày 24/12/2026');
    expect(formatPeriodTitle('2026-12-24', 'MONTH')).toBe('Tháng 12/2026');
    expect(formatPeriodTitle('2026-12-24', 'YEAR')).toBe('Năm 2026');
    expect(formatPeriodTitle('2026-12-24', 'WEEK')).toBe('Tuần 21/12 – 27/12/2026');
  });

  it('computes proportional bar chart ratios', () => {
    expect(computeBarHeightRatio(0, 100000)).toBe(0);
    expect(computeBarHeightRatio(50000, 100000)).toBe(0.5);
    expect(computeBarHeightRatio(1000, 100000)).toBe(0.06); // minimum visible sliver
    expect(computeBarHeightRatio(150000, 100000)).toBe(1);
  });

  it('handles leap year 2024-02-29 and Sunday/Monday ISO week boundaries', () => {
    expect(shiftPeriodDate('2024-02-29', 'YEAR', 1)).toBe('2025-02-28');
    expect(shiftPeriodDate('2024-02-29', 'YEAR', 4)).toBe('2028-02-29');
    expect(formatPeriodTitle('2026-12-21', 'WEEK')).toBe('Tuần 21/12 – 27/12/2026');
    expect(formatPeriodTitle('2026-12-27', 'WEEK')).toBe('Tuần 21/12 – 27/12/2026');
  });
});

describe('R2/R3/R4 Boundary: transition sequences, validation, malformed coords & injection safety', () => {
  it('models PENDING_APPROVAL -> APPROVED, REJECTED, and 404 deleted sequences', () => {
    expect(
      resolveApprovalDisplayStatus(
        { userId: 1, username: 'd1', fullName: 'A', approvalStatus: 'PENDING_APPROVAL', isActive: false },
        false
      )
    ).toBe('PENDING_APPROVAL');
    expect(
      resolveApprovalDisplayStatus(
        { userId: 1, username: 'd1', fullName: 'A', approvalStatus: ' approved ', isActive: true },
        false
      )
    ).toBe('APPROVED');
    expect(
      resolveApprovalDisplayStatus(
        { userId: 1, username: 'd1', fullName: 'A', approvalStatus: 'REJECTED', isActive: false },
        false
      )
    ).toBe('REJECTED');
    expect(resolveApprovalDisplayStatus(null, true)).toBe('NOT_FOUND');
  });

  it('rejects zero, negative, empty, and malformed PayOS top-up amounts', () => {
    expect(validatePayOsTopupAmount(0).valid).toBe(false);
    expect(validatePayOsTopupAmount(-10000).valid).toBe(false);
    expect(validatePayOsTopupAmount('').valid).toBe(false);
    expect(validatePayOsTopupAmount('100,000')).toEqual({ valid: true, amount: 100000 });
  });

  it('filters malformed polyline coordinates, honors polylineOrder latlng vs lnglat, and escapes JS-breakout strings', () => {
    const emptyPayload = buildMapStatePayload({
      driverLocation: null,
      pickupLocation: null,
      dropoffLocation: null,
      polyline: [[Number.NaN, 105.8], [21.0, Number.POSITIVE_INFINITY], [] as unknown as [number, number]],
      polylineOrder: 'lnglat',
    });
    expect(emptyPayload.driver).toBeNull();
    expect(emptyPayload.route).toEqual([]);

    const latLngPayload = buildMapStatePayload({
      driverLocation: { lat: 21.0285, lng: 105.8542, label: "TX'); alert(1); //" },
      polyline: [
        [21.0313, 105.7826],
        [21.0156, 105.8142],
      ],
      polylineOrder: 'latlng',
    });
    expect(latLngPayload.route).toEqual([
      [21.0313, 105.7826],
      [21.0156, 105.8142],
    ]);

    const script = serializeMapUpdateScript(latLngPayload);
    // JSON.stringify keeps the label inside a quoted JSON string so it cannot break out of window.updateMapState(...)
    expect(() => new Function('window', script)).not.toThrow();
    let captured: unknown = null;
    const fakeWindow = {
      updateMapState: (p: unknown) => {
        captured = p;
      },
    };
    new Function('window', script)(fakeWindow);
    expect((captured as { driver: { label: string } }).driver.label).toBe("TX'); alert(1); //");
  });

  it('includes valid waitingOrders markers in buildMapStatePayload and filters invalid ones', () => {
    const payload = buildMapStatePayload({
      driverLocation: { lat: 20.9763, lng: 105.7629 },
      waitingOrders: [
        { orderId: 10, trackingCode: 'RKP10', lat: 20.99, lng: 105.79, pickupDistanceKm: 3.4 },
        { orderId: 11, trackingCode: 'BAD', lat: 0, lng: 0, pickupDistanceKm: 99 },
        { orderId: 12, trackingCode: 'NAN', lat: Number.NaN, lng: 105.7 },
      ],
    });
    expect(payload.waitingOrders).toHaveLength(1);
    expect(payload.waitingOrders[0].orderId).toBe(10);
  });

  it('syncs active instant order from server history and clears delivered/returned/cancelled orders', () => {
    expect(mapHistoryOrderToActiveOrder(null)).toBeNull();
    expect(
      mapHistoryOrderToActiveOrder({
        id: 101,
        trackingCode: 'RKP101',
        currentStatus: 'DELIVERED',
        instantDispatchStatus: 'DELIVERED',
      })
    ).toBeNull();
    expect(
      mapHistoryOrderToActiveOrder({
        id: 102,
        trackingCode: 'RKP102',
        currentStatus: 'CANCELLED',
        instantDispatchStatus: 'CANCELLED',
      })
    ).toBeNull();

    const active = mapHistoryOrderToActiveOrder({
      id: 103,
      trackingCode: 'RKP103',
      currentStatus: 'CREATED',
      instantDispatchStatus: 'ASSIGNED',
      senderAddress: '12 Duy Tân',
      receiverAddress: '45 Cầu Giấy',
      itemName: 'Tài liệu',
      actualWeightGram: 500,
      shippingFee: 30000,
    });
    expect(active).not.toBeNull();
    expect(active?.orderId).toBe(103);
    expect(active?.status).toBe('ASSIGNED');
    expect(active?.driverNetAmount).toBe(24000);
    expect(active?.itemName).toBe('Tài liệu');
  });

  it('includes valid hotspots circles in buildMapStatePayload and filters invalid coords/radii', () => {
    const payload = buildMapStatePayload({
      driverLocation: { lat: 21.0285, lng: 105.8542 },
      hotspots: [
        {
          zoneId: 'zone_ok',
          lat: 21.031,
          lng: 105.855,
          radiusMeters: 1000,
          waitingOrders: 4,
          onlineDrivers: 1,
          demandRatio: 4.0,
          recommendedMultiplier: 1.4,
          intensity: 'SURGE',
        },
        {
          zoneId: 'zone_zero_origin',
          lat: 0,
          lng: 0,
          radiusMeters: 1000,
          waitingOrders: 3,
          intensity: 'SURGE',
        },
        {
          zoneId: 'zone_bad_radius',
          lat: 21.04,
          lng: 105.86,
          radiusMeters: 0,
          waitingOrders: 3,
          intensity: 'HIGH',
        },
        {
          zoneId: 'zone_nan_lat',
          lat: Number.NaN,
          lng: 105.86,
          radiusMeters: 1000,
          waitingOrders: 3,
          intensity: 'HIGH',
        },
        {
          zoneId: 'zone_out_of_range',
          lat: 95,
          lng: 105.86,
          radiusMeters: 1000,
          waitingOrders: 2,
          intensity: 'HIGH',
        },
      ],
    });

    expect(payload.hotspots).toHaveLength(1);
    expect(payload.hotspots[0].zoneId).toBe('zone_ok');
    expect(payload.hotspots[0].radiusMeters).toBe(1000);

    const html = buildDriverMapStaticHtml();
    expect(html).toContain('hotspotLayers');
    expect(html).toContain('L.circle');
    expect(html).toContain('🔥 Vùng nóng:');
    expect(html).toContain('circle.bindPopup(textPopup(');
  });

  it('enforces daily cancel lock until midnight and unlocks automatically after lock timestamp', () => {
    const now = Date.parse('2026-12-27T18:00:00');
    expect(isDriverCancelLockedNow('2026-12-28T00:00:00', now)).toBe(true);
    const nextDay = Date.parse('2026-12-28T00:00:01');
    expect(isDriverCancelLockedNow('2026-12-28T00:00:00', nextDay)).toBe(false);
    expect(isDriverCancelLockedNow(null, now)).toBe(false);
  });

  it('supports multiple concurrent active orders, selective WS cancellation, and max cap check', () => {
    const order1 = mapOfferPayloadToActiveOrder(sampleOffer);
    const order2 = mapOfferPayloadToActiveOrder({ ...sampleOffer, orderId: 502, trackingCode: 'RKP261224000502' });

    const list1 = upsertActiveOrderList([], order1);
    const list2 = upsertActiveOrderList(list1, order2);
    expect(list2).toHaveLength(2);
    expect(canDriverClaimAdditionalOrder(list2.length, 3)).toBe(true);
    expect(canDriverClaimAdditionalOrder(list2.length, 2)).toBe(false);
    expect(canDriverClaimAdditionalOrder(1, 1)).toBe(false);

    // Selecting order 502 resolves to order 502; falling back when missing resolves to first remaining
    expect(resolveSelectedActiveOrder(list2, 502)?.orderId).toBe(502);
    const afterCancelOne = removeActiveOrderById(list2, 502);
    expect(afterCancelOne.map((o) => o.orderId)).toEqual([501]);
    expect(resolveSelectedActiveOrder(afterCancelOne, 502)?.orderId).toBe(501);

    // WS ORDER_CANCELLED for 501 only removes 501 and leaves 502 intact
    const wsRes = applyWsEventToActiveOrders(list2, {
      event: 'ORDER_CANCELLED',
      orderId: 501,
    });
    expect(wsRes.changed).toBe(true);
    expect(wsRes.cancelledOrderId).toBe(501);
    expect(wsRes.orders.map((o) => o.orderId)).toEqual([502]);

    // Normalizing backend active-list response drops terminal orders and deduplicates
    const normalized = normalizeActiveOrdersState({
      orders: [
        { id: 501, trackingCode: 'RKP1', currentStatus: 'CREATED', instantDispatchStatus: 'ASSIGNED' },
        { id: 501, trackingCode: 'RKP1', currentStatus: 'CREATED', instantDispatchStatus: 'ASSIGNED' },
        { id: 502, trackingCode: 'RKP2', currentStatus: 'PICKED_UP', instantDispatchStatus: 'PICKED_UP' },
        { id: 503, trackingCode: 'RKP3', currentStatus: 'DELIVERED', instantDispatchStatus: 'DELIVERED' },
      ],
    });
    expect(normalized.map((o) => o.orderId)).toEqual([501, 502]);
  });

  it('renders small red dots for waiting/searching orders and manages instant chat session state', () => {
    const html = buildDriverMapStaticHtml();
    expect(html).toContain('.pin-waiting-dot');
    expect(html).toContain('background: #dc2626');
    expect(html).not.toContain('pin-waiting">📦');

    expect(isInstantOrderChatOpen('PICKED_UP', true)).toBe(true);
    expect(isInstantOrderChatOpen('DELIVERED', true)).toBe(false);
    expect(isInstantOrderChatOpen('RETURNED', true)).toBe(false);
    expect(isInstantOrderChatOpen('CANCELLED', true)).toBe(false);
    expect(isInstantOrderChatOpen('ASSIGNED', false)).toBe(false);

    const merged = mergeDriverChatMessages(
      [
        {
          id: 1,
          orderId: 501,
          trackingCode: 'RKP501',
          senderUserId: 10,
          senderRole: 'SHOP',
          senderName: 'Shop',
          content: 'Alo',
          createdAt: '2027-01-01T10:00:00Z',
          mine: false,
        },
      ],
      {
        id: 1,
        orderId: 501,
        trackingCode: 'RKP501',
        senderUserId: 10,
        senderRole: 'SHOP',
        senderName: 'Shop',
        content: 'Alo',
        createdAt: '2027-01-01T10:00:00Z',
        mine: false,
      }
    );
    expect(merged).toHaveLength(1);
    const merged2 = mergeDriverChatMessages(merged, {
      id: 2,
      orderId: 501,
      trackingCode: 'RKP501',
      senderUserId: 20,
      senderRole: 'DRIVER',
      senderName: 'Driver',
      content: 'Ok shop',
      createdAt: '2027-01-01T10:01:00Z',
      mine: true,
    });
    expect(merged2.map((m: { id: number }) => m.id)).toEqual([1, 2]);
  });
});
