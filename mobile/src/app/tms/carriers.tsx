import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Building2, Phone } from 'lucide-react-native';
import { carrierApi } from '../../api/endpoints';
import { CarrierPartner, CarrierTrip } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { formatVnd } from '../../services/cashCalculator';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function CarriersScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'PARTNERS' | 'TRIPS'>('PARTNERS');
  const [partners, setPartners] = useState<CarrierPartner[]>([]);
  const [trips, setTrips] = useState<CarrierTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [pList, tRes] = await Promise.all([
        carrierApi.getAllPartners().catch(() => []),
        carrierApi.getTrips().catch(() => ({ content: [] })),
      ]);
      setPartners(pList || []);
      setTrips(tRes?.content || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
      <ScreenHeader title="Đối Tác Vận Tải 3PL" subtitle="Nhà xe hợp đồng & chuyến thuê ngoài" />

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabBtn, tab === 'PARTNERS' && styles.tabActive]} onPress={() => setTab('PARTNERS')}>
          <Text style={[styles.tabText, tab === 'PARTNERS' && styles.tabTextActive]}>Đối tác ({partners.length})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, tab === 'TRIPS' && styles.tabActive]} onPress={() => setTab('TRIPS')}>
          <Text style={[styles.tabText, tab === 'TRIPS' && styles.tabTextActive]}>Chuyến 3PL ({trips.length})</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : tab === 'PARTNERS' ? (
        partners.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Building2 size={16} color={COLORS.secondary} />
                <Text style={styles.title}>{p.companyName}</Text>
              </View>
              <StatusBadge status={p.status} />
            </View>
            <Text style={styles.sub}>
              Mã: {p.partnerCode} • {p.vehicleFleetCount} đầu xe • SLA {p.slaScore}/100 ({p.onTimeDeliveryRate}% đúng giờ)
            </Text>
            <Text style={styles.sub}>Đơn giá: {formatVnd(p.contractPricePerKm)}/km • Tuyến: {p.routesOperated || 'Liên tỉnh'}</Text>
            {p.contactPhone ? (
              <TouchableOpacity style={styles.callRow} onPress={() => Linking.openURL(`tel:${p.contactPhone}`)}>
                <Phone size={13} color={COLORS.secondary} />
                <Text style={styles.callText}>{p.contactPerson || 'Liên hệ'} • {p.contactPhone}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ))
      ) : (
        trips.map((tr) => (
          <View key={tr.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{tr.manifestCode}</Text>
              <StatusBadge status={tr.status} />
            </View>
            <Text style={styles.sub}>
              {tr.sourceHubName || `Hub #${tr.sourceHubId}`} → {tr.destinationHubName || `Hub #${tr.destinationHubId}`}
            </Text>
            <Text style={styles.sub}>
              Xe {tr.licensePlate || '--'} • TX: {tr.driverName || '--'} • Chi phí: {formatVnd(tr.tripCost)}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: '#E2E8F0', alignItems: 'center' },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  tabTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 5 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '900', color: COLORS.text, flex: 1 },
  sub: { fontSize: 12, color: COLORS.textMuted },
  callRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  callText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
});
