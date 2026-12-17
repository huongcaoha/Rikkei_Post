import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react-native';
import { payrollApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { PayrollRecord } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function HubPayrollApprovalScreen() {
  const { isAccountant } = useAuth();
  const insets = useSafeAreaInsets();
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await payrollApi.getHubPayrolls(month, year);
      setRecords(list || []);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách bảng lương bưu cục.';
      setRecords([]);
      setLoadError(msg);
      Alert.alert('Lỗi tải bảng lương', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    try {
      await payrollApi.generatePayroll(month, year);
      loadData();
      Alert.alert('Đã tổng hợp lương', `Đã tính bảng lương Tháng ${month}/${year}.`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể khởi tạo bảng lương');
    }
  };

  const handleManagerApprove = async (id: number) => {
    try {
      await payrollApi.managerApprovePayroll(id);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không duyệt được');
    }
  };

  const handleAccountantDisburse = async (id: number) => {
    try {
      await payrollApi.accountantApproveAndDisburse(id);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không chi trả được');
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
      <ScreenHeader
        title={`Duyệt Lương Bưu Cục (${month}/${year})`}
        subtitle={`${records.length} nhân sự trong kỳ`}
        rightSlot={
          isAccountant ? (
            <TouchableOpacity style={styles.genBtn} onPress={handleGenerate}>
              <RefreshCw size={14} color="#FFFFFF" />
              <Text style={styles.genText}>Tính lương</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      {loadError && (
        <View style={styles.errorBanner}>
          <AlertTriangle size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity onPress={loadData}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        records.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.name}>{r.employeeName}</Text>
              <StatusBadge status={r.status} />
            </View>
            <Text style={styles.sub}>
              {r.roleName} • Công: {r.actualWorkDays}/{r.standardWorkDays} ngày
            </Text>
            <Text style={styles.net}>Thực lãnh: {formatVnd(r.netSalary)}</Text>

            <View style={styles.actions}>
              {(r.status === 'GENERATED' || r.status === 'PENDING_MANAGER_APPROVAL') && (
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.secondary }]} onPress={() => handleManagerApprove(r.id)}>
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.btnText}>QL Duyệt</Text>
                </TouchableOpacity>
              )}
              {isAccountant && r.status === 'PENDING_ACCOUNTANT_APPROVAL' && (
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.emerald }]} onPress={() => handleAccountantDisburse(r.id)}>
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.btnText}>Kế toán Chi trả</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  genBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.primary, paddingHorizontal: 11, paddingVertical: 8, borderRadius: RADIUS.sm },
  genText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  sub: { fontSize: 12, color: COLORS.textMuted },
  net: { fontSize: 16, fontWeight: '900', color: COLORS.emerald },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: { flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 9, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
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
