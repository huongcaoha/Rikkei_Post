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
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar, Camera, FileCheck2 } from 'lucide-react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage, uploadMediaImage } from '../../services/api';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

function showAlert(title: string, msg: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n\n${msg}`);
    return;
  }
  Alert.alert(title, msg);
}

export default function DriverRegisterScreen() {
  const insets = useSafeAreaInsets();
  const { registerInstantDriver } = useAuth();

  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');

  const [citizenId, setCitizenId] = useState('');
  const [dobDate, setDobDate] = useState<Date>(() => new Date(1996, 4, 15));
  const [showDobPicker, setShowDobPicker] = useState(false);
  const [permanentAddress, setPermanentAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  const [driverLicenseNumber, setDriverLicenseNumber] = useState('');
  const [driverLicenseClass, setDriverLicenseClass] = useState('A1');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehicleBrand, setVehicleBrand] = useState('');

  const [idCardFrontUrl, setIdCardFrontUrl] = useState('');
  const [idCardBackUrl, setIdCardBackUrl] = useState('');
  const [driverLicenseUrl, setDriverLicenseUrl] = useState('');
  const [criminalRecordUrl, setCriminalRecordUrl] = useState('');

  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pickDocumentImage = async (
    label: string,
    setter: (val: string) => void
  ) => {
    if (uploadingDoc !== null) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        showAlert('Cần quyền thư viện ảnh', `Hãy cấp quyền để chọn ảnh ${label}.`);
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
        exif: false,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        const asset = result.assets[0];
        setUploadingDoc(label);
        try {
          const cloudUrl = await uploadMediaImage(
            asset.uri,
            'driver-docs',
            true,
            asset.base64
          );
          setter(cloudUrl);
        } catch (uploadErr) {
          showAlert(
            'Tải ảnh lên Cloudinary thất bại',
            extractApiErrorMessage(uploadErr, `Không thể tải ảnh ${label} lên Cloudinary.`)
          );
        } finally {
          setUploadingDoc(null);
        }
      }
    } catch {
      showAlert('Thông báo', 'Không thể mở thư viện ảnh, bạn có thể nhập URL ảnh trực tiếp.');
    }
  };

  const formatIsoDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const formatDisplayDate = (d: Date) => {
    const day = String(d.getDate()).padStart(2, '0');
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const y = d.getFullYear();
    return `${day}/${m}/${y}`;
  };

  const handleDobChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS !== 'ios') {
      setShowDobPicker(false);
    }
    if (selected) {
      setDobDate(selected);
    }
  };

  const handleSubmit = async () => {
    if (
      !password ||
      !fullName.trim() ||
      !phoneNumber.trim() ||
      !email.trim() ||
      !citizenId.trim() ||
      !permanentAddress.trim() ||
      !emergencyContactName.trim() ||
      !emergencyContactPhone.trim() ||
      !driverLicenseNumber.trim() ||
      !vehiclePlate.trim() ||
      !vehicleBrand.trim()
    ) {
      showAlert('Thiếu thông tin', 'Vui lòng điền đầy đủ thông tin tài khoản, CCCD, GPLX và phương tiện.');
      return;
    }

    const cleanPhone = phoneNumber.trim();
    setSubmitting(true);
    try {
      await registerInstantDriver({
        username: cleanPhone,
        password,
        fullName: fullName.trim(),
        phoneNumber: cleanPhone,
        email: email.trim(),
        citizenId: citizenId.trim(),
        dateOfBirth: formatIsoDate(dobDate),
        permanentAddress: permanentAddress.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        driverLicenseNumber: driverLicenseNumber.trim(),
        driverLicenseClass: driverLicenseClass.trim() || 'A1',
        vehiclePlate: vehiclePlate.trim().toUpperCase(),
        vehicleBrand: vehicleBrand.trim(),
        idCardFrontUrl: idCardFrontUrl.trim() || undefined,
        idCardBackUrl: idCardBackUrl.trim() || undefined,
        driverLicenseUrl: driverLicenseUrl.trim() || undefined,
        criminalRecordUrl: criminalRecordUrl.trim() || undefined,
      });

      showAlert(
        'Nộp hồ sơ thành công',
        'Hồ sơ tài xế Hỏa tốc đang chờ văn phòng xét duyệt (PENDING_APPROVAL).'
      );
      router.replace('/(auth)/pending-approval');
    } catch (err) {
      showAlert(
        'Đăng ký thất bại',
        extractApiErrorMessage(err, 'Không thể gửi hồ sơ đăng ký tài xế.')
      );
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
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom, 32),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <ArrowLeft size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Đăng ký Tài xế Hỏa tốc</Text>
            <Text style={styles.subtitle}>
              Hồ sơ sẽ được Bưu cục/Admin xét duyệt trước khi mở Radar nhận đơn
            </Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>1. Thông tin Tài khoản (Đăng nhập bằng SĐT)</Text>
          <Field label="Số điện thoại (Tên đăng nhập) *" value={phoneNumber} onChangeText={setPhoneNumber} placeholder="0901234567" keyboardType="phone-pad" />
          <Field label="Mật khẩu *" value={password} onChangeText={setPassword} placeholder="Tối thiểu 6 ký tự" secureTextEntry />
          <Field label="Họ và tên *" value={fullName} onChangeText={setFullName} placeholder="Nguyễn Văn Tài" />
          <Field label="Email *" value={email} onChangeText={setEmail} placeholder="taixe@gmail.com" autoCapitalize="none" keyboardType="email-address" />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>2. Sơ yếu lý lịch (CCCD & Liên hệ)</Text>
          <Field label="Số CCCD / CMND *" value={citizenId} onChangeText={setCitizenId} placeholder="001096012345" keyboardType="number-pad" />
          <View style={styles.fieldWrap}>
            <Text style={styles.label}>Ngày sinh *</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                value={formatIsoDate(dobDate)}
                max={formatIsoDate(new Date())}
                onChange={(e) => {
                  if (e.target.value) {
                    const [y, m, d] = e.target.value.split('-').map(Number);
                    setDobDate(new Date(y, m - 1, d));
                  }
                }}
                style={{
                  height: 42,
                  padding: '0 12px',
                  borderRadius: 8,
                  border: `1px solid ${COLORS.border}`,
                  backgroundColor: '#F8FAFC',
                  fontSize: 14,
                  color: COLORS.text,
                }}
              />
            ) : (
              <>
                <TouchableOpacity
                  style={styles.datePickerBtn}
                  onPress={() => setShowDobPicker((prev) => !prev)}
                >
                  <Calendar size={18} color={COLORS.primary} />
                  <Text style={styles.datePickerText}>{formatDisplayDate(dobDate)}</Text>
                </TouchableOpacity>
                {showDobPicker && (
                  <DateTimePicker
                    value={dobDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    maximumDate={new Date()}
                    minimumDate={new Date(1950, 0, 1)}
                    onChange={handleDobChange}
                  />
                )}
              </>
            )}
          </View>
          <Field label="Địa chỉ thường trú *" value={permanentAddress} onChangeText={setPermanentAddress} placeholder="Số 12, Cầu Giấy, Hà Nội" />
          <Field label="Người liên hệ khẩn cấp *" value={emergencyContactName} onChangeText={setEmergencyContactName} placeholder="Nguyễn Thị Lan" />
          <Field label="SĐT liên hệ khẩn cấp *" value={emergencyContactPhone} onChangeText={setEmergencyContactPhone} placeholder="0987654321" keyboardType="phone-pad" />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>3. Giấy phép lái xe & Phương tiện</Text>
          <Field label="Số GPLX *" value={driverLicenseNumber} onChangeText={setDriverLicenseNumber} placeholder="010123456789" />
          <Field label="Hạng GPLX *" value={driverLicenseClass} onChangeText={setDriverLicenseClass} placeholder="A1 / A2 / B2" />
          <Field label="Biển số xe *" value={vehiclePlate} onChangeText={setVehiclePlate} placeholder="29A1-12345" autoCapitalize="characters" />
          <Field label="Hãng / Dòng xe *" value={vehicleBrand} onChangeText={setVehicleBrand} placeholder="Honda Wave Alpha" />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>4. Ảnh giấy tờ xác minh</Text>
          <DocInput
            label="Ảnh CCCD mặt trước"
            value={idCardFrontUrl}
            onChangeText={setIdCardFrontUrl}
            onPick={() => pickDocumentImage('CCCD mặt trước', setIdCardFrontUrl)}
            disabled={uploadingDoc !== null}
            isUploading={uploadingDoc === 'CCCD mặt trước'}
          />
          <DocInput
            label="Ảnh CCCD mặt sau"
            value={idCardBackUrl}
            onChangeText={setIdCardBackUrl}
            onPick={() => pickDocumentImage('CCCD mặt sau', setIdCardBackUrl)}
            disabled={uploadingDoc !== null}
            isUploading={uploadingDoc === 'CCCD mặt sau'}
          />
          <DocInput
            label="Ảnh Giấy phép lái xe"
            value={driverLicenseUrl}
            onChangeText={setDriverLicenseUrl}
            onPick={() => pickDocumentImage('GPLX', setDriverLicenseUrl)}
            disabled={uploadingDoc !== null}
            isUploading={uploadingDoc === 'GPLX'}
          />
          <DocInput
            label="Ảnh Lý lịch tư pháp (tuỳ chọn)"
            value={criminalRecordUrl}
            onChangeText={setCriminalRecordUrl}
            onPick={() => pickDocumentImage('Lý lịch tư pháp', setCriminalRecordUrl)}
            disabled={uploadingDoc !== null}
            isUploading={uploadingDoc === 'Lý lịch tư pháp'}
          />
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, (submitting || uploadingDoc !== null) && styles.btnDisabled]}
          onPress={handleSubmit}
          disabled={submitting || uploadingDoc !== null}
        >
          {submitting || uploadingDoc !== null ? (
            <View style={styles.submitRow}>
              <ActivityIndicator color="#FFFFFF" />
              {uploadingDoc && (
                <Text style={styles.submitText}>Đang tải {uploadingDoc} lên Cloudinary...</Text>
              )}
            </View>
          ) : (
            <View style={styles.submitRow}>
              <FileCheck2 size={18} color="#FFFFFF" />
              <Text style={styles.submitText}>Gửi hồ sơ xét duyệt</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Field: React.FC<{
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'phone-pad' | 'email-address' | 'number-pad';
}> = ({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize = 'sentences',
  keyboardType = 'default',
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={COLORS.textLight}
      secureTextEntry={secureTextEntry}
      autoCapitalize={autoCapitalize}
      keyboardType={keyboardType}
    />
  </View>
);

const DocInput: React.FC<{
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  onPick: () => void;
  disabled?: boolean;
  isUploading?: boolean;
}> = ({ label, value, onChangeText, onPick, disabled = false, isUploading = false }) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.docRow}>
      <TextInput
        style={[styles.input, { flex: 1 }]}
        value={value}
        onChangeText={onChangeText}
        placeholder="Dán URL hoặc chọn ảnh"
        placeholderTextColor={COLORS.textLight}
        autoCapitalize="none"
      />
      <TouchableOpacity
        style={[styles.pickBtn, disabled && styles.btnDisabled]}
        onPress={onPick}
        disabled={disabled}
      >
        {isUploading ? (
          <ActivityIndicator size="small" color={COLORS.secondary} />
        ) : (
          <Camera size={16} color={COLORS.secondary} />
        )}
        <Text style={styles.pickBtnText}>{isUploading ? 'Đang tải...' : 'Chọn ảnh'}</Text>
      </TouchableOpacity>
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    maxWidth: 280,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  fieldWrap: {
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    height: 42,
    backgroundColor: '#F8FAFC',
  },
  datePickerText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.secondarySoft,
  },
  pickBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondary,
  },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
