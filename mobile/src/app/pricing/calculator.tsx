import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calculator, Clock } from 'lucide-react-native';
import { locationApi, pricingApi } from '../../api/endpoints';
import { PriceEstimate, PricingMatrixItem, Province } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function PricingCalculatorScreen() {
  const insets = useSafeAreaInsets();
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [matrix, setMatrix] = useState<PricingMatrixItem[]>([]);
  const [senderProvinceId, setSenderProvinceId] = useState(1);
  const [receiverProvinceId, setReceiverProvinceId] = useState(79);
  const [weightGram, setWeightGram] = useState('500');
  const [codAmount, setCodAmount] = useState('0');
  const [itemValue, setItemValue] = useState('0');
  const [serviceType, setServiceType] = useState<'STANDARD' | 'EXPRESS' | 'ROAD_FREIGHT'>('STANDARD');
  const [pickupType, setPickupType] = useState<'DOOR_PICKUP' | 'DROP_OFF'>('DOOR_PICKUP');
  const [estimate, setEstimate] = useState<PriceEstimate | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    locationApi.getProvinces().then(setProvinces).catch(() => {});
    pricingApi.getActivePricing().then(setMatrix).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await pricingApi.calculatePrice({
          senderProvinceId,
          receiverProvinceId,
          actualWeightGram: Math.max(50, Number(weightGram) || 500),
          lengthCm: 15,
          widthCm: 15,
          heightCm: 10,
          codAmount: Number(codAmount) || 0,
          itemValue: Number(itemValue) || 0,
          serviceType,
          pickupType,
        });
        setEstimate(res);
      } catch {
        setEstimate(null);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [senderProvinceId, receiverProvinceId, weightGram, codAmount, itemValue, serviceType, pickupType]);

  const listProvinces =
    provinces.length > 0
      ? provinces
      : [
          { id: 1, name: 'Hà Nội' },
          { id: 48, name: 'Đà Nẵng' },
          { id: 79, name: 'TP. Hồ Chí Minh' },
        ];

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
      <ScreenHeader title="Tra Cứu Cước Phí & ETA" subtitle="Tính cước 6 bậc + COD 1% + thời gian dự kiến" />

      <View style={styles.card}>
        <Text style={styles.label}>Tỉnh / Thành phố lấy hàng</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {listProvinces.map((p) => (
              <TouchableOpacity
                key={`s-${p.id}`}
                style={[styles.chip, senderProvinceId === p.id && styles.chipActive]}
                onPress={() => setSenderProvinceId(p.id)}
              >
                <Text style={[styles.chipText, senderProvinceId === p.id && styles.chipTextActive]}>{p.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <Text style={styles.label}>Tỉnh / Thành phố giao hàng</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {listProvinces.map((p) => (
              <TouchableOpacity
                key={`r-${p.id}`}
                style={[styles.chip, receiverProvinceId === p.id && styles.chipActive]}
                onPress={() => setReceiverProvinceId(p.id)}
              >
                <Text style={[styles.chipText, receiverProvinceId === p.id && styles.chipTextActive]}>{p.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Khối lượng (gram)</Text>
            <TextInput style={styles.input} value={weightGram} onChangeText={setWeightGram} keyboardType="numeric" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Tiền thu hộ COD (đ)</Text>
            <TextInput style={styles.input} value={codAmount} onChangeText={setCodAmount} keyboardType="numeric" />
          </View>
        </View>

        <Text style={styles.label}>Giá trị khai giá (đ)</Text>
        <TextInput style={styles.input} value={itemValue} onChangeText={setItemValue} keyboardType="numeric" />

        <Text style={styles.label}>Gói dịch vụ & Hình thức gửi</Text>
        <View style={styles.toggleRow}>
          {(['STANDARD', 'EXPRESS', 'ROAD_FREIGHT'] as const).map((sv) => (
            <TouchableOpacity
              key={sv}
              style={[styles.toggleBtn, serviceType === sv && styles.toggleActive]}
              onPress={() => setServiceType(sv)}
            >
              <Text style={[styles.toggleText, serviceType === sv && styles.toggleTextActive]}>
                {sv === 'STANDARD' ? 'Chuẩn' : sv === 'EXPRESS' ? 'Hỏa tốc' : 'Đường bộ'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.toggleRow}>
          {(['DOOR_PICKUP', 'DROP_OFF'] as const).map((pk) => (
            <TouchableOpacity
              key={pk}
              style={[styles.toggleBtn, pickupType === pk && styles.toggleActive]}
              onPress={() => setPickupType(pk)}
            >
              <Text style={[styles.toggleText, pickupType === pk && styles.toggleTextActive]}>
                {pk === 'DOOR_PICKUP' ? 'Lấy tận nơi' : 'Gửi tại bưu cục'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {estimate && (
        <View style={styles.resultBox}>
          <View style={styles.resHeader}>
            <Calculator size={18} color={COLORS.primary} />
            <Text style={styles.resTitle}>Kết quả ước tính ({estimate.zoneLabel || estimate.zoneType})</Text>
            {loading && <ActivityIndicator size="small" color={COLORS.primary} />}
          </View>
          <View style={styles.etaBox}>
            <Clock size={15} color={COLORS.emerald} />
            <Text style={styles.etaText}>
              Giao dự kiến: {estimate.estimatedDeliveryText || `${estimate.estimatedDeliveryHours} giờ`}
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
            <Text style={styles.pLabel}>Phí bảo hiểm + Lấy hàng:</Text>
            <Text style={styles.pVal}>{formatVnd((estimate.insuranceFee || 0) + (estimate.pickupFee || 0))}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TỔNG CƯỚC:</Text>
            <Text style={styles.totalVal}>{formatVnd(estimate.totalFee)}</Text>
          </View>
        </View>
      )}

      {matrix.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.matrixTitle}>Bảng giá niêm yết ({matrix.length} mức đang áp dụng)</Text>
          {matrix.slice(0, 12).map((row) => (
            <View key={row.id} style={styles.matrixRow}>
              <Text style={styles.mZone}>
                {row.zoneType} ({row.serviceType})
              </Text>
              <Text style={styles.mWeight}>
                {row.weightMinGram}g - {row.weightMaxGram}g
              </Text>
              <Text style={styles.mPrice}>{formatVnd(row.basePrice)}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: COLORS.secondary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  row2: { flexDirection: 'row', gap: 10 },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  toggleRow: { flexDirection: 'row', gap: 6 },
  toggleBtn: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  toggleActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  toggleText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  toggleTextActive: { color: COLORS.primary, fontWeight: '800' },
  resultBox: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1.5, borderColor: '#FECACA', gap: 6 },
  resHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  etaBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.emeraldSoft, padding: 8, borderRadius: RADIUS.sm },
  etaText: { fontSize: 12, fontWeight: '800', color: '#065F46' },
  pRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pLabel: { fontSize: 12, color: COLORS.textMuted },
  pVal: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 8, marginTop: 4 },
  totalLabel: { fontSize: 13, fontWeight: '900', color: COLORS.primary },
  totalVal: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  matrixTitle: { fontSize: 13, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  matrixRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, borderTopWidth: 1, borderTopColor: COLORS.border },
  mZone: { fontSize: 11, fontWeight: '700', color: COLORS.secondary, flex: 1.2 },
  mWeight: { fontSize: 11, color: COLORS.textMuted, flex: 1 },
  mPrice: { fontSize: 12, fontWeight: '800', color: COLORS.text },
});
