import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, FileText, XCircle } from 'lucide-react-native';
import { billingApi, payrollApi } from '../../api/endpoints';
import { AccountantDashboard, AccountantWithdrawalItem, WithdrawalStatsResponse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatLocalDate, formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function AccountantSummaryScreen() {
  const insets = useSafeAreaInsets();
  const [dashboard, setDashboard] = useState<AccountantDashboard | null>(null);
  const [stats, setStats] = useState<WithdrawalStatsResponse | null>(null);
  const [withdrawals, setWithdrawals] = useState<AccountantWithdrawalItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const now = new Date();
  const todayStr = formatLocalDate(now);

  const loadData = useCallback(async () => {
    try {
      const [dash, wStats, wList] = await Promise.all([
        payrollApi.getAccountantDashboard().catch(() => null),
        billingApi
          .getAccountantWithdrawalStats({
            date: todayStr,
            month: now.getMonth() + 1,
            year: now.getFullYear(),
          })
          .catch(() => null),
        billingApi
          .getAccountantWithdrawals({
            status: statusFilter !== 'ALL' ? statusFilter : undefined,
            page: 0,
            size: 30,
          })
          .catch(() => ({ content: [] })),
      ]);
      setDashboard(dash);
      setStats(wStats);
      setWithdrawals(wList?.content || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, todayStr]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleWithdrawalDecision = async (item: AccountantWithdrawalItem, status: 'COMPLETED' | 'REJECTED') => {
    try {
      await billingApi.updateWithdrawalStatus(
        item.id,
        status,
        status === 'COMPLETED' ? 'Đã duyệt chi từ Mobile Kế toán' : 'Từ chối từ Mobile Kế toán'
      );
      loadData();
      Alert.alert('Đã cập nhật', `Lệnh rút [${item.transactionCode}] -> ${status}`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể xử lý yêu cầu rút tiền');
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
      <ScreenHeader title="Kế Toán & Rút Tiền" subtitle="Tổng quan dòng tiền & thống kê rút tiền Ngày/Tháng/Năm" />

      <View style={styles.quickRow}>
        <TouchableOpacity style={[styles.quickBtn, { backgroundColor: COLORS.secondary }]} onPress={() => router.push('/finance/vouchers')}>
          <FileText size={15} color="#FFFFFF" />
          <Text style={styles.quickText}>Phiếu Thu / Chi ({dashboard?.pendingVouchersCount ?? 0})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.quickBtn, { backgroundColor: COLORS.purple }]} onPress={() => router.push('/payroll/hub-approval')}>
          <CheckCircle2 size={15} color="#FFFFFF" />
          <Text style={styles.quickText}>Duyệt lương ({dashboard?.pendingPayrollCount ?? 0})</Text>
        </TouchableOpacity>
      </View>

      {dashboard && (
        <View style={styles.grid}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Doanh thu Cước</Text>
            <Text style={styles.kpiVal}>{formatVnd(dashboard.totalShippingRevenue)}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Lợi nhuận ròng</Text>
            <Text style={[styles.kpiVal, { color: COLORS.emerald }]}>{formatVnd(dashboard.netProfit)}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Tổng chi phí</Text>
            <Text style={[styles.kpiVal, { color: COLORS.danger }]}>{formatVnd(dashboard.totalExpenses)}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>Phải trả Shop COD</Text>
            <Text style={[styles.kpiVal, { color: COLORS.amber }]}>{formatVnd(dashboard.totalMerchantPayable)}</Text>
          </View>
        </View>
      )}

      {/* Thống kê rút tiền theo Ngày / Tháng / Năm */}
      {stats && (
        <View style={styles.statsCard}>
          <Text style={styles.sectionTitle}>Thống Kê Rút Tiền (Ngày / Tháng / Năm)</Text>
          <View style={styles.periodRow}>
            <View style={styles.periodBox}>
              <Text style={styles.periodLabel}>Hôm nay</Text>
              <Text style={styles.periodVal}>{formatVnd(stats.dayTotalAmount)}</Text>
              <Text style={styles.periodCount}>{stats.dayCount} lượt</Text>
            </View>
            <View style={styles.periodBox}>
              <Text style={styles.periodLabel}>Tháng {stats.selectedMonth}</Text>
              <Text style={styles.periodVal}>{formatVnd(stats.monthTotalAmount)}</Text>
              <Text style={styles.periodCount}>{stats.monthCount} lượt</Text>
            </View>
            <View style={styles.periodBox}>
              <Text style={styles.periodLabel}>Năm {stats.selectedYear}</Text>
              <Text style={styles.periodVal}>{formatVnd(stats.yearTotalAmount)}</Text>
              <Text style={styles.periodCount}>{stats.yearCount} lượt</Text>
            </View>
          </View>
        </View>
      )}

      {/* Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {['ALL', 'PENDING', 'COMPLETED', 'REJECTED'].map((st) => (
            <TouchableOpacity
              key={st}
              style={[styles.chip, statusFilter === st && styles.chipActive]}
              onPress={() => setStatusFilter(st)}
            >
              <Text style={[styles.chipText, statusFilter === st && styles.chipTextActive]}>
                {st === 'ALL' ? 'Tất cả' : st}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <Text style={styles.sectionTitle}>Lịch sử yêu cầu rút tiền ({withdrawals.length})</Text>
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : (
        withdrawals.map((w) => (
          <View key={w.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{w.transactionCode}</Text>
              <StatusBadge status={w.status} />
            </View>
            <Text style={styles.owner}>
              {w.ownerName} (@{w.ownerUsername}) • {w.ownerPhone}
            </Text>
            <Text style={styles.amount}>{formatVnd(w.amount)}</Text>
            {w.bankAccountNumber ? (
              <Text style={styles.sub}>
                {w.bankName} • {w.bankAccountNumber} ({w.bankAccountHolder})
              </Text>
            ) : null}
            <Text style={styles.sub}>{new Date(w.createdAt).toLocaleString('vi-VN')}</Text>

            {w.status === 'PENDING' && (
              <View style={styles.decisionRow}>
                <TouchableOpacity
                  style={[styles.decBtn, { backgroundColor: COLORS.emerald }]}
                  onPress={() => handleWithdrawalDecision(w, 'COMPLETED')}
                >
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.decText}>Duyệt chi</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.decBtn, { backgroundColor: COLORS.danger }]}
                  onPress={() => handleWithdrawalDecision(w, 'REJECTED')}
                >
                  <XCircle size={14} color="#FFFFFF" />
                  <Text style={styles.decText}>Từ chối</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 11, borderRadius: RADIUS.md },
  quickText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiBox: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  kpiVal: { fontSize: 16, fontWeight: '900', color: COLORS.text, marginTop: 4 },
  statsCard: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodBox: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, padding: 8 },
  periodLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  periodVal: { fontSize: 12, fontWeight: '900', color: COLORS.secondary, marginTop: 2 },
  periodCount: { fontSize: 10, color: COLORS.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 13, fontWeight: '900', color: COLORS.secondary },
  owner: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  amount: { fontSize: 17, fontWeight: '900', color: COLORS.primary },
  sub: { fontSize: 11, color: COLORS.textMuted },
  decisionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  decBtn: { flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 9, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  decText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
});
