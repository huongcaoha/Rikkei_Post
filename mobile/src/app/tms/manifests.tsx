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
import { AlertTriangle, CheckCircle2, MapPin, PackagePlus, PlusCircle, Trash2, Truck } from 'lucide-react-native';
import { locationApi, tmsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { ShipmentManifest, Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { normalizeTrackingCode } from '../../services/cashCalculator';
import { canInboundOrder } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function ShipmentManifestsScreen() {
  const { user } = useAuth();
  const canManageManifests = canInboundOrder(user);
  const insets = useSafeAreaInsets();
  const [manifests, setManifests] = useState<ShipmentManifest[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selected, setSelected] = useState<ShipmentManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bagInput, setBagInput] = useState('');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [tripCode, setTripCode] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [originHubId, setOriginHubId] = useState<number | null>(null);
  const [destHubId, setDestHubId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, whs] = await Promise.all([
        tmsApi.getAllManifests(),
        canManageManifests
          ? locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses())
          : Promise.resolve([] as Warehouse[]),
      ]);
      setManifests(list || []);
      setWarehouses(whs || []);
      if (!originHubId && whs?.[0]) setOriginHubId(whs[0].id);
      if (!destHubId && whs?.[1]) setDestHubId(whs[1].id);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách chuyến xe Manifest.';
      setManifests([]);
      setLoadError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [originHubId, destHubId, canManageManifests]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async () => {
    if (!vehiclePlate.trim() || !driverName.trim() || !originHubId || !destHubId || originHubId === destHubId) {
      Alert.alert('Thiếu thông tin', 'Nhập biển số, tên tài xế và chọn 2 Hub đi/đến khác nhau.');
      return;
    }
    const now = new Date();
    const eta = new Date(now.getTime() + 6 * 3600 * 1000);
    try {
      const created = await tmsApi.createManifest({
        tripCode: tripCode.trim() || `TRIP-${Date.now().toString().slice(-5)}`,
        vehiclePlate: vehiclePlate.trim().toUpperCase(),
        driverName: driverName.trim(),
        driverPhone: driverPhone.trim() || '0900000000',
        originHubId,
        destHubId,
        truckSealNumber: `TRK-${Date.now().toString().slice(-5)}`,
        departureScheduledAt: now.toISOString(),
        arrivalEstimatedAt: eta.toISOString(),
      });
      setCreateOpen(false);
      setSelected(created);
      loadData();
      Alert.alert('Thành công', `Đã tạo chuyến xe [${created.manifestCode}]`);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || err?.message || 'Không tạo được chuyến xe');
    }
  };

  const handleLoadBag = async () => {
    if (!selected) return;
    const code = normalizeTrackingCode(bagInput);
    if (!code) return;
    try {
      const updated = await tmsApi.loadBag(selected.id, code);
      setSelected(updated);
      setBagInput('');
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi nạp bao', err?.response?.data?.message || err?.message || 'Không nạp được bao tải');
    }
  };

  const handleRemoveBag = async (bagCode: string) => {
    if (!selected) return;
    try {
      const updated = await tmsApi.removeBag(selected.id, bagCode);
      setSelected(updated);
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không gỡ được bao tải');
    }
  };

  const runTransition = async (action: 'DISPATCH' | 'ARRIVE' | 'COMPLETE') => {
    if (!selected) return;
    try {
      const updated =
        action === 'DISPATCH'
          ? await tmsApi.dispatch(selected.id)
          : action === 'ARRIVE'
          ? await tmsApi.arrive(selected.id)
          : await tmsApi.complete(selected.id);
      setSelected(updated);
      loadData();
      Alert.alert('Đã cập nhật chuyến xe', `Trạng thái mới: ${updated.status}`);
    } catch (err: any) {
      Alert.alert('Lỗi chuyển trạng thái', err?.response?.data?.message || err?.message || 'Thao tác thất bại');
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
        title="Chuyến Xe Trung Chuyển (TMS)"
        subtitle="Bảng kê Manifest & kẹp chì xe tải tuyến"
        rightSlot={
          canManageManifests ? (
            <TouchableOpacity style={styles.addBtn} onPress={() => setCreateOpen(true)}>
              <PlusCircle size={15} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Tạo chuyến</Text>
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

      {selected && (
        <View style={styles.detailCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.mCode}>{selected.manifestCode}</Text>
            <StatusBadge status={selected.status} />
          </View>
          <Text style={styles.sub}>
            {selected.originHubName} → {selected.destHubName}
          </Text>
          <Text style={styles.sub}>
            Xe {selected.vehiclePlate} • TX: {selected.driverName} ({selected.driverPhone})
          </Text>
          <Text style={styles.sub}>
            {selected.totalBags} bao tải • {selected.totalPackages} kiện • Seal: {selected.truckSealNumber}
          </Text>

          {canManageManifests && (selected.status === 'SCHEDULED' || selected.status === 'LOADING') && (
            <View style={styles.inlineRow}>
              <TextInput
                style={styles.input}
                value={bagInput}
                onChangeText={setBagInput}
                placeholder="Mã bao tải nạp lên xe..."
                autoCapitalize="characters"
              />
              <TouchableOpacity style={styles.iconAction} onPress={handleLoadBag}>
                <PackagePlus size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}

          {selected.bags && selected.bags.length > 0 && (
            <View style={styles.bagsBox}>
              {selected.bags.map((b) => (
                <View key={b.bagCode} style={styles.bagLine}>
                  <Text style={styles.bagCode}>
                    {b.bagCode} ({b.totalItems} kiện)
                  </Text>
                  {canManageManifests && (selected.status === 'SCHEDULED' || selected.status === 'LOADING') && (
                    <TouchableOpacity onPress={() => handleRemoveBag(b.bagCode)}>
                      <Trash2 size={15} color={COLORS.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}

          {canManageManifests && (
            <View style={styles.inlineRow}>
              {(selected.status === 'SCHEDULED' || selected.status === 'LOADING') && (
                <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.purple }]} onPress={() => runTransition('DISPATCH')}>
                  <Truck size={15} color="#FFFFFF" />
                  <Text style={styles.wideBtnText}>Xuất bến</Text>
                </TouchableOpacity>
              )}
              {selected.status === 'DISPATCHED' && (
                <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.secondary }]} onPress={() => runTransition('ARRIVE')}>
                  <MapPin size={15} color="#FFFFFF" />
                  <Text style={styles.wideBtnText}>Cập bến Hub</Text>
                </TouchableOpacity>
              )}
              {selected.status === 'ARRIVED' && (
                <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.emerald }]} onPress={() => runTransition('COMPLETE')}>
                  <CheckCircle2 size={15} color="#FFFFFF" />
                  <Text style={styles.wideBtnText}>Hoàn tất chuyến</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        manifests.map((m) => (
          <TouchableOpacity
            key={m.id}
            style={[styles.card, selected?.id === m.id && styles.cardActive]}
            onPress={() => setSelected(m)}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.code}>{m.manifestCode}</Text>
              <StatusBadge status={m.status} />
            </View>
            <Text style={styles.sub}>
              {m.originHubName} → {m.destHubName}
            </Text>
            <Text style={styles.sub}>
              Xe {m.vehiclePlate} • {m.driverName} • {m.totalBags} bao
            </Text>
          </TouchableOpacity>
        ))
      )}

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tạo Chuyến Xe Mới (Manifest)</Text>
            <TextInput style={styles.input} value={tripCode} onChangeText={setTripCode} placeholder="Mã tuyến (tự sinh nếu trống)" />
            <TextInput style={styles.input} value={vehiclePlate} onChangeText={setVehiclePlate} placeholder="Biển số xe (VD: 29H-12345)" autoCapitalize="characters" />
            <TextInput style={styles.input} value={driverName} onChangeText={setDriverName} placeholder="Tên tài xế" />
            <TextInput style={styles.input} value={driverPhone} onChangeText={setDriverPhone} placeholder="SĐT tài xế" keyboardType="phone-pad" />

            <Text style={styles.label}>Hub xuất phát</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity key={`ho-${w.id}`} style={[styles.chip, originHubId === w.id && styles.chipActive]} onPress={() => setOriginHubId(w.id)}>
                    <Text style={[styles.chipText, originHubId === w.id && styles.chipTextActive]}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <Text style={styles.label}>Hub đích</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {warehouses.map((w) => (
                  <TouchableOpacity key={`hd-${w.id}`} style={[styles.chip, destHubId === w.id && styles.chipActive]} onPress={() => setDestHubId(w.id)}>
                    <Text style={[styles.chipText, destHubId === w.id && styles.chipTextActive]}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.inlineRow}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setCreateOpen(false)}>
                <Text style={styles.wideBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.primary }]} onPress={handleCreate}>
                <Text style={styles.wideBtnText}>Tạo chuyến</Text>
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
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.sm },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  detailCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1.5, borderColor: COLORS.secondary, gap: 8 },
  mCode: { fontSize: 15, fontWeight: '900', color: COLORS.secondary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sub: { fontSize: 12, color: COLORS.textMuted },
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
  iconAction: { backgroundColor: COLORS.secondary, padding: 11, borderRadius: RADIUS.sm },
  bagsBox: { backgroundColor: '#F8FAFC', borderRadius: RADIUS.sm, padding: 8, gap: 6 },
  bagLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bagCode: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  wideBtn: { flex: 1, flexDirection: 'row', gap: 6, paddingVertical: 11, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  wideBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  cardActive: { borderColor: COLORS.primary, borderWidth: 1.5 },
  code: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 8 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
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
