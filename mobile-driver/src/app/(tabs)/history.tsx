import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  TrendingUp,
} from 'lucide-react-native';
import {
  extractApiErrorMessage,
  getDriverEarningsStats,
  getDriverOrderHistory,
} from '../../services/api';
import {
  computeBarHeightRatio,
  computeOrderNetEarning,
  formatPeriodTitle,
  getOrderHistoryStatusMeta,
  ORDER_HISTORY_STATUS_FILTERS,
  shiftPeriodDate,
  toIsoDateString,
} from '../../services/driverAppHelpers';
import { formatVnd } from '../../services/instantOrderLogic';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import {
  DriverEarningsStatsResponse,
  DriverOrderHistoryItem,
  EarningsPeriod,
} from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

type ScreenSegment = 'ORDERS' | 'EARNINGS';

const PERIOD_TABS: { key: EarningsPeriod; label: string }[] = [
  { key: 'DAY', label: 'Ngày' },
  { key: 'WEEK', label: 'Tuần' },
  { key: 'MONTH', label: 'Tháng' },
  { key: 'YEAR', label: 'Năm' },
];

function formatDateTimeDisplay(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
}

export default function DriverHistoryAndEarningsScreen() {
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<ScreenSegment>('ORDERS');

  // Order history state
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [orders, setOrders] = useState<DriverOrderHistoryItem[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Earnings analytics state
  const [period, setPeriod] = useState<EarningsPeriod>('MONTH');
  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDateString(new Date()));
  const [stats, setStats] = useState<DriverEarningsStatsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(
    async (pageNum = 0, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoadingOrders(true);
      }
      setOrdersError(null);
      try {
        const res = await getDriverOrderHistory({
          status: statusFilter,
          page: pageNum,
          size: 15,
        });
        const items = res?.content || [];
        setOrders((prev) => (append ? [...prev, ...items] : items));
        setPage(res?.number ?? pageNum);
        setTotalPages(res?.totalPages ?? 1);
      } catch (err) {
        setOrdersError(extractApiErrorMessage(err, 'Không thể tải lịch sử đơn hàng.'));
      } finally {
        setLoadingOrders(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [statusFilter]
  );

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const res = await getDriverEarningsStats({ period, date: selectedDate });
      setStats(res);
    } catch (err) {
      setStatsError(extractApiErrorMessage(err, 'Không thể tải thống kê thu nhập.'));
    } finally {
      setLoadingStats(false);
      setRefreshing(false);
    }
  }, [period, selectedDate]);

  useEffect(() => {
    if (segment === 'ORDERS') {
      loadOrders(0, false);
    }
  }, [segment, statusFilter, loadOrders]);

  useEffect(() => {
    if (segment === 'EARNINGS') {
      loadStats();
    }
  }, [segment, period, selectedDate, loadStats]);

  useFocusEffect(
    useCallback(() => {
      if (segment === 'ORDERS') {
        loadOrders(0, false);
      } else {
        loadStats();
      }
    }, [segment, loadOrders, loadStats])
  );

  const maxBucketNet = useMemo(() => {
    if (!stats?.buckets || stats.buckets.length === 0) return 0;
    return stats.buckets.reduce(
      (max, b) => Math.max(max, Number(b.netEarnings || 0)),
      0
    );
  }, [stats?.buckets]);

  const handleRefresh = () => {
    setRefreshing(true);
    if (segment === 'ORDERS') {
      loadOrders(0, false);
    } else {
      loadStats();
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom, 28),
          },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <Text style={styles.screenTitle}>Lịch sử & Thu nhập</Text>

        {/* Top Segmented Switcher */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[styles.segmentBtn, segment === 'ORDERS' && styles.segmentBtnActive]}
            onPress={() => setSegment('ORDERS')}
          >
            <Package
              size={16}
              color={segment === 'ORDERS' ? '#FFFFFF' : COLORS.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                segment === 'ORDERS' && styles.segmentTextActive,
              ]}
            >
              Lịch sử đơn
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, segment === 'EARNINGS' && styles.segmentBtnActive]}
            onPress={() => setSegment('EARNINGS')}
          >
            <BarChart3
              size={16}
              color={segment === 'EARNINGS' ? '#FFFFFF' : COLORS.textMuted}
            />
            <Text
              style={[
                styles.segmentText,
                segment === 'EARNINGS' && styles.segmentTextActive,
              ]}
            >
              Thống kê thu nhập
            </Text>
          </TouchableOpacity>
        </View>

        {segment === 'ORDERS' ? (
          <>
            {/* Status Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {ORDER_HISTORY_STATUS_FILTERS.map((f) => {
                const active = statusFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setStatusFilter(f.key)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {ordersError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{ordersError}</Text>
              </View>
            )}

            {loadingOrders ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />
            ) : orders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Package size={36} color={COLORS.textLight} />
                <Text style={styles.emptyTitle}>Chưa có đơn hàng nào</Text>
                <Text style={styles.emptySub}>
                  Các đơn Giao hàng Hỏa tốc bạn đã nhận sẽ hiển thị tại đây.
                </Text>
              </View>
            ) : (
              <View style={styles.orderList}>
                {orders.map((order) => {
                  const statusMeta = getOrderHistoryStatusMeta(order.currentStatus);
                  const shippingFee = Number(order.shippingFee ?? 0);
                  const commission = Number(
                    order.driverCommissionAmount ?? Math.round(shippingFee * 0.2)
                  );
                  const netEarning = computeOrderNetEarning(order);
                  const isReturn =
                    order.currentStatus === 'RETURNED' ||
                    order.currentStatus === 'RETURNING';

                  return (
                    <View key={order.id || order.trackingCode} style={styles.orderCard}>
                      <View style={styles.orderTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.orderCode}>#{order.trackingCode}</Text>
                          <View style={styles.timeRow}>
                            <Clock size={12} color={COLORS.textMuted} />
                            <Text style={styles.orderTime}>
                              {formatDateTimeDisplay(
                                order.deliveredAt || order.updatedAt || order.createdAt
                              )}
                            </Text>
                          </View>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                          <Text style={[styles.statusBadgeText, { color: statusMeta.color }]}>
                            {statusMeta.label}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.addrBox}>
                        <View style={styles.addrRow}>
                          <MapPin size={14} color={COLORS.emerald} />
                          <Text style={styles.addrText} numberOfLines={1}>
                            Lấy: {order.senderAddress || '—'}
                          </Text>
                        </View>
                        <View style={styles.addrRow}>
                          <MapPin size={14} color={COLORS.primary} />
                          <Text style={styles.addrText} numberOfLines={1}>
                            Giao: {order.receiverAddress || '—'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.feeSummary}>
                        <View style={styles.feeItem}>
                          <Text style={styles.feeItemLabel}>Thanh toán</Text>
                          <Text style={styles.feeItemVal}>
                            {order.paymentMethod || 'CASH'}
                          </Text>
                        </View>
                        <View style={styles.feeItem}>
                          <Text style={styles.feeItemLabel}>Cước gốc</Text>
                          <Text style={styles.feeItemVal}>{formatVnd(shippingFee)}</Text>
                        </View>
                        <View style={styles.feeItem}>
                          <Text style={styles.feeItemLabel}>Chiết khấu</Text>
                          <Text style={[styles.feeItemVal, { color: COLORS.danger }]}>
                            -{formatVnd(commission)}
                          </Text>
                        </View>
                        <View style={styles.feeItem}>
                          <Text style={styles.feeItemLabel}>Thực nhận</Text>
                          <Text style={[styles.feeItemVal, { color: COLORS.emerald }]}>
                            {formatVnd(netEarning)}
                          </Text>
                        </View>
                      </View>

                      {isReturn && (
                        <View style={styles.returnNoteRow}>
                          <Text style={styles.returnNoteText}>
                            Phí hoàn hàng thỏa thuận Shop:{' '}
                            {formatVnd(order.returnFeeAmount ?? 0)}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}

                {page + 1 < totalPages && (
                  <TouchableOpacity
                    style={styles.loadMoreBtn}
                    onPress={() => loadOrders(page + 1, true)}
                    disabled={loadingMore}
                  >
                    {loadingMore ? (
                      <ActivityIndicator color={COLORS.secondary} />
                    ) : (
                      <Text style={styles.loadMoreText}>Xem thêm đơn cũ hơn</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        ) : (
          <>
            {/* Period Tabs */}
            <View style={styles.periodRow}>
              {PERIOD_TABS.map((t) => {
                const active = period === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.periodTab, active && styles.periodTabActive]}
                    onPress={() => setPeriod(t.key)}
                  >
                    <Text
                      style={[
                        styles.periodTabText,
                        active && styles.periodTabTextActive,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Date Navigator */}
            <View style={styles.dateNav}>
              <TouchableOpacity
                style={styles.navIconBtn}
                onPress={() => setSelectedDate((prev) => shiftPeriodDate(prev, period, -1))}
              >
                <ChevronLeft size={18} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.dateNavTitle}>
                {formatPeriodTitle(selectedDate, period)}
              </Text>
              <TouchableOpacity
                style={styles.navIconBtn}
                onPress={() => setSelectedDate((prev) => shiftPeriodDate(prev, period, 1))}
              >
                <ChevronRight size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            {statsError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{statsError}</Text>
              </View>
            )}

            {loadingStats && !stats ? (
              <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 24 }} />
            ) : stats ? (
              <>
                {/* 4-Card Overview */}
                <View style={styles.overviewGrid}>
                  <SummaryTile label="Hôm nay" value={formatVnd(stats.todayEarnings)} />
                  <SummaryTile label="Tuần này" value={formatVnd(stats.weekEarnings)} />
                  <SummaryTile label="Tháng này" value={formatVnd(stats.monthEarnings)} />
                  <SummaryTile label="Năm nay" value={formatVnd(stats.yearEarnings)} />
                </View>

                {/* Period Breakdown Card */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <TrendingUp size={18} color={COLORS.emerald} />
                    <Text style={styles.cardTitle}>Chi tiết kỳ đang chọn</Text>
                  </View>
                  <StatRow
                    label="Thu nhập ròng Tài xế (80%)"
                    value={formatVnd(stats.periodNetEarnings)}
                    valueColor={COLORS.emerald}
                    bold
                  />
                  <StatRow
                    label="Tổng cước vận chuyển"
                    value={formatVnd(stats.periodGrossShippingFee)}
                  />
                  <StatRow
                    label="Chiết khấu hệ thống (20%)"
                    value={`-${formatVnd(stats.periodCommissionAmount)}`}
                    valueColor={COLORS.danger}
                  />
                  <StatRow
                    label="Thu nhập từ đơn Online / Ví"
                    value={formatVnd(stats.periodOnlineEarnings)}
                  />
                  <StatRow
                    label="Thu nhập ròng đơn Tiền mặt"
                    value={formatVnd(stats.periodCashNetEarnings)}
                  />
                  <StatRow
                    label="Đơn hoàn thành / Hoàn hàng"
                    value={`${stats.periodCompletedCount} giao / ${stats.periodReturnedCount} hoàn`}
                  />
                  <StatRow
                    label="Nạp PayOS / Rút ví trong kỳ"
                    value={`+${formatVnd(stats.periodTotalDeposited)} / -${formatVnd(
                      stats.periodTotalWithdrawn
                    )}`}
                  />
                </View>

                {/* Proportional Bar Chart */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Biểu đồ thu nhập ròng</Text>
                  {stats.buckets.length === 0 ? (
                    <Text style={styles.emptySub}>Chưa có dữ liệu biểu đồ cho kỳ này.</Text>
                  ) : (
                    <ScrollView
                      horizontal={stats.buckets.length > 8}
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={[
                        styles.chartArea,
                        stats.buckets.length <= 8 && { flex: 1 },
                      ]}
                    >
                      {stats.buckets.map((bucket) => {
                        const ratio = computeBarHeightRatio(
                          bucket.netEarnings,
                          maxBucketNet
                        );
                        const barPx = Math.round(ratio * 110);
                        return (
                          <View
                            key={bucket.key}
                            style={[
                              styles.barCol,
                              stats.buckets.length <= 8 && { flex: 1 },
                            ]}
                          >
                            <View style={styles.barTrack}>
                              <View
                                style={[
                                  styles.barFill,
                                  {
                                    height: barPx,
                                    backgroundColor:
                                      bucket.netEarnings > 0
                                        ? COLORS.secondary
                                        : '#CBD5E1',
                                  },
                                ]}
                              />
                            </View>
                            <Text style={styles.barLabel} numberOfLines={1}>
                              {bucket.label}
                            </Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>

                {/* Bucket Breakdown Rows */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Bảng chi tiết theo mốc thời gian</Text>
                  {stats.buckets.filter(
                    (b) => b.netEarnings > 0 || b.completedCount > 0 || b.returnedCount > 0
                  ).length === 0 ? (
                    <Text style={styles.emptySub}>
                      Không có phát sinh đơn hàng trong kỳ này.
                    </Text>
                  ) : (
                    stats.buckets
                      .filter(
                        (b) =>
                          b.netEarnings > 0 || b.completedCount > 0 || b.returnedCount > 0
                      )
                      .map((b) => (
                        <View key={b.key} style={styles.bucketRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.bucketLabel}>{b.label}</Text>
                            <Text style={styles.bucketSub}>
                              {b.completedCount} giao thành công • {b.returnedCount} hoàn hàng
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.bucketNet}>{formatVnd(b.netEarnings)}</Text>
                            <Text style={styles.bucketGross}>
                              Cước: {formatVnd(b.grossShippingFee)} (-{formatVnd(b.commissionAmount)})
                            </Text>
                          </View>
                        </View>
                      ))
                  )}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const SummaryTile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.summaryTile}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text style={styles.summaryVal}>{value}</Text>
  </View>
);

const StatRow: React.FC<{
  label: string;
  value: string;
  valueColor?: string;
  bold?: boolean;
}> = ({ label, value, valueColor, bold }) => (
  <View style={styles.statRow}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text
      style={[
        styles.statVal,
        valueColor ? { color: valueColor } : null,
        bold ? { fontSize: 15 } : null,
      ]}
    >
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: RADIUS.sm,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.secondary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  segmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  orderList: {
    gap: 10,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  orderTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderCode: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  orderTime: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  addrBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.sm,
    padding: 10,
    gap: 6,
  },
  addrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  addrText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
  },
  feeSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
  },
  feeItem: {
    flex: 1,
    gap: 2,
  },
  feeItemLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  feeItemVal: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '800',
  },
  returnNoteRow: {
    backgroundColor: COLORS.amberSoft,
    borderRadius: RADIUS.sm,
    padding: 8,
  },
  returnNoteText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  loadMoreBtn: {
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.secondarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: '800',
  },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  periodTab: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodTabActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  periodTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  periodTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  navIconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  dateNavTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryTile: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  summaryVal: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  statVal: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '800',
  },
  chartArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingTop: 10,
    paddingBottom: 4,
    minHeight: 140,
  },
  barCol: {
    alignItems: 'center',
    gap: 6,
    minWidth: 26,
  },
  barTrack: {
    width: 18,
    height: 110,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  bucketRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    gap: 10,
  },
  bucketLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  bucketSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  bucketNet: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.emerald,
  },
  bucketGross: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
});
