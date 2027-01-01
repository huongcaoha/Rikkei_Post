import QRCode from 'qrcode';
import {
  ActiveInstantOrder,
  DriverOrderHistoryItem,
  DriverStatusResponse,
  EarningsPeriod,
  OrderChatMessage,
  OrderOfferPayload,
} from '../types';
import { calculateCommissionBreakdown } from './instantOrderLogic';
import { WsIncomingMessage } from './wsClient';

// ============================================================================
// R2: Approval Status Sync Helpers
// ============================================================================

export function isHttp404Error(err: unknown): boolean {
  const anyErr = err as { response?: { status?: number }; status?: number };
  return anyErr?.response?.status === 404 || anyErr?.status === 404;
}

export type ApprovalScreenDisplayStatus =
  | 'APPROVED'
  | 'REJECTED'
  | 'NOT_FOUND'
  | 'PENDING_APPROVAL';

export function resolveApprovalDisplayStatus(
  pendingStatus: DriverStatusResponse | null,
  notFound404: boolean
): ApprovalScreenDisplayStatus {
  if (notFound404) {
    return 'NOT_FOUND';
  }
  const raw = String(pendingStatus?.approvalStatus || '')
    .trim()
    .toUpperCase();
  if (raw === 'APPROVED') return 'APPROVED';
  if (raw === 'REJECTED') return 'REJECTED';
  return 'PENDING_APPROVAL';
}

export function shouldPollApprovalStatus(
  statusKey: ApprovalScreenDisplayStatus | string,
  targetIdentifier: string
): boolean {
  return statusKey === 'PENDING_APPROVAL' && targetIdentifier.trim().length > 0;
}

// ============================================================================
// R3: PayOS Top-up & Local SVG QR Helpers
// ============================================================================

export const PAYOS_MIN_TOPUP_VND = 10000;
export const PAYOS_QUICK_AMOUNTS_VND = [50000, 100000, 200000, 500000] as const;

export function validatePayOsTopupAmount(raw: string | number): {
  valid: boolean;
  amount: number;
  error?: string;
} {
  let amount: number;
  if (typeof raw === 'number') {
    amount = raw;
  } else {
    const normalized = String(raw ?? '').trim().replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(normalized)) {
      return {
        valid: false,
        amount: 0,
        error: 'Số tiền nạp tối thiểu là 10.000 đ.',
      };
    }
    amount = Number(normalized);
  }
  if (!Number.isFinite(amount) || amount < PAYOS_MIN_TOPUP_VND) {
    return {
      valid: false,
      amount: 0,
      error: 'Số tiền nạp tối thiểu là 10.000 đ.',
    };
  }
  return {
    valid: true,
    amount: Math.round(amount),
  };
}

export function isPayOsTerminalStatus(status: string | undefined | null): boolean {
  const norm = String(status || '').trim().toUpperCase();
  return norm === 'COMPLETED' || norm === 'CANCELLED' || norm === 'EXPIRED';
}

export interface QrSvgData {
  size: number;
  path: string;
}

export function buildPayOsQrSvgData(qrString: string, quietZone = 2): QrSvgData | null {
  const trimmed = (qrString || '').trim();
  if (!trimmed) return null;
  try {
    const qr = QRCode.create(trimmed, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const totalSize = count + quietZone * 2;
    const segments: string[] = [];

    for (let r = 0; r < count; r += 1) {
      let runStart = -1;
      for (let c = 0; c <= count; c += 1) {
        const dark = c < count ? Boolean(qr.modules.get(r, c)) : false;
        if (dark && runStart === -1) {
          runStart = c;
        } else if (!dark && runStart !== -1) {
          const width = c - runStart;
          segments.push(`M${runStart + quietZone},${r + quietZone}h${width}v1h-${width}z`);
          runStart = -1;
        }
      }
    }

    return {
      size: totalSize,
      path: segments.join(''),
    };
  } catch {
    return null;
  }
}

// ============================================================================
// R4: DriverMapView Static HTML & State Serialization Helpers
// ============================================================================

export interface MapPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface WaitingOrderMapMarker {
  orderId: number;
  trackingCode: string;
  lat: number;
  lng: number;
  pickupDistanceKm?: number;
  driverNetAmount?: number;
  pickupAddress?: string;
}

export interface HotspotMapCircle {
  zoneId: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  waitingOrders: number;
  onlineDrivers?: number;
  demandRatio?: number;
  recommendedMultiplier?: number;
  intensity: string;
}

export interface MapStatePayload {
  driver: MapPoint | null;
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  route: [number, number][];
  waitingOrders: WaitingOrderMapMarker[];
  hotspots: HotspotMapCircle[];
}

export function buildMapStatePayload(opts: {
  driverLocation?: MapPoint | null;
  pickupLocation?: MapPoint | null;
  dropoffLocation?: MapPoint | null;
  polyline?: [number, number][];
  polylineOrder?: 'lnglat' | 'latlng';
  waitingOrders?: WaitingOrderMapMarker[];
  hotspots?: HotspotMapCircle[];
}): MapStatePayload {
  const order = opts.polylineOrder ?? 'lnglat';
  const route: [number, number][] = (opts.polyline || [])
    .filter((pair) => Array.isArray(pair) && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]))
    .map((pair) => (order === 'lnglat' ? [pair[1], pair[0]] : [pair[0], pair[1]]));

  return {
    driver: opts.driverLocation ?? null,
    pickup: opts.pickupLocation ?? null,
    dropoff: opts.dropoffLocation ?? null,
    route,
    waitingOrders: (opts.waitingOrders || []).filter(
      (w) => Number.isFinite(w.lat) && Number.isFinite(w.lng) && (w.lat !== 0 || w.lng !== 0)
    ),
    hotspots: (opts.hotspots || []).filter(
      (h) =>
        Boolean(h) &&
        Number.isFinite(h.lat) &&
        Number.isFinite(h.lng) &&
        h.lat >= -90 &&
        h.lat <= 90 &&
        h.lng >= -180 &&
        h.lng <= 180 &&
        (h.lat !== 0 || h.lng !== 0) &&
        Number.isFinite(h.radiusMeters) &&
        h.radiusMeters > 0 &&
        Number.isFinite(h.waitingOrders) &&
        h.waitingOrders > 0
    ),
  };
}

export function serializeMapUpdateScript(payload: MapStatePayload): string {
  return `window.updateMapState && window.updateMapState(${JSON.stringify(payload)}); true;`;
}

export function buildDriverMapStaticHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Rikkei Post Driver Map</title>
  <link id="leaflet-css" rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; }
    html, body, #map {
      height: 100%;
      width: 100%;
      margin: 0;
      padding: 0;
      background: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      overflow: hidden;
    }
    .driver-badge {
      position: relative;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .driver-pulse {
      position: absolute;
      width: 34px;
      height: 34px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.25);
      animation: rkpPulse 2s infinite;
    }
    .driver-core {
      position: relative;
      width: 26px;
      height: 26px;
      border-radius: 999px;
      background: #2563eb;
      color: #ffffff;
      border: 2.5px solid #ffffff;
      box-shadow: 0 3px 10px rgba(37, 99, 235, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 800;
    }
    .pin-marker {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 28px;
      padding: 0 9px;
      border-radius: 999px;
      color: #ffffff;
      font-weight: 800;
      font-size: 11px;
      border: 2px solid #ffffff;
      box-shadow: 0 3px 8px rgba(15, 23, 42, 0.28);
      white-space: nowrap;
    }
    .pin-pickup { background: #059669; }
    .pin-dropoff { background: #dc2626; }
    .pin-waiting-dot {
      width: 12px;
      height: 12px;
      border-radius: 999px;
      background: #dc2626;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.24), 0 2px 6px rgba(15, 23, 42, 0.35);
    }
    .recenter-btn {
      position: absolute;
      right: 12px;
      bottom: 14px;
      z-index: 1000;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.16);
      cursor: pointer;
    }
    .recenter-btn:active {
      transform: scale(0.96);
    }
    #map-error {
      display: none;
      position: absolute;
      inset: 0;
      z-index: 1200;
      background: #f8fafc;
      color: #334155;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 20px;
      font-size: 13px;
      font-weight: 600;
    }
    @keyframes rkpPulse {
      0% { transform: scale(0.85); opacity: 0.9; }
      70% { transform: scale(1.35); opacity: 0; }
      100% { transform: scale(1.35); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <button id="recenter-btn" class="recenter-btn" type="button">Định vị</button>
  <div id="map-error">Không thể tải bản đồ. Vui lòng kiểm tra kết nối mạng.</div>

  <script>
    (function() {
      var map = null;
      var tileLayer = null;
      var driverMarker = null;
      var pickupMarker = null;
      var dropoffMarker = null;
      var waitingMarkers = [];
      var hotspotLayers = [];
      var routeCasing = null;
      var routeLine = null;
      var userInteracted = false;
      var lastSignature = '';
      var lastDriverCoords = null;
      var lastBounds = null;
      var pendingPayload = null;
      var tileIndex = 0;

      var TILE_PROVIDERS = [
        {
          url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=vi',
          opts: { subdomains: '0123', maxZoom: 20, attribution: '&copy; Google Maps' }
        },
        {
          url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          opts: { maxZoom: 19, attribution: '&copy; OpenStreetMap' }
        },
        {
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
          opts: { maxZoom: 19, attribution: '&copy; Esri' }
        }
      ];

      function notifyParent(msg) {
        var serialized = JSON.stringify(msg);
        if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
          window.ReactNativeWebView.postMessage(serialized);
        } else if (window.parent && window.parent !== window && typeof window.parent.postMessage === 'function') {
          window.parent.postMessage(msg, '*');
        }
      }

      function attachTileLayer(idx) {
        if (!map || idx >= TILE_PROVIDERS.length) return;
        tileIndex = idx;
        if (tileLayer) {
          map.removeLayer(tileLayer);
        }
        var provider = TILE_PROVIDERS[idx];
        tileLayer = L.tileLayer(provider.url, provider.opts);
        var errorCount = 0;
        tileLayer.on('tileerror', function() {
          errorCount += 1;
          if (errorCount >= 4 && tileIndex + 1 < TILE_PROVIDERS.length) {
            attachTileLayer(tileIndex + 1);
          }
        });
        tileLayer.addTo(map);
      }

      function textPopup(label) {
        var el = document.createElement('span');
        el.textContent = String(label || '');
        return el;
      }

      function buildSignature(payload) {
        var p = payload.pickup ? payload.pickup.lat + ',' + payload.pickup.lng : '';
        var d = payload.dropoff ? payload.dropoff.lat + ',' + payload.dropoff.lng : '';
        var rLen = payload.route ? payload.route.length : 0;
        var wLen = payload.waitingOrders ? payload.waitingOrders.length : 0;
        return p + '|' + d + '|' + rLen + '|' + wLen;
      }

      function renderState(payload) {
        if (!payload || !map || typeof L === 'undefined') {
          pendingPayload = payload;
          return;
        }

        var bounds = [];
        var sig = buildSignature(payload);
        var routeOrOrderChanged = sig !== lastSignature;
        lastSignature = sig;

        if (payload.driver && Number.isFinite(payload.driver.lat) && Number.isFinite(payload.driver.lng)) {
          var dLatLng = [payload.driver.lat, payload.driver.lng];
          if (lastDriverCoords) {
            var jumped = Math.abs(lastDriverCoords[0] - dLatLng[0]) > 0.004 || Math.abs(lastDriverCoords[1] - dLatLng[1]) > 0.004;
            if (jumped) {
              userInteracted = false;
            }
          }
          lastDriverCoords = dLatLng;
          if (!driverMarker) {
            var bikeSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5V14l-3-3 4-3 2 3h2"/></svg>';
            var dIcon = L.divIcon({
              className: '',
              html: '<div class="driver-badge"><div class="driver-pulse"></div><div class="driver-core">' + bikeSvg + '</div></div>',
              iconSize: [34, 34],
              iconAnchor: [17, 17]
            });
            driverMarker = L.marker(dLatLng, { icon: dIcon, zIndexOffset: 500 })
              .addTo(map)
              .bindPopup(textPopup(payload.driver.label || 'Vị trí tài xế'));
          } else {
            driverMarker.setLatLng(dLatLng);
            driverMarker.setPopupContent(textPopup(payload.driver.label || 'Vị trí tài xế'));
          }
          bounds.push(dLatLng);
        } else if (driverMarker) {
          map.removeLayer(driverMarker);
          driverMarker = null;
        }

        if (payload.pickup && Number.isFinite(payload.pickup.lat) && Number.isFinite(payload.pickup.lng)) {
          var pLatLng = [payload.pickup.lat, payload.pickup.lng];
          if (!pickupMarker) {
            var pIcon = L.divIcon({
              className: '',
              html: '<div class="pin-marker pin-pickup">Lấy</div>',
              iconSize: [44, 28],
              iconAnchor: [22, 14]
            });
            pickupMarker = L.marker(pLatLng, { icon: pIcon })
              .addTo(map)
              .bindPopup(textPopup(payload.pickup.label || 'Điểm lấy hàng'));
          } else {
            pickupMarker.setLatLng(pLatLng);
            pickupMarker.setPopupContent(textPopup(payload.pickup.label || 'Điểm lấy hàng'));
          }
          bounds.push(pLatLng);
        } else if (pickupMarker) {
          map.removeLayer(pickupMarker);
          pickupMarker = null;
        }

        if (payload.dropoff && Number.isFinite(payload.dropoff.lat) && Number.isFinite(payload.dropoff.lng)) {
          var rLatLng = [payload.dropoff.lat, payload.dropoff.lng];
          if (!dropoffMarker) {
            var rIcon = L.divIcon({
              className: '',
              html: '<div class="pin-marker pin-dropoff">Giao</div>',
              iconSize: [48, 28],
              iconAnchor: [24, 14]
            });
            dropoffMarker = L.marker(rLatLng, { icon: rIcon })
              .addTo(map)
              .bindPopup(textPopup(payload.dropoff.label || 'Điểm giao hàng'));
          } else {
            dropoffMarker.setLatLng(rLatLng);
            dropoffMarker.setPopupContent(textPopup(payload.dropoff.label || 'Điểm giao hàng'));
          }
          bounds.push(rLatLng);
        } else if (dropoffMarker) {
          map.removeLayer(dropoffMarker);
          dropoffMarker = null;
        }

        for (var wi = 0; wi < waitingMarkers.length; wi++) {
          map.removeLayer(waitingMarkers[wi]);
        }
        waitingMarkers = [];

        for (var hi = 0; hi < hotspotLayers.length; hi++) {
          map.removeLayer(hotspotLayers[hi]);
        }
        hotspotLayers = [];

        if (Array.isArray(payload.hotspots) && payload.hotspots.length > 0) {
          for (var j = 0; j < payload.hotspots.length; j++) {
            (function(hs) {
              if (!Number.isFinite(hs.lat) || !Number.isFinite(hs.lng) || !Number.isFinite(hs.radiusMeters) || hs.radiusMeters <= 0) return;
              var isSurge = String(hs.intensity || '').toUpperCase() === 'SURGE';
              var strokeColor = isSurge ? '#dc2626' : '#f59e0b';
              var fillColor = isSurge ? '#ef4444' : '#f59e0b';
              var circle = L.circle([hs.lat, hs.lng], {
                radius: hs.radiusMeters,
                color: strokeColor,
                weight: 2,
                opacity: 0.75,
                fillColor: fillColor,
                fillOpacity: isSurge ? 0.24 : 0.16
              }).addTo(map);
              var multText = (Number.isFinite(hs.recommendedMultiplier) && hs.recommendedMultiplier > 1)
                ? ' • Đề xuất x' + Number(hs.recommendedMultiplier).toFixed(1)
                : '';
              var driversText = Number.isFinite(hs.onlineDrivers)
                ? ' • ' + hs.onlineDrivers + ' tài xế'
                : '';
              var hsLabel = '🔥 Vùng nóng: ' + hs.waitingOrders + ' đơn chờ' + driversText + multText;
              circle.bindPopup(textPopup(hsLabel));
              hotspotLayers.push(circle);
            })(payload.hotspots[j]);
          }
        }

        if (Array.isArray(payload.waitingOrders) && payload.waitingOrders.length > 0) {
          for (var i = 0; i < payload.waitingOrders.length; i++) {
            (function(wo) {
              if (!Number.isFinite(wo.lat) || !Number.isFinite(wo.lng)) return;
              var wIcon = L.divIcon({
                className: '',
                html: '<div class="pin-waiting-dot"></div>',
                iconSize: [14, 14],
                iconAnchor: [7, 7]
              });
              var label = 'Đơn chờ #' + (wo.trackingCode || wo.orderId)
                + (Number.isFinite(wo.pickupDistanceKm) ? ' • Cách ' + wo.pickupDistanceKm.toFixed(1) + ' km' : '');
              var wm = L.marker([wo.lat, wo.lng], { icon: wIcon, zIndexOffset: 300 })
                .addTo(map)
                .bindPopup(textPopup(label));
              wm.on('click', function() {
                notifyParent({ type: 'SELECT_WAITING_ORDER', orderId: wo.orderId });
              });
              waitingMarkers.push(wm);
              bounds.push([wo.lat, wo.lng]);
            })(payload.waitingOrders[i]);
          }
        }

        if (routeCasing) { map.removeLayer(routeCasing); routeCasing = null; }
        if (routeLine) { map.removeLayer(routeLine); routeLine = null; }

        if (payload.route && payload.route.length >= 2) {
          routeCasing = L.polyline(payload.route, {
            color: '#FEE2E2',
            weight: 8,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(map);
          routeLine = L.polyline(payload.route, {
            color: '#DC2626',
            weight: 5,
            opacity: 0.9,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(map);
          bounds = bounds.concat(payload.route);
        }

        lastBounds = bounds.length > 0 ? bounds : null;

        if (!userInteracted || routeOrOrderChanged) {
          if (bounds.length >= 2) {
            map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
          } else if (bounds.length === 1) {
            map.setView(bounds[0], 15);
          }
        }
      }

      window.updateMapState = function(payload) {
        renderState(payload);
      };

      window.addEventListener('message', function(event) {
        var msg = event && event.data;
        if (typeof msg === 'string') {
          try { msg = JSON.parse(msg); } catch (e) { return; }
        }
        if (msg && msg.type === 'MAP_STATE_UPDATE' && msg.payload) {
          renderState(msg.payload);
        }
      });

      document.getElementById('recenter-btn').addEventListener('click', function() {
        userInteracted = false;
        notifyParent({ type: 'REQUEST_RECENTER' });
        if (!map || !lastBounds || lastBounds.length === 0) return;
        if (lastBounds.length >= 2) {
          map.fitBounds(lastBounds, { padding: [36, 36], maxZoom: 16 });
        } else {
          map.setView(lastBounds[0], 15);
        }
      });

      function initMap() {
        if (typeof L === 'undefined') {
          document.getElementById('map-error').style.display = 'flex';
          return;
        }
        map = L.map('map', {
          zoomControl: true,
          attributionControl: false
        }).setView([21.0285, 105.8542], 14);

        map.on('dragstart zoomstart', function(ev) {
          if (ev && ev.originalEvent) {
            userInteracted = true;
          }
        });

        attachTileLayer(0);

        if (pendingPayload) {
          var p = pendingPayload;
          pendingPayload = null;
          renderState(p);
        }

        notifyParent({ type: 'MAP_READY' });
      }

      function loadScript(src, onload, onerror) {
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.onload = onload;
        s.onerror = onerror;
        document.head.appendChild(s);
      }

      function loadLeafletAndInit() {
        loadScript(
          'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
          initMap,
          function() {
            var css = document.getElementById('leaflet-css');
            if (css) {
              css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
            }
            loadScript(
              'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js',
              initMap,
              function() {
                document.getElementById('map-error').style.display = 'flex';
              }
            );
          }
        );
      }

      loadLeafletAndInit();
    })();
  </script>
</body>
</html>`;
}

// ============================================================================
// R5: WS Cancel / Auto-Assign & Return Order Helpers
// ============================================================================

export function mapOfferPayloadToActiveOrder(
  offer: OrderOfferPayload,
  trackingCodeOverride?: string
): ActiveInstantOrder {
  return {
    orderId: offer.orderId,
    trackingCode: trackingCodeOverride || offer.trackingCode,
    pickupAddress: offer.pickupAddress,
    pickupLat: offer.pickupLat,
    pickupLng: offer.pickupLng,
    dropoffAddress: offer.dropoffAddress,
    dropoffLat: offer.dropoffLat,
    dropoffLng: offer.dropoffLng,
    senderName: offer.senderName,
    senderPhone: offer.senderPhone,
    receiverName: offer.receiverName,
    receiverPhone: offer.receiverPhone,
    itemName: offer.itemName,
    actualWeightGram: offer.actualWeightGram,
    distanceKm: offer.distanceKm,
    shippingFee: offer.shippingFee,
    driverCommissionAmount: offer.driverCommissionAmount,
    driverNetAmount: offer.driverNetAmount,
    paymentMethod: offer.paymentMethod,
    paymentParty: offer.paymentParty,
    codAmount: offer.codAmount,
    status: 'ASSIGNED',
    assignedAt: new Date().toISOString(),
  };
}

export const DRIVER_CANCEL_PRESET_REASONS = [
  'Xe hỏng',
  'Hàng to nặng không đúng với kích thước khai báo khi tạo đơn hàng',
  'Không liên hệ được với shop',
] as const;

export function isDriverCancelLockedNow(
  lockedUntil?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!lockedUntil) return false;
  const target = Date.parse(lockedUntil);
  if (!Number.isFinite(target)) return false;
  return nowMs < target;
}

export function mapHistoryOrderToActiveOrder(
  item: DriverOrderHistoryItem | null | undefined
): ActiveInstantOrder | null {
  if (!item || !item.id) return null;
  const dispatchStatus = String(
    item.instantDispatchStatus || item.currentStatus || ''
  )
    .trim()
    .toUpperCase();
  const currentStatus = String(item.currentStatus || '').trim().toUpperCase();
  if (
    currentStatus === 'DELIVERED' ||
    currentStatus === 'RETURNED' ||
    currentStatus === 'CANCELLED'
  ) {
    return null;
  }
  if (
    dispatchStatus !== 'ASSIGNED' &&
    dispatchStatus !== 'PICKED_UP' &&
    dispatchStatus !== 'RETURNING'
  ) {
    return null;
  }

  const fee = Number(item.shippingFee ?? 0);
  const commission =
    item.driverCommissionAmount !== undefined && item.driverCommissionAmount !== null
      ? Number(item.driverCommissionAmount)
      : Math.round(fee * 0.2);

  return {
    orderId: item.id,
    trackingCode: item.trackingCode,
    pickupAddress: item.senderAddress || '',
    pickupLat: Number(item.senderLat ?? 0),
    pickupLng: Number(item.senderLng ?? 0),
    dropoffAddress: item.receiverAddress || '',
    dropoffLat: Number(item.receiverLat ?? 0),
    dropoffLng: Number(item.receiverLng ?? 0),
    senderName: item.senderName,
    senderPhone: item.senderPhone,
    receiverName: item.receiverName,
    receiverPhone: item.receiverPhone,
    itemName: item.itemName,
    actualWeightGram: item.actualWeightGram,
    distanceKm: Number(item.distanceKm ?? 0),
    shippingFee: fee,
    driverCommissionAmount: commission,
    driverNetAmount: Math.max(0, fee - commission),
    paymentMethod: String(item.paymentMethod || 'CASH'),
    paymentParty: item.paymentParty || 'RECEIVER',
    codAmount: Number(item.codAmount ?? 0),
    status: dispatchStatus as ActiveInstantOrder['status'],
    assignedAt: item.createdAt,
    pickedUpAt: item.pickupCompletedAt,
    returnFeeAmount: item.returnFeeAmount,
  };
}

export function validateReturnFeeAmount(raw: string | number): {
  valid: boolean;
  amount: number;
  error?: string;
} {
  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else {
    const normalized = String(raw ?? '').trim().replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(normalized)) {
      return {
        valid: false,
        amount: 0,
        error: 'Phí hoàn hàng phải là số hợp lệ lớn hơn hoặc bằng 0 đ.',
      };
    }
    num = Number(normalized);
  }
  if (!Number.isFinite(num) || num < 0) {
    return {
      valid: false,
      amount: 0,
      error: 'Phí hoàn hàng phải lớn hơn hoặc bằng 0 đ.',
    };
  }
  return {
    valid: true,
    amount: Math.round(num),
  };
}

export function applyWsEventToActiveOrder(
  currentOrder: ActiveInstantOrder | null,
  msg: WsIncomingMessage,
  lastOffer?: OrderOfferPayload | null
): {
  nextOrder: ActiveInstantOrder | null;
  changed: boolean;
  cancelledOrderId?: number;
  cancelReason?: string;
  autoAssigned?: boolean;
} {
  if (msg.type === 'ORDER_CANCELLED') {
    if (currentOrder && currentOrder.orderId === msg.orderId) {
      return {
        nextOrder: null,
        changed: true,
        cancelledOrderId: msg.orderId,
        cancelReason: msg.reason || 'Shop đã hủy đơn hàng này.',
      };
    }
    return {
      nextOrder: currentOrder,
      changed: false,
      cancelledOrderId: msg.orderId,
      cancelReason: msg.reason,
    };
  }

  if (msg.type === 'OFFER_CONFIRMED') {
    if (msg.order) {
      return {
        nextOrder: mapOfferPayloadToActiveOrder(msg.order, msg.trackingCode),
        changed: true,
        autoAssigned: !lastOffer || lastOffer.orderId !== msg.orderId,
      };
    }
    if (lastOffer && lastOffer.orderId === msg.orderId) {
      return {
        nextOrder: mapOfferPayloadToActiveOrder(lastOffer, msg.trackingCode),
        changed: true,
        autoAssigned: false,
      };
    }
  }

  return {
    nextOrder: currentOrder,
    changed: false,
  };
}

// ============================================================================
// R6: Order History & Earnings Analytics Helpers
// ============================================================================

export const ORDER_HISTORY_STATUS_FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DELIVERED', label: 'Hoàn thành' },
  { key: 'RETURNED', label: 'Hoàn hàng' },
  { key: 'PICKED_UP', label: 'Đang giao' },
  { key: 'RETURNING', label: 'Đang hoàn' },
  { key: 'CANCELLED', label: 'Đã hủy' },
] as const;

export function getOrderHistoryStatusMeta(status: string | undefined | null): {
  label: string;
  color: string;
  bg: string;
} {
  const key = String(status || '').trim().toUpperCase();
  switch (key) {
    case 'DELIVERED':
      return { label: 'Giao thành công', color: '#047857', bg: '#D1FAE5' };
    case 'RETURNED':
      return { label: 'Đã hoàn hàng', color: '#B45309', bg: '#FEF3C7' };
    case 'RETURNING':
      return { label: 'Đang hoàn về Shop', color: '#D97706', bg: '#FEF3C7' };
    case 'PICKED_UP':
      return { label: 'Đang đi giao', color: '#1D4ED8', bg: '#DBEAFE' };
    case 'ASSIGNED':
      return { label: 'Đã nhận đơn', color: '#6D28D9', bg: '#EDE9FE' };
    case 'CANCELLED':
      return { label: 'Đã hủy', color: '#BE123C', bg: '#FFE4E6' };
    default:
      return { label: key || 'Đang xử lý', color: '#475569', bg: '#F1F5F9' };
  }
}

export function computeOrderNetEarning(
  order: Pick<DriverOrderHistoryItem, 'shippingFee' | 'driverCommissionAmount'>
): number {
  const fee = Number(order.shippingFee ?? 0);
  if (!Number.isFinite(fee) || fee <= 0) return 0;
  if (order.driverCommissionAmount !== undefined && order.driverCommissionAmount !== null) {
    return Math.max(0, Math.round(fee - Number(order.driverCommissionAmount)));
  }
  return calculateCommissionBreakdown(fee, 0.2, 'ONLINE').driverNetAmount;
}

export function toIsoDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDateLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function shiftPeriodDate(
  dateStr: string,
  period: EarningsPeriod,
  delta: number
): string {
  const base = parseIsoDateLocal(dateStr);
  if (period === 'DAY') {
    base.setDate(base.getDate() + delta);
  } else if (period === 'WEEK') {
    base.setDate(base.getDate() + delta * 7);
  } else if (period === 'MONTH') {
    const targetMonth = base.getMonth() + delta;
    const origDay = base.getDate();
    base.setDate(1);
    base.setMonth(targetMonth);
    const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(origDay, maxDay));
  } else if (period === 'YEAR') {
    const targetYear = base.getFullYear() + delta;
    const origDay = base.getDate();
    const origMonth = base.getMonth();
    base.setDate(1);
    base.setFullYear(targetYear, origMonth, 1);
    const maxDay = new Date(targetYear, origMonth + 1, 0).getDate();
    base.setDate(Math.min(origDay, maxDay));
  }
  return toIsoDateString(base);
}

export function formatPeriodTitle(dateStr: string, period: EarningsPeriod): string {
  const d = parseIsoDateLocal(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();

  if (period === 'DAY') {
    return `Ngày ${dd}/${mm}/${yyyy}`;
  }
  if (period === 'WEEK') {
    const dayOfWeek = d.getDay(); // 0=Sun..6=Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const start = new Date(d);
    start.setDate(d.getDate() + mondayOffset);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const sStr = `${String(start.getDate()).padStart(2, '0')}/${String(start.getMonth() + 1).padStart(2, '0')}`;
    const eStr = `${String(end.getDate()).padStart(2, '0')}/${String(end.getMonth() + 1).padStart(2, '0')}/${end.getFullYear()}`;
    return `Tuần ${sStr} – ${eStr}`;
  }
  if (period === 'MONTH') {
    return `Tháng ${mm}/${yyyy}`;
  }
  return `Năm ${yyyy}`;
}

export function computeBarHeightRatio(value: number, maxValue: number): number {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(maxValue) || maxValue <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0.06, value / maxValue));
}

// ============================================================================
// Multi-Order Active Dispatch Helpers
// ============================================================================

export function canDriverClaimAdditionalOrder(
  activeCount: number,
  maxActiveOrders?: number | null
): boolean {
  const limit = Math.max(1, Number(maxActiveOrders ?? 1) || 1);
  return activeCount < limit;
}

export function upsertActiveOrderList(
  orders: ActiveInstantOrder[],
  incoming: ActiveInstantOrder | null | undefined
): ActiveInstantOrder[] {
  if (!incoming || typeof incoming.orderId !== 'number') {
    return orders;
  }
  const idx = orders.findIndex((o) => o.orderId === incoming.orderId);
  if (idx === -1) {
    return [...orders, incoming];
  }
  const copy = [...orders];
  copy[idx] = incoming;
  return copy;
}

export function removeActiveOrderById(
  orders: ActiveInstantOrder[],
  orderId?: number | null
): ActiveInstantOrder[] {
  if (typeof orderId !== 'number') {
    return orders;
  }
  return orders.filter((o) => o.orderId !== orderId);
}

export function resolveSelectedActiveOrder(
  orders: ActiveInstantOrder[],
  selectedOrderId?: number | null
): ActiveInstantOrder | null {
  if (!orders || orders.length === 0) return null;
  if (typeof selectedOrderId === 'number') {
    const matched = orders.find((o) => o.orderId === selectedOrderId);
    if (matched) return matched;
  }
  return orders[0] ?? null;
}

export function normalizeActiveOrdersState(payload: {
  orders?: DriverOrderHistoryItem[] | null;
  activeOrder?: DriverOrderHistoryItem | null;
}): ActiveInstantOrder[] {
  const list = Array.isArray(payload.orders) ? payload.orders : [];
  const rawItems =
    list.length > 0 ? list : payload.activeOrder ? [payload.activeOrder] : [];
  const result: ActiveInstantOrder[] = [];
  const seenIds = new Set<number>();

  for (const item of rawItems) {
    const mapped = mapHistoryOrderToActiveOrder(item);
    if (mapped && !seenIds.has(mapped.orderId)) {
      seenIds.add(mapped.orderId);
      result.push(mapped);
    }
  }
  return result;
}

export interface MultiOrderWsApplyResult {
  orders: ActiveInstantOrder[];
  changed: boolean;
  cancelledOrderId?: number;
  cancelReason?: string;
  nextOrder: ActiveInstantOrder | null;
}

export function applyWsEventToActiveOrders(
  current: ActiveInstantOrder[],
  msg: Partial<WsIncomingMessage> & {
    type?: string;
    event?: string;
    orderId?: number;
    reason?: string;
    order?: OrderOfferPayload | Record<string, unknown>;
  },
  lastOffer?: OrderOfferPayload | null
): MultiOrderWsApplyResult {
  const kind = String(msg.type || msg.event || '').toUpperCase();
  if (kind === 'ORDER_CANCELLED') {
    const targetId = typeof msg.orderId === 'number' ? msg.orderId : undefined;
    const matched = targetId != null ? current.find((o) => o.orderId === targetId) : undefined;
    if (!matched) {
      return { orders: current, changed: false, nextOrder: null };
    }
    const nextOrders = removeActiveOrderById(current, targetId);
    const singleCheck = applyWsEventToActiveOrder(
      matched,
      { ...msg, type: 'ORDER_CANCELLED' } as WsIncomingMessage,
      lastOffer
    );
    return {
      orders: nextOrders,
      changed: true,
      cancelledOrderId: targetId,
      cancelReason: singleCheck.cancelReason || msg.reason || 'Đơn hàng đã bị hủy.',
      nextOrder: null,
    };
  }

  if (kind === 'OFFER_CONFIRMED') {
    const singleRes = applyWsEventToActiveOrder(
      null,
      { ...msg, type: 'OFFER_CONFIRMED' } as WsIncomingMessage,
      lastOffer
    );
    if (!singleRes.changed || !singleRes.nextOrder) {
      return { orders: current, changed: false, nextOrder: null };
    }
    return {
      orders: upsertActiveOrderList(current, singleRes.nextOrder),
      changed: true,
      nextOrder: singleRes.nextOrder,
    };
  }

  return { orders: current, changed: false, nextOrder: null };
}

// ============================================================================
// Instant Order Chat Helpers
// ============================================================================

const TERMINAL_CHAT_ORDER_STATUSES = new Set([
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
  'COMPLETED',
  'RETURNED_TO_SENDER',
]);

export function isInstantOrderChatOpen(
  orderStatus?: string | null,
  backendChatOpen?: boolean | null
): boolean {
  if (backendChatOpen === false) return false;
  const norm = String(orderStatus || '')
    .trim()
    .toUpperCase();
  if (TERMINAL_CHAT_ORDER_STATUSES.has(norm)) return false;
  return true;
}

export function mergeDriverChatMessages(
  existing: OrderChatMessage[],
  incoming: OrderChatMessage | OrderChatMessage[] | null | undefined,
  currentDriverUserId?: number | null
): OrderChatMessage[] {
  if (!incoming) return existing;
  const list = Array.isArray(incoming) ? incoming : [incoming];
  if (list.length === 0) return existing;
  const map = new Map<number, OrderChatMessage>();
  for (const m of existing) {
    if (m && typeof m.id === 'number') {
      map.set(m.id, m);
    }
  }
  for (const m of list) {
    if (m && typeof m.id === 'number') {
      const normalizedMine =
        typeof m.mine === 'boolean' && m.mine
          ? true
          : typeof currentDriverUserId === 'number'
            ? m.senderUserId === currentDriverUserId
            : m.senderRole === 'DRIVER';
      map.set(m.id, { ...m, mine: normalizedMine });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}
