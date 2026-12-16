import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import * as Location from 'expo-location';
import { CheckCircle2, FileText, MapPin, Navigation, PackageCheck, Truck } from 'lucide-react-native';
import { dispatchApi, tmsApi, wmsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { DispatchOrder, MasterBag, ShipmentManifest } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import { normalizeTrackingCode } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function DriverPortalScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [bags, setBags] = useState<MasterBag[]>([]);
  const [dispatches, setDispatches] = useState<DispatchOrder[]>([]);
  const [manifests, setManifests] = useState<ShipmentManifest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [bagCodeInput, setBagCodeInput] = useState('');
  const [gpsText, setGpsText] = useState<string>('Chưa lấy tọa độ GPS');
  const [actionLoading, setActionLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [bagTasks, dspList, mnfList] = await Promise.all([
        wmsApi.getDriverTasks(user?.userId).catch(() => []),
        dispatchApi.getDispatchOrders().catch(() => []),
        tmsApi.getAllManifests().catch(() => []),
      ]);
      setBags(bagTasks || []);
      setDispatches(dspList || []);
      setManifests(mnfList || []);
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

  const handleBagAction = async (mode: 'TRANSIT' | 'INBOUND', rawCode?: string) => {
    const code = normalizeTrackingCode(rawCode || bagCodeInput);
    if (!code) {
      Alert.alert('Thiếu mã bao', 'Vui lòng nhập hoặc chọn mã bao tải.');
      return;
    }
    setActionLoading(true);
    try {
      if (mode === 'TRANSIT') {
        await wmsApi.driverScanTransit(code);
        Alert.alert('Xuất phát', `Đã xác nhận bốc bao [${code}] lên xe & khởi hành!`);
      } else {
        await wmsApi.hubScanInbound(code);
        Alert.alert('Cập bến Hub', `Đã xác nhận bàn giao bao [${code}] tại Hub đích!`);
      }
      setBagCodeInput('');
      loadData();
    } catch (err: any) {
      Alert.alert('Thao tác thất bại', err?.response?.data?.message || err?.message || 'Lỗi xử lý bao tải');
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
        <Text style={styles.sectionTitle}>Xác nhận Bao Tải Trung Chuyển</Text>
        <TextInput
          style={styles.input}
          value={bagCodeInput}
          onChangeText={setBagCodeInput}
          placeholder="Nhập mã bao tải (VD: BAG-...)"
          autoCapitalize="characters"
        />
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.actBtn, { backgroundColor: COLORS.amber }]}
            disabled={actionLoading}
            onPress={() => handleBagAction('TRANSIT')}
          >
            <Truck size={15} color="#FFFFFF" />
            <Text style={styles.actText}>Nhận xe xuất phát</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actBtn, { backgroundColor: COLORS.emerald }]}
            disabled={actionLoading}
            onPress={() => handleBagAction('INBOUND')}
          >
            <PackageCheck size={15} color="#FFFFFF" />
            <Text style={styles.actText}>Giao tại Hub đích</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Bao tải được phân công ({bags.length})</Text>
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : bags.length === 0 ? (
        <Text style={styles.empty}>Hiện chưa có bao tải nào được gán riêng cho bạn.</Text>
      ) : (
        bags.map((bag) => (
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
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={[styles.miniBtn, { backgroundColor: COLORS.secondary }]}
                onPress={() => handleBagAction('TRANSIT', bag.bagCode)}
              >
                <Text style={styles.miniText}>Xuất phát</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.miniBtn, { backgroundColor: COLORS.emerald }]}
                onPress={() => handleBagAction('INBOUND', bag.bagCode)}
              >
                <CheckCircle2 size={13} color="#FFFFFF" />
                <Text style={styles.miniText}>Đến Hub</Text>
              </TouchableOpacity>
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
});
