import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { Layers, MapPin, Volume2 } from 'lucide-react-native';
import { wmsApi } from '../../api/endpoints';
import { SmartSortingResponse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd, normalizeTrackingCode } from '../../services/cashCalculator';
import { buildSortingAnnouncement } from '../../utils/navigation';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function SortingScannerScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SmartSortingResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const classify = async (rawCode: string) => {
    const code = normalizeTrackingCode(rawCode);
    if (!code) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await wmsApi.classifyOrderForSorting(code);
      setResult(res);
      setManualCode('');
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (speechEnabled) {
        Speech.stop();
        const phrase = buildSortingAnnouncement(res.sortingZone, res.suggestedBinCode, res.destinationPostOfficeName);
        Speech.speak(phrase, { language: 'vi-VN', rate: 1.0 });
      }
    } catch (err: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setResult(null);
      setErrorMsg(err?.response?.data?.message || err?.message || 'Không phân loại được mã vận đơn này.');
    } finally {
      setLoading(false);
    }
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (loading) return;
    const code = normalizeTrackingCode(data);
    const now = Date.now();
    if (code === lastScanRef.current.code && now - lastScanRef.current.time < 2500) {
      return;
    }
    lastScanRef.current = { code, time: now };
    classify(code);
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
      <ScreenHeader
        title="Quét Chia Chọn Kho (WMS)"
        subtitle="Tự động chỉ định Zone / Máng xuất & đọc giọng nói"
        rightSlot={
          <View style={styles.ttsSwitch}>
            <Volume2 size={16} color={speechEnabled ? COLORS.primary : COLORS.textMuted} />
            <Switch value={speechEnabled} onValueChange={setSpeechEnabled} />
          </View>
        }
      />

      <View style={styles.cameraWrap}>
        {!permission ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : !permission.granted ? (
          <View style={styles.permBox}>
            <Text style={styles.permText}>Ứng dụng cần quyền Camera để quét mã chia chọn tại băng chuyền.</Text>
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
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13'] }}
            onBarcodeScanned={handleBarcodeScanned}
          />
        )}
      </View>

      <View style={styles.manualRow}>
        <TextInput
          style={styles.manualInput}
          value={manualCode}
          onChangeText={setManualCode}
          placeholder="Nhập mã vận đơn để phân loại..."
          autoCapitalize="characters"
        />
        <TouchableOpacity style={styles.manualBtn} onPress={() => classify(manualCode)} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.manualBtnText}>Phân loại</Text>}
        </TouchableOpacity>
      </View>

      {errorMsg ? (
        <View style={styles.errBox}>
          <Text style={styles.errText}>{errorMsg}</Text>
        </View>
      ) : null}

      {result ? (
        <View style={styles.resultCard}>
          <View style={styles.resultTop}>
            <Text style={styles.code}>{result.trackingCode}</Text>
            <StatusBadge status={result.currentStatus} />
          </View>

          <View style={styles.binBanner}>
            <Layers size={26} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.binLabel}>MÁNG / ZONE PHÂN LOẠI ĐỀ XUẤT</Text>
              <Text style={styles.binValue}>
                {result.suggestedBinCode || result.sortingZone || 'ZONE-CHUNG'}
              </Text>
              {result.sortingZone ? <Text style={styles.binZone}>Khu vực: {result.sortingZone}</Text> : null}
            </View>
          </View>

          {result.suggestedAction ? (
            <View style={styles.actionChip}>
              <Text style={styles.actionText}>Hướng dẫn: {result.suggestedAction}</Text>
            </View>
          ) : null}

          <View style={styles.infoBlock}>
            <View style={styles.hubRow}>
              <MapPin size={15} color={COLORS.secondary} />
              <Text style={styles.hubName}>
                {result.destinationPostOfficeName || 'Bưu cục / Hub đích đang định tuyến'}
              </Text>
            </View>
            {result.destinationPostOfficeAddress ? (
              <Text style={styles.infoSub}>{result.destinationPostOfficeAddress}</Text>
            ) : null}
            <Text style={styles.infoSub}>
              Người nhận: {result.receiverName} ({result.receiverPhone})
            </Text>
            <Text style={styles.infoSub}>Địa chỉ: {result.receiverAddress}</Text>
            <Text style={styles.infoSub}>
              Khối lượng tính cước: {result.billableWeightGram}g • COD: {formatVnd(result.codAmount)}
            </Text>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  ttsSwitch: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cameraWrap: {
    height: 230,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.secondary,
  },
  permBox: { padding: 20, alignItems: 'center', gap: 10 },
  permText: { color: '#FFFFFF', textAlign: 'center', fontSize: 13 },
  permBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: RADIUS.md },
  permBtnText: { color: '#FFFFFF', fontWeight: '800' },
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
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  errBox: { backgroundColor: COLORS.dangerSoft, borderRadius: RADIUS.md, padding: SPACING.md },
  errText: { color: COLORS.danger, fontSize: 13, fontWeight: '700' },
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  resultTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 16, fontWeight: '900', color: COLORS.primary },
  binBanner: {
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  binLabel: { color: '#DBEAFE', fontSize: 10, fontWeight: '800' },
  binValue: { color: '#FFFFFF', fontSize: 24, fontWeight: '900', marginTop: 2 },
  binZone: { color: '#EFF6FF', fontSize: 12, fontWeight: '700', marginTop: 2 },
  actionChip: { backgroundColor: COLORS.emeraldSoft, padding: SPACING.sm, borderRadius: RADIUS.sm },
  actionText: { color: '#065F46', fontSize: 12, fontWeight: '800' },
  infoBlock: { gap: 4 },
  hubRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hubName: { fontSize: 13, fontWeight: '800', color: COLORS.text, flex: 1 },
  infoSub: { fontSize: 12, color: COLORS.textMuted },
});
