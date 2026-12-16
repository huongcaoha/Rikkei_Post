import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function VerifyOtpScreen() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const { completeSessionFromAuth } = useAuth();
  const insets = useSafeAreaInsets();
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    if (!email || otp.trim().length < 6) {
      Alert.alert('Mã không hợp lệ', 'Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    setLoading(true);
    try {
      const authRes = await authApi.verifyOtp(email, otp.trim());
      await completeSessionFromAuth(authRes);
      router.replace('/(tabs)/dashboard');
    } catch (err: any) {
      Alert.alert('Xác thực thất bại', err?.response?.data?.message || err?.message || 'Sai mã OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) return;
    try {
      await authApi.resendOtp(email);
      Alert.alert('Đã gửi lại', 'Mã OTP mới vừa được gửi tới email ' + email);
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể gửi lại mã');
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: getScreenTopPadding(insets.top, 8),
          paddingBottom: getScreenBottomPadding(insets.bottom, 16),
        },
      ]}
    >
      <View style={styles.card}>
        <Text style={styles.title}>Kích hoạt tài khoản OTP</Text>
        <Text style={styles.desc}>Nhập mã 6 số đã gửi đến: {email}</Text>
        <TextInput
          style={styles.otpInput}
          value={otp}
          onChangeText={setOtp}
          maxLength={6}
          keyboardType="number-pad"
          placeholder="000000"
        />
        <TouchableOpacity style={styles.btn} onPress={handleVerify} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>Xác nhận kích hoạt</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.resendBtn} onPress={handleResend}>
          <Text style={styles.resendText}>Gửi lại mã OTP</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: SPACING.xl, backgroundColor: COLORS.bg },
  card: {
    backgroundColor: COLORS.surface,
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  desc: { fontSize: 13, color: COLORS.textMuted, marginTop: 6, marginBottom: 16 },
  otpInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 8,
    paddingVertical: 12,
    marginBottom: 16,
  },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  resendBtn: { marginTop: 14, alignItems: 'center' },
  resendText: { color: COLORS.secondary, fontWeight: '700', fontSize: 13 },
});
