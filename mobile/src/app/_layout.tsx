import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ErrorBoundaryProps, Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import NetInfo from '@react-native-community/netinfo';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldCheck, WifiOff } from 'lucide-react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { COLORS, RADIUS } from '../theme/tokens';
import { flushOfflineQueue, getOfflineQueue } from '../services/offlineQueue';
import { mediaApi, shipperApi } from '../api/endpoints';

function isLocalMediaUri(uri: unknown): uri is string {
  return typeof uri === 'string' && /^(?:(?:file|content|ph):\/\/|(?:data|blob):)/i.test(uri.trim());
}

const AppShell: React.FC = () => {
  const { loading, isLockedByBiometric, unlockWithBiometric, logout, user } = useAuth();
  const insets = useSafeAreaInsets();
  const [isOffline, setIsOffline] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  const syncPending = React.useCallback(async () => {
    const q = await getOfflineQueue();
    setPendingSyncCount(q.length);
    if (q.length > 0 && user) {
      const res = await flushOfflineQueue(async (item) => {
        if (item.action === 'COMPLETE_DELIVERY') {
          let payload = item.payload;
          if (isLocalMediaUri(payload?.podPhotoUrl)) {
            const uploadedUrl = await mediaApi.uploadImageUri(payload.podPhotoUrl, 'pod');
            payload = { ...payload, podPhotoUrl: uploadedUrl };
          }
          await shipperApi.completeDelivery(payload);
        } else if (item.action === 'SCAN_PICKUP') {
          await shipperApi.scanPickup(item.payload.trackingCode, item.payload.confirmed);
        } else if (item.action === 'DELIVERY_FAILURE') {
          let payload = item.payload;
          if (isLocalMediaUri(payload?.failureProofPhotoUrl)) {
            const uploadedUrl = await mediaApi.uploadImageUri(payload.failureProofPhotoUrl, 'mobile');
            payload = { ...payload, failureProofPhotoUrl: uploadedUrl };
          }
          await shipperApi.reportFailure(payload);
        }
      });
      setPendingSyncCount(res.remaining.length);
    }
  }, [user]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false;
      setIsOffline(offline);
      if (!offline) {
        syncPending().catch(() => {});
      }
    });

    getOfflineQueue().then((q) => setPendingSyncCount(q.length));

    let notifSub: { remove?: () => void } | null = null;
    const isAndroidExpoGo =
      Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
    if (Platform.OS !== 'web' && !isAndroidExpoGo) {
      try {
        notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
          const data = response.notification.request.content.data as Record<string, any> | undefined;
          if (data?.trackingCode) {
            router.push({ pathname: '/(tabs)/track', params: { code: String(data.trackingCode) } });
          } else if (user) {
            router.push('/notifications');
          }
        });
      } catch {
        // Bỏ qua nếu môi trường runtime không hỗ trợ Notifications listener
      }
    }

    return () => {
      unsub();
      if (notifSub && typeof notifSub.remove === 'function') {
        notifSub.remove();
      }
    };
  }, [user, syncPending]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Đang khởi tạo Rikkei Post...</Text>
      </View>
    );
  }

  if (isLockedByBiometric) {
    return (
      <View style={styles.lockContainer}>
        <View style={styles.lockIcon}>
          <ShieldCheck size={42} color={COLORS.primary} />
        </View>
        <Text style={styles.lockTitle}>Rikkei Post đang khóa</Text>
        <Text style={styles.lockDesc}>Xác thực Face ID / Vân tay để tiếp tục phiên làm việc của {user?.fullName}</Text>
        <TouchableOpacity style={styles.unlockBtn} onPress={unlockWithBiometric}>
          <Text style={styles.unlockBtnText}>Mở khóa bằng Sinh trắc học</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.switchBtn} onPress={logout}>
          <Text style={styles.switchBtnText}>Đăng nhập tài khoản khác</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <StatusBar style="dark" />
      {(isOffline || pendingSyncCount > 0) && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            if (!isOffline) syncPending().catch(() => {});
          }}
          style={[
            styles.banner,
            {
              backgroundColor: isOffline ? '#B91C1C' : '#D97706',
              paddingTop: Math.max(insets.top + 4, 34),
            },
          ]}
        >
          <WifiOff size={14} color="#FFFFFF" />
          <Text style={styles.bannerText}>
            {isOffline
              ? `Mất kết nối mạng (hàng đợi ngoại tuyến: ${pendingSyncCount} tác vụ)`
              : `Đang có ${pendingSyncCount} tác vụ chờ đồng bộ — Chạm để đồng bộ ngay`}
          </Text>
        </TouchableOpacity>
      )}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
};

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.center}>
      <Text style={styles.lockTitle}>Đã xảy ra sự cố hiển thị</Text>
      <Text style={[styles.loadingText, { paddingHorizontal: 24, textAlign: 'center' }]}>{error?.message}</Text>
      <TouchableOpacity style={[styles.unlockBtn, { width: 'auto', paddingHorizontal: 24 }]} onPress={retry}>
        <Text style={styles.unlockBtnText}>Thử tải lại</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 42,
    paddingBottom: 6,
    paddingHorizontal: 12,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  lockContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  lockIcon: {
    width: 82,
    height: 82,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  lockTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
  },
  lockDesc: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  unlockBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: RADIUS.md,
    width: '100%',
    alignItems: 'center',
  },
  unlockBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  switchBtn: {
    marginTop: 14,
    paddingVertical: 8,
  },
  switchBtnText: {
    color: COLORS.secondary,
    fontWeight: '600',
    fontSize: 13,
  },
});
