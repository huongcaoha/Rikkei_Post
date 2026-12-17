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
import { ArrowLeft, Calculator, CheckCircle2 } from 'lucide-react-native';
import { locationApi, orderApi, pricingApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { PriceEstimate, Province } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function CreateOrderScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [senderName, setSenderName] = useState(user?.fullName || '');
  const [senderPhone, setSenderPhone] = useState(user?.phoneNumber || '');
  const [senderProvinceId, setSenderProvinceId] = useState<number>(1);
  const [senderWards, setSenderWards] = useState<string[]>([]);
  const [senderWardName, setSenderWardName] = useState<string>('');
  const [senderAddress, setSenderAddress] = useState('');

  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [receiverProvinceId, setReceiverProvinceId] = useState<number>(79);
  const [receiverWards, setReceiverWards] = useState<string[]>([]);
  const [receiverWardName, setReceiverWardName] = useState<string>('');
  const [receiverAddress, setReceiverAddress] = useState('');

  const [itemName, setItemName] = useState('Quần áo / Bưu phẩm');
  const [weightGram, setWeightGram] = useState('500');
  const [codAmount, setCodAmount] = useState('0');
  const [itemValue, setItemValue] = useState('0');
  const [paymentParty, setPaymentParty] = useState<'SENDER' | 'RECEIVER'>('RECEIVER');
  const [serviceType, setServiceType] = useState<'STANDARD' | 'EXPRESS'>('STANDARD');
  const [pickupType, setPickupType] = useState<'DOOR_PICKUP' | 'DROP_OFF'>('DOOR_PICKUP');

  const [estimate, setEstimate] = useState<PriceEstimate | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    locationApi.getProvinces().then(setProvinces).catch(() => {});
    orderApi
      .getDefaultSenderAddress()
      .then((addr) => {
        if (!addr) return;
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
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!senderProvinceId) return;
    let active = true;
    locationApi
      .getWardsByProvince(senderProvinceId)
      .then((list) => {
        if (!active) return;
        const wards = Array.isArray(list) ? list : [];
        setSenderWards(wards);
        setSenderWardName((prev) => (prev && wards.includes(prev) ? prev : wards[0] || ''));
      })
      .catch(() => {
        if (!active) return;
        setSenderWards([]);
      });
    return () => {
      active = false;
    };
  }, [senderProvinceId]);

  useEffect(() => {
    if (!receiverProvinceId) return;
    let active = true;
    locationApi
      .getWardsByProvince(receiverProvinceId)
      .then((list) => {
        if (!active) return;
        const wards = Array.isArray(list) ? list : [];
        setReceiverWards(wards);
        setReceiverWardName((prev) => (prev && wards.includes(prev) ? prev : wards[0] || ''));
      })
      .catch(() => {
        if (!active) return;
        setReceiverWards([]);
      });
    return () => {
      active = false;
    };
  }, [receiverProvinceId]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!senderProvinceId || !receiverProvinceId) return;
      setCalculating(true);
      try {
        const res = await pricingApi.calculatePrice({
          senderProvinceId,
          receiverProvinceId,
          actualWeightGram: Math.max(50, Number(weightGram) || 500),
          lengthCm: 15,
          widthCm: 15,
          heightCm: 10,
          itemValue: Number(itemValue) || 0,
          codAmount: Number(codAmount) || 0,
          serviceType,
          pickupType,
        });
        setEstimate(res);
      } catch {
        // Ignore transient calc errors
      } finally {
        setCalculating(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [senderProvinceId, receiverProvinceId, weightGram, codAmount, itemValue, serviceType, pickupType]);

  const handleSubmit = async () => {
    if (!senderName || !senderPhone || !senderAddress || !receiverName || !receiverPhone || !receiverAddress) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ thông tin người gửi và người nhận.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await orderApi.createOrder({
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        senderAddress: senderAddress.trim(),
        senderProvinceId,
        senderWardName: senderWardName || senderWards[0] || 'Phường Trung Tâm',
        receiverName: receiverName.trim(),
        receiverPhone: receiverPhone.trim(),
        receiverAddress: receiverAddress.trim(),
        receiverProvinceId,
        receiverWardName: receiverWardName || receiverWards[0] || 'Phường Trung Tâm',
        itemName: itemName.trim() || 'Hàng hóa',
        itemValue: Number(itemValue) || 0,
        actualWeightGram: Math.max(50, Number(weightGram) || 500),
        lengthCm: 15,
        widthCm: 15,
        heightCm: 10,
        codAmount: Number(codAmount) || 0,
        paymentParty,
        serviceType,
        pickupType,
      });
      Alert.alert('Tạo đơn thành công!', `Mã vận đơn: ${created.trackingCode}`, [
        { text: 'Xem tem QR', onPress: () => router.replace(`/orders/label/${created.trackingCode}`) },
      ]);
    } catch (err: any) {
      Alert.alert('Lỗi tạo đơn', err?.response?.data?.message || err?.message || 'Không thể tạo đơn');
    } finally {
      setSubmitting(false);
    }
  };

  const renderProvinceChips = (selected: number, onSelect: (id: number) => void) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
      {(provinces.length > 0
        ? provinces
        : [
            { id: 1, name: 'Hà Nội' },
            { id: 48, name: 'Đà Nẵng' },
            { id: 79, name: 'TP. Hồ Chí Minh' },
          ]
      ).map((p) => (
        <TouchableOpacity
          key={p.id}
          style={[styles.provChip, selected === p.id && styles.provChipActive]}
          onPress={() => onSelect(p.id)}
        >
          <Text style={[styles.provText, selected === p.id && styles.provTextActive]}>{p.name}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderWardChips = (wards: string[], selected: string, onSelect: (w: string) => void) => {
    if (!wards || wards.length === 0) return null;
    return (
      <>
        <Text style={styles.miniLabel}>Phường / Xã</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
          {wards.map((w) => (
            <TouchableOpacity
              key={w}
              style={[styles.provChip, selected === w && styles.wardChipActive]}
              onPress={() => onSelect(w)}
            >
              <Text style={[styles.provText, selected === w && styles.provTextActive]}>{w}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 24),
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Tạo Đơn Hàng Mới</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Điểm lấy hàng (Shop / Người gửi)</Text>
        {renderProvinceChips(senderProvinceId, setSenderProvinceId)}
        {renderWardChips(senderWards, senderWardName, setSenderWardName)}
        <TextInput style={styles.input} value={senderName} onChangeText={setSenderName} placeholder="Tên người gửi" />
        <TextInput style={styles.input} value={senderPhone} onChangeText={setSenderPhone} keyboardType="phone-pad" placeholder="SĐT người gửi" />
        <TextInput style={styles.input} value={senderAddress} onChangeText={setSenderAddress} placeholder="Địa chỉ chi tiết (Số nhà, đường...)" />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Điểm giao hàng (Người nhận)</Text>
        {renderProvinceChips(receiverProvinceId, setReceiverProvinceId)}
        {renderWardChips(receiverWards, receiverWardName, setReceiverWardName)}
        <TextInput style={styles.input} value={receiverName} onChangeText={setReceiverName} placeholder="Tên người nhận" />
        <TextInput style={styles.input} value={receiverPhone} onChangeText={setReceiverPhone} keyboardType="phone-pad" placeholder="SĐT người nhận" />
        <TextInput style={styles.input} value={receiverAddress} onChangeText={setReceiverAddress} placeholder="Địa chỉ giao hàng" />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>3. Hàng hóa, COD & Tùy chọn</Text>
        <TextInput style={styles.input} value={itemName} onChangeText={setItemName} placeholder="Tên hàng hóa" />
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.miniLabel}>Khối lượng (gram)</Text>
            <TextInput style={styles.input} value={weightGram} onChangeText={setWeightGram} keyboardType="numeric" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.miniLabel}>Tiền thu hộ COD (đ)</Text>
            <TextInput style={styles.input} value={codAmount} onChangeText={setCodAmount} keyboardType="numeric" />
          </View>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.miniLabel}>Giá trị khai giá (đ)</Text>
            <TextInput style={styles.input} value={itemValue} onChangeText={setItemValue} keyboardType="numeric" />
          </View>
        </View>

        <Text style={styles.miniLabel}>Người trả cước vận chuyển</Text>
        <View style={styles.toggleRow}>
          {(['RECEIVER', 'SENDER'] as const).map((party) => (
            <TouchableOpacity
              key={party}
              style={[styles.toggleBtn, paymentParty === party && styles.toggleActive]}
              onPress={() => setPaymentParty(party)}
            >
              <Text style={[styles.toggleText, paymentParty === party && styles.toggleTextActive]}>
                {party === 'RECEIVER' ? 'Người nhận trả' : 'Shop trả cước'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.miniLabel}>Gói dịch vụ & Lấy hàng</Text>
        <View style={styles.toggleRow}>
          {(['STANDARD', 'EXPRESS'] as const).map((svc) => (
            <TouchableOpacity
              key={svc}
              style={[styles.toggleBtn, serviceType === svc && styles.toggleActive]}
              onPress={() => setServiceType(svc)}
            >
              <Text style={[styles.toggleText, serviceType === svc && styles.toggleTextActive]}>
                {svc === 'STANDARD' ? 'Chuẩn (6 bậc)' : 'Hỏa tốc'}
              </Text>
            </TouchableOpacity>
          ))}
          {(['DOOR_PICKUP', 'DROP_OFF'] as const).map((pk) => (
            <TouchableOpacity
              key={pk}
              style={[styles.toggleBtn, pickupType === pk && styles.toggleActive]}
              onPress={() => setPickupType(pk)}
            >
              <Text style={[styles.toggleText, pickupType === pk && styles.toggleTextActive]}>
                {pk === 'DOOR_PICKUP' ? 'Bưu tá đến lấy' : 'Gửi tại bưu cục'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Live Pricing & ETA Box */}
      <View style={styles.pricingBox}>
        <View style={styles.pricingHeader}>
          <Calculator size={18} color={COLORS.primary} />
          <Text style={styles.pricingTitle}>Ước tính Cước phí & Thời gian giao</Text>
          {calculating && <ActivityIndicator size="small" color={COLORS.primary} />}
        </View>

        {estimate && (
          <View style={{ gap: 6, marginTop: 8 }}>
            <View style={styles.pRow}>
              <Text style={styles.pLabel}>Tuyến vận chuyển:</Text>
              <Text style={styles.pVal}>{estimate.zoneLabel || estimate.zoneType}</Text>
            </View>
            <View style={styles.pRow}>
              <Text style={styles.pLabel}>Dự kiến giao hàng:</Text>
              <Text style={[styles.pVal, { color: COLORS.emerald }]}>
                {estimate.estimatedDeliveryText || `${estimate.estimatedDeliveryHours} giờ`}
              </Text>
            </View>
            <View style={styles.pRow}>
              <Text style={styles.pLabel}>Cước chính ({estimate.billableWeightGram}g):</Text>
              <Text style={styles.pVal}>{formatVnd(estimate.shippingFee)}</Text>
            </View>
            <View style={styles.pRow}>
              <Text style={styles.pLabel}>Phí thu hộ COD (1%):</Text>
              <Text style={styles.pVal}>{formatVnd(estimate.codFee)}</Text>
            </View>
            <View style={styles.pRow}>
              <Text style={styles.pLabel}>Phí bảo hiểm / lấy hàng:</Text>
              <Text style={styles.pVal}>{formatVnd((estimate.insuranceFee || 0) + (estimate.pickupFee || 0))}</Text>
            </View>
            <View style={[styles.pRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>TỔNG CƯỚC TẠM TÍNH:</Text>
              <Text style={styles.totalVal}>{formatVnd(estimate.totalFee)}</Text>
            </View>
          </View>
        )}
      </View>

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <CheckCircle2 size={18} color="#FFFFFF" />
            <Text style={styles.submitBtnText}>Xác nhận Tạo Đơn Hàng</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, paddingTop: 50, paddingBottom: 40, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  backBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  topTitle: { fontSize: 19, fontWeight: '900', color: COLORS.text },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  miniLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#F8FAFC',
  },
  row2: { flexDirection: 'row', gap: 10 },
  provChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  provChipActive: { backgroundColor: COLORS.secondary },
  wardChipActive: { backgroundColor: COLORS.primary },
  provText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  provTextActive: { color: '#FFFFFF' },
  toggleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  toggleActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  toggleText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  toggleTextActive: { color: COLORS.primary, fontWeight: '800' },
  pricingBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1.5,
    borderColor: '#FECACA',
  },
  pricingHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pricingTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  pRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pLabel: { fontSize: 12, color: COLORS.textMuted },
  pVal: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8, marginTop: 4 },
  totalLabel: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  totalVal: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
});
