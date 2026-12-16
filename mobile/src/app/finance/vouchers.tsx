import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, PlusCircle, XCircle } from 'lucide-react-native';
import { voucherApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { PaymentVoucher } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function VouchersScreen() {
  const { isAccountant, isAdmin } = useAuth();
  const canApprove = isAccountant || isAdmin;
  const insets = useSafeAreaInsets();
  const [vouchers, setVouchers] = useState<PaymentVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [voucherType, setVoucherType] = useState<'PAYMENT' | 'RECEIPT'>('PAYMENT');
  const [category, setCategory] = useState('FUEL');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const loadData = useCallback(async () => {
    try {
      const list = canApprove ? await voucherApi.getAllVouchers() : await voucherApi.getMyVouchers();
      setVouchers(list || []);
    } catch {
      setVouchers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canApprove]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async () => {
    const num = Number(amount);
    if (!title.trim() || !num || num <= 0) {
      Alert.alert('Thiếu dữ liệu', 'Nhập tiêu đề và số tiền hợp lệ.');
      return;
    }
    try {
      await voucherApi.createVoucher({
        voucherType,
        category,
        amount: num,
        title: title.trim(),
        description: description.trim() || undefined,
      });
      setCreateOpen(false);
      setTitle('');
      setAmount('');
      setDescription('');
      loadData();
      Alert.alert('Thành công', 'Đã tạo phiếu thu/chi chờ phê duyệt.');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không tạo được phiếu');
    }
  };

  const handleApprove = async (id: number) => {
    try {
      await voucherApi.approveVoucher(id, 'BANK_TRANSFER', 'Duyệt qua Mobile');
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không duyệt được phiếu');
    }
  };

  const handleReject = async (id: number) => {
    try {
      await voucherApi.rejectVoucher(id, 'Từ chối từ Mobile');
      loadData();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không từ chối được phiếu');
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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      <ScreenHeader
        title="Phiếu Thu / Chi"
        subtitle={`${vouchers.length} chứng từ nội bộ`}
        rightSlot={
          <TouchableOpacity style={styles.addBtn} onPress={() => setCreateOpen(true)}>
            <PlusCircle size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Tạo phiếu</Text>
          </TouchableOpacity>
        }
      />

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        vouchers.map((v) => (
          <View key={v.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>
                {v.voucherCode} • {v.voucherType === 'RECEIPT' ? 'PHIẾU THU' : 'PHIẾU CHI'}
              </Text>
              <StatusBadge status={v.status} />
            </View>
            <Text style={styles.title}>{v.title}</Text>
            <Text style={styles.amount}>{formatVnd(v.amount)}</Text>
            <Text style={styles.sub}>
              Danh mục: {v.category} • Người tạo: {v.createdByUserName}
            </Text>
            {v.description ? <Text style={styles.sub}>{v.description}</Text> : null}

            {canApprove && v.status === 'PENDING' && (
              <View style={styles.row}>
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.emerald }]} onPress={() => handleApprove(v.id)}>
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.btnText}>Duyệt</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.danger }]} onPress={() => handleReject(v.id)}>
                  <XCircle size={14} color="#FFFFFF" />
                  <Text style={styles.btnText}>Từ chối</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ))
      )}

      <Modal visible={createOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tạo Phiếu Thu / Chi Mới</Text>
            <View style={styles.row}>
              {(['PAYMENT', 'RECEIPT'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, voucherType === t && styles.chipActive]}
                  onPress={() => setVoucherType(t)}
                >
                  <Text style={[styles.chipText, voucherType === t && styles.chipTextActive]}>
                    {t === 'PAYMENT' ? 'Phiếu Chi' : 'Phiếu Thu'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Tiêu đề chứng từ" />
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} placeholder="Số tiền (đ)" keyboardType="numeric" />
            <TextInput style={styles.input} value={category} onChangeText={setCategory} placeholder="Danh mục (FUEL, REPAIR, OFFICE...)" />
            <TextInput style={styles.input} value={description} onChangeText={setDescription} placeholder="Mô tả chi tiết" />
            <View style={styles.row}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#64748B' }]} onPress={() => setCreateOpen(false)}>
                <Text style={styles.btnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: COLORS.primary }]} onPress={handleCreate}>
                <Text style={styles.btnText}>Gửi duyệt</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.sm },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontSize: 12, fontWeight: '900', color: COLORS.secondary },
  title: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  amount: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  sub: { fontSize: 11, color: COLORS.textMuted },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: { flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 10, borderRadius: RADIUS.sm, justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 8 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  chip: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.sm, backgroundColor: '#F1F5F9', alignItems: 'center' },
  chipActive: { backgroundColor: COLORS.secondary },
  chipText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
});
