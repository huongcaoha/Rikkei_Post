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
import { ArrowDownCircle, Building2, History, Receipt, Wallet } from 'lucide-react-native';
import { billingApi } from '../../api/endpoints';
import { MerchantWallet, ReconciliationSheet, WalletTransaction } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function ShopWalletScreen() {
  const insets = useSafeAreaInsets();
  const [wallet, setWallet] = useState<MerchantWallet | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [sheets, setSheets] = useState<ReconciliationSheet[]>([]);
  const [tab, setTab] = useState<'TX' | 'SHEETS'>('TX');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Rút tiền
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modal Cập nhật ngân hàng
  const [bankOpen, setBankOpen] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [w, txRes, sheetRes] = await Promise.all([
        billingApi.getWallet(),
        billingApi.getWalletTransactions(0, 30).catch(() => ({ content: [] })),
        billingApi.getReconciliationSheets(0, 20).catch(() => ({ content: [] })),
      ]);
      setWallet(w);
      setTransactions(txRes?.content || []);
      setSheets(sheetRes?.content || []);
      setBankName(w?.bankName || '');
      setBankAccountNumber(w?.bankAccountNumber || '');
      setBankAccountHolder(w?.bankAccountHolder || '');
    } catch {
      // Preserve existing state cleanly
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleWithdraw = async () => {
    const amount = Number(withdrawAmount);
    if (!amount || amount < 50000) {
      Alert.alert('Số tiền chưa hợp lệ', 'Số tiền rút tối thiểu là 50.000 đ.');
      return;
    }
    if (!wallet?.bankAccountNumber) {
      Alert.alert('Thiếu tài khoản ngân hàng', 'Vui lòng cập nhật thông tin ngân hàng nhận tiền trước khi rút.');
      return;
    }
    setSubmitting(true);
    try {
      await billingApi.requestWithdrawal({
        amount,
        bankName: wallet.bankName,
        bankAccountNumber: wallet.bankAccountNumber,
        bankAccountHolder: wallet.bankAccountHolder,
        notes: withdrawNote.trim() || undefined,
      });
      setWithdrawOpen(false);
      setWithdrawAmount('');
      setWithdrawNote('');
      await loadData();
      Alert.alert('Đã gửi yêu cầu', `Đã tạo lệnh rút ${formatVnd(amount)} chờ Kế toán duyệt chuyển khoản.`);
    } catch (err: any) {
      Alert.alert('Không thể rút tiền', err?.response?.data?.message || err?.message || 'Lỗi tạo lệnh rút');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBank = async () => {
    if (!bankName.trim() || !bankAccountNumber.trim() || !bankAccountHolder.trim()) {
      Alert.alert('Thiếu thông tin', 'Nhập đầy đủ Tên ngân hàng, Số tài khoản và Chủ tài khoản.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await billingApi.updateWalletBank(
        bankName.trim(),
        bankAccountNumber.trim(),
        bankAccountHolder.trim().toUpperCase()
      );
      setWallet(updated);
      setBankOpen(false);
      Alert.alert('Thành công', 'Đã cập nhật tài khoản ngân hàng nhận COD.');
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không cập nhật được ngân hàng');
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

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 20),
        },
      ]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      {/* Wallet Hero */}
      <View style={styles.hero}>
        <View style={styles.rowBetween}>
          <Text style={styles.heroTag}>VÍ SHOP & ĐỐI SOÁT COD</Text>
          <Wallet size={22} color="#A7F3D0" />
        </View>
        <Text style={styles.balanceBig}>{formatVnd(wallet?.availableBalance)}</Text>
        <Text style={styles.balanceSub}>Số dư khả dụng có thể rút ngay</Text>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>COD Đang giữ</Text>
            <Text style={styles.statVal}>{formatVnd(wallet?.holdingCodBalance)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Đã rút tổng cộng</Text>
            <Text style={styles.statVal}>{formatVnd(wallet?.totalWithdrawn)}</Text>
          </View>
        </View>

        <View style={styles.heroBtns}>
          <TouchableOpacity style={styles.withdrawBtn} onPress={() => setWithdrawOpen(true)}>
            <ArrowDownCircle size={16} color={COLORS.emerald} />
            <Text style={styles.withdrawText}>Rút tiền về NH</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.bankBtn} onPress={() => setBankOpen(true)}>
            <Building2 size={15} color="#FFFFFF" />
            <Text style={styles.bankBtnText}>Tài khoản NH</Text>
          </TouchableOpacity>
        </View>
      </View>

      {wallet?.bankAccountNumber ? (
        <View style={styles.bankCard}>
          <Text style={styles.bankTitle}>Ngân hàng liên kết: {wallet.bankName}</Text>
          <Text style={styles.bankSub}>
            STK: {wallet.bankAccountNumber} • {wallet.bankAccountHolder}
          </Text>
        </View>
      ) : null}

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabBtn, tab === 'TX' && styles.tabActive]} onPress={() => setTab('TX')}>
          <History size={15} color={tab === 'TX' ? '#FFFFFF' : COLORS.text} />
          <Text style={[styles.tabText, tab === 'TX' && styles.tabTextActive]}>Biến động ví ({transactions.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, tab === 'SHEETS' && styles.tabActive]} onPress={() => setTab('SHEETS')}>
          <Receipt size={15} color={tab === 'SHEETS' ? '#FFFFFF' : COLORS.text} />
          <Text style={[styles.tabText, tab === 'SHEETS' && styles.tabTextActive]}>Bảng kê ({sheets.length})</Text>
        </TouchableOpacity>
      </View>

      {tab === 'TX'
        ? transactions.map((tx) => {
            const isOut = tx.transactionType === 'WITHDRAWAL' || tx.transactionType === 'FEE_DEDUCTION';
            return (
              <View key={tx.id} style={styles.txCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.txCode}>{tx.transactionCode}</Text>
                  <StatusBadge status={tx.status} />
                </View>
                <Text style={styles.txDesc}>{tx.description || tx.transactionType}</Text>
                <View style={styles.rowBetween}>
                  <Text style={[styles.txAmount, { color: isOut ? COLORS.danger : COLORS.emerald }]}>
                    {isOut ? '-' : '+'}{formatVnd(Math.abs(tx.amount))}
                  </Text>
                  <Text style={styles.txDate}>
                    Sau GD: {formatVnd(tx.balanceAfter)} • {new Date(tx.createdAt).toLocaleDateString('vi-VN')}
                  </Text>
                </View>
              </View>
            );
          })
        : sheets.map((s) => (
            <View key={s.id} style={styles.txCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.txCode}>{s.sheetCode}</Text>
                <StatusBadge status={s.status} />
              </View>
              <Text style={styles.txDesc}>
                Kỳ {s.startDate} → {s.endDate} ({s.totalOrders} đơn)
              </Text>
              <View style={styles.rowBetween}>
                <Text style={[styles.txAmount, { color: COLORS.secondary }]}>Thực nhận: {formatVnd(s.netPayout)}</Text>
                <Text style={styles.txDate}>COD: {formatVnd(s.totalCod)}</Text>
              </View>
            </View>
          ))}

      {/* Modal Rút tiền */}
      <Modal visible={withdrawOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tạo Lệnh Rút Tiền</Text>
            <Text style={styles.bankSub}>Khả dụng: {formatVnd(wallet?.availableBalance)}</Text>
            <TextInput
              style={styles.input}
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              placeholder="Số tiền cần rút (tối thiểu 50.000)"
              keyboardType="numeric"
            />
            <TextInput
              style={styles.input}
              value={withdrawNote}
              onChangeText={setWithdrawNote}
              placeholder="Ghi chú (không bắt buộc)"
            />
            <View style={styles.heroBtns}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setWithdrawOpen(false)}>
                <Text style={styles.wideBtnText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.emerald }]} onPress={handleWithdraw} disabled={submitting}>
                <Text style={styles.wideBtnText}>{submitting ? 'Đang gửi...' : 'Xác nhận rút'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Ngân hàng */}
      <Modal visible={bankOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <Text style={styles.modalTitle}>Tài Khoản Ngân Hàng Nhận COD</Text>
            <TextInput style={styles.input} value={bankName} onChangeText={setBankName} placeholder="Tên ngân hàng (VD: Vietcombank, MB)" />
            <TextInput style={styles.input} value={bankAccountNumber} onChangeText={setBankAccountNumber} placeholder="Số tài khoản" keyboardType="number-pad" />
            <TextInput style={styles.input} value={bankAccountHolder} onChangeText={setBankAccountHolder} placeholder="Tên chủ tài khoản (không dấu)" autoCapitalize="characters" />
            <View style={styles.heroBtns}>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: '#64748B' }]} onPress={() => setBankOpen(false)}>
                <Text style={styles.wideBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.wideBtn, { backgroundColor: COLORS.primary }]} onPress={handleSaveBank} disabled={submitting}>
                <Text style={styles.wideBtnText}>Lưu ngân hàng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  hero: { backgroundColor: '#065F46', borderRadius: RADIUS.xl, padding: SPACING.xl, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroTag: { color: '#A7F3D0', fontSize: 11, fontWeight: '800' },
  balanceBig: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 4 },
  balanceSub: { color: '#D1FAE5', fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: RADIUS.md, padding: 10 },
  statLabel: { color: '#D1FAE5', fontSize: 10, fontWeight: '700' },
  statVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', marginTop: 2 },
  heroBtns: { flexDirection: 'row', gap: 8, marginTop: 10 },
  withdrawBtn: { flex: 1.3, backgroundColor: '#FFFFFF', borderRadius: RADIUS.md, paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  withdrawText: { color: COLORS.emerald, fontWeight: '900', fontSize: 13 },
  bankBtn: { flex: 1, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: RADIUS.md, paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 },
  bankBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  bankCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  bankTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  bankSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: '#E2E8F0' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  tabTextActive: { color: '#FFFFFF' },
  txCard: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  txCode: { fontSize: 13, fontWeight: '900', color: COLORS.text },
  txDesc: { fontSize: 12, color: COLORS.textMuted },
  txAmount: { fontSize: 15, fontWeight: '900' },
  txDate: { fontSize: 11, color: COLORS.textMuted },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalBody: { backgroundColor: '#FFFFFF', borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: SPACING.lg, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: COLORS.text },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  wideBtn: { flex: 1, paddingVertical: 12, borderRadius: RADIUS.sm, alignItems: 'center' },
  wideBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
