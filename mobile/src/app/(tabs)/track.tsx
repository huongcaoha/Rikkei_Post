import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Linking } from 'react-native';
import { MapPin, MessageCircle, Phone, Search, Truck } from 'lucide-react-native';
import { orderApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { webSocketService } from '../../services/websocket';
import { Order, OrderTrackingLog } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { OrderChatModal } from '../../components/OrderChatModal';
import { StatusBadge } from '../../components/StatusBadge';
import { canOpenOrderChat, isOrderChatWritable } from '../../utils/instantChat';
import { buildTelUrl, normalizeTrackingCode } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function TrackOrderScreen() {
  const { code: paramCode } = useLocalSearchParams<{ code?: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [query, setQuery] = useState(paramCode || '');
  const [order, setOrder] = useState<Order | null>(null);
  const [timeline, setTimeline] = useState<OrderTrackingLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chatModalOpen, setChatModalOpen] = useState(false);

  const handleTrack = useCallback(async (targetCode: string) => {
    const clean = normalizeTrackingCode(targetCode);
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await orderApi.trackPublic(clean);
      setOrder(res.order);
      setTimeline(res.timeline || []);
    } catch (err: any) {
      setOrder(null);
      setTimeline([]);
      setError(err?.response?.data?.message || 'Không tìm thấy đơn hàng với mã vận đơn này.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paramCode) {
      setQuery(paramCode);
      handleTrack(paramCode);
    }
  }, [paramCode, handleTrack]);

  useEffect(() => {
    if (!order?.trackingCode) return;
    return webSocketService.subscribe(`/topic/orders/${order.trackingCode}`, () => {
      handleTrack(order.trackingCode);
    });
  }, [order?.trackingCode, handleTrack]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 8),
          paddingBottom: getScreenBottomPadding(insets.bottom, 16),
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Tra Cứu Hành Trình Thời Gian Thực</Text>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder="Nhập mã vận đơn (VD: RKP261216...)"
          autoCapitalize="characters"
        />
        <TouchableOpacity style={styles.btn} onPress={() => handleTrack(query)}>
          <Search size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {loading && <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />}
      {error ? <Text style={styles.errText}>{error}</Text> : null}

      {order && (
        <>
          <View style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.code}>{order.trackingCode}</Text>
              <StatusBadge status={order.currentStatus} />
            </View>
            <Text style={styles.info}>Người nhận: {order.receiverName} ({order.receiverPhone})</Text>
            <Text style={styles.info}>Địa chỉ: {order.receiverAddress}</Text>
            {order.estimatedDeliveryAt && (
              <Text style={[styles.info, { color: COLORS.emerald, fontWeight: '700' }]}>
                Dự kiến giao trước: {new Date(order.estimatedDeliveryAt).toLocaleString('vi-VN')}
              </Text>
            )}
          </View>

          {order.serviceType === 'INSTANT' && order.instantDriverId ? (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Truck size={16} color={COLORS.secondary} />
                  <Text style={styles.driverTitle}>Tài xế Hỏa tốc phụ trách</Text>
                </View>
                {buildTelUrl(order.instantDriverPhone) ? (
                  <TouchableOpacity
                    style={styles.callDriverBtn}
                    onPress={() => {
                      const tel = buildTelUrl(order.instantDriverPhone);
                      if (tel) Linking.openURL(tel).catch(() => {});
                    }}
                  >
                    <Phone size={13} color="#FFFFFF" />
                    <Text style={styles.callDriverText}>Gọi</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={styles.driverName}>
                {order.instantDriverName || `Tài xế #${order.instantDriverId}`}
                {order.instantDriverPhone ? ` • ${order.instantDriverPhone}` : ''}
              </Text>
              {(order.instantDriverVehiclePlate || order.instantDriverVehicleBrand) ? (
                <Text style={styles.info}>
                  Xe: {order.instantDriverVehiclePlate || '—'}
                  {order.instantDriverVehicleBrand ? ` (${order.instantDriverVehicleBrand})` : ''}
                </Text>
              ) : null}

              {canOpenOrderChat(order, user?.userId, user?.roles) ? (
                <TouchableOpacity
                  style={[
                    styles.chatDriverBtn,
                    !isOrderChatWritable(order, null, user?.userId) && styles.chatDriverBtnClosed,
                  ]}
                  onPress={() => setChatModalOpen(true)}
                >
                  <MessageCircle size={15} color="#FFFFFF" />
                  <Text style={styles.chatDriverBtnText}>
                    {isOrderChatWritable(order, null, user?.userId)
                      ? 'Nhắn tin với tài xế'
                      : 'Xem lại lịch sử chat (Đã kết thúc)'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>Dòng thời gian hành trình ({timeline.length})</Text>
          {timeline.map((log, idx) => (
            <View key={log.id || idx} style={styles.timelineItem}>
              <View style={styles.dotWrap}>
                <MapPin size={15} color={idx === 0 ? COLORS.primary : COLORS.secondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.logLoc}>{log.locationName}</Text>
                <Text style={styles.logDesc}>{log.description}</Text>
                <Text style={styles.logTime}>
                  {new Date(log.createdAt).toLocaleString('vi-VN')} • {log.actorName}
                </Text>
              </View>
            </View>
          ))}
        </>
      )}
      <OrderChatModal
        visible={chatModalOpen}
        trackingCode={order?.trackingCode || null}
        initialOrder={order}
        onClose={() => setChatModalOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, paddingTop: 52, paddingBottom: 40, gap: 12 },
  title: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontWeight: '700',
  },
  btn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errText: { color: COLORS.danger, fontSize: 13, fontWeight: '600', textAlign: 'center', marginTop: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 5,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  info: { fontSize: 12, color: COLORS.text },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  timelineItem: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dotWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logLoc: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  logDesc: { fontSize: 12, color: COLORS.textMuted, marginTop: 2, lineHeight: 17 },
  logTime: { fontSize: 10, color: COLORS.textLight, marginTop: 4 },
  driverTitle: { fontSize: 13, fontWeight: '900', color: COLORS.secondary },
  driverName: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  callDriverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.emerald,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  callDriverText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  chatDriverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    marginTop: 4,
  },
  chatDriverBtnClosed: { backgroundColor: '#475569' },
  chatDriverBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
