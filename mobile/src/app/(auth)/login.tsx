import React, { useState } from 'react';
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
import { Link, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Package, Search } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function LoginScreen() {
  const { loginWithCredentials } = useAuth();
  const insets = useSafeAreaInsets();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên đăng nhập / SĐT / Email và mật khẩu.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithCredentials(identifier.trim(), password);
      router.replace('/(tabs)/dashboard');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Đăng nhập thất bại. Vui lòng thử lại.';
      Alert.alert('Không thể đăng nhập', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 12),
            paddingBottom: getScreenBottomPadding(insets.bottom, 20),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBox}>
          <View style={styles.logoBadge}>
            <Package size={36} color="#FFFFFF" />
          </View>
          <Text style={styles.brandTitle}>Rikkei Post</Text>
          <Text style={styles.brandSub}>Chuyển phát thông minh • Android & iOS</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Đăng nhập hệ thống</Text>
          <Text style={styles.cardSub}>Dùng chung tài khoản Shop, Shipper, Tài xế hoặc Quản lý Bưu cục</Text>

          <Text style={styles.label}>Tên đăng nhập / SĐT / Email</Text>
          <TextInput
            style={styles.input}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="Ví dụ: shipper01 hoặc shop@gmail.com"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Nhập mật khẩu"
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.primaryBtn, submitting && styles.disabledBtn]}
            onPress={handleLogin}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Đăng nhập</Text>
            )}
          </TouchableOpacity>

          <View style={styles.linksRow}>
            <Link href="/(auth)/register" asChild>
              <TouchableOpacity>
                <Text style={styles.linkText}>Đăng ký tài khoản Shop mới</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>

        <TouchableOpacity
          style={styles.trackPublicBtn}
          onPress={() => router.push('/(tabs)/track')}
        >
          <Search size={16} color={COLORS.secondary} />
          <Text style={styles.trackPublicText}>Tra cứu hành trình đơn hàng không cần đăng nhập</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.trackPublicBtn, { marginTop: 10, backgroundColor: '#FFF7ED' }]}
          onPress={() => router.push('/public/news')}
        >
          <Text style={[styles.trackPublicText, { color: COLORS.amber }]}>Tin tức & Chính sách Rikkei Post</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  brandBox: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBadge: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.text,
  },
  brandSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
  },
  cardSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    color: COLORS.text,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  disabledBtn: {
    opacity: 0.7,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  linksRow: {
    alignItems: 'center',
    marginTop: 16,
  },
  linkText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  trackPublicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 22,
    paddingVertical: 12,
    backgroundColor: COLORS.secondarySoft,
    borderRadius: RADIUS.md,
  },
  trackPublicText: {
    color: COLORS.secondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
