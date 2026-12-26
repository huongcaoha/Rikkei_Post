import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { applyWsEventToActiveOrder } from '../services/driverAppHelpers';
import {
  initialOfferState,
  offerReducer,
  OfferState,
} from '../services/instantOrderLogic';
import {
  getAccessToken,
  getActiveOrder,
  saveActiveOrder,
} from '../services/tokenStorage';
import { driverWsClient, WsConnectionStatus } from '../services/wsClient';
import { ActiveInstantOrder, DriverLocation, OrderOfferPayload } from '../types';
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
  toggleOnline: () => Promise<void>;
  acceptCurrentOffer: () => void;
  rejectCurrentOffer: () => void;
  dismissOfferResult: () => void;
  setActiveOrderState: (order: ActiveInstantOrder | null) => Promise<void>;
  refreshLocationOnce: () => Promise<DriverLocation>;
}

const DriverDispatchContext = createContext<DriverDispatchContextValue | null>(null);

export const DriverDispatchProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isApprovedDriver } = useAuth();
  const [isOnline, setIsOnline] = useState(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState(false);
  const [hasRealGps, setHasRealGps] = useState(false);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('DISCONNECTED');
  const toggleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [location, setLocation] = useState<DriverLocation>(DEFAULT_FALLBACK_LOCATION);
  const [offerState, dispatchOffer] = useReducer(offerReducer, initialOfferState);
  const [activeOrder, setActiveOrder] = useState<ActiveInstantOrder | null>(null);

  const lastOfferRef = useRef<OrderOfferPayload | null>(null);
  lastOfferRef.current = offerState.offer;
  const activeOrderRef = useRef<ActiveInstantOrder | null>(activeOrder);
  activeOrderRef.current = activeOrder;
  const locationRef = useRef<DriverLocation>(location);
  locationRef.current = location;
  const isOnlineRef = useRef<boolean>(isOnline);
  isOnlineRef.current = isOnline;

  // Hydrate persisted active order
  useEffect(() => {
    getActiveOrder().then((saved) => {
      if (saved) setActiveOrder(saved);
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
      driverWsClient.disconnect();
      dispatchOffer({ type: 'RESET' });
      setActiveOrder(null);
    }
  }, [isApprovedDriver]);

  const setActiveOrderState = useCallback(async (order: ActiveInstantOrder | null) => {
    setActiveOrder(order);
    await saveActiveOrder(order);
  }, []);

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
      if (status === 'CONNECTED' && isOnline) {
        if (toggleTimeoutRef.current) {
          clearTimeout(toggleTimeoutRef.current);
          toggleTimeoutRef.current = null;
        }
        setIsTogglingOnline(false);
        const cur = locationRef.current;
        driverWsClient.sendGpsPing(cur.lat, cur.lng, true);
      } else if (status === 'DISCONNECTED' && !isOnline) {
        if (toggleTimeoutRef.current) {
          clearTimeout(toggleTimeoutRef.current);
          toggleTimeoutRef.current = null;
        }
        setIsTogglingOnline(false);
      }
    });

    const unsubMsg = driverWsClient.onMessage((msg) => {
      if (msg.type === 'ORDER_OFFER') {
        dispatchOffer({ type: 'OFFER_RECEIVED', payload: msg.payload });
      } else if (msg.type === 'OFFER_EXPIRED') {
        dispatchOffer({ type: 'EXPIRE', orderId: msg.orderId });
      } else if (msg.type === 'OFFER_CONFIRMED') {
        const result = applyWsEventToActiveOrder(
          activeOrderRef.current,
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
          setActiveOrderState(result.nextOrder);
          if (result.autoAssigned) {
            Alert.alert(
              'Đã nhận đơn Hỏa tốc tự động',
              `Đơn #${result.nextOrder.trackingCode} trong khu vực vừa được gán cho bạn.`,
              [
                {
                  text: 'Xem đơn ngay',
                  onPress: () => router.push('/(tabs)/active-order'),
                },
                { text: 'Đóng', style: 'cancel' },
              ]
            );
          }
        }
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
        const result = applyWsEventToActiveOrder(
          activeOrderRef.current,
          msg,
          lastOfferRef.current
        );
        if (result.changed) {
          setActiveOrderState(null);
          Alert.alert(
            'Đơn hàng đã bị hủy',
            result.cancelReason || 'Shop đã hủy đơn hàng này.'
          );
        }
      }
    });

    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [isOnline, setActiveOrderState]);

  // 1s countdown ticker while an offer is open
  useEffect(() => {
    if (offerState.status !== 'OFFERING') return;
    const timer = setInterval(() => {
      dispatchOffer({ type: 'TICK' });
    }, 1000);
    return () => clearInterval(timer);
  }, [offerState.status]);

  // Send GPS_PING every 5 seconds while driver is online
  useEffect(() => {
    if (!isOnline || !isApprovedDriver) return;

    let cancelled = false;
    const sendPing = async () => {
      const loc = await refreshLocationOnce();
      if (!cancelled) {
        driverWsClient.sendGpsPing(loc.lat, loc.lng, true);
      }
    };

    sendPing();
    const interval = setInterval(() => {
      sendPing();
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOnline, isApprovedDriver, refreshLocationOnce]);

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
        driverWsClient.disconnect();
        setIsTogglingOnline(false);
        return;
      }

      const token = await getAccessToken();
      if (!token) {
        setIsTogglingOnline(false);
        return;
      }
      await refreshLocationOnce();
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
        toggleOnline,
        acceptCurrentOffer,
        rejectCurrentOffer,
        dismissOfferResult,
        setActiveOrderState,
        refreshLocationOnce,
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
