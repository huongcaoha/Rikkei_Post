import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Building2,
  ExternalLink,
  History,
  QrCode,
  RefreshCw,
  Wallet,
} from 'lucide-react-native';
import {
  createPayOsTopup,
  extractApiErrorMessage,
  getPayOsTopupStatus,
  getWalletSummary,
  getWalletTransactions,
  updateWalletBank,
  withdrawWallet,
} from '../../services/api';
import {
  buildPayOsQrSvgData,
  isPayOsTerminalStatus,
  PAYOS_QUICK_AMOUNTS_VND,
  validatePayOsTopupAmount,
} from '../../services/driverAppHelpers';
import {
  formatVnd,
  LOW_WALLET_WARNING_THRESHOLD_VND,
} from '../../services/instantOrderLogic';
import { COLORS, RADIUS, SPACING, TX_TYPE_META } from '../../theme/tokens';
import {
  PayOsTopupResponse,
  WalletResponse,
  WalletTransactionResponse,
} from '../../types';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function DriverWalletScreen() {
  const insets = useSafeAreaInsets();
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // PayOS Top-up Modal
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('100000');
  const [payosTopup, setPayosTopup] = useState<PayOsTopupResponse | null>(null);
  const [checkingPayOs, setCheckingPayOs] = useState(false);

  // Withdraw Modal
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');

  // Bank Modal
  const [bankOpen, setBankOpen] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountHolder, setBankAccountHolder] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const payosTopupRef = useRef<PayOsTopupResponse | null>(null);
  payosTopupRef.current = payosTopup;
  const checkingPayOsRef = useRef(false);

  const loadWalletData = useCallback(async () => {
    try {
      const [w, txPage] = await Promise.all([
        getWalletSummary(),
        getWalletTransactions(0, 30).catch(() => ({ content: [] })),
      ]);
      setWallet(w);
      setTransactions(txPage?.content || []);
      setBankName(w?.bankName || '');
      setBankAccountNumber(w?.bankAccountNumber || '');
      setBankAccountHolder(w?.bankAccountHolder || '');
    } catch {
      // Keep existing state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWalletData();
  }, [loadWalletData]);

  useFocusEffect(
    useCallback(() => {
      loadWalletData();
    }, [loadWalletData])
  );

  const checkPayOsStatusOnce = useCallback(
    async (topupCodeOverride?: string, manual = false) => {
      const active = payosTopupRef.current;
      const code = topupCodeOverride || active?.topupCode;
      if (!code || checkingPayOsRef.current) return;
      if (active && isPayOsTerminalStatus(active.status)) return;

      checkingPayOsRef.current = true;
      if (manual) setCheckingPayOs(true);
      try {
        const latest = await getPayOsTopupStatus(code);
        setPayosTopup(latest);

        const normStatus = String(latest.status || '').toUpperCase();
        if (normStatus === 'COMPLETED') {
          await loadWalletData();
          setTopupOpen(false);
          setPayosTopup(null);
          Alert.alert(
            'Nạp tiền PayOS thành công!',
            `Đã cộng ${formatVnd(latest.amount)} vào ví tài xế.`
          );
        } else if (normStatus === 'CANCELLED' || normStatus === 'EXPIRED') {
          Alert.alert(
            'Giao dịch PayOS đã kết thúc',
            `Trạng thái giao dịch #${latest.topupCode}: ${normStatus}. Vui lòng tạo mã mới nếu muốn nạp lại.`
          );
        }
      } catch (err) {
        if (manual) {
          Alert.alert('Kiểm tra thất bại', extractApiErrorMessage(err));
        }
      } finally {
        checkingPayOsRef.current = false;
        if (manual) setCheckingPayOs(false);
      }
    },
    [loadWalletData]
  );

  // Poll every 3s while PayOS checkout modal is open & PENDING
  useEffect(() => {
    if (!topupOpen || !payosTopup || isPayOsTerminalStatus(payosTopup.status)) return;
    const timer = setInterval(() => {
      checkPayOsStatusOnce(payosTopup.topupCode, false);
    }, 3000);
    return () => clearInterval(timer);
  }, [topupOpen, payosTopup?.topupCode, payosTopup?.status, checkPayOsStatusOnce]);

  // Check immediately on foreground return (AppState active) or deep-link return from PayOS
  useEffect(() => {
    if (!topupOpen || !payosTopup || isPayOsTerminalStatus(payosTopup.status)) return;

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && payosTopupRef.current) {
        checkPayOsStatusOnce(payosTopupRef.current.topupCode, false);
      }
    });

    const urlSub = Linking.addEventListener('url', () => {
      if (payosTopupRef.current) {
        checkPayOsStatusOnce(payosTopupRef.current.topupCode, false);
      }
    });

    return () => {
      appStateSub.remove();
      urlSub.remove();
    };
  }, [topupOpen, payosTopup?.topupCode, payosTopup?.status, checkPayOsStatusOnce]);

  const handleCreatePayOsTopup = async () => {
    const check = validatePayOsTopupAmount(topupAmount);
    if (!check.valid) {
      Alert.alert('Số tiền chưa hợp lệ', check.error || 'Số tiền nạp tối thiểu là 10.000 đ.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await createPayOsTopup({ amount: check.amount });
      setPayosTopup(res);
    } catch (err) {
      Alert.alert(
        'Không tạo được mã PayOS',
        extractApiErrorMessage(err, 'Không thể khởi tạo giao dịch PayOS.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPayOsCheckout = async () => {
    if (!payosTopup?.checkoutUrl) return;
    try {
      await Linking.openURL(payosTopup.checkoutUrl);
    } catch {
      Alert.alert('Không mở được trình duyệt', 'Bạn có thể quét mã VietQR trực tiếp trên màn hình.');
    }
  };

  const handleCloseTopupModal = () => {
    setTopupOpen(false);
    setPayosTopup(null);
  };

  const handleWithdraw = async () => {
    const amount = Number(withdrawAmount);
    if (!amount || amount < 50000) {
      Alert.alert('Số tiền chưa hợp lệ', 'Số tiền rút tối thiểu là 50.000 đ.');
      return;
    }
    if ((wallet?.availableBalance ?? 0) < amount) {
      Alert.alert('Số dư không đủ', 'Số tiền rút vượt quá số dư khả dụng.');
      return;
    }
    setSubmitting(true);
    try {
      await withdrawWallet({
        amount,
        bankName: wallet?.bankName || bankName || undefined,
        bankAccountNumber: wallet?.bankAccountNumber || bankAccountNumber || undefined,
        bankAccountHolder: wallet?.bankAccountHolder || bankAccountHolder || undefined,
        notes: withdrawNote.trim() || 'Tài xế Hỏa tốc rút tiền tự động',
      });
      setWithdrawOpen(false);
      setWithdrawAmount('');
      setWithdrawNote('');
      await loadWalletData();
      Alert.alert(
        'Rút tiền thành công',
        `Đã tự động duyệt lệnh rút ${formatVnd(amount)} (COMPLETED).`
      );
    } catch (err) {
      Alert.alert('Rút tiền thất bại', extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBank = async () => {
    if (!bankName.trim() || !bankAccountNumber.trim() || !bankAccountHolder.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ Tên ngân hàng, Số TK và Chủ TK.');
      return;
    }
    setSubmitting(true);
    try {
      await updateWalletBank(
        bankName.trim(),
        bankAccountNumber.trim(),
        bankAccountHolder.trim()
      );
      setBankOpen(false);
      await loadWalletData();
      Alert.alert('Thành công', 'Đã cập nhật thông tin ngân hàng.');
    } catch (err) {
      Alert.alert('Lỗi cập nhật', extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const qrSvgData = useMemo(
    () => (payosTopup?.qrCode ? buildPayOsQrSvgData(payosTopup.qrCode) : null),
    [payosTopup?.qrCode]
  );

  const available = wallet?.availableBalance ?? 0;
  const lowBalance = wallet !== null && available < LOW_WALLET_WARNING_THRESHOLD_VND;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: getScreenTopPadding(insets.top, 8),
            paddingBottom: getScreenBottomPadding(insets.bottom),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadWalletData();
            }}
          />
        }
      >
        <Text style={styles.screenTitle}>Ví Tài xế Hỏa tốc</Text>

        {lowBalance && (
          <View style={styles.lowWarning}>
            <AlertTriangle size={18} color={COLORS.amber} />
            <Text style={styles.lowWarningText}>
              Số dư ví dưới {formatVnd(LOW_WALLET_WARNING_THRESHOLD_VND)}. Bạn cần duy trì ít nhất
              20% cước phí để hệ thống phân bổ đơn Hỏa tốc.
            </Text>
          </View>
        )}

        {/* Balance Card */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceTop}>
            <Wallet size={22} color="#FFFFFF" />
            <Text style={styles.balanceLabel}>Số dư khả dụng</Text>
          </View>
          <Text style={styles.balanceValue}>{formatVnd(available)}</Text>
          <Text style={styles.balanceSub}>
            Đã rút tích lũy: {formatVnd(wallet?.totalWithdrawn ?? 0)}
          </Text>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.depositBtn}
              onPress={() => {
                setPayosTopup(null);
                setTopupOpen(true);
              }}
            >
              <ArrowDownCircle size={16} color={COLORS.secondary} />
              <Text style={styles.depositBtnText}>Nạp tiền PayOS</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.withdrawBtn}
              onPress={() => setWithdrawOpen(true)}
            >
              <ArrowUpCircle size={16} color="#FFFFFF" />
              <Text style={styles.withdrawBtnText}>Rút tiền tự động</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Bank info card */}
        <TouchableOpacity style={styles.bankCard} onPress={() => setBankOpen(true)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Building2 size={20} color={COLORS.secondary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bankTitle}>Tài khoản ngân hàng liên kết</Text>
              <Text style={styles.bankSub}>
                {wallet?.bankAccountNumber
                  ? `${wallet.bankName} • ${wallet.bankAccountNumber} (${wallet.bankAccountHolder})`
                  : 'Chưa thiết lập — Chạm để cập nhật'}
              </Text>
            </View>
          </View>
          <Text style={styles.editLink}>Sửa</Text>
        </TouchableOpacity>

        {/* Transactions */}
        <View style={styles.txSection}>
          <View style={styles.txHeader}>
            <History size={18} color={COLORS.text} />
            <Text style={styles.txHeaderTitle}>Lịch sử giao dịch ví</Text>
          </View>

          {loading ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 20 }} />
          ) : transactions.length === 0 ? (
            <View style={styles.emptyTx}>
              <Text style={styles.emptyTxText}>Chưa có giao dịch ví nào.</Text>
            </View>
          ) : (
            transactions.map((tx) => {
              const meta = TX_TYPE_META[tx.transactionType] || {
                label: tx.transactionType,
                color: COLORS.text,
                bg: '#F1F5F9',
                sign: '',
              };
              const isMinus =
                tx.transactionType === 'INSTANT_COMMISSION_DEDUCT' ||
                tx.transactionType === 'WITHDRAWAL';
              return (
                <View key={tx.id || tx.transactionCode} style={styles.txItem}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.txType}>{meta.label}</Text>
                    <Text style={styles.txCode}>
                      {tx.transactionCode} {tx.referenceCode ? `• ${tx.referenceCode}` : ''}
                    </Text>
                    {tx.description && (
                      <Text style={styles.txDesc} numberOfLines={2}>
                        {tx.description}
                      </Text>
                    )}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text
                      style={[
                        styles.txAmount,
                        { color: isMinus ? COLORS.danger : COLORS.emerald },
                      ]}
                    >
                      {isMinus ? '-' : '+'}
                      {formatVnd(tx.amount)}
                    </Text>
                    <Text style={styles.txAfter}>Sau GD: {formatVnd(tx.balanceAfter)}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* PayOS Top-up Modal */}
      <Modal visible={topupOpen} transparent animationType="fade" onRequestClose={handleCloseTopupModal}>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalScrollCenter} keyboardShouldPersistTaps="handled">
            <View style={styles.modalCard}>
              {!payosTopup ? (
                <>
                  <View style={styles.payosTitleRow}>
                    <QrCode size={20} color={COLORS.secondary} />
                    <Text style={styles.modalTitle}>Nạp tiền ví qua PayOS</Text>
                  </View>
                  <Text style={styles.modalSub}>
                    Số tiền nạp tối thiểu 10.000 đ. Hệ thống ghi có tự động ngay sau khi PayOS xác nhận thanh toán.
                  </Text>

                  <TextInput
                    style={styles.input}
                    value={topupAmount}
                    onChangeText={setTopupAmount}
                    keyboardType="number-pad"
                    placeholder="100000"
                    placeholderTextColor={COLORS.textLight}
                  />

                  <View style={styles.quickRow}>
                    {PAYOS_QUICK_AMOUNTS_VND.map((v) => (
                      <TouchableOpacity
                        key={v}
                        style={[
                          styles.quickChip,
                          Number(topupAmount) === v && styles.quickChipActive,
                        ]}
                        onPress={() => setTopupAmount(String(v))}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            Number(topupAmount) === v && styles.quickChipTextActive,
                          ]}
                        >
                          {v / 1000}k
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={handleCloseTopupModal}
                      disabled={submitting}
                    >
                      <Text style={styles.cancelText}>Đóng</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.confirmBtn, submitting && styles.btnDisabled]}
                      onPress={handleCreatePayOsTopup}
                      disabled={submitting}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.confirmText}>Tạo mã thanh toán PayOS</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.payosTitleRow}>
                    <QrCode size={20} color={COLORS.secondary} />
                    <Text style={styles.modalTitle}>Quét VietQR PayOS</Text>
                  </View>
                  <Text style={styles.modalSub}>
                    Mã GD: {payosTopup.topupCode} • Số tiền:{' '}
                    <Text style={{ fontWeight: '800', color: COLORS.primary }}>
                      {formatVnd(payosTopup.amount)}
                    </Text>
                  </Text>

                  <View style={styles.qrBox}>
                    {qrSvgData ? (
                      <Svg
                        width={200}
                        height={200}
                        viewBox={`0 0 ${qrSvgData.size} ${qrSvgData.size}`}
                      >
                        <Path d={qrSvgData.path} fill="#0F172A" />
                      </Svg>
                    ) : (
                      <Text style={styles.qrFallbackText}>
                        Không hiển thị được mã QR, vui lòng nhấn "Mở trang thanh toán PayOS" bên dưới.
                      </Text>
                    )}
                  </View>

                  <View style={styles.bankInfoBox}>
                    {payosTopup.accountName && (
                      <View style={styles.bankInfoRow}>
                        <Text style={styles.bankInfoLabel}>Chủ TK</Text>
                        <Text style={styles.bankInfoVal}>{payosTopup.accountName}</Text>
                      </View>
                    )}
                    {payosTopup.accountNumber && (
                      <View style={styles.bankInfoRow}>
                        <Text style={styles.bankInfoLabel}>Số TK</Text>
                        <Text style={styles.bankInfoVal}>{payosTopup.accountNumber}</Text>
                      </View>
                    )}
                    {payosTopup.bin && (
                      <View style={styles.bankInfoRow}>
                        <Text style={styles.bankInfoLabel}>Mã NH (BIN)</Text>
                        <Text style={styles.bankInfoVal}>{payosTopup.bin}</Text>
                      </View>
                    )}
                    <View style={styles.bankInfoRow}>
                      <Text style={styles.bankInfoLabel}>Nội dung CK</Text>
                      <Text style={styles.bankInfoVal}>
                        {payosTopup.description || payosTopup.topupCode}
                      </Text>
                    </View>
                    <View style={styles.bankInfoRow}>
                      <Text style={styles.bankInfoLabel}>Trạng thái</Text>
                      <Text
                        style={[
                          styles.bankInfoVal,
                          {
                            color:
                              payosTopup.status === 'COMPLETED'
                                ? COLORS.emerald
                                : COLORS.amber,
                          },
                        ]}
                      >
                        {payosTopup.status === 'PENDING'
                          ? 'Đang chờ thanh toán (tự động kiểm tra mỗi 3s)...'
                          : payosTopup.status}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.openPayOsBtn}
                    onPress={handleOpenPayOsCheckout}
                  >
                    <ExternalLink size={16} color="#FFFFFF" />
                    <Text style={styles.openPayOsText}>Mở trang thanh toán PayOS</Text>
                  </TouchableOpacity>

                  <View style={styles.modalActions}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={handleCloseTopupModal}
                    >
                      <Text style={styles.cancelText}>Đóng</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.recheckBtn}
                      onPress={() => checkPayOsStatusOnce(payosTopup.topupCode, true)}
                      disabled={checkingPayOs}
                    >
                      {checkingPayOs ? (
                        <ActivityIndicator color={COLORS.secondary} />
                      ) : (
                        <View style={styles.btnInline}>
                          <RefreshCw size={14} color={COLORS.secondary} />
                          <Text style={styles.recheckText}>Kiểm tra ngay</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Withdraw Modal */}
      <Modal visible={withdrawOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rút tiền tự động</Text>
            <Text style={styles.modalSub}>
              Số tiền rút tối thiểu 50.000 đ (tự động hoàn tất cho Tài xế Hỏa tốc)
            </Text>
            <TextInput
              style={styles.input}
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              keyboardType="number-pad"
              placeholder="Nhập số tiền muốn rút"
            />
            <TextInput
              style={styles.input}
              value={withdrawNote}
              onChangeText={setWithdrawNote}
              placeholder="Ghi chú (tuỳ chọn)"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setWithdrawOpen(false)}
              >
                <Text style={styles.cancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleWithdraw}
                disabled={submitting}
              >
                <Text style={styles.confirmText}>
                  {submitting ? 'Đang xử lý...' : 'Xác nhận rút'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bank Modal */}
      <Modal visible={bankOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cập nhật Ngân hàng</Text>
            <TextInput
              style={styles.input}
              value={bankName}
              onChangeText={setBankName}
              placeholder="Tên ngân hàng (VD: Vietcombank)"
            />
            <TextInput
              style={styles.input}
              value={bankAccountNumber}
              onChangeText={setBankAccountNumber}
              placeholder="Số tài khoản"
            />
            <TextInput
              style={styles.input}
              value={bankAccountHolder}
              onChangeText={setBankAccountHolder}
              placeholder="Tên chủ tài khoản"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setBankOpen(false)}
              >
                <Text style={styles.cancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleSaveBank}
                disabled={submitting}
              >
                <Text style={styles.confirmText}>Lưu</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  lowWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.amberSoft,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  lowWarningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  balanceCard: {
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: 8,
  },
  balanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balanceLabel: {
    color: '#DBEAFE',
    fontSize: 13,
    fontWeight: '700',
  },
  balanceValue: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  balanceSub: {
    color: '#DBEAFE',
    fontSize: 12,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  depositBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    height: 42,
    borderRadius: RADIUS.md,
  },
  depositBtnText: {
    color: COLORS.secondary,
    fontWeight: '800',
    fontSize: 13,
  },
  withdrawBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    height: 42,
    borderRadius: RADIUS.md,
  },
  withdrawBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  bankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bankTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  bankSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  editLink: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.secondary,
  },
  txSection: {
    gap: 10,
  },
  txHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  txHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  emptyTx: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTxText: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  txItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  txType: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  txCode: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  txDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
  },
  txAfter: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: 12,
  },
  payosTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.secondarySoft,
    alignItems: 'center',
  },
  quickChipActive: {
    backgroundColor: COLORS.secondary,
  },
  quickChipText: {
    color: COLORS.secondary,
    fontWeight: '800',
    fontSize: 12,
  },
  quickChipTextActive: {
    color: '#FFFFFF',
  },
  qrBox: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFallbackText: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    padding: 12,
  },
  bankInfoBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  bankInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  bankInfoLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  bankInfoVal: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  openPayOsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.secondary,
  },
  openPayOsText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 1.4,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.65,
  },
  confirmText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  recheckBtn: {
    flex: 1.4,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.secondarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recheckText: {
    color: COLORS.secondary,
    fontWeight: '800',
    fontSize: 13,
  },
});
