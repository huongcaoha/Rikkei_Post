import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, Sparkles, UserCheck, Zap } from 'lucide-react-native';
import { routeApi, shipperApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { DeliveryRoute } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { normalizeTrackingCode } from '../../services/cashCalculator';
import { canRunSmartDispatch } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function RoutesAndDispatchScreen() {
  const { user } = useAuth();
  const allowSmartDispatch = canRunSmartDispatch(user);
  const insets = useSafeAreaInsets();
  const [routes, setRoutes] = useState<DeliveryRoute[]>([]);
  const [shippers, setShippers] = useState<Array<{ id: number; fullName: string; phoneNumber?: string }>>([]);
  const [routeType, setRouteType] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [singleCode, setSingleCode] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);

  const [assignRoute, setAssignRoute] = useState<DeliveryRoute | null>(null);

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      const [rts, shps] = await Promise.all([
        routeApi.getRoutes(undefined, undefined, undefined, routeType),
        shipperApi.getPostOfficeShippers().catch(() => []),
      ]);
      setRoutes(rts || []);
      setShippers(shps || []);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách tuyến đường.';
      setRoutes([]);
      setLoadError(msg);
      Alert.alert('Lỗi tải tuyến đường', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [routeType]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const handleSmartBatch = async () => {
    setBatchLoading(true);
    try {
      const res = await shipperApi.smartDispatchBatch();
      Alert.alert(
        'Điều phối thông minh xong',
        `${res.message || ''}\nThành công: ${res.successCount}/${res.totalEligible} đơn.`
      );
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || err?.message || 'Không thể chạy điều phối tự động');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleSingleDispatch = async () => {
    const code = normalizeTrackingCode(singleCode);
    if (!code) return;
    try {
      const res = await shipperApi.smartDispatch(code);
      setSingleCode('');
      Alert.alert('Đã phân công', `Đơn [${code}] đã gán cho ${res.assignedShipperName || 'bưu tá phù hợp'}.`);
    } catch (err: any) {
      Alert.alert('Không thể phân công', err?.response?.data?.message || err?.message || 'Lỗi phân công đơn');
    }
  };

  const handleAssignShipper = async (shipperId: number) => {
    if (!assignRoute) return;
    try {
      await routeApi.assignShipper(assignRoute.id, shipperId);
      setAssignRoute(null);
      loadData();
      Alert.alert('Thành công', `Đã cập nhật bưu tá cho tuyến [${assignRoute.routeCode}]`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể gán shipper cho tuyến');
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
      <ScreenHeader title="Tuyến Đường & Điều Phối" subtitle="Gán shipper phụ trách tuyến & Smart Dispatch" />

      {loadError && (
        <View style={styles.errorBanner}>
          <AlertTriangle size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity onPress={loadData}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Smart Dispatch CTA */}
      {allowSmartDispatch && (
        <View style={styles.smartCard}>
          <View style={styles.smartHeader}>
            <Sparkles size={18} color={COLORS.purple} />
            <Text style={styles.smartTitle}>Điều Phối Bưu Tá Thông Minh</Text>
          </View>
          <TouchableOpacity style={styles.batchBtn} onPress={handleSmartBatch} disabled={batchLoading}>
            {batchLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Zap size={16} color="#FFFFFF" />
                <Text style={styles.batchBtnText}>Tự động phân đơn chờ tại Bưu cục</Text>
              </>
            )}
          </TouchableOpacity>
          <View style={styles.inlineRow}>
            <TextInput
              style={styles.input}
              value={singleCode}
              onChangeText={setSingleCode}
              placeholder="Hoặc nhập mã đơn điều phối nhanh..."
              autoCapitalize="characters"
            />
            <TouchableOpacity style={styles.singleBtn} onPress={handleSingleDispatch}>
              <Text style={styles.singleBtnText}>Gán đơn</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View style={styles.filterRow}>
        {[
          { key: 'ALL', label: 'Tất cả tuyến' },
          { key: 'MOTORBIKE_DELIVERY', label: 'Tuyến xe máy' },
          { key: 'TRUCK_TRANSFER', label: 'Tuyến xe tải' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.chip, routeType === t.key && styles.chipActive]}
            onPress={() => setRouteType(t.key)}
          >
            <Text style={[styles.chipText, routeType === t.key && styles.chipTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        routes.map((rt) => (
          <View key={rt.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{rt.routeCode} • {rt.routeName}</Text>
            </View>
            <Text style={styles.sub}>
              Khu vực: {[rt.wardName, rt.districtName, rt.provinceName].filter(Boolean).join(', ')}
            </Text>
            {rt.streetKeywords ? <Text style={styles.keywords}>Từ khóa đường: {rt.streetKeywords}</Text> : null}
            <View style={styles.footer}>
              <Text style={styles.shipperText}>
                Phụ trách: {rt.assignedShipperName || 'Chưa phân công'}
              </Text>
              <TouchableOpacity style={styles.assignBtn} onPress={() => setAssignRoute(rt)}>
                <UserCheck size={14} color="#FFFFFF" />
                <Text style={styles.assignText}>Đổi Shipper</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <Modal visible={Boolean(assignRoute)} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Chọn Bưu tá cho tuyến {assignRoute?.routeCode}</Text>
            <ScrollView style={{ maxHeight: 260 }}>
              {shippers.map((s) => (
                <TouchableOpacity key={s.id} style={styles.pickRow} onPress={() => handleAssignShipper(s.id)}>
                  <Text style={styles.pickName}>{s.fullName}</Text>
                  <Text style={styles.sub}>{s.phoneNumber || 'Chưa có SĐT'}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setAssignRoute(null)}>
              <Text style={styles.closeBtnText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  smartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    gap: 10,
  },
  smartHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smartTitle: { fontSize: 14, fontWeight: '900', color: COLORS.purple },
  batchBtn: {
    backgroundColor: COLORS.purple,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  batchBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  inlineRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 12,
  },
  singleBtn: { backgroundColor: COLORS.secondary, paddingHorizontal: 14, borderRadius: RADIUS.sm, justifyContent: 'center' },
  singleBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  filterRow: { flexDirection: 'row', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  keywords: { fontSize: 11, color: COLORS.secondary },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  shipperText: { fontSize: 12, fontWeight: '800', color: COLORS.emerald },
  assignBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.secondary, paddingHorizontal: 10, paddingVertical: 7, borderRadius: RADIUS.sm },
  assignText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  pickRow: { padding: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  pickName: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  closeBtn: { backgroundColor: '#64748B', paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center' },
  closeBtnText: { color: '#FFFFFF', fontWeight: '800' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  errorText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#9F1239' },
  retryText: { fontSize: 12, fontWeight: '900', color: COLORS.primary },
});
