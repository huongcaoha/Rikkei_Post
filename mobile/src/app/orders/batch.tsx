import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, FileSpreadsheet } from 'lucide-react-native';
import { locationApi, orderApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Province } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { buildBatchCreatePayload, parseBatchCsvLines } from '../../utils/batchCsv';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const SAMPLE_CSV = `Nguyễn Thị Lan, 0912345678, 15 Lê Lợi Quận 1, 79, 500, 250000, Áo sơ mi
Trần Minh Đức, 0987654321, 88 Kim Mã Ba Đình, 1, 1000, 0, Sách kỹ thuật`;

export default function BatchOrderScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [senderName, setSenderName] = useState(user?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(user?.phoneNumber || '');
  const [senderAddress, setSenderAddress] = useState('');
  const [senderProvinceId, setSenderProvinceId] = useState(1);
  const [senderWardName, setSenderWardName] = useState<string | undefined>(undefined);
  const [paymentParty, setPaymentParty] = useState<'SENDER' | 'RECEIVER'>('RECEIVER');
  const [serviceType, setServiceType] = useState<'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT'>('STANDARD');
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    locationApi.getProvinces().then(setProvinces).catch(() => {});
    orderApi
      .getDefaultSenderAddress()
      .then((addr) => {
        if (addr) {
          const name = addr.contactName ?? addr.senderName;
          const phone = addr.contactPhone ?? addr.senderPhone;
          const street = addr.streetAddress ?? addr.senderAddress;
          const provId = addr.provinceId ?? addr.senderProvinceId;
          const ward = addr.wardName ?? addr.senderWardName;
          if (name) setSenderName(name);
          if (phone) setSenderPhone(phone);
          if (street) setSenderAddress(street);
          if (provId) setSenderProvinceId(provId);
          if (ward) setSenderWardName(ward);
        }
      })
      .catch(() => {});
  }, []);

  const parsedRows = parseBatchCsvLines(csvText, 79);

  const handleSubmit = async () => {
    if (!senderName.trim() || !senderPhone.trim() || !senderAddress.trim()) {
      Alert.alert('Thiếu thông tin người gửi', 'Vui lòng nhập đầy đủ Tên, SĐT và Địa chỉ lấy hàng.');
      return;
    }
    if (parsedRows.length === 0) {
      Alert.alert('Danh sách trống', 'Nhập ít nhất 1 dòng hợp lệ theo mẫu: Tên, SĐT, Địa chỉ, Mã Tỉnh, Gram, COD, Hàng');
      return;
    }
    setSubmitting(true);
    try {
      const ordersPayload = buildBatchCreatePayload(parsedRows, {
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        senderAddress: senderAddress.trim(),
        senderProvinceId,
        senderWardName,
        paymentParty,
        serviceType,
      });
      const res = await orderApi.createBatchOrders(ordersPayload);
      Alert.alert(
        'Tạo Lô Đơn Thành Công',
        res?.message || `Đã xử lý tạo ${parsedRows.length} đơn hàng.`,
        [{ text: 'Về danh sách đơn', onPress: () => router.replace('/(tabs)/orders') }]
      );
    } catch (err: any) {
      Alert.alert('Lỗi tạo lô đơn', err?.response?.data?.message || err?.message || 'Không tạo được lô đơn');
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
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader title="Tạo Đơn Hàng Loạt" subtitle="Nhập nhanh nhiều đơn từ CSV / Excel copy-paste" />

      <View style={styles.card}>
        <Text style={styles.title}>1. Thông tin Shop / Người gửi chung</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(provinces.length > 0 ? provinces : [{ id: 1, name: 'Hà Nội' }, { id: 79, name: 'TP. Hồ Chí Minh' }]).map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.chip, senderProvinceId === p.id && styles.chipActive]}
                onPress={() => setSenderProvinceId(p.id)}
              >
                <Text style={[styles.chipText, senderProvinceId === p.id && styles.chipTextActive]}>{p.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
        <TextInput style={styles.input} value={senderName} onChangeText={setSenderName} placeholder="Tên Shop / Người gửi" />
        <TextInput style={styles.input} value={senderPhone} onChangeText={setSenderPhone} placeholder="SĐT người gửi" keyboardType="phone-pad" />
        <TextInput style={styles.input} value={senderAddress} onChangeText={setSenderAddress} placeholder="Địa chỉ lấy hàng" />

        <View style={styles.row}>
          {(['RECEIVER', 'SENDER'] as const).map((pt) => (
            <TouchableOpacity
              key={pt}
              style={[styles.toggle, paymentParty === pt && styles.toggleActive]}
              onPress={() => setPaymentParty(pt)}
            >
              <Text style={[styles.toggleText, paymentParty === pt && styles.toggleTextActive]}>
                {pt === 'RECEIVER' ? 'Khách trả cước' : 'Shop trả cước'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.row}>
          {(['STANDARD', 'EXPRESS', 'ROAD_FREIGHT'] as const).map((sv) => (
            <TouchableOpacity
              key={sv}
              style={[styles.toggle, serviceType === sv && styles.toggleActive]}
              onPress={() => setServiceType(sv)}
            >
              <Text style={[styles.toggleText, serviceType === sv && styles.toggleTextActive]}>{sv}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <FileSpreadsheet size={16} color={COLORS.secondary} />
          <Text style={styles.title}>2. Danh sách người nhận (mỗi dòng 1 đơn)</Text>
        </View>
        <Text style={styles.hint}>
          Cú pháp: Tên, SĐT, Địa chỉ, Mã Tỉnh (1=HN, 48=ĐN, 79=HCM), Gram, COD, Tên hàng
        </Text>
        <TextInput
          style={[styles.input, styles.csvArea]}
          value={csvText}
          onChangeText={setCsvText}
          multiline
          textAlignVertical="top"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Xem trước ({parsedRows.length} đơn hợp lệ)</Text>
        {parsedRows.map((r, idx) => (
          <View key={idx} style={styles.previewRow}>
            <Text style={styles.pName}>{idx + 1}. {r.receiverName} ({r.receiverPhone})</Text>
            <Text style={styles.pSub}>{r.receiverAddress} • {r.actualWeightGram}g • COD {formatVnd(r.codAmount)}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <CheckCircle2 size={18} color="#FFFFFF" />
            <Text style={styles.submitText}>Tạo {parsedRows.length} Đơn Hàng Ngay</Text>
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
  title: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  hint: { fontSize: 11, color: COLORS.textMuted },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: COLORS.secondary },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12 },
  csvArea: { minHeight: 120 },
  row: { flexDirection: 'row', gap: 6 },
  toggle: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  toggleActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  toggleText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  toggleTextActive: { color: COLORS.primary, fontWeight: '900' },
  previewRow: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 6 },
  pName: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  pSub: { fontSize: 11, color: COLORS.textMuted },
  submitBtn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingVertical: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
});
