import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import {
  AlertTriangle,
  Banknote,
  Bell,
  Boxes,
  Building2,
  Calculator,
  Clock,
  FileSpreadsheet,
  FileText,
  Layers,
  MapPin,
  Navigation,
  Newspaper,
  Package,
  Phone,
  PlusCircle,
  Route,
  Scan,
  Sparkles,
  Truck,
  Users,
  Wallet,
} from 'lucide-react-native';
import { dashboardApi, notificationApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { RoleOverviewResponse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import {
  canAccessHubPayroll,
  canCreateVoucher,
  canManageRoutes,
  canManageStaffList,
  canOptimizeVrpRoute,
} from '../../utils/roles';
import { getScreenTopPadding } from '../../utils/safeArea';

export default function DashboardScreen() {
  const {
    user,
    isShipper,
    isDriver,
    isAccountant,
    isInventoryManager,
    isAdmin,
    isInternalStaff,
    isManagerOrWarehouse,
    isMerchantOrCustomer,
  } = useAuth();
  const insets = useSafeAreaInsets();
  const showVrpOptimizer = canOptimizeVrpRoute(user);
  const showRouteManagement = canManageRoutes(user);
  const showStaffManagement = canManageStaffList(user);
  const showVoucherModule = canCreateVoucher(user);
  const showHubPayroll = canAccessHubPayroll(user);
  const [overview, setOverview] = useState<RoleOverviewResponse | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    try {
      const [ov, unread] = await Promise.all([
        dashboardApi.getRoleOverview(),
        notificationApi.getUnreadCount().catch(() => 0),
      ]);
      setOverview(ov);
      setUnreadCount(unread);
    } catch {
      // Silently preserve existing state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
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
      contentContainerStyle={[styles.content, { paddingTop: getScreenTopPadding(insets.top, 8) }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />}
    >
      {/* Header Banner */}
      <View style={styles.headerBanner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.roleTag}>{overview?.scopeTitle || 'Rikkei Post'}</Text>
          <Text style={styles.greeting}>Xin chào, {user?.fullName || 'Thành viên'}</Text>
          <Text style={styles.subGreeting} numberOfLines={2}>
            {overview?.scopeSubtitle || 'Tổng quan vận hành theo phạm vi vai trò'}
          </Text>
        </View>
        <TouchableOpacity style={styles.notifPill} onPress={() => router.push('/notifications')}>
          <Bell size={18} color="#FFFFFF" />
          <Text style={styles.notifText}>{unreadCount}</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Actions */}
      <View style={styles.quickRow}>
        {(isShipper || isManagerOrWarehouse) && (
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: COLORS.primary }]}
            onPress={() => router.push('/shipper/scanner')}
          >
            <Scan size={18} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>Quét mã nhanh</Text>
          </TouchableOpacity>
        )}
        {isMerchantOrCustomer && (
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: COLORS.primary }]}
            onPress={() => router.push('/orders/create')}
          >
            <PlusCircle size={18} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>Tạo đơn hàng mới</Text>
          </TouchableOpacity>
        )}
        {isShipper && (
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: COLORS.emerald }]}
            onPress={() => router.push('/shipper/cash-submit')}
          >
            <Truck size={18} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>Tiền thu & Nộp ca</Text>
          </TouchableOpacity>
        )}
        {isDriver && (
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: COLORS.secondary }]}
            onPress={() => router.push('/(tabs)/driver')}
          >
            <Navigation size={18} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>Cổng Tài Xế TMS</Text>
          </TouchableOpacity>
        )}
        {(isAccountant || isAdmin) && (
          <TouchableOpacity
            style={[styles.quickBtn, { backgroundColor: '#1E3A8A' }]}
            onPress={() => router.push('/finance/accountant-summary')}
          >
            <Banknote size={18} color="#FFFFFF" />
            <Text style={styles.quickBtnText}>Kế toán & Rút tiền</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Phase 2 Modules Grid */}
      <Text style={styles.sectionTitle}>Nghiệp vụ Vận hành & Tiện ích</Text>
      <View style={styles.moduleGrid}>
        {showVrpOptimizer && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/tms/route-optimizer')}>
            <Route size={18} color={COLORS.purple} />
            <Text style={styles.moduleText}>Tối ưu Lộ trình VRP</Text>
          </TouchableOpacity>
        )}
        {isManagerOrWarehouse && (
          <>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/wms/sorting-scanner')}>
              <Layers size={18} color={COLORS.secondary} />
              <Text style={styles.moduleText}>Chia chọn Kho WMS</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/wms/bags')}>
              <Boxes size={18} color={COLORS.amber} />
              <Text style={styles.moduleText}>Bao tải & Niêm phong</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/wms/dispatch')}>
              <Truck size={18} color={COLORS.primary} />
              <Text style={styles.moduleText}>Lệnh Điều vận xe</Text>
            </TouchableOpacity>
          </>
        )}
        {(isDriver || isManagerOrWarehouse) && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/tms/manifests')}>
            <FileText size={18} color={COLORS.emerald} />
            <Text style={styles.moduleText}>Chuyến xe Manifest</Text>
          </TouchableOpacity>
        )}
        {showRouteManagement && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/management/routes')}>
            <Navigation size={18} color={COLORS.purple} />
            <Text style={styles.moduleText}>Tuyến & Smart Dispatch</Text>
          </TouchableOpacity>
        )}
        {showStaffManagement && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/management/staff')}>
            <Users size={18} color={COLORS.secondary} />
            <Text style={styles.moduleText}>Nhân sự Bưu cục</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/pricing/calculator')}>
          <Calculator size={18} color={COLORS.primary} />
          <Text style={styles.moduleText}>Tra cứu Cước & ETA</Text>
        </TouchableOpacity>
        {isInternalStaff && (
          <>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/attendance/check-in')}>
              <Clock size={18} color={COLORS.emerald} />
              <Text style={styles.moduleText}>Chấm công GPS & Selfie</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/payroll/my')}>
              <Wallet size={18} color={COLORS.secondary} />
              <Text style={styles.moduleText}>Phiếu lương 3P của tôi</Text>
            </TouchableOpacity>
          </>
        )}
        {showVoucherModule && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/finance/vouchers')}>
            <FileText size={18} color={COLORS.amber} />
            <Text style={styles.moduleText}>Phiếu Thu / Chi</Text>
          </TouchableOpacity>
        )}
        {showHubPayroll && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/payroll/hub-approval')}>
            <Users size={18} color={COLORS.emerald} />
            <Text style={styles.moduleText}>Duyệt Lương Bưu cục</Text>
          </TouchableOpacity>
        )}
        {(isAccountant || isAdmin) && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/finance/accountant-summary')}>
            <Banknote size={18} color={COLORS.primary} />
            <Text style={styles.moduleText}>Quản lý Rút tiền</Text>
          </TouchableOpacity>
        )}
        {(isInventoryManager || isManagerOrWarehouse) && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/inventory/supplies')}>
            <Package size={18} color={COLORS.amber} />
            <Text style={styles.moduleText}>Kho Vật tư & Cấp phát</Text>
          </TouchableOpacity>
        )}
        {isManagerOrWarehouse && (
          <>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/tms/trucks')}>
              <Truck size={18} color={COLORS.secondary} />
              <Text style={styles.moduleText}>Đội Xe tải Hub</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/tms/carriers')}>
              <Building2 size={18} color={COLORS.purple} />
              <Text style={styles.moduleText}>Đối tác Vận tải 3PL</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/management/warehouses')}>
              <MapPin size={18} color={COLORS.emerald} />
              <Text style={styles.moduleText}>Danh bạ Kho & Bưu cục</Text>
            </TouchableOpacity>
          </>
        )}
        {isMerchantOrCustomer && (
          <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/orders/batch')}>
            <FileSpreadsheet size={18} color={COLORS.secondary} />
            <Text style={styles.moduleText}>Tạo đơn hàng loạt CSV</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/public/news')}>
          <Newspaper size={18} color={COLORS.primary} />
          <Text style={styles.moduleText}>Tin tức & Chính sách</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.moduleBtn} onPress={() => router.push('/ai/chat')}>
          <Sparkles size={18} color={COLORS.purple} />
          <Text style={styles.moduleText}>Trợ lý AI Rikkei Post</Text>
        </TouchableOpacity>
      </View>

      {/* KPI Cards */}
      <Text style={styles.sectionTitle}>Chỉ số tổng quan</Text>
      <View style={styles.cardsGrid}>
        {(overview?.cards || []).map((c) => (
          <View key={c.key} style={styles.kpiCard}>
            <Text style={styles.kpiTitle} numberOfLines={2}>
              {c.title}
            </Text>
            <Text style={styles.kpiValue} numberOfLines={1}>
              {c.value}
            </Text>
            <Text style={styles.kpiSub} numberOfLines={2}>
              {c.subtitle}
            </Text>
          </View>
        ))}
      </View>

      {/* Overdue Orders Alert for Post Office / Warehouse / Branch Manager */}
      {overview?.overdueOrders && overview.overdueOrders.length > 0 && (
        <View style={styles.overdueBox}>
          <View style={styles.overdueHeader}>
            <AlertTriangle size={18} color={COLORS.danger} />
            <Text style={styles.overdueTitle}>
              Cảnh báo Đơn Quá hạn Dự kiến Giao ({overview.overdueOrders.length})
            </Text>
          </View>
          <Text style={styles.overdueHint}>
            Quản lý bưu cục / kho chạm để gọi trực tiếp cho bưu tá phụ trách đốc thúc giao ngay.
          </Text>

          {overview.overdueOrders.map((item) => (
            <View key={item.trackingCode} style={styles.overdueCard}>
              <View style={styles.overdueTopRow}>
                <Text style={styles.overdueCode}>{item.trackingCode}</Text>
                <StatusBadge status={item.currentStatus} />
              </View>
              <Text style={styles.overdueDetail}>
                Khách: {item.receiverName} • {item.receiverPhone}
              </Text>
              <Text style={styles.overdueDetail} numberOfLines={1}>
                Đ/c: {item.receiverAddress}
              </Text>
              <View style={styles.overdueFooter}>
                <Text style={styles.overdueLate}>
                  Trễ {item.overdueHours}g {item.overdueMinutes}p • COD {formatVnd(item.codAmount)}
                </Text>
                {item.assignedShipperPhone ? (
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => Linking.openURL(`tel:${item.assignedShipperPhone}`)}
                  >
                    <Phone size={13} color="#FFFFFF" />
                    <Text style={styles.callBtnText}>{item.assignedShipperName || 'Gọi bưu tá'}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.unassigned}>Chưa gán bưu tá</Text>
                )}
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
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, paddingTop: 52, paddingBottom: 32, gap: 14 },
  headerBanner: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  roleTag: {
    color: '#FECACA',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  greeting: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', marginTop: 2 },
  subGreeting: { color: '#FEE2E2', fontSize: 12, marginTop: 4 },
  notifPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  notifText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  quickBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiTitle: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, textTransform: 'uppercase' },
  kpiValue: { fontSize: 19, fontWeight: '900', color: COLORS.text, marginTop: 6 },
  kpiSub: { fontSize: 11, color: COLORS.secondary, marginTop: 4 },
  overdueBox: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    gap: 10,
  },
  overdueHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overdueTitle: { fontSize: 14, fontWeight: '800', color: '#9F1239', flex: 1 },
  overdueHint: { fontSize: 12, color: '#BE123C' },
  overdueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#FFE4E6',
    gap: 4,
  },
  overdueTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overdueCode: { fontSize: 14, fontWeight: '900', color: COLORS.danger },
  overdueDetail: { fontSize: 12, color: COLORS.text },
  overdueFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  overdueLate: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  callBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  unassigned: { fontSize: 11, fontStyle: 'italic', color: COLORS.textMuted },
  moduleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moduleBtn: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  moduleText: { fontSize: 12, fontWeight: '800', color: COLORS.text, flex: 1 },
});
