import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, CheckCheck } from 'lucide-react-native';
import { notificationApi } from '../../api/endpoints';
import { NotificationItem } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const list = await notificationApi.getMyNotifications();
      setItems(list || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkAll = async () => {
    try {
      await notificationApi.markAllAsRead();
      setItems((prev) => prev.map((it) => ({ ...it, isRead: true })));
    } catch {
      // Ignore transient error
    }
  };

  const handleOpenItem = (item: NotificationItem) => {
    const match = item.content?.match(/RKP[A-Z0-9]+/i) || item.title?.match(/RKP[A-Z0-9]+/i);
    if (match) {
      router.push({ pathname: '/(tabs)/track', params: { code: match[0].toUpperCase() } });
      return;
    }
    if (item.linkUrl?.includes('billing') || item.linkUrl?.includes('wallet')) {
      router.push('/(tabs)/wallet');
    } else if (item.linkUrl?.includes('shipper')) {
      router.push('/(tabs)/shipper');
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 28),
        },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      <ScreenHeader
        title="Thông Báo Hệ Thống"
        subtitle={`${items.filter((i) => !i.isRead).length} tin chưa đọc`}
        rightSlot={
          <TouchableOpacity style={styles.markBtn} onPress={handleMarkAll}>
            <CheckCheck size={15} color={COLORS.secondary} />
            <Text style={styles.markText}>Đọc hết</Text>
          </TouchableOpacity>
        }
      />

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 28 }} />
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Bell size={28} color={COLORS.textLight} />
          <Text style={styles.emptyText}>Chưa có thông báo nào.</Text>
        </View>
      ) : (
        items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.card, !item.isRead && styles.cardUnread]}
            onPress={() => handleOpenItem(item)}
          >
            <View style={styles.topRow}>
              <Text style={styles.title}>{item.title}</Text>
              {!item.isRead && <View style={styles.dot} />}
            </View>
            <Text style={styles.body}>{item.content}</Text>
            <Text style={styles.time}>{new Date(item.createdAt).toLocaleString('vi-VN')}</Text>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 10 },
  markBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.secondarySoft, paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.sm },
  markText: { color: COLORS.secondary, fontSize: 12, fontWeight: '800' },
  emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  cardUnread: { borderColor: '#FECACA', backgroundColor: '#FFFBFB' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  body: { fontSize: 12, color: COLORS.textMuted, lineHeight: 18 },
  time: { fontSize: 11, color: COLORS.textLight },
});
