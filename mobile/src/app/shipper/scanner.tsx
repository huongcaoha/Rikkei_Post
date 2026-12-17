import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, AlertTriangle, CheckCircle2 } from 'lucide-react-native';
import { orderApi, shipperApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Order } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import {
  formatVnd,
  normalizeTrackingCode,
  requiresShopPickupFeeConfirmation,
} from '../../services/cashCalculator';
import { canInboundOrder } from '../../utils/roles';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

type ScanMode = 'PICKUP' | 'INBOUND' | 'DELIVERY' | 'OUTBOUND_RETURN';

export default function ScannerScreen() {
  const { user } = useAuth();
  const allowInbound = canInboundOrder(user);
  const { mode: initialMode, prefill } = useLocalSearchParams<{ mode?: string; prefill?: string }>();
  const insets = useSafeAreaInsets();
  const resolvedInitialMode: ScanMode =
    initialMode === 'INBOUND' && !allowInbound
      ? 'PICKUP'
      : ((initialMode as ScanMode) || 'PICKUP');
  const [scanMode, setScanMode] = useState<ScanMode>(resolvedInitialMode);

  useEffect(() => {
    if (!allowInbound && scanMode === 'INBOUND') {
      setScanMode('PICKUP');
    }
  }, [allowInbound, scanMode]);
  const [manualCode, setManualCode] = useState(prefill || '');
  const [permission, requestPermission] = useCameraPermissions();
  const [processing, setProcessing] = useState(false);
  const [pendingShopFeeOrder, setPendingShopFeeOrder] = useState<Order | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const lastScannedRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const executeScan = async (rawCode: string, shopFeeConfirmed = false) => {
    const code = normalizeTrackingCode(rawCode);
    if (!code) return;
    setProcessing(true);
    setFeedback(null);

    try {
      if (scanMode === 'PICKUP' && !shopFeeConfirmed) {
        try {
          const preview = await orderApi.getByTrackingCode(code);
          if (requiresShopPickupFeeConfirmation(preview)) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            setPendingShopFeeOrder(preview);
            setProcessing(false);
            return;
          }
        } catch {
          // Backend scanPickup vẫn chặn nếu thiếu xác nhận
        }
      }

      let msg = '';
      if (scanMode === 'PICKUP') {
        const res = await shipperApi.scanPickup(code, shopFeeConfirmed);
        msg = shopFeeConfirmed
          ? `Đã xác nhận thu ${formatVnd(res.totalFee)} tiền ship của Shop & lấy đơn [${code}]!`
          : `Đã quét lấy đơn [${code}] từ Shop thành công!`;
      } else if (scanMode === 'INBOUND') {
        await shipperApi.scanInbound(code);
        msg = `Đã quét nhập kho đơn [${code}] thành công!`;
      } else if (scanMode === 'DELIVERY') {
        await shipperApi.scanDelivery(code);
        msg = `Đã xuất kho đơn [${code}] mang đi phát!`;
      } else {
        await shipperApi.scanOutboundReturn(code);
        msg = `Đã xuất kho đơn chuyển hoàn [${code}] đi trả Shop!`;
      }

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPendingShopFeeOrder(null);
      setManualCode('');
      setFeedback({ ok: true, text: msg });
    } catch (err: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const errMsg = err?.response?.data?.message || err?.message || 'Lỗi xử lý mã vận đơn!';
      setFeedback({ ok: false, text: errMsg });
    } finally {
      setProcessing(false);
    }
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (processing || pendingShopFeeOrder || feedback) return;
    const code = normalizeTrackingCode(data);
    const now = Date.now();
    if (code === lastScannedRef.current.code && now - lastScannedRef.current.time < 2500) {
      return;
    }
    lastScannedRef.current = { code, time: now };
    executeScan(code, false);
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: getScreenTopPadding(insets.top, 6),
          paddingBottom: getScreenBottomPadding(insets.bottom, 12),
        },
      ]}
    >
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Quét Mã Vận Đơn</Text>
      </View>

      {/* Mode Switcher */}
      <View style={styles.modeRow}>
        {(
          [
            { key: 'PICKUP', label: 'Lấy Shop' },
            ...(allowInbound ? [{ key: 'INBOUND', label: 'Nhập kho' } as const] : []),
            { key: 'DELIVERY', label: 'Đi giao' },
            { key: 'OUTBOUND_RETURN', label: 'Trả Shop' },
          ] as const
        ).map((m) => (
          <TouchableOpacity
            key={m.key}
            style={[styles.modeChip, scanMode === m.key && styles.modeChipActive]}
            onPress={() => {
              setScanMode(m.key);
              setPendingShopFeeOrder(null);
              setFeedback(null);
            }}
          >
            <Text style={[styles.modeText, scanMode === m.key && styles.modeTextActive]}>{m.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Camera Box */}
      <View style={styles.cameraWrap}>
        {!permission ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : !permission.granted ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>Ứng dụng cần quyền Camera để quét mã vạch.</Text>
            <TouchableOpacity
              style={styles.permBtn}
              onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
            >
              <Text style={styles.permBtnText}>Cấp quyền Camera</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes: ['qr', 'code128', 'code39', 'ean13'],
            }}
            onBarcodeScanned={handleBarcodeScanned}
          />
        )}

        {/* Alert Overlay: Zero-COD SENDER Pickup Fee Confirmation */}
        {pendingShopFeeOrder && (
          <View style={styles.overlay}>
            <AlertTriangle size={34} color={COLORS.danger} />
            <Text style={styles.overlayTitle}>Cảnh Báo Thu Tiền Ship Tại Shop</Text>
            <Text style={styles.overlayMsg}>
              Đơn [{pendingShopFeeOrder.trackingCode}] không thu COD và người nhận không trả phí. Bưu tá BẮT BUỘC thu{' '}
              <Text style={{ fontWeight: '900', color: COLORS.danger }}>
                {formatVnd(pendingShopFeeOrder.totalFee)}
              </Text>{' '}
              tiền ship của Shop ({pendingShopFeeOrder.senderName}) trước khi lấy hàng!
            </Text>
            <View style={styles.overlayBtns}>
              <TouchableOpacity
                style={[styles.overlayBtn, { backgroundColor: COLORS.primary }]}
                onPress={() => executeScan(pendingShopFeeOrder.trackingCode, true)}
              >
                <Text style={styles.overlayBtnText}>
                  Đã thu {formatVnd(pendingShopFeeOrder.totalFee)} & Lấy hàng
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.overlayBtn, { backgroundColor: '#475569' }]}
                onPress={() => {
                  setPendingShopFeeOrder(null);
                  lastScannedRef.current = { code: '', time: 0 };
                }}
              >
                <Text style={styles.overlayBtnText}>Hủy / Chưa thu</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Result Feedback Overlay */}
        {feedback && !pendingShopFeeOrder && (
          <View style={styles.overlay}>
            {feedback.ok ? (
              <CheckCircle2 size={34} color={COLORS.emerald} />
            ) : (
              <AlertTriangle size={34} color={COLORS.amber} />
            )}
            <Text style={styles.overlayTitle}>{feedback.ok ? 'Thành công' : 'Thông báo'}</Text>
            <Text style={styles.overlayMsg}>{feedback.text}</Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { backgroundColor: feedback.ok ? COLORS.emerald : COLORS.amber }]}
              onPress={() => {
                setFeedback(null);
                lastScannedRef.current = { code: '', time: 0 };
              }}
            >
              <Text style={styles.overlayBtnText}>OK (Tiếp tục quét)</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Manual Fallback Input */}
      <View style={styles.manualBox}>
        <Text style={styles.manualLabel}>Hoặc nhập mã vận đơn thủ công:</Text>
        <View style={styles.manualRow}>
          <TextInput
            style={styles.manualInput}
            value={manualCode}
            onChangeText={setManualCode}
            placeholder="RKP261216..."
            autoCapitalize="characters"
          />
          <TouchableOpacity
            style={styles.manualBtn}
            disabled={processing}
            onPress={() => executeScan(manualCode, false)}
          >
            {processing ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.manualBtnText}>Quét mã</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, paddingTop: 50 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SPACING.lg, marginBottom: 10 },
  backBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  topTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  modeRow: { flexDirection: 'row', gap: 6, paddingHorizontal: SPACING.lg, marginBottom: 12 },
  modeChip: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.sm, backgroundColor: '#E2E8F0', alignItems: 'center' },
  modeChipActive: { backgroundColor: COLORS.primary },
  modeText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  modeTextActive: { color: '#FFFFFF' },
  cameraWrap: {
    marginHorizontal: SPACING.lg,
    height: 310,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  permBox: { padding: 20, alignItems: 'center', gap: 12 },
  permText: { color: '#FFFFFF', textAlign: 'center', fontSize: 13 },
  permBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: RADIUS.md },
  permBtnText: { color: '#FFFFFF', fontWeight: '800' },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255,255,255,0.96)',
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  overlayTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  overlayMsg: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', lineHeight: 19 },
  overlayBtns: { width: '100%', gap: 8, marginTop: 6 },
  overlayBtn: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: RADIUS.md, alignItems: 'center' },
  overlayBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  manualBox: { margin: SPACING.lg, gap: 8 },
  manualLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontWeight: '800',
  },
  manualBtn: {
    backgroundColor: COLORS.text,
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
});
