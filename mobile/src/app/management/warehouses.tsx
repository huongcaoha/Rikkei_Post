import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, Navigation } from 'lucide-react-native';
import { locationApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Warehouse } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScreenHeader } from '../../components/ScreenHeader';
import { buildMapsNavigationUrl } from '../../utils/navigation';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function WarehousesDirectoryScreen() {
  const { isAdmin } = useAuth();
  const insets = useSafeAreaInsets();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const list = await locationApi.getAllWarehouses().catch(() => locationApi.getWarehouses());
      setWarehouses(list || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggle = async (w: Warehouse) => {
    try {
      const updated = await locationApi.toggleWarehouseStatus(w.id);
      setWarehouses((prev) => prev.map((it) => (it.id === w.id ? updated : it)));
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không đổi được trạng thái kho');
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
      <ScreenHeader title="Mạng Lưới Kho & Bưu Cục" subtitle={`${warehouses.length} điểm trên toàn quốc`} />

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 24 }} />
      ) : (
        warehouses.map((w) => (
          <View key={w.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.code}>{w.code} • {w.type}</Text>
                <Text style={styles.name}>{w.name}</Text>
              </View>
              {isAdmin && <Switch value={w.isActive} onValueChange={() => handleToggle(w)} />}
            </View>
            <View style={{ flexDirection: 'row', gap: 5, alignItems: 'flex-start' }}>
              <MapPin size={14} color={COLORS.textMuted} style={{ marginTop: 2 }} />
              <Text style={styles.addr}>{w.address}</Text>
            </View>
            <View style={styles.footer}>
              <Text style={styles.cap}>Sức chứa: {w.capacityPackages || 0} kiện</Text>
              <TouchableOpacity
                style={styles.mapBtn}
                onPress={() => Linking.openURL(buildMapsNavigationUrl(w.latitude, w.longitude, w.address))}
              >
                <Navigation size={13} color="#FFFFFF" />
                <Text style={styles.mapText}>Dẫn đường</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  code: { fontSize: 11, fontWeight: '800', color: COLORS.secondary },
  name: { fontSize: 15, fontWeight: '900', color: COLORS.text },
  addr: { fontSize: 12, color: COLORS.textMuted, flex: 1 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  cap: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  mapBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.emerald, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.sm },
  mapText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
