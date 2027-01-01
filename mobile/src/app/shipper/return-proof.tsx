import React, { useEffect, useRef, useState } from 'react';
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
import * as Location from 'expo-location';
import * as ImageManipulator from 'expo-image-manipulator';
import { Camera, CheckCircle2 } from 'lucide-react-native';
import { mediaApi, shipperApi } from '../../api/endpoints';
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

export default function ReturnProofScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [receiverName, setReceiverName] = useState('');
  const [notes, setNotes] = useState('');
  const [gps, setGps] = useState<{ lat?: number; lng?: number }>({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => (status === 'granted' ? Location.getCurrentPositionAsync({}) : null))
      .then((pos) => pos && setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude }))
      .catch(() => {});
  }, []);

  const openCam = async () => {
    if (!camPerm?.granted) {
      const r = await requestCamPerm();
      if (!r.granted) {
        if (Platform.OS === 'web') {
          showAlert('Cần quyền Camera', 'Vui lòng cấp quyền Camera trên trình duyệt để chụp ảnh hoàn trả Shop.');
        } else {
          Alert.alert('Cần quyền Camera', 'Cấp quyền Camera trong Cài đặt để chụp ảnh hoàn trả Shop.', [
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

  const handleCompleteReturn = async () => {
    if (!code) return;
    if (!photoUri) {
      showAlert('Thiếu ảnh hoàn hàng', 'Bắt buộc chụp ảnh bàn giao hàng hoàn tại Shop.');
      return;
    }
    setSubmitting(true);
    try {
      const url = await mediaApi.uploadImageUri(photoUri, 'return', photoBase64);
      await shipperApi.completeReturn({
        trackingCode: code,
        proofPhotoUrl: url,
        receiverName: receiverName.trim() || undefined,
        notes: notes.trim() || undefined,
        latitude: gps.lat,
        longitude: gps.lng,
      });
      showAlert('Đã hoàn trả Shop', `Đơn [${code}] đã hoàn tất bàn giao trả lại Shop.`, () =>
        router.replace('/(tabs)/shipper')
      );
    } catch (err: any) {
      showAlert('Lỗi', err?.response?.data?.message || err?.message || 'Không hoàn tất được trả hàng');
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
      <ScreenHeader title="Xác Nhận Hoàn Trả Shop" subtitle={`Mã vận đơn: ${code}`} />

      <View style={styles.card}>
        <Text style={styles.label}>Đại diện Shop nhận lại hàng</Text>
        <TextInput style={styles.input} value={receiverName} onChangeText={setReceiverName} placeholder="Tên nhân viên / Chủ Shop nhận hàng" />
        <Text style={styles.label}>Ghi chú bàn giao hoàn</Text>
        <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Nguyên vẹn kiện hàng..." />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Ảnh bằng chứng hoàn trả tại Shop (*)</Text>
        {cameraOpen ? (
          <View style={styles.camBox}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
            <TouchableOpacity style={styles.snapBtn} onPress={snapPhoto}>
              <Text style={styles.snapText}>Chụp ảnh hoàn</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.photoTrigger} onPress={openCam}>
            <Camera size={20} color={COLORS.purple} />
            <Text style={styles.photoText}>{photoUri ? 'Chụp lại ảnh' : 'Chụp ảnh hoàn trả'}</Text>
          </TouchableOpacity>
        )}
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.preview} /> : null}
      </View>

      <TouchableOpacity style={styles.submitBtn} onPress={handleCompleteReturn} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <CheckCircle2 size={18} color="#FFFFFF" />
            <Text style={styles.submitText}>Hoàn Tất Trả Hàng Shop</Text>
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
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  camBox: { height: 210, borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 12 },
  snapBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill },
  snapText: { color: '#FFFFFF', fontWeight: '800' },
  photoTrigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: RADIUS.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.purple, backgroundColor: COLORS.purpleSoft },
  photoText: { color: COLORS.purple, fontWeight: '800', fontSize: 13 },
  preview: { width: '100%', height: 170, borderRadius: RADIUS.md },
  submitBtn: { backgroundColor: COLORS.purple, borderRadius: RADIUS.md, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
});
