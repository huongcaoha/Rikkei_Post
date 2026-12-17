import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Truck as TruckIcon, UserCheck } from 'lucide-react-native';
import { truckApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Truck, TruckDriverOption } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { canAssignTruckDriver } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const TRUCK_STATUSES = ['ALL', 'AT_WAREHOUSE', 'IN_TRANSIT', 'MAINTENANCE'];

export default function TrucksManagementScreen() {
  const { user } = useAuth();
  const allowAssignDriver = canAssignTruckDriver(user);
  const insets = useSafeAreaInsets();
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [drivers, setDrivers] = useState<TruckDriverOption[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assignTruck, setAssignTruck] = useState<Truck | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [list, drvs] = await Promise.all([
        truckApi.getTrucks(statusFilter !== 'ALL' ? { status: statusFilter } : undefined),
        truckApi.getTruckDrivers().catch(() => []),
      ]);
      setTrucks(list || []);
      setDrivers(drvs || []);
    } catch {
      setTrucks([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const handleStatusChange = async (truckId: number, status: string) => {
    try {
      await truckApi.updateStatus(truckId, status);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không đổi được trạng thái xe');
    }
  };

  const handleAssignDriver = async (driverId: number) => {
    if (!assignTruck) return;
    try {
      await truckApi.assignDriver(assignTruck.id, driverId);
      setAssignTruck(null);
      loadData();
      Alert.alert('Thành công', `Đã gán tài xế cho xe ${assignTruck.licensePlate}`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không gán được tài xế');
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
      <ScreenHeader title="Quản Lý Đội Xe Tải" subtitle={`${trucks.length} phương tiện trong đội`} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {TRUCK_STATUSES.map((st) => (
            <TouchableOpacity key={st} style={[styles.chip, statusFilter === st && styles.chipActive]} onPress={() => setStatusFilter(st)}>
              <Text style={[styles.chipText, statusFilter === st && styles.chipTextActive]}>
                {st === 'ALL' ? 'Tất cả' : st}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        trucks.map((t) => (
          <View key={t.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TruckIcon size={16} color={COLORS.primary} />
                <Text style={styles.plate}>{t.licensePlate}</Text>
              </View>
              <StatusBadge status={t.status} />
            </View>
            <Text style={styles.sub}>
              {t.truckType} • Tải trọng: {t.payloadKg} kg • Bãi: {t.currentWarehouseName}
            </Text>
            <Text style={styles.sub}>
              Tài xế phụ trách: {t.currentDriverName || 'Chưa phân công'}
            </Text>
            <View style={styles.actions}>
              {allowAssignDriver && (
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.secondary }]} onPress={() => setAssignTruck(t)}>
                  <UserCheck size={13} color="#FFFFFF" />
                  <Text style={styles.btnText}>Gán Tài xế</Text>
                </TouchableOpacity>
              )}
              {t.status !== 'MAINTENANCE' ? (
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.amber }]} onPress={() => handleStatusChange(t.id, 'MAINTENANCE')}>
                  <Text style={styles.btnText}>Bảo trì</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.emerald }]} onPress={() => handleStatusChange(t.id, 'AT_WAREHOUSE')}>
                  <Text style={styles.btnText}>Sẵn sàng</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))
      )}

      <Modal visible={Boolean(assignTruck)} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Chọn Tài Xế cho xe {assignTruck?.licensePlate}</Text>
            <ScrollView style={{ maxHeight: 250 }}>
              {drivers.map((d) => (
                <TouchableOpacity key={d.id} style={styles.pickRow} onPress={() => handleAssignDriver(d.id)}>
                  <Text style={styles.plate}>{d.fullName}</Text>
                  <Text style={styles.sub}>{d.phoneNumber} • {d.postOfficeName || 'Đội xe'}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setAssignTruck(null)}>
              <Text style={styles.btnText}>Đóng</Text>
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
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  plate: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: { flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 9, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  pickRow: { padding: 12, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, marginBottom: 8 },
  closeBtn: { backgroundColor: '#64748B', paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center' },
});
