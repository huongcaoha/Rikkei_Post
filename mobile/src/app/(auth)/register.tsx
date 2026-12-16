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
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { authApi } from '../../api/endpoints';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!fullName || !username || !phoneNumber || !email || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền đầy đủ họ tên, SĐT, email, username và mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      await authApi.register({
        fullName: fullName.trim(),
        username: username.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        password,
        roles: ['ROLE_MERCHANT'],
      });
      Alert.alert('Kiểm tra Email', 'Mã OTP 6 số đã được gửi tới email của bạn.', [
        {
          text: 'Nhập OTP ngay',
          onPress: () => router.push({ pathname: '/(auth)/otp', params: { email: email.trim() } }),
        },
      ]);
    } catch (err: any) {
      Alert.alert('Lỗi đăng ký', err?.response?.data?.message || err?.message || 'Không thể đăng ký');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom, 24),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={18} color={COLORS.text} />
          <Text style={styles.backText}>Quay lại đăng nhập</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <Text style={styles.title}>Đăng ký tài khoản Shop</Text>
          <Text style={styles.subtitle}>Tạo vận đơn, ước tính cước tự động và theo dõi COD mọi lúc.</Text>

          <Text style={styles.label}>Họ và tên / Tên Shop</Text>
          <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Shop Thời Trang ABC" />

          <Text style={styles.label}>Tên đăng nhập (Username)</Text>
          <TextInput style={styles.input} value={username} onChangeText={setUsername} autoCapitalize="none" placeholder="shopabc" />

          <Text style={styles.label}>Số điện thoại</Text>
          <TextInput style={styles.input} value={phoneNumber} onChangeText={setPhoneNumber} keyboardType="phone-pad" placeholder="0901234567" />

          <Text style={styles.label}>Email (nhận mã OTP)</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="shop@gmail.com" />

          <Text style={styles.label}>Mật khẩu</Text>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Tối thiểu 6 ký tự" />

          <TouchableOpacity style={styles.btn} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>Đăng ký & Nhận OTP</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, padding: SPACING.xl, paddingTop: 52 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  backText: { fontWeight: '700', color: COLORS.text, fontSize: 14 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginTop: 10, marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
  },
  btn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginTop: 20,
  },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
