import React, { useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronRight,
  Clock,
  Edit3,
  KeyRound,
  LogOut,
  Newspaper,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react-native';
import { userApi } from '../../api/endpoints';
import { saveUserInfo } from '../../api/tokenStorage';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function ProfileScreen() {
  const { user, biometricEnabled, toggleBiometric, expoPushToken, isInternalStaff, logout } = useAuth();
  const insets = useSafeAreaInsets();

  const [editOpen, setEditOpen] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [email, setEmail] = useState(user?.email || '');

  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSaveProfile = async () => {
    if (!fullName.trim() || !phoneNumber.trim() || !email.trim()) {
      Alert.alert('Thiếu thông tin', 'Nhập đầy đủ Họ tên, SĐT và Email.');
      return;
    }
    try {
      const updated = await userApi.updateProfile({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
      });
      await saveUserInfo(updated);
      setEditOpen(false);
      Alert.alert('Thành công', 'Đã cập nhật thông tin tài khoản.');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không cập nhật được hồ sơ');
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || newPassword.length < 6 || newPassword !== confirmPassword) {
      Alert.alert('Chưa hợp lệ', 'Mật khẩu mới tối thiểu 6 ký tự và phải khớp xác nhận.');
      return;
    }
    try {
      await userApi.changePassword({ currentPassword, newPassword, confirmPassword });
      setPwdOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Thành công', 'Đã đổi mật khẩu đăng nhập.');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không đổi được mật khẩu');
    }
  };

  const handleBiometricChange = async (val: boolean) => {
    const ok = await toggleBiometric(val);
    if (!ok) {
      Alert.alert('Không khả dụng', 'Thiết bị chưa hỗ trợ hoặc chưa thiết lập Face ID / Vân tay.');
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 8),
          paddingBottom: getScreenBottomPadding(insets.bottom, 16),
        },
      ]}
    >
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <User size={30} color="#FFFFFF" />
        </View>
        <Text style={styles.name}>{user?.fullName || 'Người dùng'}</Text>
        <Text style={styles.sub}>@{user?.username} • {user?.phoneNumber}</Text>
        <View style={styles.rolesWrap}>
          {(user?.roles || []).map((r) => (
            <View key={r} style={styles.rolePill}>
              <Text style={styles.roleText}>{r}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.settingCard}>
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <ShieldCheck size={18} color={COLORS.secondary} />
            <View>
              <Text style={styles.settingTitle}>Mở khóa Sinh trắc học</Text>
              <Text style={styles.settingSub}>Yêu cầu Face ID / Vân tay khi mở App</Text>
            </View>
          </View>
          <Switch value={biometricEnabled} onValueChange={handleBiometricChange} />
        </View>

        <View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }]}>
          <View style={styles.settingLeft}>
            <Bell size={18} color={COLORS.amber} />
            <View>
              <Text style={styles.settingTitle}>Thông báo đẩy (Push Notification)</Text>
              <Text style={styles.settingSub}>
                {expoPushToken ? 'Đã kết nối thiết bị nhận thông báo' : 'Chỉ hoạt động trên thiết bị di động thật'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.settingCard}>
        {isInternalStaff && (
          <>
            <TouchableOpacity style={styles.navRow} onPress={() => router.push('/attendance/check-in')}>
              <View style={styles.settingLeft}>
                <Clock size={18} color={COLORS.emerald} />
                <Text style={styles.settingTitle}>Chấm công GPS & FaceID</Text>
              </View>
              <ChevronRight size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.navRow, { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }]}
              onPress={() => router.push('/payroll/my')}
            >
              <View style={styles.settingLeft}>
                <Wallet size={18} color={COLORS.secondary} />
                <Text style={styles.settingTitle}>Phiếu lương 3P của tôi</Text>
              </View>
              <ChevronRight size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          </>
        )}
        <TouchableOpacity
          style={[
            styles.navRow,
            isInternalStaff ? { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 } : undefined,
          ]}
          onPress={() => router.push('/notifications')}
        >
          <View style={styles.settingLeft}>
            <Bell size={18} color={COLORS.amber} />
            <Text style={styles.settingTitle}>Trung tâm Thông báo</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navRow, { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }]}
          onPress={() => router.push('/ai/chat')}
        >
          <View style={styles.settingLeft}>
            <Sparkles size={18} color={COLORS.purple} />
            <Text style={styles.settingTitle}>Trợ lý AI Rikkei Post (RAG)</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navRow, { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }]}
          onPress={() => router.push('/public/news')}
        >
          <View style={styles.settingLeft}>
            <Newspaper size={18} color={COLORS.primary} />
            <Text style={styles.settingTitle}>Tin tức & Chính sách Rikkei Post</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      <View style={styles.settingCard}>
        <TouchableOpacity
          style={styles.navRow}
          onPress={() => {
            setFullName(user?.fullName || '');
            setPhoneNumber(user?.phoneNumber || '');
            setEmail(user?.email || '');
            setEditOpen(true);
          }}
        >
          <View style={styles.settingLeft}>
            <Edit3 size={18} color={COLORS.secondary} />
            <Text style={styles.settingTitle}>Chỉnh sửa thông tin cá nhân</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navRow, { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12 }]}
          onPress={() => setPwdOpen(true)}
        >
          <View style={styles.settingLeft}>
            <KeyRound size={18} color={COLORS.amber} />
            <Text style={styles.settingTitle}>Đổi mật khẩu</Text>
          </View>
          <ChevronRight size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <LogOut size={18} color="#FFFFFF" />
        <Text style={styles.logoutText}>Đăng xuất khỏi thiết bị</Text>
      </TouchableOpacity>

      <Modal visible={editOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Cập Nhật Hồ Sơ Cá Nhân</Text>
            <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Họ và tên" />
            <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} placeholder="Số điện thoại" keyboardType="phone-pad" />
            <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" />
            <View style={styles.modalRow}>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: '#64748B' }]} onPress={() => setEditOpen(false)}>
                <Text style={styles.mBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: COLORS.primary }]} onPress={handleSaveProfile}>
                <Text style={styles.mBtnText}>Lưu thay đổi</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={pwdOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Đổi Mật Khẩu</Text>
            <TextInput style={styles.input} value={currentPassword} onChangeText={setCurrentPassword} placeholder="Mật khẩu hiện tại" secureTextEntry />
            <TextInput style={styles.input} value={newPassword} onChangeText={setNewPassword} placeholder="Mật khẩu mới (>= 6 ký tự)" secureTextEntry />
            <TextInput style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Nhập lại mật khẩu mới" secureTextEntry />
            <View style={styles.modalRow}>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: '#64748B' }]} onPress={() => setPwdOpen(false)}>
                <Text style={styles.mBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.mBtn, { backgroundColor: COLORS.secondary }]} onPress={handleChangePassword}>
                <Text style={styles.mBtnText}>Cập nhật mật khẩu</Text>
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
  content: { padding: SPACING.lg, paddingTop: 52, gap: 14 },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  name: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  rolesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, justifyContent: 'center' },
  rolePill: { backgroundColor: COLORS.secondarySoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill },
  roleText: { fontSize: 11, fontWeight: '800', color: COLORS.secondary },
  settingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  settingTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  settingSub: { fontSize: 11, color: COLORS.textMuted },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoutBtn: {
    backgroundColor: COLORS.danger,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  modalRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  mBtn: { flex: 1, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center' },
  mBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
