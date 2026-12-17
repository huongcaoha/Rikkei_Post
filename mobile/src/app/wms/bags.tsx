import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Lock,
  PackageCheck,
  PackagePlus,
  PlusCircle,
  Search,
  Trash2,
  Truck,
  Unlock,
  X,
} from 'lucide-react-native';
import { locationApi, orderApi, truckApi, wmsApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { MasterBag, TruckDriverOption, Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { normalizeTrackingCode, validateOrderForBagDraft } from '../../services/cashCalculator';
import { canHubScanInboundBag } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';
import { filterDestinationWarehouses, resolveOriginWarehouse } from '../../utils/warehouseFilter';

export default function MasterBagsScreen() {
  const { user, isAdmin } = useAuth();
  const insets = useSafeAreaInsets();
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [bags, setBags] = useState<MasterBag[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [drivers, setDrivers] = useState<TruckDriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedBag, setSelectedBag] = useState<MasterBag | null>(null);
  const [itemCodeInput, setItemCodeInput] = useState('');
  const [detailCamOpen, setDetailCamOpen] = useState(false);
  const [detailActionError, setDetailActionError] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [sealInput, setSealInput] = useState('');

  // Modal tạo bao mới
  const [createOpen, setCreateOpen] = useState(false);
  const [originWarehouseId, setOriginWarehouseId] = useState<number | null>(null);
  const [originLocked, setOriginLocked] = useState(false);
  const [originSearch, setOriginSearch] = useState('');
  const [destWarehouseId, setDestWarehouseId] = useState<number | null>(null);
  const [destSearch, setDestSearch] = useState('');
  const [draftTrackingCodes, setDraftTrackingCodes] = useState<string[]>([]);
  const [draftCodeInput, setDraftCodeInput] = useState('');
  const [draftValidating, setDraftValidating] = useState(false);
  const [createDraftError, setCreateDraftError] = useState<string | null>(null);
  const [createCamOpen, setCreateCamOpen] = useState(false);
  const [sealCreateInput, setSealCreateInput] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Modal quét nhập kho bao tải (R2)
  const [hubScanModalOpen, setHubScanModalOpen] = useState(false);
  const [hubWarehouseId, setHubWarehouseId] = useState<number | null>(null);
  const [hubWarehouseLocked, setHubWarehouseLocked] = useState(false);
  const [hubWarehouseSearch, setHubWarehouseSearch] = useState('');
  const [hubScanBagCode, setHubScanBagCode] = useState('');
  const [hubCamOpen, setHubCamOpen] = useState(false);
  const [hubScanning, setHubScanning] = useState(false);
  const [hubScanError, setHubScanError] = useState<string | null>(null);
  const [hubScanSuccess, setHubScanSuccess] = useState<string | null>(null);

  // Modal gán tài xế
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);

  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const draftValidatingRef = useRef(false);
  const detailAddingRef = useRef(false);
  const originVersionRef = useRef(0);
  const originWarehouseIdRef = useRef<number | null>(null);
  const allowHubInbound = canHubScanInboundBag(user);

  useEffect(() => {
    originWarehouseIdRef.current = originWarehouseId;
  }, [originWarehouseId]);

  const loadData = useCallback(async () => {
    try {
      const [bagList, whList, drvList] = await Promise.all([
        wmsApi.getAllBags(),
        locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses()),
        truckApi.getTruckDrivers().catch(() => []),
      ]);
      const loadedWhs = whList || [];
      setBags(bagList || []);
      setWarehouses(loadedWhs);
      setDrivers(drvList || []);
      setLoadError(null);

      const { defaultId, locked } = resolveOriginWarehouse(user, loadedWhs);
      setOriginLocked(locked);
      setOriginWarehouseId((prev) => (locked ? defaultId : prev ?? defaultId));
    } catch (err: any) {
      setBags([]);
      const rawMsg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách bao tải từ máy chủ.';
      setLoadError(
        rawMsg === 'Network Error'
          ? 'Network Error: Không kết nối được tới máy chủ Backend. Kiểm tra IP EXPO_PUBLIC_API_URL trong mobile/.env.local.'
          : rawMsg
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const originWarehouse = useMemo(
    () => warehouses.find((w) => w.id === originWarehouseId) || null,
    [warehouses, originWarehouseId]
  );

  const filteredOriginWarehouses = useMemo(() => {
    if (originLocked) return [];
    const list = filterDestinationWarehouses(warehouses, null, originSearch);
    if (!isAdmin && user?.managedProvinceId != null) {
      return list.filter((w) => w.provinceId === user.managedProvinceId);
    }
    return list;
  }, [warehouses, originLocked, originSearch, isAdmin, user?.managedProvinceId]);

  const filteredDestWarehouses = useMemo(
    () => filterDestinationWarehouses(warehouses, originWarehouseId, destSearch),
    [warehouses, originWarehouseId, destSearch]
  );

  const selectedDestWarehouse = useMemo(
    () => warehouses.find((w) => w.id === destWarehouseId) || null,
    [warehouses, destWarehouseId]
  );

  const selectedHubWarehouse = useMemo(
    () => warehouses.find((w) => w.id === hubWarehouseId) || null,
    [warehouses, hubWarehouseId]
  );

  const filteredHubWarehouses = useMemo(
    () => (hubWarehouseLocked ? [] : filterDestinationWarehouses(warehouses, null, hubWarehouseSearch)),
    [warehouses, hubWarehouseLocked, hubWarehouseSearch]
  );

  const ensureCameraPermission = async (): Promise<boolean> => {
    if (camPerm?.granted) return true;
    const res = await requestCamPerm();
    if (!res.granted) {
      Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera trong Cài đặt để quét mã đơn hàng vào bao tải.', [
        { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
        { text: 'Đóng' },
      ]);
      return false;
    }
    return true;
  };

  const openCreateModal = () => {
    const { defaultId, locked } = resolveOriginWarehouse(user, warehouses);
    originVersionRef.current += 1;
    originWarehouseIdRef.current = defaultId;
    setOriginLocked(locked);
    setOriginWarehouseId(defaultId);
    setOriginSearch('');
    setDestSearch('');
    setDestWarehouseId((prev) => (prev && prev !== defaultId ? prev : null));
    setDraftTrackingCodes([]);
    setDraftCodeInput('');
    setCreateDraftError(null);
    setCreateCamOpen(false);
    setSealCreateInput('');
    setNewNotes('');
    setCreateOpen(true);
  };

  const handleSelectOriginWarehouse = (nextId: number) => {
    if (nextId !== originWarehouseId) {
      originVersionRef.current += 1;
      originWarehouseIdRef.current = nextId;
      setOriginWarehouseId(nextId);
      setDraftTrackingCodes([]);
      setCreateDraftError(null);
    }
    if (destWarehouseId === nextId) {
      setDestWarehouseId(null);
    }
  };

  const openHubScanModal = (prefillBagCode?: string) => {
    const isPoScoped =
      Boolean(user?.assignedPostOfficeId) ||
      Boolean(user?.roles?.includes('ROLE_POST_OFFICE_MANAGER') || user?.roles?.includes('ROLE_WAREHOUSE_STAFF'));
    if (user?.assignedPostOfficeId) {
      setHubWarehouseLocked(true);
      setHubWarehouseId(user.assignedPostOfficeId);
    } else if (isPoScoped) {
      setHubWarehouseLocked(true);
      setHubWarehouseId(null);
    } else {
      setHubWarehouseLocked(false);
      const preferredHub =
        warehouses.find(
          (w) =>
            w.isActive !== false &&
            (!user?.managedProvinceId || w.provinceId === user.managedProvinceId) &&
            (w.type === 'HUB' || w.type === 'REGIONAL_HUB')
        ) ||
        warehouses.find((w) => w.isActive !== false && (!user?.managedProvinceId || w.provinceId === user.managedProvinceId)) ||
        null;
      setHubWarehouseId((prev) => prev ?? preferredHub?.id ?? null);
    }
    setHubWarehouseSearch('');
    setHubScanBagCode(prefillBagCode ? normalizeTrackingCode(prefillBagCode) : '');
    setHubCamOpen(false);
    setHubScanError(null);
    setHubScanSuccess(null);
    setHubScanModalOpen(true);
  };

  const addDraftCode = async (rawCode: string) => {
    const code = normalizeTrackingCode(rawCode);
    if (!code) return;
    if (draftValidatingRef.current) return;

    const effectiveOriginId = originWarehouseId ?? user?.assignedPostOfficeId ?? null;
    if (!effectiveOriginId) {
      const msg = 'Vui lòng chọn Kho / Bưu cục xuất phát trước khi quét đơn vào bao.';
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setCreateDraftError(msg);
      Alert.alert('Thiếu bưu cục đóng bao', msg);
      return;
    }

    if (draftTrackingCodes.includes(code)) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setCreateDraftError(`Đơn hàng [${code}] đã có trong danh sách gom bao.`);
      return;
    }

    const requestOriginId = effectiveOriginId;
    const requestOriginVersion = originVersionRef.current;
    const requestOriginName = originWarehouse?.name || user?.postOfficeName;

    draftValidatingRef.current = true;
    setDraftValidating(true);
    setCreateDraftError(null);
    try {
      const order = await orderApi.getByTrackingCode(code);
      if (
        originVersionRef.current !== requestOriginVersion ||
        (originWarehouseIdRef.current ?? user?.assignedPostOfficeId ?? null) !== requestOriginId
      ) {
        return;
      }
      const check = validateOrderForBagDraft(
        order,
        requestOriginId,
        requestOriginName
      );
      if (!check.ok) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setCreateDraftError(check.message);
        Alert.alert(check.title, check.message);
        return;
      }

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDraftTrackingCodes((prev) => (prev.includes(code) ? prev : [code, ...prev]));
      setDraftCodeInput('');
      setCreateDraftError(null);
    } catch (err: any) {
      if (
        originVersionRef.current !== requestOriginVersion ||
        (originWarehouseIdRef.current ?? user?.assignedPostOfficeId ?? null) !== requestOriginId
      ) {
        return;
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const msg =
        err?.response?.data?.message ||
        `Không tìm thấy hoặc không thể kiểm tra đơn hàng [${code}] trên hệ thống.`;
      setCreateDraftError(msg);
      Alert.alert('Không thể thêm đơn', msg);
    } finally {
      draftValidatingRef.current = false;
      setDraftValidating(false);
    }
  };

  const handleCreateBarcodeScanned = ({ data }: { data: string }) => {
    if (draftValidatingRef.current) return;
    const code = normalizeTrackingCode(data);
    if (!code) return;
    const now = Date.now();
    if (code === lastScanRef.current.code && now - lastScanRef.current.time < 2200) {
      return;
    }
    lastScanRef.current = { code, time: now };
    addDraftCode(code);
  };

  const handleCreateBag = async () => {
    if (!originWarehouseId || !destWarehouseId || originWarehouseId === destWarehouseId) {
      Alert.alert('Chưa hợp lệ', 'Vui lòng chọn Kho đích khác với Kho xuất phát.');
      return;
    }
    setCreating(true);
    try {
      const created = await wmsApi.createBag({
        originWarehouseId,
        destWarehouseId,
        sealNumber: sealCreateInput.trim() || undefined,
        notes: newNotes.trim() || undefined,
        trackingCodes: draftTrackingCodes.length > 0 ? draftTrackingCodes : undefined,
      });
      setCreateCamOpen(false);
      setCreateOpen(false);
      setSelectedBag(created);
      setDetailActionError(null);
      await loadData();
      Alert.alert(
        'Thành công',
        `Đã tạo bao tải [${created.bagCode}] (${created.totalItems} kiện).`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tạo bao tải';
      setCreateDraftError(msg);
      Alert.alert('Lỗi tạo bao', msg);
    } finally {
      setCreating(false);
    }
  };

  const handleAddItem = async (rawCode?: string) => {
    if (!selectedBag || detailAddingRef.current) return;
    const code = normalizeTrackingCode(rawCode ?? itemCodeInput);
    if (!code) return;
    detailAddingRef.current = true;
    setAddingItem(true);
    setDetailActionError(null);
    try {
      const updated = await wmsApi.addItemToBag(selectedBag.id, code);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSelectedBag(updated);
      setDetailActionError(null);
      if (!rawCode) setItemCodeInput('');
      loadData();
    } catch (err: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const msg = err?.response?.data?.message || err?.message || 'Lỗi thêm vào bao';
      setDetailActionError(msg);
      Alert.alert('Không thể thêm đơn', msg);
    } finally {
      detailAddingRef.current = false;
      setAddingItem(false);
    }
  };

  const handleDetailBarcodeScanned = ({ data }: { data: string }) => {
    if (detailAddingRef.current) return;
    const code = normalizeTrackingCode(data);
    if (!code) return;
    const now = Date.now();
    if (code === lastScanRef.current.code && now - lastScanRef.current.time < 2500) {
      return;
    }
    lastScanRef.current = { code, time: now };
    handleAddItem(code);
  };

  const handleHubScanInbound = async (overrideBagCode?: string) => {
    const cleanBagCode = normalizeTrackingCode(overrideBagCode ?? hubScanBagCode);
    if (!hubWarehouseId) {
      const msg = 'Vui lòng chọn Kho / Hub nhập bao trước khi quét.';
      setHubScanError(msg);
      Alert.alert('Thiếu kho nhập bao', msg);
      return;
    }
    if (!cleanBagCode) {
      const msg = 'Vui lòng nhập hoặc quét mã bao tải (BAG...).';
      setHubScanError(msg);
      Alert.alert('Thiếu mã bao', msg);
      return;
    }

    setHubScanning(true);
    setHubScanError(null);
    setHubScanSuccess(null);
    try {
      const res = await wmsApi.hubScanInbound(cleanBagCode, hubWarehouseId);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const okMsg = `Đã nhập kho thành công bao [${res.bagCode}] (${res.totalItems} đơn chuyển sang Tại kho/Hub).`;
      setHubScanSuccess(okMsg);
      setHubScanBagCode('');
      setSelectedBag(res);
      setDetailActionError(null);
      await loadData();
      Alert.alert('Nhập kho thành công', okMsg);
    } catch (err: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const msg = err?.response?.data?.message || err?.message || 'Không thể nhập kho bao tải.';
      setHubScanError(msg);
      Alert.alert('Lỗi nhập kho bao', msg);
    } finally {
      setHubScanning(false);
    }
  };

  const handleHubBarcodeScanned = ({ data }: { data: string }) => {
    if (hubScanning) return;
    const extractedBagCode = normalizeTrackingCode(data);
    if (!extractedBagCode) return;
    const now = Date.now();
    if (extractedBagCode === lastScanRef.current.code && now - lastScanRef.current.time < 2200) {
      return;
    }
    lastScanRef.current = { code: extractedBagCode, time: now };
    setHubScanBagCode(extractedBagCode);
    setHubCamOpen(false);
    handleHubScanInbound(extractedBagCode);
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
      setDetailCamOpen(false);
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
          <View style={styles.headerActions}>
            {allowHubInbound && (
              <TouchableOpacity style={styles.inboundBtn} onPress={() => openHubScanModal()}>
                <PackageCheck size={15} color="#FFFFFF" />
                <Text style={styles.addBtnText}>Nhập kho bao</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
              <PlusCircle size={15} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Tạo bao</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {loadError && (
        <View style={[styles.errorBanner, { marginBottom: 10 }]}>
          <AlertTriangle size={15} color={COLORS.danger} />
          <Text style={[styles.errorBannerText, { flex: 1 }]}>{loadError}</Text>
          <TouchableOpacity onPress={() => { setRefreshing(true); loadData(); }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: COLORS.primary }}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      )}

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
              {detailActionError && (
                <View style={styles.errorBanner}>
                  <AlertTriangle size={15} color={COLORS.danger} />
                  <Text style={styles.errorBannerText}>{detailActionError}</Text>
                </View>
              )}
              <View style={styles.inlineRow}>
                <TextInput
                  style={styles.input}
                  value={itemCodeInput}
                  onChangeText={(txt) => {
                    setItemCodeInput(txt);
                    if (detailActionError) setDetailActionError(null);
                  }}
                  placeholder="Nhập mã vận đơn vào bao..."
                  autoCapitalize="characters"
                />
                <TouchableOpacity style={styles.actionBtn} onPress={() => handleAddItem()} disabled={addingItem}>
                  {addingItem ? <ActivityIndicator size="small" color="#FFFFFF" /> : <PackagePlus size={16} color="#FFFFFF" />}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: detailCamOpen ? COLORS.danger : COLORS.primary }]}
                  onPress={async () => {
                    if (detailCamOpen) {
                      setDetailCamOpen(false);
                    } else if (await ensureCameraPermission()) {
                      setDetailCamOpen(true);
                    }
                  }}
                >
                  <Camera size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              {detailCamOpen && (
                <View style={styles.inlineCamWrap}>
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
                    onBarcodeScanned={handleDetailBarcodeScanned}
                  />
                  <View style={styles.camBadge}>
                    <Text style={styles.camBadgeText}>Quét mã đơn để nạp thẳng vào bao [{selectedBag.bagCode}]</Text>
                  </View>
                </View>
              )}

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

          {(selectedBag.status === 'SEALED' || selectedBag.status === 'ARRIVED_AT_HUB') && (
            <View style={styles.inlineRow}>
              {selectedBag.status === 'SEALED' && (
                <TouchableOpacity
                  style={[styles.wideBtn, { backgroundColor: COLORS.secondary }]}
                  onPress={() => setAssignModalOpen(true)}
                >
                  <Truck size={15} color="#FFFFFF" />
                  <Text style={styles.wideBtnText}>Gán Tài xế</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.amber }]}
                onPress={handleUnseal}
              >
                <Unlock size={15} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Mở niêm phong</Text>
              </TouchableOpacity>
            </View>
          )}

          {allowHubInbound &&
            (selectedBag.status === 'IN_TRANSIT' || selectedBag.status === 'ASSIGNED_TO_DRIVER') && (
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.emerald }]}
                onPress={() => openHubScanModal(selectedBag.bagCode)}
              >
                <PackageCheck size={16} color="#FFFFFF" />
                <Text style={styles.wideBtnText}>Quét nhập kho bao này</Text>
              </TouchableOpacity>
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
            onPress={() => {
              setSelectedBag(bag);
              setDetailCamOpen(false);
              setDetailActionError(null);
            }}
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

      {/* Modal tạo bao mới: Kho xuất phát cố định theo tài khoản + Tìm kiếm Kho đích + Quét mã gom kiện */}
      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { maxHeight: '90%', paddingBottom: getScreenBottomPadding(insets.bottom, 14) }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Tạo Bao Tải Mới</Text>
              <TouchableOpacity
                onPress={() => {
                  setCreateCamOpen(false);
                  setCreateOpen(false);
                }}
              >
                <X size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
              {/* 1. Kho xuất phát */}
              <View style={styles.sectionBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Kho / Bưu cục xuất phát</Text>
                  {originLocked && (
                    <View style={styles.lockTag}>
                      <Lock size={11} color={COLORS.secondary} />
                      <Text style={styles.lockTagText}>Cố định kho của bạn</Text>
                    </View>
                  )}
                </View>

                {originLocked ? (
                  <View style={styles.lockedWarehouseCard}>
                    <Text style={styles.whTitle}>
                      {originWarehouse?.name || user?.postOfficeName || `Kho #${originWarehouseId}`}
                    </Text>
                    <Text style={styles.whSub}>
                      {originWarehouse ? `${originWarehouse.code} • ${originWarehouse.address}` : 'Điểm xuất phát mặc định'}
                    </Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.searchWrap}>
                      <Search size={14} color={COLORS.textMuted} />
                      <TextInput
                        style={styles.searchInput}
                        value={originSearch}
                        onChangeText={setOriginSearch}
                        placeholder="Lọc kho xuất phát (Admin)..."
                      />
                    </View>
                    <ScrollView style={styles.whListBox} nestedScrollEnabled>
                      {filteredOriginWarehouses.map((w) => {
                        const active = originWarehouseId === w.id;
                        return (
                          <TouchableOpacity
                            key={`o-${w.id}`}
                            style={[styles.whRow, active && styles.whRowActive]}
                            onPress={() => handleSelectOriginWarehouse(w.id)}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.whTitle}>{w.name}</Text>
                              <Text style={styles.whSub} numberOfLines={1}>
                                {w.code} • {w.type} • {w.address}
                              </Text>
                            </View>
                            {active && <Check size={16} color={COLORS.primary} />}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </>
                )}
              </View>

              {/* 2. Tìm kiếm & Chọn Kho đích (Hỗ trợ 200+ kho) */}
              <View style={styles.sectionBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Kho / Hub đích đến (*)</Text>
                  <Text style={styles.countText}>{filteredDestWarehouses.length} kho phù hợp</Text>
                </View>

                {selectedDestWarehouse && (
                  <View style={styles.selectedDestPill}>
                    <Check size={14} color={COLORS.emerald} />
                    <Text style={styles.selectedDestText} numberOfLines={1}>
                      Đã chọn: {selectedDestWarehouse.name} ({selectedDestWarehouse.code})
                    </Text>
                  </View>
                )}

                <View style={styles.searchWrap}>
                  <Search size={15} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    value={destSearch}
                    onChangeText={setDestSearch}
                    placeholder="Gõ tên, mã kho, tỉnh/địa chỉ để tìm nhanh..."
                  />
                  {destSearch.length > 0 && (
                    <TouchableOpacity onPress={() => setDestSearch('')}>
                      <X size={15} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView style={styles.whListBox} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {filteredDestWarehouses.length === 0 ? (
                    <Text style={styles.emptyWhText}>Không tìm thấy kho đích khớp "{destSearch}".</Text>
                  ) : (
                    filteredDestWarehouses.map((w) => {
                      const active = destWarehouseId === w.id;
                      return (
                        <TouchableOpacity
                          key={`d-${w.id}`}
                          style={[styles.whRow, active && styles.whRowActive]}
                          onPress={() => setDestWarehouseId(w.id)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.whTitle, active && { color: COLORS.primary }]}>{w.name}</Text>
                            <Text style={styles.whSub} numberOfLines={1}>
                              {w.code} • {w.type} • {w.address}
                            </Text>
                          </View>
                          {active && <Check size={16} color={COLORS.primary} />}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>

              {/* 3. Quét mã / Thêm nhanh đơn hàng vào bao */}
              <View style={styles.sectionBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Gom đơn hàng vào bao ({draftTrackingCodes.length} kiện)</Text>
                  <TouchableOpacity
                    style={[styles.scanToggleBtn, createCamOpen && { backgroundColor: COLORS.danger }]}
                    onPress={async () => {
                      if (createCamOpen) {
                        setCreateCamOpen(false);
                      } else if (await ensureCameraPermission()) {
                        setCreateCamOpen(true);
                      }
                    }}
                  >
                    <Camera size={14} color="#FFFFFF" />
                    <Text style={styles.scanToggleText}>{createCamOpen ? 'Tắt Camera' : 'Quét mã Camera'}</Text>
                  </TouchableOpacity>
                </View>

                {createCamOpen && (
                  <View style={styles.inlineCamWrap}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
                      onBarcodeScanned={handleCreateBarcodeScanned}
                    />
                    <View style={styles.camBadge}>
                      <Text style={styles.camBadgeText}>Đưa mã vạch hoặc QR đơn hàng vào khung</Text>
                    </View>
                  </View>
                )}

                {createDraftError && (
                  <View style={styles.errorBanner}>
                    <AlertTriangle size={15} color={COLORS.danger} />
                    <Text style={styles.errorBannerText}>{createDraftError}</Text>
                  </View>
                )}

                <View style={styles.inlineRow}>
                  <TextInput
                    style={styles.input}
                    value={draftCodeInput}
                    onChangeText={(txt) => {
                      setDraftCodeInput(txt);
                      if (createDraftError) setCreateDraftError(null);
                    }}
                    placeholder="Hoặc nhập mã đơn (RKP...) rồi bấm +"
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => addDraftCode(draftCodeInput)}
                    disabled={draftValidating}
                  >
                    {draftValidating ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <PackagePlus size={16} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                </View>

                {draftTrackingCodes.length > 0 && (
                  <View style={styles.draftChipsWrap}>
                    {draftTrackingCodes.map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={styles.draftChip}
                        onPress={() => setDraftTrackingCodes((prev) => prev.filter((x) => x !== c))}
                      >
                        <Text style={styles.draftChipText}>{c}</Text>
                        <X size={12} color={COLORS.primary} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              {/* 4. Seal & Ghi chú */}
              <TextInput
                style={styles.input}
                value={sealCreateInput}
                onChangeText={setSealCreateInput}
                placeholder="Mã Seal kẹp chì (để trống hệ thống tự sinh)"
                autoCapitalize="characters"
              />
              <TextInput style={styles.input} value={newNotes} onChangeText={setNewNotes} placeholder="Ghi chú tuyến hàng..." />
            </ScrollView>

            <View style={styles.inlineRow}>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: '#64748B' }]}
                onPress={() => {
                  setCreateCamOpen(false);
                  setCreateOpen(false);
                }}
              >
                <Text style={styles.wideBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.primary }]}
                onPress={handleCreateBag}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.wideBtnText}>Tạo bao ({draftTrackingCodes.length} kiện)</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Quét Nhập Kho Bao Tải (R2) */}
      <Modal visible={hubScanModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { maxHeight: '90%', paddingBottom: getScreenBottomPadding(insets.bottom, 14) }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Quét Nhập Kho Bao Tải</Text>
              <TouchableOpacity
                onPress={() => {
                  setHubCamOpen(false);
                  setHubScanModalOpen(false);
                }}
              >
                <X size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
              {/* 1. Kho/Hub nhận bao */}
              <View style={styles.sectionBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Kho / Hub nhập bao (*)</Text>
                  {hubWarehouseLocked && (
                    <View style={styles.lockTag}>
                      <Lock size={11} color={COLORS.secondary} />
                      <Text style={styles.lockTagText}>Kho theo tài khoản</Text>
                    </View>
                  )}
                </View>

                {hubWarehouseLocked ? (
                  hubWarehouseId ? (
                    <View style={styles.lockedWarehouseCard}>
                      <Text style={styles.whTitle}>
                        {selectedHubWarehouse?.name || user?.postOfficeName || `Kho #${hubWarehouseId}`}
                      </Text>
                      <Text style={styles.whSub}>
                        {selectedHubWarehouse
                          ? `${selectedHubWarehouse.code} • ${selectedHubWarehouse.address}`
                          : 'Bưu cục/Kho nhập hàng mặc định'}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.errorBanner}>
                      <AlertTriangle size={15} color={COLORS.danger} />
                      <Text style={styles.errorBannerText}>
                        Tài khoản chưa được gán bưu cục/kho làm việc. Vui lòng liên hệ Quản trị viên.
                      </Text>
                    </View>
                  )
                ) : (
                  <>
                    {selectedHubWarehouse && (
                      <View style={styles.selectedDestPill}>
                        <Check size={14} color={COLORS.emerald} />
                        <Text style={styles.selectedDestText} numberOfLines={1}>
                          Đã chọn: {selectedHubWarehouse.name} ({selectedHubWarehouse.code})
                        </Text>
                      </View>
                    )}
                    <View style={styles.searchWrap}>
                      <Search size={14} color={COLORS.textMuted} />
                      <TextInput
                        style={styles.searchInput}
                        value={hubWarehouseSearch}
                        onChangeText={setHubWarehouseSearch}
                        placeholder="Tìm kho / Hub nhập bao..."
                      />
                    </View>
                    <ScrollView style={styles.whListBox} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                      {filteredHubWarehouses.length === 0 ? (
                        <Text style={styles.emptyWhText}>Không tìm thấy kho phù hợp.</Text>
                      ) : (
                        filteredHubWarehouses.map((w) => {
                          const active = hubWarehouseId === w.id;
                          return (
                            <TouchableOpacity
                              key={`hub-${w.id}`}
                              style={[styles.whRow, active && styles.whRowActive]}
                              onPress={() => {
                                setHubWarehouseId(w.id);
                                setHubScanError(null);
                              }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.whTitle, active && { color: COLORS.primary }]}>{w.name}</Text>
                                <Text style={styles.whSub} numberOfLines={1}>
                                  {w.code} • {w.type} • {w.address}
                                </Text>
                              </View>
                              {active && <Check size={16} color={COLORS.primary} />}
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </ScrollView>
                  </>
                )}
              </View>

              {/* 2. Quét mã / Nhập mã bao tải */}
              <View style={styles.sectionBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>Mã bao tải nhập kho (BAG...)</Text>
                  <TouchableOpacity
                    style={[styles.scanToggleBtn, hubCamOpen && { backgroundColor: COLORS.danger }]}
                    onPress={async () => {
                      if (hubCamOpen) {
                        setHubCamOpen(false);
                      } else if (await ensureCameraPermission()) {
                        setHubCamOpen(true);
                      }
                    }}
                  >
                    <Camera size={14} color="#FFFFFF" />
                    <Text style={styles.scanToggleText}>{hubCamOpen ? 'Tắt Camera' : 'Quét camera'}</Text>
                  </TouchableOpacity>
                </View>

                {hubCamOpen && (
                  <View style={styles.inlineCamWrap}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
                      onBarcodeScanned={handleHubBarcodeScanned}
                    />
                    <View style={styles.camBadge}>
                      <Text style={styles.camBadgeText}>Đưa mã QR / Barcode bao tải (BAG...) vào khung</Text>
                    </View>
                  </View>
                )}

                <TextInput
                  style={styles.input}
                  value={hubScanBagCode}
                  onChangeText={(txt) => {
                    setHubScanBagCode(txt);
                    if (hubScanError) setHubScanError(null);
                    if (hubScanSuccess) setHubScanSuccess(null);
                  }}
                  placeholder="Nhập mã bao (VD: BAG-202612-001) hoặc quét QR..."
                  autoCapitalize="characters"
                />

                {hubScanError && (
                  <View style={styles.errorBanner}>
                    <AlertTriangle size={15} color={COLORS.danger} />
                    <Text style={styles.errorBannerText}>{hubScanError}</Text>
                  </View>
                )}

                {hubScanSuccess && (
                  <View style={styles.successBanner}>
                    <CheckCircle2 size={15} color={COLORS.emerald} />
                    <Text style={styles.successBannerText}>{hubScanSuccess}</Text>
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={styles.inlineRow}>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: '#64748B' }]}
                onPress={() => {
                  setHubCamOpen(false);
                  setHubScanModalOpen(false);
                }}
              >
                <Text style={styles.wideBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: COLORS.emerald }]}
                onPress={() => handleHubScanInbound()}
                disabled={hubScanning}
              >
                {hubScanning ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <PackageCheck size={16} color="#FFFFFF" />
                    <Text style={styles.wideBtnText}>Xác nhận nhập kho</Text>
                  </>
                )}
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
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inboundBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 9,
  },
  errorBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#9F1239', lineHeight: 17 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: COLORS.emeraldSoft,
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 9,
  },
  successBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#065F46', lineHeight: 17 },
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
  inlineCamWrap: {
    height: 180,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    justifyContent: 'flex-end',
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  camBadge: {
    backgroundColor: 'rgba(15,23,42,0.75)',
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  camBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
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
  sectionBox: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  countText: { fontSize: 11, color: COLORS.textMuted, fontWeight: '600' },
  lockTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.secondarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  lockTagText: { fontSize: 10, fontWeight: '800', color: COLORS.secondary },
  lockedWarehouseCard: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 10,
    gap: 2,
  },
  selectedDestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  selectedDestText: { fontSize: 12, fontWeight: '800', color: '#065F46', flex: 1 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
  },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 12 },
  whListBox: { maxHeight: 145, borderWidth: 1, borderColor: '#F1F5F9', borderRadius: RADIUS.sm },
  whRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  whRowActive: { backgroundColor: COLORS.primarySoft },
  whTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  whSub: { fontSize: 11, color: COLORS.textMuted },
  emptyWhText: { textAlign: 'center', fontSize: 12, color: COLORS.textMuted, padding: 12 },
  scanToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  scanToggleText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  draftChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  draftChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  draftChipText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDark },
  driverRow: {
    padding: 12,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  driverRowActive: { backgroundColor: COLORS.secondarySoft, borderColor: COLORS.secondary },
});
