import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import NetInfo from '@react-native-community/netinfo';
import { ArrowLeft, Camera, CheckSquare, Square, CheckCircle2 } from 'lucide-react-native';
import { mediaApi, orderApi, shipperApi } from '../../api/endpoints';
import { CompleteDeliveryRequest, Order } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { SignaturePad } from '../../components/SignaturePad';
import { computeExpectedCustomerCollection, formatVnd, isHighValueOrder } from '../../services/cashCalculator';
import { enqueueOfflineAction } from '../../services/offlineQueue';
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

export default function PodScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [receiverName, setReceiverName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'VIETQR'>('CASH');
  const [otpCode, setOtpCode] = useState('');
  const [notes, setNotes] = useState('');
  const [signatureUri, setSignatureUri] = useState<string | undefined>(undefined);
  const [photoLocalUri, setPhotoLocalUri] = useState<string | undefined>(undefined);
  const [photoBase64, setPhotoBase64] = useState<string | undefined>(undefined);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [gps, setGps] = useState<{ lat?: number; lng?: number }>({});
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  useEffect(() => {
    if (!code) return;
    orderApi
      .getByTrackingCode(code)
      .then((ord) => {
        setOrder(ord);
        setReceiverName(ord.receiverName || '');
      })
      .finally(() => setLoading(false));

    Location.requestForegroundPermissionsAsync()
      .then(({ status }) => {
        if (status === 'granted') {
          return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        }
        return null;
      })
      .then((loc) => {
        if (loc) {
          setGps({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        }
      })
      .catch(() => {});
  }, [code]);

  const handleOpenCamera = async () => {
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        showAlert('Thiếu quyền Camera', 'Vui lòng cấp quyền Camera để chụp ảnh bằng chứng POD.');
        return;
      }
    }
    setCameraOpen(true);
  };

  const handleCapturePhoto = async () => {
    if (!cameraRef.current) return;
    const raw = await cameraRef.current.takePictureAsync({ quality: 0.7 });
    if (raw?.uri) {
      const compressed = await ImageManipulator.manipulateAsync(
        raw.uri,
        [{ resize: { width: 1080 } }],
        { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      setPhotoLocalUri(compressed.uri);
      setPhotoBase64(compressed.base64 ?? undefined);
      setCameraOpen(false);
    }
  };

  const handleSubmit = async () => {
    if (!order) return;
    const totalToCollect = computeExpectedCustomerCollection(order);
    if (!cashConfirmed) {
      showAlert(
        'Chưa xác nhận thu tiền',
        totalToCollect > 0
          ? `Vui lòng xác nhận đã thu đủ ${formatVnd(totalToCollect)} từ người nhận trước khi hoàn thành đơn!`
          : 'Vui lòng tích xác nhận kiểm tra đối soát tiền hàng/ship trước khi hoàn tất!'
      );
      return;
    }
    if (isHighValueOrder(order) && !otpCode.trim()) {
      showAlert('Thiếu OTP', 'Đơn giá trị cao (>= 2.000.000đ) bắt buộc nhập mã OTP 6 số.');
      return;
    }

    setSubmitting(true);
    try {
      const net = await NetInfo.fetch();
      let uploadedPhotoUrl: string | undefined = photoLocalUri;
      if (photoLocalUri && net.isConnected !== false) {
        uploadedPhotoUrl = await mediaApi.uploadImageUri(photoLocalUri, 'pod', photoBase64);
      }

      const payload: CompleteDeliveryRequest = {
        trackingCode: order.trackingCode,
        receiverName: receiverName.trim() || order.receiverName,
        paymentMethod,
        otpCode: otpCode.trim() || undefined,
        notes: notes.trim() || undefined,
        podSignatureUrl: signatureUri,
        podPhotoUrl: uploadedPhotoUrl,
        podLatitude: gps.lat,
        podLongitude: gps.lng,
        cashCollectedConfirmed: true,
      };

      if (net.isConnected === false) {
        await enqueueOfflineAction('COMPLETE_DELIVERY', payload);
        showAlert('Đã lưu ngoại tuyến', 'Không có mạng 4G/Wi-Fi. POD sẽ tự động đồng bộ khi có kết nối!', () =>
          router.back()
        );
        return;
      }

      await shipperApi.completeDelivery(payload);
      showAlert('Giao hàng thành công!', `Đã hoàn tất đơn [${order.trackingCode}] và đối soát Ví Shop.`, () =>
        router.back()
      );
    } catch (err: any) {
      showAlert('Lỗi hoàn tất POD', err?.response?.data?.message || err?.message || 'Thử lại sau');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!order) return null;
  const totalToCollect = computeExpectedCustomerCollection(order);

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
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Hoàn Tất Giao Hàng POD</Text>
      </View>

      {/* Financial Collection Breakdown */}
      <View style={styles.summaryCard}>
        <Text style={styles.code}>Mã: {order.trackingCode}</Text>
        <Text style={styles.summaryBig}>Cần thu khách: {formatVnd(totalToCollect)}</Text>
        <Text style={styles.summarySub}>
          COD: {formatVnd(order.codAmount)} •{' '}
          {order.paymentParty === 'RECEIVER'
            ? `Cước khách trả: ${formatVnd(order.totalFee)}`
            : `Cước Shop trả: ${formatVnd(order.totalFee)}`}
        </Text>
      </View>

      {/* Receiver & Payment Method */}
      <View style={styles.card}>
        <Text style={styles.label}>Người thực tế nhận hàng</Text>
        <TextInput style={styles.input} value={receiverName} onChangeText={setReceiverName} />

        <Text style={styles.label}>Hình thức thu tiền</Text>
        <View style={styles.payRow}>
          {(['CASH', 'VIETQR'] as const).map((pm) => (
            <TouchableOpacity
              key={pm}
              style={[styles.payBtn, paymentMethod === pm && styles.payBtnActive]}
              onPress={() => setPaymentMethod(pm)}
            >
              <Text style={[styles.payText, paymentMethod === pm && styles.payTextActive]}>
                {pm === 'CASH' ? '💵 Tiền mặt' : '📲 Chuyển khoản VietQR'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {isHighValueOrder(order) && (
          <>
            <Text style={[styles.label, { color: COLORS.amber }]}>Mã OTP 6 số (Đơn giá trị cao)</Text>
            <TextInput
              style={styles.input}
              value={otpCode}
              onChangeText={setOtpCode}
              maxLength={6}
              keyboardType="number-pad"
              placeholder="Nhập 6 số OTP từ khách"
            />
          </>
        )}
      </View>

      {/* Camera Photo */}
      <View style={styles.card}>
        <Text style={styles.label}>Ảnh bằng chứng hiện trường (GPS: {gps.lat ? `${gps.lat.toFixed(4)}, ${gps.lng?.toFixed(4)}` : 'Đang lấy...'})</Text>
        {cameraOpen ? (
          <View style={styles.camBox}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
            <TouchableOpacity style={styles.snapBtn} onPress={handleCapturePhoto}>
              <Text style={styles.snapText}>Chụp ảnh ngay</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.photoTrigger} onPress={handleOpenCamera}>
            <Camera size={18} color={COLORS.emerald} />
            <Text style={styles.photoTriggerText}>{photoLocalUri ? 'Chụp lại ảnh POD' : 'Mở Camera chụp ảnh giao hàng'}</Text>
          </TouchableOpacity>
        )}
        {photoLocalUri && <Image source={{ uri: photoLocalUri }} style={styles.previewImg} />}
      </View>

      {/* SVG Signature */}
      <View style={styles.card}>
        <SignaturePad onSignatureChange={setSignatureUri} />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Ghi chú giao hàng</Text>
        <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Ghi chú bàn giao..." />
      </View>

      {/* Mandatory Cash Collection Confirmation */}
      <TouchableOpacity style={styles.confirmBox} onPress={() => setCashConfirmed(!cashConfirmed)}>
        {cashConfirmed ? (
          <CheckSquare size={22} color={COLORS.emerald} />
        ) : (
          <Square size={22} color={COLORS.amber} />
        )}
        <Text style={styles.confirmText}>
          {totalToCollect > 0
            ? `Tôi xác nhận ĐÃ THU ĐỦ ${formatVnd(totalToCollect)} (tiền hàng COD / tiền ship) của đơn hàng này trước khi hoàn thành.`
            : 'Tôi xác nhận đã đối soát: đơn hàng 0đ thu khách và sẵn sàng hoàn thành.'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <CheckCircle2 size={18} color="#FFFFFF" />
            <Text style={styles.submitBtnText}>Xác Nhận Hoàn Thành POD</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, paddingTop: 50, paddingBottom: 40, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  topTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  summaryCard: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 4,
  },
  code: { fontSize: 13, fontWeight: '800', color: COLORS.secondary },
  summaryBig: { fontSize: 20, fontWeight: '900', color: COLORS.primary },
  summarySub: { fontSize: 12, color: COLORS.textMuted },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#F8FAFC',
  },
  payRow: { flexDirection: 'row', gap: 8 },
  payBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  payBtnActive: { backgroundColor: COLORS.secondarySoft, borderColor: COLORS.secondary },
  payText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  payTextActive: { color: COLORS.secondary },
  camBox: { height: 220, borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 12 },
  snapBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill },
  snapText: { color: '#FFFFFF', fontWeight: '800' },
  photoTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.emerald,
    backgroundColor: '#ECFDF5',
  },
  photoTriggerText: { color: COLORS.emerald, fontWeight: '700', fontSize: 13 },
  previewImg: { width: '100%', height: 170, borderRadius: RADIUS.md },
  confirmBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  confirmText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.text, lineHeight: 18 },
  submitBtn: {
    backgroundColor: COLORS.emerald,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
});
