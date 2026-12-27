import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { getAccessToken } from './tokenStorage';
import { driverWsClient } from './wsClient';
import { formatVnd } from './instantOrderLogic';
import { OrderOfferPayload } from '../types';

export const BACKGROUND_DISPATCH_LOCATION_TASK = 'RKP_DRIVER_BG_GPS_TASK';
const ORDER_OFFER_CHANNEL_ID = 'rkp_order_offers';
const RADAR_KEEP_AWAKE_TAG = 'rkp-radar-online';

let activeOfferNotificationId: string | null = null;
let channelInitialized = false;

try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {
  // Ignore inside non-native test runners
}

if (Platform.OS !== 'web' && typeof TaskManager?.defineTask === 'function') {
  try {
    if (!TaskManager.isTaskDefined(BACKGROUND_DISPATCH_LOCATION_TASK)) {
      TaskManager.defineTask(BACKGROUND_DISPATCH_LOCATION_TASK, async ({ data, error }) => {
        if (error || !data) return;
        const payload = data as { locations?: Location.LocationObject[] };
        const latest = payload.locations?.[payload.locations.length - 1];
        if (!latest?.coords) return;

        const { latitude, longitude } = latest.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

        if (driverWsClient.getStatus() !== 'CONNECTED') {
          const token = await getAccessToken();
          if (token) {
            driverWsClient.connect(token);
          }
        }
        driverWsClient.sendGpsPing(latitude, longitude, true);
      });
    }
  } catch {
    // Ignore registration issues in test environment
  }
}

export async function setupOrderNotificationsChannel(): Promise<void> {
  if (Platform.OS === 'web' || channelInitialized) return;
  channelInitialized = true;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status !== 'granted') {
      await Notifications.requestPermissionsAsync();
    }
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ORDER_OFFER_CHANNEL_ID, {
        name: 'Đơn hàng Hỏa tốc mới',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 300, 500],
        lightColor: '#DC2626',
        sound: 'default',
        enableVibrate: true,
        bypassDnd: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
  } catch {
    // Ignore notification permission errors cleanly
  }
}

export async function showIncomingOrderNotification(offer: OrderOfferPayload): Promise<void> {
  if (Platform.OS === 'web') return;
  await setupOrderNotificationsChannel();
  await dismissIncomingOrderNotification();
  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `🔔 Đơn Hỏa tốc mới #${offer.trackingCode}!`,
        body: `Lấy: ${offer.pickupAddress}\nThu nhập: ${formatVnd(offer.driverNetAmount)} • Xác nhận trong ${offer.timeoutSeconds || 20}s`,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        sticky: true,
        vibrate: [0, 500, 300, 500],
        data: { orderId: offer.orderId, trackingCode: offer.trackingCode },
      },
      trigger: null,
    });
    activeOfferNotificationId = id;
  } catch {
    // Ignore notification schedule error
  }
}

export async function dismissIncomingOrderNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  const id = activeOfferNotificationId;
  activeOfferNotificationId = null;
  if (id) {
    try {
      await Notifications.dismissNotificationAsync(id);
    } catch {
      // Ignore
    }
  }
}

export async function startBackgroundDispatchTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await activateKeepAwakeAsync(RADAR_KEEP_AWAKE_TAG);
  } catch {
    // Ignore keep-awake errors
  }

  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return;

    try {
      const bg = await Location.getBackgroundPermissionsAsync();
      if (bg.status !== 'granted') {
        await Location.requestBackgroundPermissionsAsync();
      }
    } catch {
      // Some Expo Go sessions only grant foreground service when screen is active
    }

    const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_DISPATCH_LOCATION_TASK);
    if (!started) {
      await Location.startLocationUpdatesAsync(BACKGROUND_DISPATCH_LOCATION_TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 4000,
        distanceInterval: 5,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
        foregroundService: {
          notificationTitle: 'Rikkei Post Driver — Radar ĐANG BẬT',
          notificationBody: 'Đang trực tuyến tìm đơn Hỏa tốc (kể cả khi tắt màn hình)',
          notificationColor: '#DC2626',
        },
      });
    }
  } catch {
    // Fallback cleanly to active WebSocket + audio session keepalive if OS restricts background task
  }
}

export async function stopBackgroundDispatchTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    deactivateKeepAwake(RADAR_KEEP_AWAKE_TAG);
  } catch {
    // Ignore
  }
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_DISPATCH_LOCATION_TASK);
    if (started) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_DISPATCH_LOCATION_TASK);
    }
  } catch {
    // Ignore
  }
}
