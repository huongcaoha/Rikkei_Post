import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { AlertTriangle, Camera, CheckCircle2, FileText, MapPin, Navigation, PackagePlus, Truck } from 'lucide-react-native';
import { dispatchApi, tmsApi, wmsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { DispatchOrder, MasterBag, ShipmentManifest } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import {
  isDriverBagAwaitingPickup,
  isDriverBagDeliveredToHub,
  isDriverBagInTransit,
  normalizeTrackingCode,
} from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function DriverPortalScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [bags, setBags] = useState<MasterBag[]>([]);
  const [dispatches, setDispatches] = useState<DispatchOrder[]>([]);
  const [manifests, setManifests] = useState<ShipmentManifest[]>([]);
  const [selectedDispatchId, setSelectedDispatchId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [bagCodeInput, setBagCodeInput] = useState('');
  const [gpsText, setGpsText] = useState<string>('Chưa lấy tọa độ GPS');
  const [actionLoading, setActionLoading] = useState(false);
  const [driverCamOpen, setDriverCamOpen] = useState(false);
  const [scanTargetBagCode, setScanTargetBagCode] = useState<string | null>(null);

  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const scanBusyRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoadError(null);
    const errors: string[] = [];
    try {
      const [bagRes, dspRes, mnfRes] = await Promise.allSettled([
        wmsApi.getDriverTasks(user?.userId),
        dispatchApi.getDispatchOrders(),
        tmsApi.getAllManifests(),
      ]);

      if (bagRes.status === 'fulfilled') {
        setBags(bagRes.value || []);
      } else {
        setBags([]);
        errors.push(
          bagRes.reason?.response?.data?.message || bagRes.reason?.message || 'Không tải được danh sách bao tải'
        );
      }

      if (dspRes.status === 'fulfilled') {
        const list = dspRes.value || [];
        setDispatches(list);
        setSelectedDispatchId((prev) => {
          if (prev && list.some((d) => d.id === prev)) return prev;
          const active = list.find((d) => d.status !== 'COMPLETED');
          return active ? active.id : list[0]?.id ?? null;
        });
      } else {
        setDispatches([]);
        errors.push(
          dspRes.reason?.response?.data?.message || dspRes.reason?.message || 'Không tải được lệnh điều vận'
        );
      }

      if (mnfRes.status === 'fulfilled') {
        setManifests(mnfRes.value || []);
      } else {
        setManifests([]);
        errors.push(
          mnfRes.reason?.response?.data?.message || mnfRes.reason?.message || 'Không tải được danh sách chuyến xe'
        );
      }

      if (errors.length > 0) {
        setLoadError(errors[0]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const captureGps = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Thiếu quyền GPS', 'Vui lòng cấp quyền vị trí để báo tọa độ xe.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setGpsText(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
      Alert.alert('Đã cập nhật GPS', `Tọa độ xe tải: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
    } catch {
      Alert.alert('Lỗi GPS', 'Không thể đọc tọa độ hiện tại.');
    }
  };

  const handleBagAction = async (mode: 'TRANSIT' | 'LOAD_DISPATCH', rawCode?: string, targetDispatchId?: number) => {
    const code = normalizeTrackingCode(rawCode || bagCodeInput);
    if (!code) {
      Alert.alert('Thiếu mã bao', 'Vui lòng quét hoặc nhập mã bao tải.');
      return;
    }
    setActionLoading(true);
    try {
      if (mode === 'TRANSIT') {
        const updated = await wmsApi.driverScanTransit(code);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setBags((prev) => prev.map((b) => (b.id === updated.id || b.bagCode === updated.bagCode ? updated : b)));
        Alert.alert('Đang trên xe trung chuyển', `Đã quét nhận bao [${updated.bagCode || code}] lên xe thành công!`);
      } else {
        const dispatchIdToUse = targetDispatchId ?? selectedDispatchId;
        if (!dispatchIdToUse) {
          Alert.alert('Chưa chọn lệnh xe', 'Vui lòng chọn một Lệnh điều vận trước khi nạp bao lên xe.');
          return;
        }
        await dispatchApi.loadBag(dispatchIdToUse, code);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Đã nạp lên xe', `Đã nạp bao [${code}] vào lệnh điều vận!`);
      }
      if (!rawCode) setBagCodeInput('');
      await loadData();
    } catch (err: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Thao tác thất bại', err?.response?.data?.message || err?.message || 'Lỗi xử lý bao tải');
    } finally {
      setActionLoading(false);
    }
  };

  const openDriverScanner = async (targetBagCode: string | null = null) => {
    if (driverCamOpen && targetBagCode === scanTargetBagCode) {
      setDriverCamOpen(false);
      setScanTargetBagCode(null);
      return;
    }
    if (!camPerm?.granted) {
      const perm = await requestCamPerm();
      if (!perm.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera trong Cài đặt để quét mã bao tải lên xe.', [
          { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
          { text: 'Đóng' },
        ]);
        return;
      }
    }
    setScanTargetBagCode(targetBagCode);
    setDriverCamOpen(true);
  };

  const handleDriverBarcodeScanned = async ({ data }: { data: string }) => {
    if (scanBusyRef.current || actionLoading) return;
    const code = normalizeTrackingCode(data);
    if (!code) return;
    const now = Date.now();
    if (code === lastScanRef.current.code && now - lastScanRef.current.time < 2200) {
      return;
    }
    lastScanRef.current = { code, time: now };

    if (scanTargetBagCode) {
      const targetBag = bags.find((b) => b.bagCode === scanTargetBagCode);
      const expectedBagCode = normalizeTrackingCode(scanTargetBagCode);
      const expectedSeal = targetBag?.sealNumber ? normalizeTrackingCode(targetBag.sealNumber) : '';
      if (code !== expectedBagCode && (!expectedSeal || code !== expectedSeal)) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(
          'Sai mã bao tải',
          `Mã vừa quét [${code}] không khớp với bao [${scanTargetBagCode}]. Vui lòng quét đúng mã của bao này.`
        );
        return;
      }
    }

    scanBusyRef.current = true;
    try {
      setDriverCamOpen(false);
      setScanTargetBagCode(null);
      await handleBagAction('TRANSIT', code);
    } finally {
      scanBusyRef.current = false;
    }
  };

  const handleStartTransitDispatch = async (dispatchId: number, dispatchCode: string) => {
    setActionLoading(true);
    try {
      await dispatchApi.updateDispatchStatus(dispatchId, { status: 'IN_TRANSIT' });
      Alert.alert('Đã xuất bến', `Lệnh điều vận [${dispatchCode}] đã chuyển sang trạng thái Đang chạy tuyến.`);
      loadData();
    } catch (err: any) {
      Alert.alert('Không thể xuất bến', err?.response?.data?.message || err?.message || 'Lỗi cập nhật trạng thái');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 20),
        },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      {/* Driver Banner */}
      <View style={styles.banner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.tag}>CỔNG TÀI XẾ XE TẢI (TMS)</Text>
          <Text style={styles.title}>{user?.fullName || 'Tài xế trung chuyển'}</Text>
          <Text style={styles.gpsLabel}>GPS hiện tại: {gpsText}</Text>
        </View>
        <TouchableOpacity style={styles.gpsBtn} onPress={captureGps}>
          <MapPin size={18} color="#FFFFFF" />
          <Text style={styles.gpsBtnText}>GPS</Text>
        </TouchableOpacity>
      </View>

      {loadError && (
        <View style={styles.errorBox}>
          <AlertTriangle size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{loadError}</Text>
          <TouchableOpacity onPress={loadData}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Shortcuts */}
      <View style={styles.quickRow}>
        <TouchableOpacity style={[styles.quickBtn, { backgroundColor: COLORS.secondary }]} onPress={() => router.push('/tms/manifests')}>
          <FileText size={16} color="#FFFFFF" />
          <Text style={styles.quickText}>Chuyến xe ({manifests.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.quickBtn, { backgroundColor: COLORS.purple }]} onPress={() => router.push('/wms/dispatch')}>
          <Navigation size={16} color="#FFFFFF" />
          <Text style={styles.quickText}>Điều vận ({dispatches.length})</Text>
        </TouchableOpacity>
      </View>

      {/* Bag Scan Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Quét Mã Bao Tải Trung Chuyển</Text>
          <TouchableOpacity
            style={[styles.scanHeaderBtn, driverCamOpen && { backgroundColor: COLORS.danger }]}
            onPress={() => openDriverScanner(null)}
          >
            <Camera size={14} color="#FFFFFF" />
            <Text style={styles.scanHeaderBtnText}>{driverCamOpen ? 'Tắt Camera' : 'Quét mã Camera'}</Text>
          </TouchableOpacity>
        </View>

        {driverCamOpen && (
          <View style={styles.camWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
              onBarcodeScanned={handleDriverBarcodeScanned}
            />
            <View style={styles.camOverlay}>
              <Text style={styles.camOverlayText}>
                {scanTargetBagCode
                  ? `Quét đúng mã bao [${scanTargetBagCode}] để nhận lên xe`
                  : 'Đưa mã QR hoặc mã vạch bao tải vào khung để nhận lên xe'}
              </Text>
            </View>
          </View>
        )}

        {dispatches.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {dispatches.map((d) => {
              const active = selectedDispatchId === d.id;
              return (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.dispatchChip, active && styles.dispatchChipActive]}
                  onPress={() => setSelectedDispatchId(d.id)}
                >
                  <Text style={[styles.dispatchChipText, active && styles.dispatchChipTextActive]}>
                    {d.dispatchCode} ({d.status})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
        <TextInput
          style={styles.input}
          value={bagCodeInput}
          onChangeText={setBagCodeInput}
          placeholder="Hoặc nhập mã bao tải / mã seal (VD: BAG-...)"
          autoCapitalize="characters"
        />
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.actBtn, { backgroundColor: COLORS.secondary }]}
            disabled={actionLoading}
            onPress={() => handleBagAction('LOAD_DISPATCH')}
          >
            <PackagePlus size={15} color="#FFFFFF" />
            <Text style={styles.actText}>Nạp bao lên lệnh</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actBtn, { backgroundColor: COLORS.primary }]}
            disabled={actionLoading}
            onPress={() => handleBagAction('TRANSIT')}
          >
            <Truck size={15} color="#FFFFFF" />
            <Text style={styles.actText}>Xác nhận quét lên xe</Text>
          </TouchableOpacity>
        </View>
      </View>

      {dispatches.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Lệnh điều vận xe ({dispatches.length})</Text>
          {dispatches.map((dsp) => (
            <View key={dsp.id} style={styles.bagCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.bagCode}>{dsp.dispatchCode}</Text>
                <StatusBadge status={dsp.status} />
              </View>
              <Text style={styles.sub}>
                {dsp.originWarehouseName} → {dsp.destWarehouseName}
              </Text>
              <Text style={styles.sub}>
                {dsp.totalBags} bao • {dsp.totalItems} kiện • {dsp.totalWeightKg} kg
              </Text>
              {dsp.status === 'PICKED_UP' && (
                <TouchableOpacity
                  style={[styles.miniBtn, { backgroundColor: COLORS.purple }]}
                  disabled={actionLoading}
                  onPress={() => handleStartTransitDispatch(dsp.id, dsp.dispatchCode)}
                >
                  <Truck size={14} color="#FFFFFF" />
                  <Text style={styles.miniText}>Xuất bến (IN_TRANSIT)</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </>
      )}

      <Text style={styles.sectionTitle}>Bao tải được phân công ({bags.length})</Text>
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : bags.length === 0 ? (
        <Text style={styles.empty}>Hiện chưa có bao tải nào được gán riêng cho bạn.</Text>
      ) : (
        bags.map((bag) => {
          const awaitingPickup = isDriverBagAwaitingPickup(bag.status);
          const inTransit = isDriverBagInTransit(bag.status);
          const arrived = isDriverBagDeliveredToHub(bag.status);
          return (
            <View key={bag.id} style={styles.bagCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.bagCode}>{bag.bagCode}</Text>
                <StatusBadge status={bag.status} />
              </View>
              <Text style={styles.sub}>
                {bag.originWarehouseName} → {bag.destWarehouseName}
              </Text>
              <Text style={styles.sub}>
                {bag.totalItems} kiện • {bag.totalWeightKg} kg
                {bag.assignedTruckPlate ? ` • Biển số: ${bag.assignedTruckPlate}` : ''}
              </Text>
              {awaitingPickup && (
                <View style={styles.btnRow}>
                  {selectedDispatchId && (
                    <TouchableOpacity
                      style={[styles.miniBtn, { backgroundColor: COLORS.secondary }]}
                      disabled={actionLoading}
                      onPress={() => handleBagAction('LOAD_DISPATCH', bag.bagCode, selectedDispatchId)}
                    >
                      <PackagePlus size={13} color="#FFFFFF" />
                      <Text style={styles.miniText}>Nạp lệnh xe</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.miniBtn, { backgroundColor: COLORS.primary }]}
                    disabled={actionLoading}
                    onPress={() => openDriverScanner(bag.bagCode)}
                  >
                    <Camera size={13} color="#FFFFFF" />
                    <Text style={styles.miniText}>Quét mã nhận bao</Text>
                  </TouchableOpacity>
                </View>
              )}
              {inTransit && (
                <View style={styles.transitInfoBox}>
                  <Truck size={14} color={COLORS.secondary} />
                  <Text style={styles.transitInfoText}>
                    Đang trên xe trung chuyển — Khi tới [{bag.destWarehouseName}], nhân viên/quản lý kho đích quét mã bao là hoàn thành.
                  </Text>
                </View>
              )}
              {arrived && (
                <View style={styles.arrivedInfoBox}>
                  <CheckCircle2 size={14} color={COLORS.emerald} />
                  <Text style={styles.arrivedInfoText}>
                    Kho đích đã quét nhập kho ({bag.status === 'UNSEALED' ? 'Đã cắt chì' : 'Chờ kho cắt chì'}) — Tài xế hoàn thành nhiệm vụ.
                  </Text>
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  banner: {
    backgroundColor: '#1E293B',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tag: { color: '#93C5FD', fontSize: 10, fontWeight: '800' },
  title: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', marginTop: 2 },
  gpsLabel: { color: '#CBD5E1', fontSize: 11, marginTop: 4 },
  gpsBtn: {
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    gap: 2,
  },
  gpsBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  quickText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '700',
  },
  btnRow: { flexDirection: 'row', gap: 8 },
  actBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  empty: { textAlign: 'center', color: COLORS.textMuted, paddingVertical: 16, fontSize: 12 },
  bagCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bagCode: { fontSize: 15, fontWeight: '900', color: COLORS.primary },
  sub: { fontSize: 12, color: COLORS.textMuted },
  miniBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  errorBox: {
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
  dispatchChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: '#E2E8F0',
  },
  dispatchChipActive: { backgroundColor: COLORS.secondary },
  dispatchChipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  dispatchChipTextActive: { color: '#FFFFFF' },
  scanHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  scanHeaderBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  camWrap: {
    height: 210,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  camOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  camOverlayText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  transitInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 8,
    marginTop: 2,
  },
  transitInfoText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#1E40AF' },
  arrivedInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 8,
    marginTop: 2,
  },
  arrivedInfoText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#047857' },
});
