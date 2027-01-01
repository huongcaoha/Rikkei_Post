import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import {
  claimWaitingOrder,
  extractApiErrorMessage,
  getActiveInstantDriverOrder,
  getActiveInstantDriverOrders,
  getDemandHotspots,
  getWaitingOrders,
} from '../services/api';
import {
  dismissIncomingOrderNotification,
  setupOrderNotificationsChannel,
  showIncomingOrderNotification,
  startBackgroundDispatchTracking,
  stopBackgroundDispatchTracking,
} from '../services/backgroundDispatchTask';
import {
  applyWsEventToActiveOrders,
  isDriverCancelLockedNow,
  mapHistoryOrderToActiveOrder,
  normalizeActiveOrdersState,
  removeActiveOrderById,
  resolveSelectedActiveOrder,
  upsertActiveOrderList,
} from '../services/driverAppHelpers';
import {
  initialOfferState,
  offerReducer,
  OfferState,
} from '../services/instantOrderLogic';
import { startOrderRingtone, stopOrderRingtone } from '../services/orderRingtone';
import {
  getAccessToken,
  getActiveOrders,
  saveActiveOrders,
} from '../services/tokenStorage';
import { driverWsClient, WsConnectionStatus } from '../services/wsClient';
import { ActiveInstantOrder, DemandHotspotZone, DriverLocation, OrderOfferPayload, WaitingOrderSummary } from '../types';
import { useAuth } from './AuthContext';

const DEFAULT_FALLBACK_LOCATION: DriverLocation = {
  lat: 21.0285,
  lng: 105.8542,
};

interface DriverDispatchContextValue {
  isOnline: boolean;
  isTogglingOnline: boolean;
  hasRealGps: boolean;
  wsStatus: WsConnectionStatus;
  location: DriverLocation;
  offerState: OfferState;
  activeOrder: ActiveInstantOrder | null;
  activeOrders: ActiveInstantOrder[];
  maxActiveOrders: number;
  selectedActiveOrderId: number | null;
  selectActiveOrder: (orderId: number) => void;
  waitingOrders: WaitingOrderSummary[];
  hotspots: DemandHotspotZone[];
  loadingWaitingOrders: boolean;
  claimingOrderId: number | null;
  toggleOnline: () => Promise<void>;
  acceptCurrentOffer: () => void;
  rejectCurrentOffer: () => void;
  dismissOfferResult: () => void;
  setActiveOrderState: (order: ActiveInstantOrder | null, targetOrderId?: number) => Promise<void>;
  removeActiveOrder: (orderId: number) => Promise<void>;
  refreshLocationOnce: () => Promise<DriverLocation>;
  refreshWaitingOrders: (locOverride?: DriverLocation) => Promise<void>;
  syncActiveOrder: () => Promise<void>;
  forceOffline: () => void;
  claimOrder: (orderId: number) => Promise<boolean>;
}

const DriverDispatchContext = createContext<DriverDispatchContextValue | null>(null);

export const DriverDispatchProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, isApprovedDriver, refreshUser } = useAuth();
  const [isOnline, setIsOnline] = useState(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState(false);
  const [hasRealGps, setHasRealGps] = useState(false);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('DISCONNECTED');
  const toggleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [location, setLocation] = useState<DriverLocation>(DEFAULT_FALLBACK_LOCATION);
  const [offerState, dispatchOffer] = useReducer(offerReducer, initialOfferState);
  const [activeOrders, setActiveOrders] = useState<ActiveInstantOrder[]>([]);
  const [selectedActiveOrderId, setSelectedActiveOrderId] = useState<number | null>(null);
  const [maxActiveOrders, setMaxActiveOrders] = useState<number>(() =>
    Math.max(1, Number(user?.maxActiveInstantOrdersPerDriver ?? 1) || 1)
  );
  const [waitingOrders, setWaitingOrders] = useState<WaitingOrderSummary[]>([]);
  const [hotspots, setHotspots] = useState<DemandHotspotZone[]>([]);
  const [loadingWaitingOrders, setLoadingWaitingOrders] = useState(false);
  const [claimingOrderId, setClaimingOrderId] = useState<number | null>(null);

  const lastOfferRef = useRef<OrderOfferPayload | null>(null);
  lastOfferRef.current = offerState.offer;
  const activeOrdersRef = useRef<ActiveInstantOrder[]>(activeOrders);
  activeOrdersRef.current = activeOrders;
  const selectedActiveOrderIdRef = useRef<number | null>(selectedActiveOrderId);
  selectedActiveOrderIdRef.current = selectedActiveOrderId;
  const activeOrder = resolveSelectedActiveOrder(activeOrders, selectedActiveOrderId);
  const activeOrderRef = useRef<ActiveInstantOrder | null>(activeOrder);
  activeOrderRef.current = activeOrder;
  const locationRef = useRef<DriverLocation>(location);
  locationRef.current = location;
  const isOnlineRef = useRef<boolean>(isOnline);
  isOnlineRef.current = isOnline;

  useEffect(() => {
    if (typeof user?.maxActiveInstantOrdersPerDriver === 'number' && user.maxActiveInstantOrdersPerDriver >= 1) {
      setMaxActiveOrders(user.maxActiveInstantOrdersPerDriver);
    }
  }, [user?.maxActiveInstantOrdersPerDriver]);

  // Hydrate persisted active orders
  useEffect(() => {
    getActiveOrders().then((saved) => {
      if (saved.length > 0) {
        activeOrdersRef.current = saved;
        setActiveOrders(saved);
        setSelectedActiveOrderId((prev) => resolveSelectedActiveOrder(saved, prev)?.orderId ?? null);
      }
    });
  }, []);

  // Reset online/active state when user logs out
  useEffect(() => {
    if (!isApprovedDriver) {
      if (toggleTimeoutRef.current) {
        clearTimeout(toggleTimeoutRef.current);
        toggleTimeoutRef.current = null;
      }
      setIsTogglingOnline(false);
      setIsOnline(false);
      setHasRealGps(false);
      setWaitingOrders([]);
      setHotspots([]);
      stopOrderRingtone();
      void dismissIncomingOrderNotification();
      void stopBackgroundDispatchTracking();
      driverWsClient.disconnect();
      dispatchOffer({ type: 'RESET' });
      activeOrdersRef.current = [];
      setActiveOrders([]);
      setSelectedActiveOrderId(null);
      setMaxActiveOrders(1);
    }
  }, [isApprovedDriver]);

  const commitActiveOrders = useCallback(
    async (nextOrders: ActiveInstantOrder[], preferredOrderId?: number | null) => {
      activeOrdersRef.current = nextOrders;
      setActiveOrders(nextOrders);
      const nextSelected = resolveSelectedActiveOrder(
        nextOrders,
        preferredOrderId !== undefined ? preferredOrderId : selectedActiveOrderIdRef.current
      );
      const nextId = nextSelected?.orderId ?? null;
      selectedActiveOrderIdRef.current = nextId;
      setSelectedActiveOrderId(nextId);
      await saveActiveOrders(nextOrders);
    },
    []
  );

  const selectActiveOrder = useCallback((orderId: number) => {
    selectedActiveOrderIdRef.current = orderId;
    setSelectedActiveOrderId(orderId);
  }, []);

  const removeActiveOrder = useCallback(
    async (orderId: number) => {
      const next = removeActiveOrderById(activeOrdersRef.current, orderId);
      await commitActiveOrders(next);
    },
    [commitActiveOrders]
  );

  const setActiveOrderState = useCallback(
    async (order: ActiveInstantOrder | null, targetOrderId?: number) => {
      if (order) {
        const next = upsertActiveOrderList(activeOrdersRef.current, order);
        await commitActiveOrders(next, order.orderId);
        return;
      }
      const removeId =
        targetOrderId ?? activeOrderRef.current?.orderId ?? selectedActiveOrderIdRef.current;
      if (removeId != null) {
        const next = removeActiveOrderById(activeOrdersRef.current, removeId);
        await commitActiveOrders(next);
      } else {
        await commitActiveOrders([], null);
      }
    },
    [commitActiveOrders]
  );

  const forceOffline = useCallback(() => {
    if (toggleTimeoutRef.current) {
      clearTimeout(toggleTimeoutRef.current);
      toggleTimeoutRef.current = null;
    }
    const cur = locationRef.current;
    driverWsClient.sendGpsPing(cur.lat, cur.lng, false);
    setIsOnline(false);
    setIsTogglingOnline(false);
    stopOrderRingtone();
    void dismissIncomingOrderNotification();
    void stopBackgroundDispatchTracking();
    driverWsClient.disconnect();
  }, []);

  const syncActiveOrder = useCallback(async () => {
    if (!isApprovedDriver) return;
    try {
      const resp = await getActiveInstantDriverOrders();
      const normalized = normalizeActiveOrdersState({ orders: resp.orders });
      const serverMax = Math.max(1, Number(resp.maxActiveOrders ?? 1) || 1);
      setMaxActiveOrders(serverMax);
      await commitActiveOrders(normalized);
    } catch {
      try {
        const serverOrder = await getActiveInstantDriverOrder();
        const normalized = normalizeActiveOrdersState({ activeOrder: serverOrder });
        await commitActiveOrders(normalized);
      } catch {
        // Keep local activeOrders on transient offline error
      }
    }
  }, [isApprovedDriver, commitActiveOrders]);

  useEffect(() => {
    if (isApprovedDriver) {
      void syncActiveOrder();
    }
  }, [isApprovedDriver, syncActiveOrder]);

  const refreshWaitingOrders = useCallback(
    async (locOverride?: DriverLocation) => {
      if (!isApprovedDriver) return;
      const targetLoc = locOverride || locationRef.current;
      setLoadingWaitingOrders(true);
      try {
        const [list, hotspotList] = await Promise.all([
          getWaitingOrders(targetLoc.lat, targetLoc.lng, 50),
          getDemandHotspots(targetLoc.lat, targetLoc.lng, 20).catch(() => null),
        ]);
        setWaitingOrders(list);
        if (hotspotList !== null) {
          setHotspots(hotspotList);
        }
      } catch {
        // Keep previous list on transient network failure
      } finally {
        setLoadingWaitingOrders(false);
      }
    },
    [isApprovedDriver]
  );

  const claimOrder = useCallback(
    async (orderId: number): Promise<boolean> => {
      if (!isApprovedDriver || claimingOrderId !== null) return false;
      setClaimingOrderId(orderId);
      try {
        const res = await claimWaitingOrder(orderId);
        const raw = (res.offer || res.order) as Record<string, unknown> | undefined;
        if (raw) {
          const picked: ActiveInstantOrder = {
            orderId: Number(raw.orderId || orderId),
            trackingCode: String(raw.trackingCode || ''),
            pickupAddress: String(raw.pickupAddress || raw.senderAddress || ''),
            pickupLat: Number(raw.pickupLat || raw.senderLat || 0),
            pickupLng: Number(raw.pickupLng || raw.senderLng || 0),
            dropoffAddress: String(raw.dropoffAddress || raw.receiverAddress || ''),
            dropoffLat: Number(raw.dropoffLat || raw.receiverLat || 0),
            dropoffLng: Number(raw.dropoffLng || raw.receiverLng || 0),
            senderName: raw.senderName ? String(raw.senderName) : undefined,
            senderPhone: raw.senderPhone ? String(raw.senderPhone) : undefined,
            receiverName: raw.receiverName ? String(raw.receiverName) : undefined,
            receiverPhone: raw.receiverPhone ? String(raw.receiverPhone) : undefined,
            itemName: raw.itemName ? String(raw.itemName) : undefined,
            actualWeightGram: raw.actualWeightGram ? Number(raw.actualWeightGram) : undefined,
            distanceKm: Number(raw.distanceKm || 0),
            shippingFee: Number(raw.shippingFee || 0),
            codAmount: Number(raw.codAmount || 0),
            paymentParty: raw.paymentParty ? String(raw.paymentParty) : 'RECEIVER',
            driverCommissionAmount: Number(raw.driverCommissionAmount || 0),
            driverNetAmount: Number(raw.driverNetAmount || 0),
            paymentMethod: String(raw.paymentMethod || 'CASH'),
            status: 'ASSIGNED',
            assignedAt: new Date().toISOString(),
          };
          await setActiveOrderState(picked);
        }
        setWaitingOrders((prev) => prev.filter((o) => o.orderId !== orderId));
        return true;
      } catch (err) {
        Alert.alert(
          'Không thể nhận đơn chờ',
          extractApiErrorMessage(err, 'Đơn hàng đã được tài xế khác nhận hoặc số dư ví không đủ.')
        );
        void refreshWaitingOrders();
        return false;
      } finally {
        setClaimingOrderId(null);
      }
    },
    [isApprovedDriver, claimingOrderId, setActiveOrderState, refreshWaitingOrders]
  );

  const applyNewGpsPosition = useCallback((lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return;
    const next: DriverLocation = {
      lat,
      lng,
      updatedAt: Date.now(),
    };
    setLocation(next);
    setHasRealGps(true);
    if (isOnlineRef.current && driverWsClient.getStatus() === 'CONNECTED') {
      driverWsClient.sendGpsPing(next.lat, next.lng, true);
    }
  }, []);

  const refreshLocationOnce = useCallback(async (): Promise<DriverLocation> => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation) {
        const webPos = await new Promise<DriverLocation | null>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, updatedAt: Date.now() }),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
          );
        });
        if (webPos) {
          applyNewGpsPosition(webPos.lat, webPos.lng);
          return webPos;
        }
      }

      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        return locationRef.current;
      }

      // Immediately seed from recent cached GPS so map moves off fallback Hoàn Kiếm right away
      try {
        const lastKnown = await Location.getLastKnownPositionAsync({
          maxAge: 300000,
          requiredAccuracy: 2000,
        });
        if (lastKnown?.coords) {
          applyNewGpsPosition(lastKnown.coords.latitude, lastKnown.coords.longitude);
        }
      } catch {
        // Ignore on devices without cached fix
      }

      // Try High accuracy GPS with bounded timeout, then Balanced fallback
      let pos: Location.LocationObject | null = null;
      try {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
        ]);
      } catch {
        pos = null;
      }

      if (!pos) {
        pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      }

      if (pos?.coords) {
        const next: DriverLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          updatedAt: Date.now(),
        };
        applyNewGpsPosition(next.lat, next.lng);
        return next;
      }
      return locationRef.current;
    } catch {
      return locationRef.current;
    }
  }, [applyNewGpsPosition]);

  // Acquire live GPS immediately on app start/login and watch continuous movement
  useEffect(() => {
    if (!isApprovedDriver) return;
    let cancelled = false;
    let watchSub: Location.LocationSubscription | null = null;

    const startWatching = async () => {
      await refreshLocationOnce();
      if (cancelled || Platform.OS === 'web') return;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 4000,
            distanceInterval: 8,
          },
          (pos) => {
            if (!cancelled && pos?.coords) {
              applyNewGpsPosition(pos.coords.latitude, pos.coords.longitude);
            }
          }
        );
      } catch {
        // Fallback polling continues when online
      }
    };

    void startWatching();
    return () => {
      cancelled = true;
      if (watchSub) {
        watchSub.remove();
      }
    };
  }, [isApprovedDriver, refreshLocationOnce, applyNewGpsPosition]);

  // Subscribe to WebSocket status & incoming dispatch messages
  useEffect(() => {
    const unsubStatus = driverWsClient.onStatusChange((status) => {
      setWsStatus(status);
      if (status === 'CONNECTED' && isOnlineRef.current) {
        if (toggleTimeoutRef.current) {
          clearTimeout(toggleTimeoutRef.current);
          toggleTimeoutRef.current = null;
        }
        setIsTogglingOnline(false);
        const cur = locationRef.current;
        driverWsClient.sendGpsPing(cur.lat, cur.lng, true);
        void refreshLocationOnce().then((fresh) => {
          if (isOnlineRef.current && driverWsClient.getStatus() === 'CONNECTED') {
            driverWsClient.sendGpsPing(fresh.lat, fresh.lng, true);
            void refreshWaitingOrders(fresh);
          }
        });
      } else if (status === 'DISCONNECTED' && !isOnlineRef.current) {
        if (toggleTimeoutRef.current) {
          clearTimeout(toggleTimeoutRef.current);
          toggleTimeoutRef.current = null;
        }
        setIsTogglingOnline(false);
      }
    });

    const unsubMsg = driverWsClient.onMessage((msg) => {
      if (msg.type === 'WAITING_ORDERS_UPDATED') {
        void refreshWaitingOrders();
      } else if (msg.type === 'ORDER_OFFER') {
        dispatchOffer({ type: 'OFFER_RECEIVED', payload: msg.payload, nowMs: Date.now() });
        if (AppState.currentState === 'active') {
          try {
            router.push('/(tabs)/radar');
          } catch {
            // Ignore navigation race during boot
          }
        }
      } else if (msg.type === 'OFFER_EXPIRED') {
        dispatchOffer({ type: 'EXPIRE', orderId: msg.orderId });
        void refreshWaitingOrders();
      } else if (msg.type === 'OFFER_CONFIRMED') {
        const result = applyWsEventToActiveOrders(
          activeOrdersRef.current,
          msg,
          lastOfferRef.current
        );
        if (lastOfferRef.current && lastOfferRef.current.orderId === msg.orderId) {
          dispatchOffer({
            type: 'CONFIRMED',
            orderId: msg.orderId,
            trackingCode: msg.trackingCode,
          });
        }
        if (result.changed && result.nextOrder) {
          void commitActiveOrders(result.orders, result.nextOrder.orderId);
          setWaitingOrders((prev) => prev.filter((o) => o.orderId !== msg.orderId));
        }
      } else if (msg.type === 'DRIVER_LOCKED') {
        forceOffline();
        void syncActiveOrder();
        void refreshUser();
        Alert.alert(
          'Tài khoản tạm khóa đến hết ngày',
          msg.reason || 'Bạn đã hủy đơn lần thứ 6 trong ngày. Hệ thống sẽ tự động mở lại vào ngày mai.'
        );
      } else if (msg.type === 'OFFER_FAILED') {
        dispatchOffer({
          type: 'FAILED',
          orderId: msg.orderId,
          reason: msg.reason,
        });
      } else if (msg.type === 'ORDER_CANCELLED') {
        if (lastOfferRef.current && lastOfferRef.current.orderId === msg.orderId) {
          dispatchOffer({ type: 'EXPIRE', orderId: msg.orderId });
        }
        const result = applyWsEventToActiveOrders(
          activeOrdersRef.current,
          msg,
          lastOfferRef.current
        );
        if (result.changed) {
          void commitActiveOrders(result.orders);
          Alert.alert(
            'Đơn hàng đã bị hủy',
            result.cancelReason || 'Đơn hàng đã bị hủy bởi Shop hoặc Bộ phận hỗ trợ.'
          );
        }
        void refreshWaitingOrders();
      }
    });

    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [commitActiveOrders, syncActiveOrder, refreshLocationOnce, refreshWaitingOrders, forceOffline, refreshUser]);

  // Ringtone + high-priority notification loop while an incoming ORDER_OFFER is active
  useEffect(() => {
    if (offerState.status === 'OFFERING' && offerState.offer) {
      void startOrderRingtone();
      void showIncomingOrderNotification(offerState.offer);
    } else {
      stopOrderRingtone();
      void dismissIncomingOrderNotification();
    }
  }, [offerState.status, offerState.offer?.orderId]);

  useEffect(() => {
    return () => {
      stopOrderRingtone();
    };
  }, []);

  // Route to Radar when tapping an incoming order notification
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response?.notification?.request?.content?.data as { orderId?: unknown } | undefined;
      if (data?.orderId) {
        try {
          router.push('/(tabs)/radar');
        } catch {
          // Ignore
        }
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  // Re-sync countdown clock & WebSocket when waking from screen-off / background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        dispatchOffer({ type: 'SYNC_CLOCK', nowMs: Date.now() });
        if (isOnlineRef.current && isApprovedDriver) {
          void getAccessToken().then((token) => {
            if (token && driverWsClient.getStatus() !== 'CONNECTED') {
              driverWsClient.connect(token);
            }
          });
          void refreshLocationOnce().then((loc) => {
            driverWsClient.sendGpsPing(loc.lat, loc.lng, true);
            void refreshWaitingOrders(loc);
          });
        }
      }
    });
    return () => {
      sub.remove();
    };
  }, [isApprovedDriver, refreshLocationOnce, refreshWaitingOrders]);

  // Accurate 1s countdown ticker (auto-catches up via wall-clock if backgrounded/screen-off)
  useEffect(() => {
    if (offerState.status !== 'OFFERING') return;
    let lastTickMs = Date.now();
    const timer = setInterval(() => {
      const nowMs = Date.now();
      if (nowMs - lastTickMs >= 1500) {
        dispatchOffer({ type: 'SYNC_CLOCK', nowMs });
      } else {
        dispatchOffer({ type: 'TICK' });
      }
      lastTickMs = nowMs;
    }, 1000);
    return () => clearInterval(timer);
  }, [offerState.status]);

  // Send GPS_PING continuously every 3s and refresh waiting orders every 9s while online
  useEffect(() => {
    if (!isOnline || !isApprovedDriver) return;

    let cancelled = false;
    let tickCount = 0;
    const sendPing = async () => {
      const loc = await refreshLocationOnce();
      if (!cancelled) {
        driverWsClient.sendGpsPing(loc.lat, loc.lng, true);
        if (tickCount % 3 === 0) {
          void refreshWaitingOrders(loc);
        }
        tickCount += 1;
      }
    };

    void sendPing();
    const interval = setInterval(() => {
      void sendPing();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOnline, isApprovedDriver, refreshLocationOnce, refreshWaitingOrders]);

  const toggleOnline = useCallback(async () => {
    if (!isApprovedDriver) return;
    if (toggleTimeoutRef.current) {
      clearTimeout(toggleTimeoutRef.current);
      toggleTimeoutRef.current = null;
    }

    setIsTogglingOnline(true);
    try {
      if (isOnline) {
        const cur = locationRef.current;
        driverWsClient.sendGpsPing(cur.lat, cur.lng, false);
        setIsOnline(false);
        stopOrderRingtone();
        void dismissIncomingOrderNotification();
        void stopBackgroundDispatchTracking();
        driverWsClient.disconnect();
        setIsTogglingOnline(false);
        return;
      }

      if (isDriverCancelLockedNow(user?.driverCancelLockedUntil)) {
        setIsTogglingOnline(false);
        Alert.alert(
          'Tài khoản đang tạm khóa nhận đơn',
          'Bạn đã hủy quá 5 đơn trong ngày. Tài khoản sẽ tự mở khóa lại vào 00:00 ngày mai.'
        );
        return;
      }

      const token = await getAccessToken();
      if (!token) {
        setIsTogglingOnline(false);
        return;
      }
      await refreshLocationOnce();
      await setupOrderNotificationsChannel();
      await startBackgroundDispatchTracking();
      setIsOnline(true);
      driverWsClient.connect(token);

      if (driverWsClient.getStatus() === 'CONNECTED') {
        setIsTogglingOnline(false);
      } else {
        toggleTimeoutRef.current = setTimeout(() => {
          setIsTogglingOnline(false);
          toggleTimeoutRef.current = null;
        }, 8000);
      }
    } catch {
      setIsTogglingOnline(false);
    }
  }, [isApprovedDriver, isOnline, refreshLocationOnce]);

  const acceptCurrentOffer = useCallback(() => {
    if (!offerState.offer || offerState.status !== 'OFFERING') return;
    const orderId = offerState.offer.orderId;
    dispatchOffer({ type: 'ACCEPT' });
    driverWsClient.sendOfferResponse(orderId, true);
  }, [offerState.offer, offerState.status]);

  const rejectCurrentOffer = useCallback(() => {
    if (!offerState.offer || offerState.status !== 'OFFERING') return;
    const orderId = offerState.offer.orderId;
    dispatchOffer({ type: 'REJECT' });
    driverWsClient.sendOfferResponse(orderId, false);
    setTimeout(() => dispatchOffer({ type: 'RESET' }), 300);
  }, [offerState.offer, offerState.status]);

  const dismissOfferResult = useCallback(() => {
    dispatchOffer({ type: 'RESET' });
  }, []);

  return (
    <DriverDispatchContext.Provider
      value={{
        isOnline,
        isTogglingOnline,
        hasRealGps,
        wsStatus,
        location,
        offerState,
        activeOrder,
        activeOrders,
        maxActiveOrders,
        selectedActiveOrderId,
        selectActiveOrder,
        waitingOrders,
        hotspots,
        loadingWaitingOrders,
        claimingOrderId,
        toggleOnline,
        acceptCurrentOffer,
        rejectCurrentOffer,
        dismissOfferResult,
        setActiveOrderState,
        removeActiveOrder,
        refreshLocationOnce,
        refreshWaitingOrders,
        syncActiveOrder,
        forceOffline,
        claimOrder,
      }}
    >
      {children}
    </DriverDispatchContext.Provider>
  );
};

export function useDriverDispatch(): DriverDispatchContextValue {
  const ctx = useContext(DriverDispatchContext);
  if (!ctx) {
    throw new Error('useDriverDispatch phải được gọi bên trong DriverDispatchProvider');
  }
  return ctx;
}
