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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, Package } from 'lucide-react-native';
import { supplyApi } from '../../api/endpoints';
import { SupplyDashboardStats, SupplyInventoryDetail, SupplyTicket } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function SuppliesInventoryScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'STOCK' | 'TICKETS'>('STOCK');
  const [stats, setStats] = useState<SupplyDashboardStats | null>(null);
  const [inventories, setInventories] = useState<SupplyInventoryDetail[]>([]);
  const [tickets, setTickets] = useState<SupplyTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [st, inv, tks] = await Promise.all([
        supplyApi.getDashboardStats().catch(() => null),
        supplyApi.getInventories().catch(() => []),
        supplyApi.getTickets().catch(() => []),
      ]);
      setStats(st);
      setInventories(inv || []);
      setTickets(tks || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConfirmReceived = async (ticketId: number) => {
    try {
      await supplyApi.confirmReceived(ticketId, 'Xác nhận nhận vật tư qua Mobile');
      loadData();
      Alert.alert('Đã xác nhận', 'Phiếu xuất vật tư đã được xác nhận nhận hàng.');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không xác nhận được phiếu');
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
      <ScreenHeader title="Kho Vật Tư & Thiết Bị" subtitle="Tồn kho vật tư, cảnh báo thiếu & phiếu xuất nhập" />

      {stats && (
        <View style={styles.grid}>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>Kho vật tư</Text>
            <Text style={styles.kpiVal}>{stats.totalWarehouses}</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>Tổng tồn kho</Text>
            <Text style={[styles.kpiVal, { color: COLORS.secondary }]}>{stats.totalInStock}</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>Cảnh báo tồn thấp</Text>
            <Text style={[styles.kpiVal, { color: COLORS.danger }]}>{stats.lowStockAlerts?.length ?? 0}</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>Hư hỏng / Thu hồi</Text>
            <Text style={[styles.kpiVal, { color: COLORS.amber }]}>{stats.totalDamaged}</Text>
          </View>
        </View>
      )}

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabBtn, tab === 'STOCK' && styles.tabActive]} onPress={() => setTab('STOCK')}>
          <Text style={[styles.tabText, tab === 'STOCK' && styles.tabTextActive]}>Tồn kho ({inventories.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, tab === 'TICKETS' && styles.tabActive]} onPress={() => setTab('TICKETS')}>
          <Text style={[styles.tabText, tab === 'TICKETS' && styles.tabTextActive]}>Phiếu X/N ({tickets.length})</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : tab === 'STOCK' ? (
        inventories.map((it) => (
          <View key={it.id} style={[styles.card, it.isLowStock && styles.lowCard]}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Package size={15} color={it.isLowStock ? COLORS.danger : COLORS.secondary} />
                <Text style={styles.title}>{it.itemName || it.itemCode}</Text>
              </View>
              {it.isLowStock && (
                <View style={styles.lowPill}>
                  <AlertTriangle size={12} color={COLORS.danger} />
                  <Text style={styles.lowText}>Sắp hết</Text>
                </View>
              )}
            </View>
            <Text style={styles.sub}>
              Kho: {it.warehouseName || '--'} • Loại: {it.category || '--'}
            </Text>
            <Text style={styles.qty}>
              Khả dụng: {it.quantity} {it.unit || 'cái'} • Hỏng: {it.damagedQuantity} • Ngưỡng báo: {it.minStockAlert}
            </Text>
          </View>
        ))
      ) : (
        tickets.map((tk) => (
          <View key={tk.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>
                {tk.ticketCode} ({tk.ticketType === 'IMPORT' ? 'NHẬP' : 'XUẤT'})
              </Text>
              <StatusBadge status={tk.status} />
            </View>
            <Text style={styles.sub}>
              Kho: {tk.warehouseName || '--'} {tk.targetPostOfficeName ? `→ ${tk.targetPostOfficeName}` : ''}
            </Text>
            <Text style={styles.qty}>Số lượng: {tk.totalQuantity} • {tk.reason || 'Điều chuyển vật tư'}</Text>
            {tk.status === 'CHO_XAC_NHAN' && (
              <TouchableOpacity style={styles.confirmBtn} onPress={() => handleConfirmReceived(tk.id)}>
                <CheckCircle2 size={14} color="#FFFFFF" />
                <Text style={styles.confirmText}>Xác nhận đã nhận vật tư</Text>
              </TouchableOpacity>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 20, fontWeight: '900', color: COLORS.text, marginTop: 4 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: '#E2E8F0', alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  tabTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  lowCard: { borderColor: '#FECACA', backgroundColor: '#FFFBFB' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  lowPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.dangerSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  lowText: { fontSize: 10, fontWeight: '800', color: COLORS.danger },
  sub: { fontSize: 12, color: COLORS.textMuted },
  qty: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  confirmBtn: { marginTop: 4, flexDirection: 'row', gap: 5, backgroundColor: COLORS.emerald, paddingVertical: 9, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  confirmText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
});
