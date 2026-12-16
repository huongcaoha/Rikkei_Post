import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as ImageManipulator from 'expo-image-manipulator';
import { Camera, CheckCircle2, Clock, MapPin, ShieldAlert } from 'lucide-react-native';
import { attendanceApi } from '../../api/endpoints';
import { AttendanceRecord, FaceProfile } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function AttendanceCheckInScreen() {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [camPerm, requestCamPerm] = useCameraPermissions();

  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [faceProfile, setFaceProfile] = useState<FaceProfile | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [gps, setGps] = useState<{ lat?: number; lng?: number }>({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const [selfieBase64, setSelfieBase64] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refreshGps = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch {
      // Ignore silent GPS refresh error; validated on submit
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const now = new Date();
      const [today, face, hist] = await Promise.all([
        attendanceApi.getTodayAttendance().catch(() => null),
        attendanceApi.getFaceProfile().catch(() => null),
        attendanceApi.getMyAttendanceHistory(now.getMonth() + 1, now.getFullYear()).catch(() => []),
      ]);
      setTodayRecord(today);
      setFaceProfile(face);
      setHistory(hist || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    refreshGps();
  }, [loadData, refreshGps]);

  const openCamera = async () => {
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        Alert.alert('Cần quyền Camera', 'Bật quyền Camera trong Cài đặt để chụp ảnh chấm công.', [
          { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
          { text: 'Đóng' },
        ]);
        return;
      }
    }
    setCameraOpen(true);
  };

  const snapSelfie = async () => {
    if (!cameraRef.current) return;
    const raw = await cameraRef.current.takePictureAsync({ quality: 0.7 });
    if (!raw?.uri) return;
    const compressed = await ImageManipulator.manipulateAsync(
      raw.uri,
      [{ resize: { width: 320 } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
    );
    setSelfieUri(compressed.uri);
    setSelfieBase64(compressed.base64 ? `data:image/jpeg;base64,${compressed.base64}` : null);
    setCameraOpen(false);
  };

  const handleAttendanceSubmit = async (mode: 'IN' | 'OUT') => {
    if (!gps.lat || !gps.lng) {
      await refreshGps();
      Alert.alert('Chưa có tọa độ GPS', 'Hãy bật Định vị (GPS) và bấm "Cập nhật GPS" trước khi chấm công.');
      return;
    }
    if (!selfieBase64) {
      Alert.alert('Thiếu ảnh khuôn mặt', 'Vui lòng chụp ảnh Selfie khuôn mặt để đối soát FaceID.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        lat: gps.lat,
        lng: gps.lng,
        photoBase64: selfieBase64,
        notes: notes.trim() || undefined,
      };
      const res = mode === 'IN' ? await attendanceApi.checkIn(payload) : await attendanceApi.checkOut(payload);
      setTodayRecord(res);
      setSelfieUri(null);
      setSelfieBase64(null);
      setNotes('');
      loadData();
      Alert.alert(
        mode === 'IN' ? 'Check-in Thành Công!' : 'Check-out Thành Công!',
        `Khoảng cách tới kho: ${res.distanceFromWarehouseKm ?? 0} km\nĐộ khớp FaceID: ${res.faceMatchConfidence ?? 0}%`
      );
    } catch (err: any) {
      Alert.alert('Chấm công thất bại', err?.response?.data?.message || err?.message || 'Không thể chấm công');
    } finally {
      setSubmitting(false);
    }
  };

  const isFaceRegistered = Boolean(faceProfile?.isRegistered || faceProfile?.registered || faceProfile?.facePhotoUrl);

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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); refreshGps(); }} />}
    >
      <ScreenHeader title="Chấm Công GPS & FaceID" subtitle="Geofencing <= 800m quanh kho công tác" />

      {!loading && !isFaceRegistered && (
        <View style={styles.warnBox}>
          <ShieldAlert size={18} color={COLORS.amber} />
          <Text style={styles.warnText}>
            Tài khoản chưa có hồ sơ khuôn mặt mẫu FaceID. Vui lòng liên hệ Quản lý bưu cục / Admin cập nhật ảnh mẫu trước khi Check-in.
          </Text>
        </View>
      )}

      {/* GPS Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MapPin size={16} color={COLORS.secondary} />
            <Text style={styles.cardTitle}>Vị trí GPS hiện tại</Text>
          </View>
          <TouchableOpacity onPress={refreshGps}>
            <Text style={styles.refreshLink}>Cập nhật GPS</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.sub}>
          {gps.lat && gps.lng
            ? `Lat ${gps.lat.toFixed(5)} • Lng ${gps.lng.toFixed(5)}`
            : 'Đang định vị GPS... Hãy bật quyền vị trí trên máy.'}
        </Text>
      </View>

      {/* Today Status */}
      {todayRecord && (
        <View style={styles.todayCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.todayTitle}>Hôm nay ({todayRecord.workDate})</Text>
            <StatusBadge status={todayRecord.status} />
          </View>
          <Text style={styles.sub}>Kho/Bưu cục: {todayRecord.warehouseName}</Text>
          {todayRecord.checkInTime ? (
            <Text style={styles.timeOk}>
              ✓ Check-in: {new Date(todayRecord.checkInTime).toLocaleTimeString('vi-VN')} (Khớp {todayRecord.faceMatchConfidence ?? 0}%)
            </Text>
          ) : null}
          {todayRecord.checkOutTime ? (
            <Text style={styles.timeOk}>
              ✓ Check-out: {new Date(todayRecord.checkOutTime).toLocaleTimeString('vi-VN')} • Công: {todayRecord.workHours ?? 0} giờ
            </Text>
          ) : null}
        </View>
      )}

      {/* Selfie & Submit */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ảnh Selfie Xác Thực Khuôn Mặt</Text>
        {cameraOpen ? (
          <View style={styles.camBox}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="front" />
            <TouchableOpacity style={styles.snapBtn} onPress={snapSelfie}>
              <Text style={styles.snapText}>Chụp Selfie</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.photoTrigger} onPress={openCamera}>
            <Camera size={22} color={COLORS.secondary} />
            <Text style={styles.photoText}>{selfieUri ? 'Chụp lại ảnh Selfie' : 'Mở Camera trước chụp Selfie'}</Text>
          </TouchableOpacity>
        )}

        {selfieUri ? <Image source={{ uri: selfieUri }} style={styles.preview} /> : null}

        <TextInput
          style={styles.input}
          value={notes}
          onChangeText={setNotes}
          placeholder="Ghi chú ca làm việc (tùy chọn)..."
        />

        <View style={styles.btnRow}>
          {!todayRecord?.checkInTime && (
            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: COLORS.emerald }]}
              onPress={() => handleAttendanceSubmit('IN')}
              disabled={submitting}
            >
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>CHECK-IN CA LÀM</Text>}
            </TouchableOpacity>
          )}
          {todayRecord?.checkInTime && !todayRecord?.checkOutTime && (
            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: COLORS.primary }]}
              onPress={() => handleAttendanceSubmit('OUT')}
              disabled={submitting}
            >
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>CHECK-OUT KẾT CA</Text>}
            </TouchableOpacity>
          )}
          {todayRecord?.checkInTime && todayRecord?.checkOutTime && (
            <View style={styles.doneBanner}>
              <CheckCircle2 size={18} color={COLORS.emerald} />
              <Text style={styles.doneText}>Bạn đã hoàn tất chấm công hôm nay!</Text>
            </View>
          )}
        </View>
      </View>

      {/* History */}
      <Text style={styles.histTitle}>Lịch sử chấm công tháng này ({history.length})</Text>
      {loading ? (
        <ActivityIndicator size="small" color={COLORS.primary} />
      ) : (
        history.slice(0, 15).map((item) => (
          <View key={item.id} style={styles.histRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Clock size={13} color={COLORS.textMuted} />
                <Text style={styles.histDate}>{item.workDate}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={styles.sub}>
                Vào: {item.checkInTime ? new Date(item.checkInTime).toLocaleTimeString('vi-VN') : '--'} • Ra:{' '}
                {item.checkOutTime ? new Date(item.checkOutTime).toLocaleTimeString('vi-VN') : '--'}
              </Text>
            </View>
            <Text style={styles.hours}>{item.workHours ? `${item.workHours}g` : ''}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  warnBox: { backgroundColor: COLORS.amberSoft, borderRadius: RADIUS.md, padding: SPACING.md, flexDirection: 'row', gap: 8, alignItems: 'center' },
  warnText: { color: '#92400E', fontSize: 12, fontWeight: '700', flex: 1 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  refreshLink: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
  sub: { fontSize: 12, color: COLORS.textMuted },
  todayCard: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACING.md, gap: 5 },
  todayTitle: { fontSize: 14, fontWeight: '900', color: '#065F46' },
  timeOk: { fontSize: 12, fontWeight: '700', color: '#047857' },
  camBox: { height: 240, borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 14 },
  snapBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill },
  snapText: { color: '#FFFFFF', fontWeight: '900' },
  photoTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.secondary,
    backgroundColor: COLORS.secondarySoft,
  },
  photoText: { color: COLORS.secondary, fontWeight: '800', fontSize: 13 },
  preview: { width: '100%', height: 170, borderRadius: RADIUS.md },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  btnRow: { marginTop: 4 },
  submitBtn: { borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  doneBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#ECFDF5', padding: 12, borderRadius: RADIUS.md },
  doneText: { color: '#065F46', fontWeight: '800', fontSize: 13 },
  histTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  histRow: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  histDate: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  hours: { fontSize: 13, fontWeight: '900', color: COLORS.secondary },
});
