import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Phone, PlusCircle, Search, UserPlus } from 'lucide-react-native';
import { locationApi, staffApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Province, StaffUser, Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const ROLE_FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ROLE_SHIPPER', label: 'Bưu tá' },
  { key: 'ROLE_TRUCK_DRIVER', label: 'Tài xế' },
  { key: 'ROLE_WAREHOUSE_STAFF', label: 'NV Kho' },
  { key: 'ROLE_POST_OFFICE_MANAGER', label: 'QL Bưu cục' },
];

export default function StaffManagementScreen() {
  const { user, isAdmin } = useAuth();
  const insets = useSafeAreaInsets();
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modal tạo nhân sự
  const [createOpen, setCreateOpen] = useState(false);
  const [assignableRoles, setAssignableRoles] = useState<string[]>(['ROLE_SHIPPER', 'ROLE_WAREHOUSE_STAFF', 'ROLE_TRUCK_DRIVER']);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('ROLE_SHIPPER');
  const [assignedPostOfficeId, setAssignedPostOfficeId] = useState<number | undefined>(
    user?.assignedPostOfficeId
  );
  const [managedProvinceId, setManagedProvinceId] = useState<number | undefined>(
    user?.managedProvinceId
  );

  const isPostOfficeLocked = Boolean(
    user?.assignedPostOfficeId && !isAdmin && !user?.roles?.includes('ROLE_BRANCH_MANAGER')
  );

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      const [list, roles, whList, provList] = await Promise.all([
        staffApi.getStaffList(roleFilter !== 'ALL' ? roleFilter : undefined),
        staffApi.getAssignableRoles().catch((): string[] => []),
        (isAdmin
          ? locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses())
          : locationApi.getWarehouses(user?.managedProvinceId)
        ).catch((): Warehouse[] => []),
        locationApi.getProvinces().catch((): Province[] => []),
      ]);
      setStaff(list || []);
      setWarehouses(whList || []);
      setProvinces(provList || []);
      if (roles?.length) {
        setAssignableRoles(roles);
        setSelectedRole((prev) => (roles.includes(prev) ? prev : roles[0]));
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải danh sách nhân sự.';
      setStaff([]);
      setLoadError(msg);
      Alert.alert('Lỗi tải nhân sự', msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [roleFilter, isAdmin, user?.managedProvinceId]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const openCreateStaffModal = () => {
    setAssignedPostOfficeId(user?.assignedPostOfficeId ?? warehouses[0]?.id);
    setManagedProvinceId(user?.managedProvinceId ?? provinces[0]?.id);
    setCreateOpen(true);
  };

  const handleToggleActive = async (member: StaffUser, nextVal: boolean) => {
    if (!isAdmin) return;
    try {
      await staffApi.updateStaff(member.id, { isActive: nextVal });
      setStaff((prev) => prev.map((s) => (s.id === member.id ? { ...s, isActive: nextVal } : s)));
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể cập nhật trạng thái nhân sự');
    }
  };

  const handleCreate = async () => {
    if (!fullName.trim() || !username.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Nhập họ tên, username và mật khẩu.');
      return;
    }
    const effectivePostOfficeId = isPostOfficeLocked ? user?.assignedPostOfficeId : assignedPostOfficeId;
    try {
      await staffApi.createStaff({
        fullName: fullName.trim(),
        username: username.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
        password,
        role: selectedRole,
        roles: [selectedRole],
        assignedPostOfficeId:
          selectedRole === 'ROLE_BRANCH_MANAGER' ? undefined : effectivePostOfficeId,
        managedProvinceId:
          selectedRole === 'ROLE_BRANCH_MANAGER'
            ? managedProvinceId
            : user?.managedProvinceId,
      });
      setCreateOpen(false);
      setFullName('');
      setUsername('');
      setPhoneNumber('');
      setEmail('');
      setPassword('');
      loadData();
      Alert.alert('Thành công', 'Đã tạo tài khoản nhân sự mới.');
    } catch (err: any) {
      Alert.alert('Không thể tạo', err?.response?.data?.message || err?.message || 'Lỗi tạo nhân sự');
    }
  };

  const filtered = staff.filter((s) => {
    if (!search.trim()) return true;
    const kw = search.toLowerCase();
    return (
      s.fullName?.toLowerCase().includes(kw) ||
      s.username?.toLowerCase().includes(kw) ||
      (s.phoneNumber || '').includes(kw)
    );
  });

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
        title="Nhân Sự Bưu Cục"
        subtitle={`${filtered.length} nhân viên trong phạm vi quản lý`}
        rightSlot={
          <TouchableOpacity style={styles.addBtn} onPress={openCreateStaffModal}>
            <PlusCircle size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Thêm</Text>
          </TouchableOpacity>
        }
      />

      {loadError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{loadError}</Text>
        </View>
      )}

      <View style={styles.searchBox}>
        <Search size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm theo tên, username hoặc SĐT..."
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
        <View style={styles.filterRow}>
          {ROLE_FILTERS.map((rf) => (
            <TouchableOpacity
              key={rf.key}
              style={[styles.chip, roleFilter === rf.key && styles.chipActive]}
              onPress={() => setRoleFilter(rf.key)}
            >
              <Text style={[styles.chipText, roleFilter === rf.key && styles.chipTextActive]}>{rf.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        filtered.map((m) => (
          <View key={m.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{m.fullName}</Text>
                <Text style={styles.sub}>
                  @{m.username} {m.postOfficeName ? `• ${m.postOfficeName}` : ''}
                </Text>
              </View>
              {isAdmin ? (
                <Switch value={m.isActive} onValueChange={(v) => handleToggleActive(m, v)} />
              ) : (
                <View style={[styles.statusBadge, { backgroundColor: m.isActive ? COLORS.emeraldSoft : COLORS.dangerSoft }]}>
                  <Text style={[styles.statusBadgeText, { color: m.isActive ? COLORS.emerald : COLORS.danger }]}>
                    {m.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.rolesWrap}>
              {(m.roles || []).map((r) => (
                <View key={r} style={styles.rolePill}>
                  <Text style={styles.roleText}>{r}</Text>
                </View>
              ))}
            </View>

            {m.phoneNumber ? (
              <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL(`tel:${m.phoneNumber}`)}>
                <Phone size={14} color={COLORS.secondary} />
                <Text style={styles.callText}>Gọi {m.phoneNumber}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))
      )}

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <UserPlus size={20} color={COLORS.primary} />
              <Text style={styles.modalTitle}>Thêm Nhân Sự Mới</Text>
            </View>
            <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Họ và tên" />
            <TextInput style={styles.input} value={username} onChangeText={setUsername} placeholder="Tên đăng nhập" autoCapitalize="none" />
            <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} placeholder="Số điện thoại" keyboardType="phone-pad" />
            <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" keyboardType="email-address" />
            <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Mật khẩu" secureTextEntry />

            <Text style={styles.label}>Vai trò phân công:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {assignableRoles.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.chip, selectedRole === r && styles.chipActive]}
                    onPress={() => setSelectedRole(r)}
                  >
                    <Text style={[styles.chipText, selectedRole === r && styles.chipTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {selectedRole === 'ROLE_BRANCH_MANAGER' && isAdmin ? (
              <>
                <Text style={styles.label}>Tỉnh / Thành quản lý:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {provinces.map((p) => (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.chip, managedProvinceId === p.id && styles.chipActive]}
                        onPress={() => setManagedProvinceId(p.id)}
                      >
                        <Text style={[styles.chipText, managedProvinceId === p.id && styles.chipTextActive]}>{p.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : (
              <>
                <Text style={styles.label}>Bưu cục / Kho làm việc:</Text>
                {isPostOfficeLocked ? (
                  <View style={styles.lockedBox}>
                    <Text style={styles.lockedBoxText}>
                      {user?.postOfficeName ||
                        warehouses.find((w) => w.id === user?.assignedPostOfficeId)?.name ||
                        `Bưu cục #${user?.assignedPostOfficeId}`}
                    </Text>
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 38 }}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {warehouses.map((w) => (
                        <TouchableOpacity
                          key={w.id}
                          style={[styles.chip, assignedPostOfficeId === w.id && styles.chipActive]}
                          onPress={() => setAssignedPostOfficeId(w.id)}
                        >
                          <Text style={[styles.chipText, assignedPostOfficeId === w.id && styles.chipTextActive]}>
                            {w.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </>
            )}

            <View style={styles.inlineRow}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setCreateOpen(false)}>
                <Text style={styles.wideBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.primary }]} onPress={handleCreate}>
                <Text style={styles.wideBtnText}>Tạo nhân sự</Text>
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
  searchBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },
  filterRow: { flexDirection: 'row', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  rolesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rolePill: { backgroundColor: COLORS.secondarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  roleText: { fontSize: 10, fontWeight: '800', color: COLORS.secondary },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  callText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 8 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  inlineRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  wideBtn: { flex: 1, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center' },
  wideBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  errorBanner: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FECDD3',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  errorBannerText: { color: '#9F1239', fontSize: 12, fontWeight: '700' },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  lockedBox: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  lockedBoxText: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
});
