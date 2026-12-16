import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlusCircle, QrCode, Search } from 'lucide-react-native';
import { orderApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Order } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenTopPadding } from '../../utils/safeArea';

const STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'CREATED', label: 'Mới tạo' },
  { key: 'DELIVERING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Thành công' },
  { key: 'DELIVERY_FAILED', label: 'Thất bại' },
];

export default function OrdersScreen() {
  const { isMerchantOrCustomer } = useAuth();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      const data = await orderApi.getMyOrders(0, 30, status);
      setOrders(data?.content || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status]);

  useEffect(() => {
    setLoading(true);
    loadOrders();
  }, [loadOrders]);

  const filtered = orders.filter((o) => {
    if (!search.trim()) return true;
    const kw = search.toLowerCase();
    return (
      o.trackingCode.toLowerCase().includes(kw) ||
      o.receiverName.toLowerCase().includes(kw) ||
      o.receiverPhone.includes(kw)
    );
  });

  return (
    <View style={[styles.container, { paddingTop: getScreenTopPadding(insets.top, 6) }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Danh sách Đơn hàng</Text>
        {isMerchantOrCustomer && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: COLORS.secondary }]}
              onPress={() => router.push('/orders/batch')}
            >
              <Text style={styles.createBtnText}>Hàng loạt</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/orders/create')}>
              <PlusCircle size={16} color="#FFFFFF" />
              <Text style={styles.createBtnText}>Tạo đơn</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.searchBox}>
        <Search size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm mã vận đơn, tên hoặc SĐT người nhận..."
        />
      </View>

      <View style={styles.filterRow}>
        {STATUS_TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.chip, status === t.key && styles.chipActive]}
            onPress={() => setStatus(t.key)}
          >
            <Text style={[styles.chipText, status === t.key && styles.chipTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOrders();
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>Không tìm thấy đơn hàng phù hợp.</Text>
          }
          renderItem={({ item }) => {
            const overdue =
              item.estimatedDeliveryAt &&
              !['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED'].includes(item.currentStatus) &&
              new Date(item.estimatedDeliveryAt).getTime() < Date.now();
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/(tabs)/track', params: { code: item.trackingCode } })}
                  >
                    <Text style={styles.code}>{item.trackingCode}</Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {overdue && (
                      <View style={styles.overdueTag}>
                        <Text style={styles.overdueTagText}>Quá hạn</Text>
                      </View>
                    )}
                    <StatusBadge status={item.currentStatus} />
                  </View>
                </View>

                <Text style={styles.receiver}>
                  {item.receiverName} • {item.receiverPhone}
                </Text>
                <Text style={styles.address} numberOfLines={2}>
                  {item.receiverAddress}
                </Text>

                <View style={styles.metaRow}>
                  <Text style={styles.meta}>COD: <Text style={styles.cod}>{formatVnd(item.codAmount)}</Text></Text>
                  <Text style={styles.meta}>
                    Cước: {formatVnd(item.totalFee)} ({item.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'})
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => router.push(`/orders/${item.trackingCode}`)}
                  >
                    <Text style={styles.outlineBtnText}>Chi tiết</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => router.push(`/orders/label/${item.trackingCode}`)}
                  >
                    <QrCode size={14} color={COLORS.text} />
                    <Text style={styles.outlineBtnText}>Tem QR</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.trackBtn}
                    onPress={() => router.push({ pathname: '/(tabs)/track', params: { code: item.trackingCode } })}
                  >
                    <Text style={styles.trackBtnText}>Hành trình</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, paddingTop: 50 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  createBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  searchBox: {
    marginHorizontal: SPACING.lg,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    marginVertical: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  list: { padding: SPACING.lg, paddingTop: 4, gap: 10 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  code: { fontSize: 15, fontWeight: '900', color: COLORS.primary },
  overdueTag: { backgroundColor: COLORS.dangerSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  overdueTagText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
  receiver: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  address: { fontSize: 12, color: COLORS.textMuted },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  meta: { fontSize: 12, color: COLORS.textMuted },
  cod: { color: COLORS.primary, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  trackBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.secondarySoft,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
  },
  trackBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
});
