import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import NetInfo from '@react-native-community/netinfo';
import { AlertTriangle, Camera } from 'lucide-react-native';
import { mediaApi, shipperApi } from '../../api/endpoints';
import { enqueueOfflineAction } from '../../services/offlineQueue';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

function showAlert(title: string, message: string, onOk?: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(`${title}\n\n${message}`);
    }
    onOk?.();
    return;
  }
  Alert.alert(title, message, onOk ? [{ text: 'OK', onPress: onOk }] : undefined);
}

const FAILURE_REASONS = [
  'Khách hàng không nghe máy / Thuê bao',
  'Khách hẹn giao lại ngày khác',
  'Sai địa chỉ / Khách từ chối nhận hàng',
  'Thời tiết xấu / Sự cố giao thông',
];

export default function DeliveryFailureScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [reason, setReason] = useState(FAILURE_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [rescheduledDate, setRescheduledDate] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const openCam = async () => {
    if (!camPerm?.granted) {
      const r = await requestCamPerm();
      if (!r.granted) {
        if (Platform.OS === 'web') {
          showAlert('Cần quyền Camera', 'Vui lòng cấp quyền Camera trên trình duyệt để chụp ảnh minh chứng.');
        } else {
          Alert.alert('Cần quyền Camera', 'Mở Cài đặt cấp quyền Camera để chụp ảnh minh chứng.', [
            { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
            { text: 'Đóng' },
          ]);
        }
        return;
      }
    }
    setCameraOpen(true);
  };

  const snapPhoto = async () => {
    if (!cameraRef.current) return;
    const raw = await cameraRef.current.takePictureAsync({ quality: 0.7 });
    if (!raw?.uri) return;
    const comp = await ImageManipulator.manipulateAsync(raw.uri, [{ resize: { width: 960 } }], {
      compress: 0.65,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    setPhotoUri(comp.uri);
    setPhotoBase64(comp.base64 ?? undefined);
    setCameraOpen(false);
  };

  const handleSubmit = async () => {
    if (!code) return;
    setSubmitting(true);
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        await enqueueOfflineAction('DELIVERY_FAILURE', {
          trackingCode: code,
          reason,
          notes: notes.trim() || undefined,
          failureProofPhotoUrl: photoUri,
          rescheduledDate: rescheduledDate.trim() || undefined,
        });
        showAlert('Đã lưu ngoại tuyến', 'Sẽ tự động gửi báo cáo giao thất bại khi có mạng.', () => router.back());
        return;
      }
      let photoUrl: string | undefined;
      if (photoUri) {
        photoUrl = await mediaApi.uploadImageUri(photoUri, 'mobile', photoBase64);
      }
      await shipperApi.reportFailure({
        trackingCode: code,
        reason,
        notes: notes.trim() || undefined,
        failureProofPhotoUrl: photoUrl,
        rescheduledDate: rescheduledDate.trim() || undefined,
      });
      showAlert('Đã ghi nhận', `Đã báo giao thất bại đơn [${code}].`, () => router.replace('/(tabs)/shipper'));
    } catch (err: any) {
      showAlert('Lỗi', err?.response?.data?.message || err?.message || 'Không gửi được báo cáo');
    } finally {
      setSubmitting(false);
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
    >
      <ScreenHeader title="Báo Giao Thất Bại" subtitle={`Mã vận đơn: ${code}`} />

      <View style={styles.card}>
        <Text style={styles.label}>Lý do giao không thành công:</Text>
        {FAILURE_REASONS.map((r) => (
          <TouchableOpacity
            key={r}
            style={[styles.reasonItem, reason === r && styles.reasonActive]}
            onPress={() => setReason(r)}
          >
            <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.label}>Ngày hẹn giao lại (YYYY-MM-DD, tùy chọn)</Text>
        <TextInput style={styles.input} value={rescheduledDate} onChangeText={setRescheduledDate} placeholder="VD: 2026-12-18" />

        <Text style={styles.label}>Ghi chú thêm</Text>
        <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Đã gọi 3 lần không nghe máy..." multiline />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Ảnh minh chứng tại điểm giao (Khuyến nghị)</Text>
        {cameraOpen ? (
          <View style={styles.camBox}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
            <TouchableOpacity style={styles.snapBtn} onPress={snapPhoto}>
              <Text style={styles.snapText}>Chụp ảnh</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.photoTrigger} onPress={openCam}>
            <Camera size={20} color={COLORS.danger} />
            <Text style={styles.photoText}>{photoUri ? 'Chụp lại ảnh' : 'Chụp ảnh minh chứng'}</Text>
          </TouchableOpacity>
        )}
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.preview} /> : null}
      </View>

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <AlertTriangle size={18} color="#FFFFFF" />
            <Text style={styles.submitText}>Xác Nhận Giao Thất Bại</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  reasonItem: { padding: 11, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#F8FAFC' },
  reasonActive: { backgroundColor: COLORS.dangerSoft, borderColor: COLORS.danger },
  reasonText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  reasonTextActive: { color: COLORS.danger, fontWeight: '800' },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  camBox: { height: 210, borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 12 },
  snapBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill },
  snapText: { color: '#FFFFFF', fontWeight: '800' },
  photoTrigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.danger, backgroundColor: COLORS.dangerSoft },
  photoText: { color: COLORS.danger, fontWeight: '800', fontSize: 13 },
  preview: { width: '100%', height: 170, borderRadius: RADIUS.md },
  submitBtn: { backgroundColor: COLORS.danger, borderRadius: RADIUS.md, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
});
