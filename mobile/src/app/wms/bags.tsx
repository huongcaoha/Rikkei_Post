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
import { Lock, PackagePlus, PlusCircle, Trash2, Truck, Unlock } from 'lucide-react-native';
import { locationApi, truckApi, wmsApi } from '../../api/endpoints';
import { MasterBag, TruckDriverOption, Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { normalizeTrackingCode } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function MasterBagsScreen() {
  const insets = useSafeAreaInsets();
  const [bags, setBags] = useState<MasterBag[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [drivers, setDrivers] = useState<TruckDriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedBag, setSelectedBag] = useState<MasterBag | null>(null);
  const [itemCodeInput, setItemCodeInput] = useState('');
  const [sealInput, setSealInput] = useState('');

  // Modal tạo bao mới
  const [createOpen, setCreateOpen] = useState(false);
  const [originWarehouseId, setOriginWarehouseId] = useState<number | null>(null);
  const [destWarehouseId, setDestWarehouseId] = useState<number | null>(null);
  const [newNotes, setNewNotes] = useState('');

  // Modal gán tài xế
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [bagList, whList, drvList] = await Promise.all([
        wmsApi.getAllBags(),
        locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses()),
        truckApi.getTruckDrivers().catch(() => []),
      ]);
      setBags(bagList || []);
      setWarehouses(whList || []);
      setDrivers(drvList || []);
      if (!originWarehouseId && whList?.length > 0) setOriginWarehouseId(whList[0].id);
      if (!destWarehouseId && whList?.length > 1) setDestWarehouseId(whList[1].id);
    } catch {
      setBags([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [originWarehouseId, destWarehouseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateBag = async () => {
    if (!originWarehouseId || !destWarehouseId || originWarehouseId === destWarehouseId) {
      Alert.alert('Chưa hợp lệ', 'Vui lòng chọn Kho xuất phát và Kho đích khác nhau.');
      return;
    }
    try {
      const created = await wmsApi.createBag({
        originWarehouseId,
        destWarehouseId,
        notes: newNotes.trim() || undefined,
      });
      setCreateOpen(false);
      setNewNotes('');
      setSelectedBag(created);
      await loadData();
      Alert.alert('Thành công', `Đã tạo bao tải [${created.bagCode}]`);
    } catch (err: any) {
      Alert.alert('Lỗi tạo bao', err?.response?.data?.message || err?.message || 'Không thể tạo bao tải');
    }
  };

  const handleAddItem = async () => {
    if (!selectedBag) return;
    const code = normalizeTrackingCode(itemCodeInput);
    if (!code) return;
    try {
      const updated = await wmsApi.addItemToBag(selectedBag.id, code);
      setSelectedBag(updated);
      setItemCodeInput('');
      loadData();
    } catch (err: any) {
      Alert.alert('Không thể thêm đơn', err?.response?.data?.message || err?.message || 'Lỗi thêm vào bao');
    }
  };

  const handleRemoveItem = async (trackingCode: string) => {
    if (!selectedBag) return;
    try {
      const updated = await wmsApi.removeItemFromBag(selectedBag.id, trackingCode);
      setSelectedBag(updated);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể gỡ đơn');
    }
  };

  const handleSeal = async () => {
    if (!selectedBag) return;
    const seal = sealInput.trim() || `SEAL-${Date.now().toString().slice(-6)}`;
    try {
      const updated = await wmsApi.sealBag(selectedBag.id, seal);
      setSelectedBag(updated);
      setSealInput('');
      loadData();
      Alert.alert('Đã niêm phong', `Bao [${updated.bagCode}] đã kẹp chì ${seal}`);
    } catch (err: any) {
      Alert.alert('Lỗi niêm phong', err?.response?.data?.message || err?.message || 'Không thể niêm phong');
    }
  };

  const handleUnseal = async () => {
    if (!selectedBag) return;
    try {
      const updated = await wmsApi.unsealBag(selectedBag.id);
      setSelectedBag(updated);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi mở bao', err?.response?.data?.message || 'Không thể mở niêm phong');
    }
  };

  const handleAssignDriver = async () => {
    if (!selectedBag || !selectedDriverId) return;
    try {
      const updated = await wmsApi.assignDriver(selectedBag.id, { driverId: selectedDriverId });
      setSelectedBag(updated);
      setAssignModalOpen(false);
      loadData();
      Alert.alert('Đã gán tài xế', `Đã bàn giao bao [${updated.bagCode}] cho tài xế.`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể gán tài xế');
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
        title="Quản Lý Bao Tải (WMS)"
        subtitle={`${bags.length} bao tải luân chuyển`}
        rightSlot={
          <TouchableOpacity style={styles.addBtn} onPress={() => setCreateOpen(true)}>
            <PlusCircle size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Tạo bao</Text>
          </TouchableOpacity>
        }
      />

      {selectedBag && (
        <View style={styles.detailCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.bagTitle}>Bao đang chọn: {selectedBag.bagCode}</Text>
            <StatusBadge status={selectedBag.status} />
          </View>
          <Text style={styles.subText}>
            {selectedBag.originWarehouseName} → {selectedBag.destWarehouseName}
          </Text>
          <Text style={styles.subText}>
            Số kiện: {selectedBag.totalItems} • Khối lượng: {selectedBag.totalWeightKg} kg
            {selectedBag.sealNumber ? ` • Seal: ${selectedBag.sealNumber}` : ''}
          </Text>

          {selectedBag.status === 'OPEN' && (
            <>
              <View style={styles.inlineRow}>
                <TextInput
                  style={styles.input}
                  value={itemCodeInput}
                  onChangeText={setItemCodeInput}
                  placeholder="Nhập/quét mã vận đơn vào bao..."
                  autoCapitalize="characters"
                />
                <TouchableOpacity style={styles.actionBtn} onPress={handleAddItem}>
                  <PackagePlus size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <View style={styles.inlineRow}>
                <TextInput
                  style={styles.input}
                  value={sealInput}
                  onChangeText={setSealInput}
                  placeholder="Mã Seal kẹp chì (để trống tự sinh)"
                />
                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.emerald }]} onPress={handleSeal}>
                  <Lock size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </>
          )}

          {selectedBag.status === 'SEALED' && (
            <View style={styles.inlineRow}>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.secondary }]}
                onPress={() => setAssignModalOpen(true)}
              >
                <Truck size={15} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Gán Tài xế</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.amber }]}
                onPress={handleUnseal}
              >
                <Unlock size={15} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Mở niêm phong</Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedBag.items && selectedBag.items.length > 0 && (
            <View style={styles.itemsBox}>
              <Text style={styles.itemsTitle}>Danh sách kiện trong bao ({selectedBag.items.length}):</Text>
              {selectedBag.items.map((it) => (
                <View key={it.trackingCode} style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemCode}>{it.trackingCode}</Text>
                    <Text style={styles.itemSub} numberOfLines={1}>
                      {it.itemName || 'Bưu phẩm'} • {it.weightGram}g
                    </Text>
                  </View>
                  {selectedBag.status === 'OPEN' && (
                    <TouchableOpacity onPress={() => handleRemoveItem(it.trackingCode)}>
                      <Trash2 size={16} color={COLORS.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        bags.map((bag) => (
          <TouchableOpacity
            key={bag.id}
            style={[styles.bagCard, selectedBag?.id === bag.id && styles.bagCardActive]}
            onPress={() => setSelectedBag(bag)}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.bagCode}>{bag.bagCode}</Text>
              <StatusBadge status={bag.status} />
            </View>
            <Text style={styles.subText}>
              {bag.originWarehouseName} → {bag.destWarehouseName}
            </Text>
            <Text style={styles.subText}>
              {bag.totalItems} kiện • {bag.totalWeightKg} kg
              {bag.assignedDriverName ? ` • TX: ${bag.assignedDriverName}` : ''}
            </Text>
          </TouchableOpacity>
        ))
      )}

      {/* Modal tạo bao mới */}
      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tạo Bao Tải Mới</Text>
            <Text style={styles.label}>Kho xuất phát</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={`o-${w.id}`}
                    style={[styles.chip, originWarehouseId === w.id && styles.chipActive]}
                    onPress={() => setOriginWarehouseId(w.id)}
                  >
                    <Text style={[styles.chipText, originWarehouseId === w.id && styles.chipTextActive]}>
                      {w.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Kho / Hub đích</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={`d-${w.id}`}
                    style={[styles.chip, destWarehouseId === w.id && styles.chipActive]}
                    onPress={() => setDestWarehouseId(w.id)}
                  >
                    <Text style={[styles.chipText, destWarehouseId === w.id && styles.chipTextActive]}>
                      {w.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Ghi chú</Text>
            <TextInput style={styles.input} value={newNotes} onChangeText={setNewNotes} placeholder="Tuyến hàng..." />

            <View style={styles.inlineRow}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setCreateOpen(false)}>
                <Text style={styles.wideBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.primary }]} onPress={handleCreateBag}>
                <Text style={styles.wideBtnText}>Tạo bao tải</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal gán tài xế */}
      <Modal visible={assignModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Chọn Tài Xế Nhận Bao</Text>
            <ScrollView style={{ maxHeight: 240 }}>
              {drivers.map((d) => (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.driverRow, selectedDriverId === d.id && styles.driverRowActive]}
                  onPress={() => setSelectedDriverId(d.id)}
                >
                  <Text style={styles.itemCode}>{d.fullName}</Text>
                  <Text style={styles.itemSub}>{d.phoneNumber} • {d.postOfficeName || 'Đội xe'}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={styles.inlineRow}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setAssignModalOpen(false)}>
                <Text style={styles.wideBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.secondary }]} onPress={handleAssignDriver}>
                <Text style={styles.wideBtnText}>Xác nhận gán</Text>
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
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.secondary,
    gap: 8,
  },
  bagTitle: { fontSize: 15, fontWeight: '900', color: COLORS.secondary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  subText: { fontSize: 12, color: COLORS.textMuted },
  inlineRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  actionBtn: {
    backgroundColor: COLORS.secondary,
    padding: 11,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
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
  itemsBox: { backgroundColor: '#F8FAFC', borderRadius: RADIUS.sm, padding: 10, gap: 6 },
  itemsTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, borderTopWidth: 1, borderTopColor: COLORS.border },
  itemCode: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  itemSub: { fontSize: 11, color: COLORS.textMuted },
  bagCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  bagCardActive: { borderColor: COLORS.primary, borderWidth: 1.5 },
  bagCode: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 10,
  },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  driverRow: {
    padding: 12,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  driverRowActive: { backgroundColor: COLORS.secondarySoft, borderColor: COLORS.secondary },
});
