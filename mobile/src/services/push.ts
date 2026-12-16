import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { notificationApi } from '../api/endpoints';

const isAndroidExpoGo =
  Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

if (Platform.OS !== 'web' && !isAndroidExpoGo) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Ignore when native handler is unavailable
  }
}

export async function registerPushTokenForUser(): Promise<string | null> {
  try {
    if (Platform.OS === 'web' || isAndroidExpoGo || !Device.isDevice) {
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('rikkei-orders', {
        name: 'Đơn hàng & Điều phối Rikkei Post',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#DC2626',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const expoToken = tokenRes.data;
    if (expoToken) {
      const platform = Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
      await notificationApi.registerDeviceToken(expoToken, platform, Device.modelId || Device.modelName || undefined);
    }
    return expoToken;
  } catch (err) {
    console.warn('Không thể đăng ký Push Token (chạy offline hoặc chưa cấu hình EAS projectId):', err);
    return null;
  }
}
