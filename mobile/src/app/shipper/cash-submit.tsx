import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Banknote } from 'lucide-react-native';
import { shipperApi } from '../../api/endpoints';
import { CashReconciliationResponse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { formatLocalDate, formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function CashSubmitScreen() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<CashReconciliationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const today = formatLocalDate(new Date());

  const loadData = () => {
    setLoading(true);
    setError(null);
    shipperApi
      .getCashReconciliation(today, today)
      .then((res) => {
        setData(res);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.message || err?.message || 'Không thể tải bảng đối soát tiền ca.';
        setError(msg);
        Alert.alert('Lỗi tải dữ liệu', msg);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmitCash = async (method: 'PAYOS' | 'CASH') => {
    if (!data || data.totalCashToSubmit <= 0) {
      Alert.alert('Không có tiền cần nộp', 'Bạn hiện không có khoản tiền mặt nào chưa quyết toán.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await shipperApi.submitCash({
        amountSubmitted: data.totalCashToSubmit,
        shiftDate: today,
        paymentMethod: method,
        returnUrl: 'rikkeipost://shipper/cash-submit?status=success',
        cancelUrl: 'rikkeipost://shipper/cash-submit?status=cancelled',
      });
      if (method === 'PAYOS' && res.checkoutUrl) {
        Linking.openURL(res.checkoutUrl);
      } else {
        Alert.alert('Đã tạo yêu cầu', res.message || 'Vui lòng bàn giao tiền mặt cho Thủ quỹ bưu cục.');
      }
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi nộp tiền', err?.response?.data?.message || err?.message || 'Không thể tạo bảng kê');
    } finally {
      setSubmitting(false);
    }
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
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 28),
        },
      ]}
    >
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Đối Soát & Nộp Tiền Cuối Ca</Text>
      </View>

      {error && (
        <View style={styles.debtAlert}>
          <Text style={styles.debtText}>{error}</Text>
          <TouchableOpacity onPress={loadData} style={styles.retryBtn}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.heroCard}>
        <Banknote size={28} color="#FFFFFF" />
        <Text style={styles.heroLabel}>TỔNG TIỀN CẦN NỘP HÔM NAY</Text>
        <Text style={styles.heroAmount}>{formatVnd(data?.totalCashToSubmit)}</Text>
        <Text style={styles.heroSub}>
          COD: {formatVnd(data?.totalCodCollected)} • Ship khách: {formatVnd(data?.totalFeeFromReceiver)} • Ship Shop lúc lấy: {formatVnd(data?.totalFeeFromShopPickup)}
        </Text>
      </View>

      {(data?.pastUnsettledDebt || 0) > 0 && (
        <View style={styles.debtAlert}>
          <Text style={styles.debtText}>
            ⚠ Đang có nợ quá hạn ngày trước: {formatVnd(data?.pastUnsettledDebt)} (Bị khóa xuất kho đi giao cho tới khi nộp đủ).
          </Text>
        </View>
      )}

      <View style={styles.btnGroup}>
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: COLORS.purple }]}
          disabled={submitting}
          onPress={() => handleSubmitCash('PAYOS')}
        >
          <Text style={styles.submitText}>Thanh toán nhanh qua PayOS VietQR</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: COLORS.emerald }]}
          disabled={submitting}
          onPress={() => handleSubmitCash('CASH')}
        >
          <Text style={styles.submitText}>Tạo phiếu Nộp tiền mặt tại Bưu cục</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Danh sách đơn phát sinh thu tiền ({data?.orders?.length || 0})</Text>
      {(data?.orders || []).map((ord) => (
        <View key={ord.trackingCode} style={styles.orderRow}>
          <View>
            <Text style={styles.ordCode}>{ord.trackingCode}</Text>
            <Text style={styles.ordSub}>
              {ord.receiverName} • {ord.isPickupFeeCollected && ord.paymentParty === 'SENDER' ? 'Thu ship Shop lúc lấy' : ord.paymentParty}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.ordMoney}>Còn nộp: {formatVnd(ord.remainingCashAmount)}</Text>
            <Text style={styles.ordSub}>{ord.isCashSettled ? '✓ Đã nộp' : 'Chưa nộp'}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, paddingTop: 50, paddingBottom: 40, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  topTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  heroCard: {
    backgroundColor: '#065F46',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 6,
  },
  heroLabel: { color: '#A7F3D0', fontSize: 11, fontWeight: '800' },
  heroAmount: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  heroSub: { color: '#D1FAE5', fontSize: 11, textAlign: 'center' },
  debtAlert: { backgroundColor: '#FEE2E2', borderRadius: RADIUS.md, padding: SPACING.md, gap: 6 },
  debtText: { color: '#991B1B', fontWeight: '700', fontSize: 12 },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  retryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  btnGroup: { gap: 8 },
  submitBtn: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' },
  submitText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  orderRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ordCode: { fontSize: 13, fontWeight: '900', color: COLORS.secondary },
  ordSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  ordMoney: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
});
