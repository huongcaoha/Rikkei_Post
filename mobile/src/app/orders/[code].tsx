import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, Phone, QrCode, Truck } from 'lucide-react-native';
import { orderApi } from '../../api/endpoints';
import { Order, OrderTrackingLog } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { computeShopNetWalletCredit, formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function OrderDetailScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Order | null>(null);
  const [timeline, setTimeline] = useState<OrderTrackingLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    orderApi
      .trackPublic(code)
      .then((res) => {
        setOrder(res.order);
        setTimeline(res.timeline || []);
      })
      .catch(() => {
        orderApi.getByTrackingCode(code).then(setOrder).catch(() => {});
      })
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.center, { padding: SPACING.lg }]}>
        <Text style={styles.empty}>Không tìm thấy thông tin vận đơn [{code}].</Text>
      </View>
    );
  }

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
    >
      <ScreenHeader
        title={`Đơn ${order.trackingCode}`}
        subtitle={`Định tuyến: ${order.routingCode || 'Tiêu chuẩn'}`}
        rightSlot={
          <TouchableOpacity style={styles.qrIconBtn} onPress={() => router.push(`/orders/label/${order.trackingCode}`)}>
            <QrCode size={18} color={COLORS.primary} />
          </TouchableOpacity>
        }
      />

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Trạng thái hiện tại</Text>
          <StatusBadge status={order.currentStatus} />
        </View>
        {order.estimatedDeliveryAt ? (
          <Text style={styles.eta}>
            Dự kiến giao: {new Date(order.estimatedDeliveryAt).toLocaleString('vi-VN')}
          </Text>
        ) : null}
        {order.assignedShipperName ? (
          <View style={styles.shipperRow}>
            <Truck size={15} color={COLORS.secondary} />
            <Text style={styles.shipperName}>Bưu tá: {order.assignedShipperName}</Text>
            {order.assignedShipperPhone ? (
              <TouchableOpacity onPress={() => Linking.openURL(`tel:${order.assignedShipperPhone}`)}>
                <Phone size={15} color={COLORS.emerald} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Người gửi & Người nhận</Text>
        <Text style={styles.bold}>Từ: {order.senderName} • {order.senderPhone}</Text>
        <Text style={styles.sub}>{order.senderAddress}</Text>
        <View style={styles.divider} />
        <Text style={styles.bold}>Đến: {order.receiverName} • {order.receiverPhone}</Text>
        <Text style={styles.sub}>{order.receiverAddress}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Chi tiết Cước phí & COD ({order.billableWeightGram}g)</Text>
        <View style={styles.pRow}><Text style={styles.l}>Cước vận chuyển chính:</Text><Text style={styles.v}>{formatVnd(order.shippingFee)}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Phí thu hộ COD (1%):</Text><Text style={styles.v}>{formatVnd(order.codFee)}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Bảo hiểm + Lấy tận nơi:</Text><Text style={styles.v}>{formatVnd((order.insuranceFee || 0) + (order.pickupFee || 0))}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Bên trả cước:</Text><Text style={styles.v}>{order.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'}</Text></View>
        <View style={[styles.pRow, styles.divider]}>
          <Text style={styles.bold}>Tổng cước:</Text>
          <Text style={[styles.bold, { color: COLORS.secondary }]}>{formatVnd(order.totalFee)}</Text>
        </View>
        <View style={styles.pRow}>
          <Text style={styles.bold}>Tiền thu hộ COD:</Text>
          <Text style={[styles.bold, { color: COLORS.primary }]}>{formatVnd(order.codAmount)}</Text>
        </View>
        <View style={styles.pRow}>
          <Text style={styles.l}>Thực nhận về Ví Shop (khi giao xong):</Text>
          <Text style={[styles.v, { color: COLORS.emerald }]}>{formatVnd(computeShopNetWalletCredit(order))}</Text>
        </View>
      </View>

      {(order.podPhotoUrl || order.podSignatureUrl) && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Bằng chứng giao hàng (POD)</Text>
          {order.podReceiverName ? <Text style={styles.sub}>Người nhận thực tế: {order.podReceiverName}</Text> : null}
          {order.podPhotoUrl ? <Image source={{ uri: order.podPhotoUrl }} style={styles.podImg} /> : null}
          {order.podSignatureUrl ? <Image source={{ uri: order.podSignatureUrl }} style={styles.sigImg} resizeMode="contain" /> : null}
        </View>
      )}

      {timeline.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Hành trình đơn hàng ({timeline.length})</Text>
          {timeline.map((log, i) => (
            <View key={log.id || i} style={styles.logRow}>
              <MapPin size={14} color={i === 0 ? COLORS.primary : COLORS.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>{log.locationName}</Text>
                <Text style={styles.sub}>{log.description}</Text>
                <Text style={styles.time}>{new Date(log.createdAt).toLocaleString('vi-VN')}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  empty: { color: COLORS.textMuted, fontSize: 13 },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  qrIconBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  eta: { fontSize: 12, fontWeight: '700', color: COLORS.emerald },
  shipperRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  shipperName: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  bold: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  divider: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 6, marginTop: 4 },
  pRow: { flexDirection: 'row', justifyContent: 'space-between' },
  l: { fontSize: 12, color: COLORS.textMuted },
  v: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  podImg: { width: '100%', height: 190, borderRadius: RADIUS.md },
  sigImg: { width: '100%', height: 110, backgroundColor: '#F8FAFC', borderRadius: RADIUS.sm },
  logRow: { flexDirection: 'row', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  time: { fontSize: 10, color: COLORS.textLight, marginTop: 2 },
});
