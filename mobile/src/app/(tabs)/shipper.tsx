import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banknote, CheckCircle2, Navigation, Phone, Route, Scan } from 'lucide-react-native';
import { shipperApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Order, ShipperSummary } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import {
  buildTelUrl,
  canShipperCompleteReturn,
  computeExpectedCustomerCollection,
  formatVnd,
  requiresShopPickupFeeConfirmation,
} from '../../services/cashCalculator';
import { canInboundOrder } from '../../utils/roles';
import { getScreenTopPadding } from '../../utils/safeArea';

const TABS = [
  { key: 'PICKUP_PENDING', label: '1. Cần lấy' },
  { key: 'PICKED_UP', label: '2. Đã lấy' },
  { key: 'IN_WAREHOUSE', label: '3. Tại kho' },
  { key: 'DELIVERING', label: '4. Đang giao' },
  { key: 'DELIVERED', label: '5. Đã giao' },
  { key: 'DELIVERY_FAILED', label: '6. Thất bại' },
  { key: 'COD_COLLECTED', label: '7. Tiền thu' },
];

export default function ShipperScreen() {
  const { user } = useAuth();
  const allowInbound = canInboundOrder(user);
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState('PICKUP_PENDING');
  const [summary, setSummary] = useState<ShipperSummary | null>(null);
  const [tasks, setTasks] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sumRes, tasksRes] = await Promise.all([
        shipperApi.getSummary(),
        shipperApi.getMyTasks(activeTab),
      ]);
      setSummary(sumRes);
      setTasks(tasksRes || []);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const openMaps = (lat?: number, lng?: number, address?: string) => {
    const dest = lat && lng ? `${lat},${lng}` : encodeURIComponent(address || '');
    if (!dest) return;
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${dest}`);
  };

  const tabCount = (key: string) => {
    if (!summary) return 0;
    switch (key) {
      case 'PICKUP_PENDING': return summary.pickupPending;
      case 'PICKED_UP': return summary.pickedUp;
      case 'IN_WAREHOUSE': return summary.inWarehouse;
      case 'DELIVERING': return summary.delivering;
      case 'DELIVERED': return summary.delivered;
      case 'DELIVERY_FAILED': return summary.deliveryFailed;
      case 'COD_COLLECTED': return summary.codOrdersCount ?? 0;
      default: return 0;
    }
  };

  return (
    <View style={styles.container}>
      {/* Action Header */}
      <View style={[styles.banner, { paddingTop: getScreenTopPadding(insets.top, 6) }]}>
        <Text style={styles.bannerTitle}>Cổng Tác Nghiệp Bưu Tá</Text>
        <View style={styles.bannerBtns}>
          <TouchableOpacity
            style={styles.scanBtn}
            onPress={() => router.push({ pathname: '/shipper/scanner', params: { mode: 'PICKUP' } })}
          >
            <Scan size={16} color={COLORS.primary} />
            <Text style={styles.scanBtnText}>Quét mã Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.cashBtn}
            onPress={() => router.push('/shipper/cash-submit')}
          >
            <Banknote size={16} color="#FFFFFF" />
            <Text style={styles.cashBtnText}>Nộp tiền ca</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.vrpBtn}
            onPress={() => router.push('/tms/route-optimizer')}
          >
            <Route size={16} color="#FFFFFF" />
            <Text style={styles.cashBtnText}>VRP</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Daily Cash Summary Banner */}
      <View style={styles.cashSummaryCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cashLabel}>TỔNG TIỀN ĐÃ THU TRONG NGÀY</Text>
          <Text style={styles.cashBig}>{formatVnd(summary?.totalCollected ?? summary?.totalCodCollected)}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.cashBreakdown}>COD: {formatVnd(summary?.totalCodCollected)}</Text>
          <Text style={styles.cashBreakdown}>Ship khách: {formatVnd(summary?.totalFeeFromReceiver ?? summary?.totalFeeCollected)}</Text>
          <Text style={styles.cashBreakdown}>Ship Shop lúc lấy: {formatVnd(summary?.totalFeeFromShopPickup)}</Text>
        </View>
      </View>

      {/* 7 Stage Filter Chips */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {TABS.map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabChip, activeTab === t.key && styles.tabChipActive]}
              onPress={() => setActiveTab(t.key)}
            >
              <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>
                {t.label} ({tabCount(t.key)})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={tasks}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
            />
          }
          ListEmptyComponent={<Text style={styles.empty}>Không có đơn hàng nào trong mục này.</Text>}
          renderItem={({ item }) => {
            const needShopPickupFee = requiresShopPickupFeeConfirmation(item);
            const customerCash = computeExpectedCustomerCollection(item);
            return (
              <View style={styles.taskCard}>
                <View style={styles.taskTop}>
                  <Text style={styles.tracking}>{item.trackingCode}</Text>
                  <StatusBadge status={item.currentStatus} />
                </View>

                <Text style={styles.partyLine}>
                  Shop: <Text style={styles.bold}>{item.senderName}</Text> ({item.senderPhone})
                </Text>
                <Text style={styles.addrLine} numberOfLines={1}>
                  Lấy: {item.senderAddress}
                </Text>
                <Text style={styles.partyLine}>
                  Khách: <Text style={styles.bold}>{item.receiverName}</Text> ({item.receiverPhone})
                </Text>
                <Text style={styles.addrLine} numberOfLines={1}>
                  Giao: {item.receiverAddress}
                </Text>

                {/* Alert Badges */}
                {needShopPickupFee && (
                  <View style={styles.shopFeeAlert}>
                    <Text style={styles.shopFeeAlertText}>
                      ⚠ Đơn 0đ COD (Shop trả cước): Thu {formatVnd(item.totalFee)} của Shop khi lấy hàng!
                    </Text>
                  </View>
                )}
                {item.isPickupFeeCollected && (
                  <View style={styles.shopFeePaid}>
                    <Text style={styles.shopFeePaidText}>
                      ✓ Đã thu ship của Shop lúc lấy: {formatVnd(item.totalFee)}
                    </Text>
                  </View>
                )}

                <View style={styles.moneyRow}>
                  <Text style={styles.moneyText}>COD: {formatVnd(item.codAmount)}</Text>
                  <Text style={styles.moneyText}>
                    Cần thu khách: <Text style={{ color: COLORS.primary, fontWeight: '900' }}>{formatVnd(customerCash)}</Text>
                  </Text>
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => {
                      const rawPhone = item.currentStatus === 'CREATED' ? item.senderPhone : item.receiverPhone;
                      const telUrl = buildTelUrl(rawPhone);
                      if (!telUrl) {
                        Alert.alert('Thiếu số điện thoại', 'Không tìm thấy số điện thoại liên hệ hợp lệ.');
                        return;
                      }
                      Linking.openURL(telUrl).catch(() => {
                        Alert.alert('Không thể mở trình gọi điện', `Số điện thoại: ${rawPhone}`);
                      });
                    }}
                  >
                    <Phone size={14} color="#FFFFFF" />
                    <Text style={styles.callBtnText}>{item.currentStatus === 'CREATED' ? 'Gọi Shop' : 'Gọi khách'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() =>
                      openMaps(
                        item.currentStatus === 'CREATED' ? item.senderLat : item.receiverLat,
                        item.currentStatus === 'CREATED' ? item.senderLng : item.receiverLng,
                        item.currentStatus === 'CREATED' ? item.senderAddress : item.receiverAddress
                      )
                    }
                  >
                    <Navigation size={15} color={COLORS.emerald} />
                  </TouchableOpacity>

                  {item.currentStatus === 'CREATED' && (
                    <TouchableOpacity
                      style={[styles.mainAction, { backgroundColor: COLORS.primary }]}
                      onPress={() =>
                        router.push({
                          pathname: '/shipper/scanner',
                          params: { mode: 'PICKUP', prefill: item.trackingCode },
                        })
                      }
                    >
                      <Scan size={15} color="#FFFFFF" />
                      <Text style={styles.mainActionText}>Quét lấy tại Shop</Text>
                    </TouchableOpacity>
                  )}

                  {item.currentStatus === 'PICKED_UP' && allowInbound && (
                    <TouchableOpacity
                      style={[styles.mainAction, { backgroundColor: COLORS.amber }]}
                      onPress={() =>
                        router.push({
                          pathname: '/shipper/scanner',
                          params: { mode: 'INBOUND', prefill: item.trackingCode },
                        })
                      }
                    >
                      <Text style={styles.mainActionText}>Quét nhập kho</Text>
                    </TouchableOpacity>
                  )}

                  {item.currentStatus === 'AT_SORTING_HUB' && (
                    <View style={styles.warehouseInfoPill}>
                      <Text style={styles.warehouseInfoText}>
                        {(item.deliveryAttempts ?? 0) > 0
                          ? `Lưu kho (Chờ phát lại ${item.deliveryAttempts}/3) • Quét mã để giao`
                          : 'Đã về kho bưu cục (Cần quét mã nếu đi giao)'}
                      </Text>
                    </View>
                  )}

                  {item.currentStatus === 'DELIVERING' && (
                    <>
                      <TouchableOpacity
                        style={[styles.mainAction, { backgroundColor: COLORS.emerald }]}
                        onPress={() =>
                          router.push({ pathname: '/shipper/pod', params: { code: item.trackingCode } })
                        }
                      >
                        <CheckCircle2 size={15} color="#FFFFFF" />
                        <Text style={styles.mainActionText}>Giao POD</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.mainAction, { backgroundColor: COLORS.danger, flex: 0.65 }]}
                        onPress={() =>
                          router.push({ pathname: '/shipper/failure', params: { code: item.trackingCode } })
                        }
                      >
                        <Text style={styles.mainActionText}>Thất bại</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {canShipperCompleteReturn(item) ? (
                    <TouchableOpacity
                      style={[styles.mainAction, { backgroundColor: COLORS.purple }]}
                      onPress={() =>
                        router.push({ pathname: '/shipper/return-proof', params: { code: item.trackingCode } })
                      }
                    >
                      <Text style={styles.mainActionText}>Hoàn trả Shop</Text>
                    </TouchableOpacity>
                  ) : item.currentStatus === 'DELIVERY_FAILED' ? (
                    (item.deliveryAttempts ?? 0) >= 3 ? (
                      <TouchableOpacity
                        style={[styles.mainAction, { backgroundColor: COLORS.amber }]}
                        onPress={() => {
                          if (allowInbound) {
                            router.push({
                              pathname: '/shipper/scanner',
                              params: { mode: 'INBOUND', prefill: item.trackingCode },
                            });
                          } else {
                            Alert.alert(
                              'Cần nhập kho chuyển hoàn',
                              `Đơn [${item.trackingCode}] đã giao thất bại ${item.deliveryAttempts} lần. Vui lòng bàn giao về bưu cục để quét nhập kho trước khi hoàn trả Shop.`
                            );
                          }
                        }}
                      >
                        <Text style={styles.mainActionText}>
                          {allowInbound ? 'Quét nhập kho để hoàn' : 'Chờ nhập kho hoàn (3/3)'}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.mainAction, { backgroundColor: COLORS.secondary }]}
                        onPress={() =>
                          router.push({
                            pathname: '/shipper/scanner',
                            params: { mode: 'DELIVERY' },
                          })
                        }
                      >
                        <Scan size={15} color="#FFFFFF" />
                        <Text style={styles.mainActionText}>
                          Quét giao lại ({item.deliveryAttempts || 1}/3)
                        </Text>
                      </TouchableOpacity>
                    )
                  ) : null}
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
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  banner: {
    backgroundColor: COLORS.primary,
    paddingTop: 50,
    paddingBottom: 14,
    paddingHorizontal: SPACING.lg,
    gap: 10,
  },
  bannerTitle: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
  bannerBtns: { flexDirection: 'row', gap: 10 },
  scanBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scanBtnText: { color: COLORS.primary, fontWeight: '800', fontSize: 13 },
  cashBtn: {
    flex: 1,
    backgroundColor: '#065F46',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  vrpBtn: {
    backgroundColor: '#7C3AED',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cashBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  cashSummaryCard: {
    margin: SPACING.lg,
    marginBottom: 8,
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cashLabel: { fontSize: 10, fontWeight: '800', color: '#92400E' },
  cashBig: { fontSize: 20, fontWeight: '900', color: '#B45309', marginTop: 2 },
  cashBreakdown: { fontSize: 11, fontWeight: '600', color: '#78350F' },
  tabsRow: { paddingHorizontal: SPACING.lg, paddingVertical: 6, gap: 6 },
  tabChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  tabChipActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  tabTextActive: { color: '#FFFFFF' },
  list: { padding: SPACING.lg, paddingTop: 6, gap: 10 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  taskTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  tracking: { fontSize: 15, fontWeight: '900', color: COLORS.primary },
  partyLine: { fontSize: 12, color: COLORS.text },
  bold: { fontWeight: '800' },
  addrLine: { fontSize: 11, color: COLORS.textMuted, marginBottom: 2 },
  shopFeeAlert: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5', borderWidth: 1, borderRadius: RADIUS.sm, padding: 8, marginTop: 4 },
  shopFeeAlertText: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  shopFeePaid: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: RADIUS.sm, padding: 6, marginTop: 4 },
  shopFeePaidText: { fontSize: 11, fontWeight: '700', color: '#047857' },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  moneyText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 6, marginTop: 8, alignItems: 'center' },
  callBtn: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  callBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainAction: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  mainActionText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  warehouseInfoPill: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: '#ECFEFF',
    borderWidth: 1,
    borderColor: '#A5F3FC',
    justifyContent: 'center',
  },
  warehouseInfoText: { fontSize: 11, fontWeight: '700', color: '#155E75', textAlign: 'center' },
});
