import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { CheckCircle2, Navigation, Phone, Route } from 'lucide-react-native';
import { aiApi, shipperApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { VrpOptimizeResult } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { buildMapsNavigationUrl } from '../../utils/navigation';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function VrpRouteOptimizerScreen() {
  const { user, isManagerOrWarehouse } = useAuth();
  const insets = useSafeAreaInsets();
  const [shippers, setShippers] = useState<Array<{ id: number; fullName: string; phoneNumber?: string }>>([]);
  const [targetShipperId, setTargetShipperId] = useState<number | undefined>(user?.userId);
  const [result, setResult] = useState<VrpOptimizeResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isManagerOrWarehouse) {
      shipperApi
        .getPostOfficeShippers()
        .then((list) => {
          setShippers(list || []);
          if (list?.[0] && !targetShipperId) {
            setTargetShipperId(list[0].id);
          }
        })
        .catch(() => {});
    }
  }, [isManagerOrWarehouse]);

  const handleOptimize = async () => {
    const shipperId = targetShipperId || user?.userId;
    if (!shipperId) {
      Alert.alert('Chưa chọn Shipper', 'Vui lòng chọn bưu tá cần tối ưu lộ trình.');
      return;
    }
    setLoading(true);
    try {
      let lat: number | undefined;
      let lng: number | undefined;
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
        if (pos) {
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
        }
      }
      const res = await aiApi.optimizeShipperRoute(shipperId, lat, lng, true);
      setResult(res);
    } catch (err: any) {
      Alert.alert('Không thể tối ưu', err?.response?.data?.message || err?.message || 'Chưa có đơn hàng đủ tọa độ để sắp xếp.');
    } finally {
      setLoading(false);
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
    >
      <ScreenHeader title="Tối Ưu Lộ Trình Giao (AI VRP)" subtitle="Sắp xếp thứ tự điểm giao & dẫn đường Maps" />

      {isManagerOrWarehouse && shippers.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.label}>Chọn Shipper cần tối ưu:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {shippers.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.chip, targetShipperId === s.id && styles.chipActive]}
                  onPress={() => setTargetShipperId(s.id)}
                >
                  <Text style={[styles.chipText, targetShipperId === s.id && styles.chipTextActive]}>
                    {s.fullName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      )}

      <TouchableOpacity style={styles.optBtn} onPress={handleOptimize} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Route size={18} color="#FFFFFF" />
            <Text style={styles.optBtnText}>Tối ưu lộ trình từ vị trí GPS hiện tại</Text>
          </>
        )}
      </TouchableOpacity>

      {result && (
        <>
          <View style={styles.summaryBanner}>
            <Text style={styles.sumTitle}>
              {result.totalStops} điểm giao • {result.totalDistanceKm.toFixed(1)} km (~{result.totalEstimatedMinutes} phút)
            </Text>
            <Text style={styles.sumSub}>
              Tiết kiệm {result.distanceSavedKm.toFixed(1)} km ({result.savingsPercent.toFixed(0)}%) • {result.algorithmUsed}
            </Text>
          </View>

          {(result.stops || []).map((stop) => (
            <View key={stop.trackingCode} style={styles.stopCard}>
              <View style={styles.stopHeader}>
                <View style={styles.stopBadge}>
                  <Text style={styles.stopNum}>#{stop.stopNumber}</Text>
                </View>
                <Text style={styles.code}>{stop.trackingCode}</Text>
                <StatusBadge status={stop.currentStatus} />
              </View>
              <Text style={styles.receiver}>
                {stop.receiverName} • {stop.receiverPhone}
              </Text>
              <Text style={styles.addr}>{stop.receiverAddress}</Text>
              <Text style={styles.meta}>
                Chặng +{stop.distanceFromPrevKm.toFixed(1)} km (~{stop.estimatedTravelMinutes}p) • COD {formatVnd(stop.codAmount)}
              </Text>

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: COLORS.emerald }]}
                  onPress={() => Linking.openURL(buildMapsNavigationUrl(stop.lat, stop.lng, stop.receiverAddress))}
                >
                  <Navigation size={14} color="#FFFFFF" />
                  <Text style={styles.actionText}>Dẫn đường Maps</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: COLORS.secondary }]}
                  onPress={() => Linking.openURL(`tel:${stop.receiverPhone}`)}
                >
                  <Phone size={14} color="#FFFFFF" />
                  <Text style={styles.actionText}>Gọi</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: COLORS.primary }]}
                  onPress={() => router.push({ pathname: '/shipper/pod', params: { code: stop.trackingCode } })}
                >
                  <CheckCircle2 size={14} color="#FFFFFF" />
                  <Text style={styles.actionText}>Giao POD</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, backgroundColor: '#F1F5F9' },
  chipActive: { backgroundColor: COLORS.secondary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  optBtn: {
    backgroundColor: COLORS.purple,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  optBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  summaryBanner: {
    backgroundColor: '#EDE9FE',
    borderColor: '#C4B5FD',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: 4,
  },
  sumTitle: { fontSize: 15, fontWeight: '900', color: '#5B21B6' },
  sumSub: { fontSize: 12, color: '#6D28D9', fontWeight: '700' },
  stopCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  stopHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stopBadge: {
    backgroundColor: COLORS.purple,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stopNum: { color: '#FFFFFF', fontWeight: '900', fontSize: 11 },
  code: { flex: 1, fontSize: 14, fontWeight: '900', color: COLORS.text },
  receiver: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  addr: { fontSize: 12, color: COLORS.textMuted },
  meta: { fontSize: 11, color: COLORS.secondary, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },
});
