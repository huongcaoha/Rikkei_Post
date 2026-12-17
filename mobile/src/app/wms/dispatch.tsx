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
import { CheckCircle2, PlusCircle, QrCode, Truck } from 'lucide-react-native';
import { dispatchApi, locationApi, truckApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { DispatchOrder, MasterBag, Truck as TruckType, TruckDriverOption, Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { normalizeTrackingCode } from '../../services/cashCalculator';
import { canCreateDispatch, canHubScanInboundBag } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const FILTERS = ['ALL', 'PICKED_UP', 'IN_TRANSIT', 'COMPLETED'];

export default function DispatchManagementScreen() {
  const { user } = useAuth();
  const allowCreateDispatch = canCreateDispatch(user);
  const allowHubInbound = canHubScanInboundBag(user);
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<DispatchOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState<DispatchOrder | null>(null);
  const [bagCodeInput, setBagCodeInput] = useState('');

  // Modal tạo lệnh điều vận
  const [createOpen, setCreateOpen] = useState(false);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [drivers, setDrivers] = useState<TruckDriverOption[]>([]);
  const [trucks, setTrucks] = useState<TruckType[]>([]);
  const [availableBags, setAvailableBags] = useState<MasterBag[]>([]);
  const [originId, setOriginId] = useState<number | null>(null);
  const [destId, setDestId] = useState<number | null>(null);
  const [driverId, setDriverId] = useState<number | null>(null);
  const [truckId, setTruckId] = useState<number | null>(null);
  const [pickedBagCodes, setPickedBagCodes] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    try {
      const data = await dispatchApi.getDispatchOrders(statusFilter !== 'ALL' ? { status: statusFilter } : undefined);
      setOrders(data || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const openCreateModal = async () => {
    setCreateOpen(true);
    try {
      const [whs, drvs, trks] = await Promise.all([
        locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses()),
        truckApi.getTruckDrivers().catch(() => []),
        truckApi.getTrucks().catch(() => []),
      ]);
      setWarehouses(whs || []);
      setDrivers(drvs || []);
      setTrucks(trks || []);
      const oId = whs?.[0]?.id || null;
      const dId = whs?.[1]?.id || null;
      setOriginId(oId);
      setDestId(dId);
      if (drvs?.[0]) setDriverId(drvs[0].id);
      if (trks?.[0]) setTruckId(trks[0].id);
      if (oId) {
        const bags = await dispatchApi.getAvailableBags(oId, dId || undefined).catch(() => []);
        setAvailableBags(bags || []);
      }
    } catch {
      // Ignore secondary metadata error
    }
  };

  useEffect(() => {
    if (!createOpen || !originId) return;
    dispatchApi
      .getAvailableBags(originId, destId || undefined)
      .then((b) => setAvailableBags(b || []))
      .catch(() => setAvailableBags([]));
  }, [createOpen, originId, destId]);

  const toggleBagCode = (code: string) => {
    setPickedBagCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const handleCreateDispatch = async () => {
    if (!originId || !destId || originId === destId || !driverId || pickedBagCodes.length === 0) {
      Alert.alert('Thiếu dữ liệu', 'Chọn đủ Kho đi, Kho đến khác nhau, Tài xế và ít nhất 1 bao tải.');
      return;
    }
    try {
      const created = await dispatchApi.createDispatchOrder({
        originWarehouseId: originId,
        destWarehouseId: destId,
        driverId,
        truckId: truckId || undefined,
        bagCodes: pickedBagCodes,
      });
      setCreateOpen(false);
      setPickedBagCodes([]);
      setSelectedOrder(created);
      loadData();
      Alert.alert('Thành công', `Đã tạo lệnh điều vận [${created.dispatchCode}]`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || err?.message || 'Không tạo được lệnh điều vận');
    }
  };

  const handleStatusUpdate = async (id: number, status: string) => {
    try {
      const updated = await dispatchApi.updateDispatchStatus(id, { status });
      setSelectedOrder(updated);
      loadData();
      Alert.alert('Cập nhật thành công', `Trạng thái mới: ${status}`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể cập nhật trạng thái');
    }
  };

  const handleBagAction = async (mode: 'LOAD' | 'INBOUND') => {
    if (!selectedOrder) return;
    const code = normalizeTrackingCode(bagCodeInput);
    if (!code) return;
    try {
      const updated =
        mode === 'LOAD'
          ? await dispatchApi.loadBag(selectedOrder.id, code)
          : await dispatchApi.scanBagInbound(selectedOrder.id, code);
      setSelectedOrder(updated);
      setBagCodeInput('');
      loadData();
      Alert.alert('Thành công', mode === 'LOAD' ? `Đã nạp bao [${code}] lên xe` : `Đã tiếp nhận bao [${code}] tại Hub`);
    } catch (err: any) {
      Alert.alert('Thao tác thất bại', err?.response?.data?.message || err?.message || 'Lỗi quét bao');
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
        title="Điều Vận Trung Chuyển"
        subtitle="Lệnh xe & bàn giao bao tải giữa các Kho/Hub"
        rightSlot={
          allowCreateDispatch ? (
            <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
              <PlusCircle size={15} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Tạo lệnh</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
        <View style={styles.filterRow}>
          {FILTERS.map((st) => (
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

      {selectedOrder && (
        <View style={styles.detailCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.dispatchCode}>{selectedOrder.dispatchCode}</Text>
            <StatusBadge status={selectedOrder.status} />
          </View>
          <Text style={styles.subText}>
            {selectedOrder.originWarehouseName} → {selectedOrder.destWarehouseName}
          </Text>
          <Text style={styles.subText}>
            Tài xế: {selectedOrder.driverName} {selectedOrder.truckPlate ? `• Xe ${selectedOrder.truckPlate}` : ''}
          </Text>
          <Text style={styles.subText}>
            {selectedOrder.totalBags} bao • {selectedOrder.totalItems} kiện • {selectedOrder.totalWeightKg} kg
          </Text>

          <View style={styles.inlineRow}>
            <TextInput
              style={styles.input}
              value={bagCodeInput}
              onChangeText={setBagCodeInput}
              placeholder="Nhập mã bao tải (BAG...)..."
              autoCapitalize="characters"
            />
            <TouchableOpacity style={[styles.smallBtn, { backgroundColor: COLORS.secondary }]} onPress={() => handleBagAction('LOAD')}>
              <QrCode size={14} color="#FFFFFF" />
              <Text style={styles.smallBtnText}>Nạp xe</Text>
            </TouchableOpacity>
            {allowHubInbound && (
              <TouchableOpacity style={[styles.smallBtn, { backgroundColor: COLORS.emerald }]} onPress={() => handleBagAction('INBOUND')}>
                <CheckCircle2 size={14} color="#FFFFFF" />
                <Text style={styles.smallBtnText}>Nhận Hub</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.inlineRow}>
            {selectedOrder.status === 'PICKED_UP' && (
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.purple }]}
                onPress={() => handleStatusUpdate(selectedOrder.id, 'IN_TRANSIT')}
              >
                <Truck size={15} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Bắt đầu xuất phát</Text>
              </TouchableOpacity>
            )}
            {allowHubInbound && selectedOrder.status === 'IN_TRANSIT' && (
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.emerald }]}
                onPress={() => handleStatusUpdate(selectedOrder.id, 'COMPLETED')}
              >
                <CheckCircle2 size={15} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Hoàn tất chuyến</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        orders.map((ord) => (
          <TouchableOpacity
            key={ord.id}
            style={[styles.card, selectedOrder?.id === ord.id && styles.cardActive]}
            onPress={() => setSelectedOrder(ord)}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{ord.dispatchCode}</Text>
              <StatusBadge status={ord.status} />
            </View>
            <Text style={styles.subText}>
              {ord.originWarehouseName} → {ord.destWarehouseName}
            </Text>
            <Text style={styles.subText}>
              {ord.driverName} • {ord.totalBags} bao • {ord.totalWeightKg} kg
            </Text>
          </TouchableOpacity>
        ))
      )}

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tạo Lệnh Điều Vận Mới</Text>

            <Text style={styles.label}>Kho đi</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={`o-${w.id}`}
                    style={[styles.chip, originId === w.id && styles.chipActive]}
                    onPress={() => setOriginId(w.id)}
                  >
                    <Text style={[styles.chipText, originId === w.id && styles.chipTextActive]}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Kho đích</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={`d-${w.id}`}
                    style={[styles.chip, destId === w.id && styles.chipActive]}
                    onPress={() => setDestId(w.id)}
                  >
                    <Text style={[styles.chipText, destId === w.id && styles.chipTextActive]}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Tài xế & Xe tải</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {drivers.map((d) => (
                  <TouchableOpacity
                    key={d.id}
                    style={[styles.chip, driverId === d.id && styles.chipActive]}
                    onPress={() => setDriverId(d.id)}
                  >
                    <Text style={[styles.chipText, driverId === d.id && styles.chipTextActive]}>{d.fullName}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {trucks.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.chip, truckId === t.id && styles.chipActive]}
                    onPress={() => setTruckId(t.id)}
                  >
                    <Text style={[styles.chipText, truckId === t.id && styles.chipTextActive]}>
                      {t.licensePlate} ({t.payloadKg}kg)
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Bao tải sẵn sàng ({availableBags.length})</Text>
            <ScrollView style={{ maxHeight: 130 }}>
              {availableBags.map((b) => {
                const picked = pickedBagCodes.includes(b.bagCode);
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.bagPickRow, picked && styles.bagPickActive]}
                    onPress={() => toggleBagCode(b.bagCode)}
                  >
                    <Text style={styles.code}>{b.bagCode}</Text>
                    <Text style={styles.subText}>{b.totalItems} kiện • {b.totalWeightKg}kg</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.inlineRow}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setCreateOpen(false)}>
                <Text style={styles.wideBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.primary }]} onPress={handleCreateDispatch}>
                <Text style={styles.wideBtnText}>Xác nhận ({pickedBagCodes.length} bao)</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  filterRow: { flexDirection: 'row', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.secondary,
    gap: 8,
  },
  dispatchCode: { fontSize: 15, fontWeight: '900', color: COLORS.secondary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  subText: { fontSize: 12, color: COLORS.textMuted },
  inlineRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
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
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 10, borderRadius: RADIUS.sm },
  smallBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
  wideBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wideBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  cardActive: { borderColor: COLORS.primary, borderWidth: 1.5 },
  code: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 8,
  },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  bagPickRow: {
    padding: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bagPickActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
});
