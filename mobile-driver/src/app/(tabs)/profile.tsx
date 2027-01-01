import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bike, CreditCard, LogOut, ShieldCheck, Star, User } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { getMyProfile } from '../../services/api';
import { APPROVAL_META, COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { EmployeeProfileDto } from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function DriverProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [profile, setProfile] = useState<EmployeeProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const data = await getMyProfile();
      setProfile(data);
    } catch {
      // Keep fallback from AuthResponse
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleLogout = async () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi ứng dụng Tài xế?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const approvalKey = profile?.approvalStatus || user?.approvalStatus || 'APPROVED';
  const badge = APPROVAL_META[approvalKey] || APPROVAL_META.APPROVED;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      contentContainerStyle={[
        styles.container,
        {
          paddingTop: getScreenTopPadding(insets.top, 8),
          paddingBottom: getScreenBottomPadding(insets.bottom),
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadProfile();
          }}
        />
      }
    >
      <View style={styles.headerCard}>
        <View style={styles.avatarCircle}>
          {profile?.avatarUrl || user?.avatarUrl ? (
            <Image
              source={{ uri: (profile?.avatarUrl || user?.avatarUrl) as string }}
              style={styles.avatarImage}
            />
          ) : (
            <User size={34} color={COLORS.primary} />
          )}
        </View>
        <Text style={styles.fullName}>{profile?.fullName || user?.fullName || 'Tài xế'}</Text>
        <Text style={styles.username}>
          @{profile?.username || user?.username} • {profile?.phoneNumber || user?.phoneNumber || ''}
        </Text>
        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
          <ShieldCheck size={14} color={badge.color} />
          <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 20 }} />
      ) : (
        <>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <CreditCard size={18} color={COLORS.secondary} />
              <Text style={styles.cardTitle}>Thông tin Cá nhân (EmployeeProfile)</Text>
            </View>
            <InfoRow label="Số CCCD / CMND" value={profile?.citizenId} />
            <InfoRow label="Ngày sinh" value={profile?.dateOfBirth} />
            <InfoRow label="Địa chỉ thường trú" value={profile?.permanentAddress} />
            <InfoRow label="Email" value={profile?.email || user?.email} />
            <InfoRow label="Liên hệ khẩn cấp" value={profile?.emergencyContactName} />
            <InfoRow label="SĐT khẩn cấp" value={profile?.emergencyContactPhone} />
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Bike size={18} color={COLORS.primary} />
              <Text style={styles.cardTitle}>Giấy phép & Phương tiện</Text>
            </View>
            <InfoRow label="Số GPLX" value={profile?.driverLicenseNumber} />
            <InfoRow label="Hạng GPLX" value={profile?.driverLicenseClass} />
            <InfoRow label="Biển số xe" value={profile?.vehiclePlate} />
            <InfoRow label="Hãng / Dòng xe" value={profile?.vehicleBrand} />
          </View>
        </>
      )}

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Star size={18} color="#D97706" fill="#F59E0B" />
          <Text style={styles.cardTitle}>Đánh giá &amp; Hạn mức nhận đơn</Text>
        </View>
        <InfoRow
          label="Điểm đánh giá trung bình"
          value={`⭐ ${(user?.driverAverageRating ?? 5).toFixed(1)} / 5.0 sao (${user?.driverRatingCount ?? 0} đơn hoàn tất)`}
        />
        <InfoRow
          label="Đơn Hỏa tốc tối đa đồng thời"
          value={`${user?.maxActiveInstantOrdersPerDriver ?? 1} đơn`}
        />
        <Text style={styles.ratingNoteText}>
          Đơn không có đánh giá thủ công tự động đạt 5★. Tài xế có điểm trung bình cao sẽ được ưu tiên bắn đơn trước.
        </Text>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <LogOut size={18} color="#FFFFFF" />
        <Text style={styles.logoutText}>Đăng xuất tài khoản</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const InfoRow: React.FC<{ label: string; value?: string | null }> = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value || 'Chưa cập nhật'}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  headerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 6,
  },
  avatarCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#E2E8F0',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  fullName: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
  },
  username: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    marginTop: 4,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  infoLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '700',
    textAlign: 'right',
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.danger,
    marginTop: 6,
  },
  logoutText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  ratingNoteText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    lineHeight: 16,
  },
});
