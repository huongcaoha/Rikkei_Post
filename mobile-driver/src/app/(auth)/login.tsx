import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bike, Lock, UserCheck } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../services/api';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function DriverLoginScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ identifier?: string }>();
  const { loginWithCredentials, logout, clearPendingGate } = useAuth();
  const [identifier, setIdentifier] = useState(
    typeof params.identifier === 'string' ? params.identifier : ''
  );
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof params.identifier === 'string' && params.identifier.trim().length > 0) {
      setIdentifier(params.identifier.trim());
    }
  }, [params.identifier]);

  const handleLogin = async () => {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      setErrorMsg('Vui lòng nhập tên đăng nhập / SĐT và mật khẩu.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const auth = await loginWithCredentials(cleanId, password);
      if (auth.approvalStatus && auth.approvalStatus !== 'APPROVED') {
        router.replace('/(auth)/pending-approval');
        return;
      }
      if (!auth.roles?.includes('ROLE_INSTANT_DRIVER')) {
        await logout();
        Alert.alert(
          'Sai loại tài khoản',
          'Ứng dụng này dành riêng cho Tài xế Giao hàng Hỏa tốc (ROLE_INSTANT_DRIVER).'
        );
        return;
      }
      await clearPendingGate();
      router.replace('/(tabs)/radar');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Đăng nhập thất bại. Vui lòng kiểm tra thông tin.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 24),
            paddingBottom: getScreenBottomPadding(insets.bottom),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBox}>
          <View style={styles.logoCircle}>
            <Bike size={34} color="#FFFFFF" />
          </View>
          <Text style={styles.brandTitle}>Rikkei Post Driver</Text>
          <Text style={styles.brandSubtitle}>
            Đối tác Giao hàng Hỏa tốc (Instant Delivery)
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Đăng nhập Tài xế</Text>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <Text style={styles.label}>Số điện thoại (hoặc Email)</Text>
          <View style={styles.inputRow}>
            <UserCheck size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              placeholder="VD: 0901234567"
              placeholderTextColor={COLORS.textLight}
              autoCapitalize="none"
              keyboardType="phone-pad"
              value={identifier}
              onChangeText={setIdentifier}
            />
          </View>

          <Text style={styles.label}>Mật khẩu</Text>
          <View style={styles.inputRow}>
            <Lock size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              placeholder="Nhập mật khẩu"
              placeholderTextColor={COLORS.textLight}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && styles.btnDisabled]}
            onPress={handleLogin}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Đăng nhập & Bắt đầu chạy</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footerCard}>
          <Text style={styles.footerText}>Chưa có tài khoản Tài xế Hỏa tốc?</Text>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => router.push('/(auth)/register')}
          >
            <Text style={styles.secondaryBtnText}>Đăng ký & Nộp hồ sơ (CCCD / GPLX)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkBtn}
            onPress={() => router.push('/(auth)/pending-approval')}
          >
            <Text style={styles.linkText}>Tra cứu trạng thái duyệt hồ sơ</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    justifyContent: 'center',
    gap: 20,
  },
  brandBox: {
    alignItems: 'center',
    gap: 8,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
  },
  brandSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 4,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 4,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
    height: 46,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  footerCard: {
    alignItems: 'center',
    gap: 10,
  },
  footerText: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  secondaryBtn: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  linkBtn: {
    paddingVertical: 6,
  },
  linkText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
