import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react-native';
import { payrollApi } from '../../api/endpoints';
import { PayrollRecord } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function MyPayrollScreen() {
  const insets = useSafeAreaInsets();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [record, setRecord] = useState<PayrollRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await payrollApi.getMyPayroll(month, year);
      setRecord(res);
    } catch {
      setRecord(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [month, year]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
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
      <ScreenHeader title="Phiếu Lương 3P Của Tôi" subtitle="Lương cơ bản P1 + Sản lượng P2 + KPI P3" />

      <View style={styles.monthBar}>
        <TouchableOpacity onPress={() => shiftMonth(-1)} style={styles.navBtn}>
          <ChevronLeft size={18} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.monthText}>
          Kỳ lương Tháng {month}/{year}
        </Text>
        <TouchableOpacity onPress={() => shiftMonth(1)} style={styles.navBtn}>
          <ChevronRight size={18} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 28 }} />
      ) : !record ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Chưa có bảng lương cho kỳ Tháng {month}/{year}.</Text>
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{record.payrollCode}</Text>
              <StatusBadge status={record.status} />
            </View>
            <Text style={styles.netLabel}>THỰC LÃNH (NET SALARY)</Text>
            <Text style={styles.netVal}>{formatVnd(record.netSalary)}</Text>
            <Text style={styles.sub}>Tổng thu nhập gộp: {formatVnd(record.totalGrossSalary)}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Chi tiết cơ cấu thu nhập 3P</Text>
            <View style={styles.row}><Text style={styles.l}>Lương cơ bản (P1)</Text><Text style={styles.v}>{formatVnd(record.baseSalaryP1)}</Text></View>
            <View style={styles.row}><Text style={styles.l}>Lương sản lượng (P2)</Text><Text style={styles.v}>{formatVnd(record.productionSalaryP2)}</Text></View>
            <View style={styles.row}><Text style={styles.l}>Thưởng KPI (P3)</Text><Text style={styles.v}>{formatVnd(record.bonusKpiP3)}</Text></View>
            <View style={styles.row}><Text style={styles.l}>Phụ cấp xăng xe & ĐT</Text><Text style={styles.v}>{formatVnd((record.fuelAllowance || 0) + (record.phoneAllowance || 0) + (record.otherAllowances || 0))}</Text></View>
            <View style={styles.row}><Text style={[styles.l, { color: COLORS.danger }]}>Khấu trừ vi phạm / Giữ COD</Text><Text style={[styles.v, { color: COLORS.danger }]}>-{formatVnd((record.violationDeductions || 0) + (record.codPendingHolding || 0))}</Text></View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Chỉ số công & sản lượng</Text>
            <View style={styles.row}><Text style={styles.l}>Ngày công thực tế</Text><Text style={styles.v}>{record.actualWorkDays} / {record.standardWorkDays} ngày</Text></View>
            <View style={styles.row}><Text style={styles.l}>Đơn giao thành công</Text><Text style={styles.v}>{record.deliveredOrdersCount} đơn</Text></View>
            <View style={styles.row}><Text style={styles.l}>Đơn đã lấy</Text><Text style={styles.v}>{record.pickedOrdersCount} đơn</Text></View>
            <View style={styles.row}><Text style={styles.l}>Tổng quãng đường / Chia chọn</Text><Text style={styles.v}>{record.totalTripKm} km • {record.sortedPackagesCount} kiện</Text></View>
          </View>

          {record.aiExplanation ? (
            <View style={styles.aiCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Sparkles size={16} color={COLORS.purple} />
                <Text style={styles.aiTitle}>Giải trình chi tiết bảng lương</Text>
              </View>
              <Text style={styles.aiText}>{record.aiExplanation}</Text>
            </View>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  monthBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: 10, borderWidth: 1, borderColor: COLORS.border },
  navBtn: { padding: 6, backgroundColor: '#F1F5F9', borderRadius: RADIUS.sm },
  monthText: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.xl, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },
  hero: { backgroundColor: '#1E3A8A', borderRadius: RADIUS.xl, padding: SPACING.xl, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { color: '#BFDBFE', fontSize: 12, fontWeight: '800' },
  netLabel: { color: '#93C5FD', fontSize: 11, fontWeight: '800', marginTop: 8 },
  netVal: { color: '#FFFFFF', fontSize: 30, fontWeight: '900' },
  sub: { color: '#DBEAFE', fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  l: { fontSize: 12, color: COLORS.textMuted },
  v: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  aiCard: { backgroundColor: '#F5F3FF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: '#DDD6FE', gap: 6 },
  aiTitle: { fontSize: 13, fontWeight: '900', color: COLORS.purple },
  aiText: { fontSize: 12, color: '#4C1D95', lineHeight: 18 },
});
