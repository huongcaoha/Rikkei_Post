import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import { AlertTriangle, ArrowLeft, Share2 } from 'lucide-react-native';
import { orderApi } from '../../../api/endpoints';
import { Order } from '../../../types';
import { COLORS, RADIUS, SPACING } from '../../../theme/tokens';
import { formatVnd } from '../../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../../utils/safeArea';

export default function OrderLabelScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(() => {
    if (!code) {
      setLoading(false);
      setError('Không tìm thấy mã vận đơn.');
      return;
    }
    setLoading(true);
    setError(null);
    orderApi
      .getByTrackingCode(code)
      .then((res) => {
        setOrder(res);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.message || err?.message || `Không thể tải thông tin vận đơn [${code}].`;
        setOrder(null);
        setError(msg);
        Alert.alert('Lỗi tải tem vận đơn', msg);
      })
      .finally(() => setLoading(false));
  }, [code]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleShare = async () => {
    if (!order) return;
    await Share.share({
      message: `Vận đơn Rikkei Post: ${order.trackingCode}\nNgười nhận: ${order.receiverName} (${order.receiverPhone})\nĐịa chỉ: ${order.receiverAddress}\nThu hộ COD: ${formatVnd(order.codAmount)}`,
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        padding: SPACING.lg,
        paddingTop: getScreenTopPadding(insets.top, 6),
        paddingBottom: getScreenBottomPadding(insets.bottom, 24),
      }}
    >
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Tem Vận Đơn Điện Tử</Text>
        <TouchableOpacity onPress={handleShare} style={styles.iconBtn}>
          <Share2 size={20} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <AlertTriangle size={24} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadOrder}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {order && (
        <View style={styles.labelCard}>
          <Text style={styles.brand}>RIKKEI POST EXPRESS</Text>
          <Text style={styles.routing}>Routing: {order.routingCode}</Text>

          <View style={styles.qrWrap}>
            <QRCode value={order.trackingCode} size={170} />
            <Text style={styles.codeText}>{order.trackingCode}</Text>
          </View>

          <View style={styles.block}>
            <Text style={styles.blockTitle}>TỪ (NGƯỜI GỬI):</Text>
            <Text style={styles.blockVal}>
              {order.senderName} • {order.senderPhone}
            </Text>
            <Text style={styles.blockSub}>{order.senderAddress}</Text>
          </View>

          <View style={styles.block}>
            <Text style={styles.blockTitle}>ĐẾN (NGƯỜI NHẬN):</Text>
            <Text style={styles.blockVal}>
              {order.receiverName} • {order.receiverPhone}
            </Text>
            <Text style={styles.blockSub}>{order.receiverAddress}</Text>
          </View>

          <View style={styles.footerRow}>
            <View>
              <Text style={styles.codLabel}>TIỀN THU HỘ (COD)</Text>
              <Text style={styles.codVal}>{formatVnd(order.codAmount)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.codLabel}>CƯỚC ({order.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'})</Text>
              <Text style={styles.feeVal}>{formatVnd(order.totalFee)}</Text>
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  iconBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  topTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  labelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 2,
    borderColor: COLORS.text,
    gap: 12,
  },
  brand: { fontSize: 18, fontWeight: '900', color: COLORS.primary, textAlign: 'center' },
  routing: { fontSize: 13, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  qrWrap: { alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border },
  codeText: { marginTop: 10, fontSize: 18, fontWeight: '900', letterSpacing: 1.5, color: COLORS.text },
  block: { backgroundColor: '#F8FAFC', padding: 10, borderRadius: RADIUS.sm },
  blockTitle: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted },
  blockVal: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  blockSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 1, borderColor: COLORS.border },
  codLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted },
  codVal: { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  feeVal: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  errorBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: '#FECDD3',
    alignItems: 'center',
    gap: 10,
  },
  errorText: { fontSize: 13, fontWeight: '700', color: '#9F1239', textAlign: 'center' },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  retryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
