import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, MessageCircle, Phone, QrCode, Star, Truck } from 'lucide-react-native';
import { orderApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { Order, OrderTrackingLog } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { OrderChatModal } from '../../components/OrderChatModal';
import { ScreenHeader } from '../../components/ScreenHeader';
import { StatusBadge } from '../../components/StatusBadge';
import { computeShopNetWalletCredit, formatVnd } from '../../services/cashCalculator';
import {
  canOpenOrderChat,
  isOrderChatWritable,
} from '../../utils/instantChat';
import {
  canRateInstantDriverOrder,
  getEffectiveInstantRatingDisplay,
  validateRatingInput,
} from '../../utils/instantRating';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

export default function OrderDetailScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [timeline, setTimeline] = useState<OrderTrackingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [submittingRating, setSubmittingRating] = useState<boolean>(false);
  const [chatModalOpen, setChatModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!code) return;
    orderApi
      .trackPublic(code)
      .then((res) => {
        setOrder(res.order);
        setTimeline(res.timeline || []);
      })
      .catch(() => {
        orderApi.getByTrackingCode(code).then(setOrder).catch(() => {});
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleSubmitRating = async () => {
    if (!order || submittingRating) return;
    try {
      const validated = validateRatingInput(ratingValue, ratingComment);
      setSubmittingRating(true);
      const updated = await orderApi.rateInstantDriver(order.trackingCode, validated);
      setOrder(updated);
      setRatingComment('');
      Alert.alert('Cảm ơn đánh giá!', `Đã ghi nhận ${validated.rating} sao cho tài xế.`);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể gửi đánh giá tài xế. Vui lòng thử lại.';
      Alert.alert('Không thể gửi đánh giá', msg);
    } finally {
      setSubmittingRating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.center, { padding: SPACING.lg }]}>
        <Text style={styles.empty}>Không tìm thấy thông tin vận đơn [{code}].</Text>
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
          paddingBottom: getScreenBottomPadding(insets.bottom, 28),
        },
      ]}
    >
      <ScreenHeader
        title={`Đơn ${order.trackingCode}`}
        subtitle={`Định tuyến: ${order.routingCode || 'Tiêu chuẩn'}`}
        rightSlot={
          <TouchableOpacity style={styles.qrIconBtn} onPress={() => router.push(`/orders/label/${order.trackingCode}`)}>
            <QrCode size={18} color={COLORS.primary} />
          </TouchableOpacity>
        }
      />

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Trạng thái hiện tại</Text>
          <StatusBadge status={order.currentStatus} />
        </View>
        {order.estimatedDeliveryAt ? (
          <Text style={styles.eta}>
            Dự kiến giao: {new Date(order.estimatedDeliveryAt).toLocaleString('vi-VN')}
          </Text>
        ) : null}
        {order.assignedShipperName ? (
          <View style={styles.shipperRow}>
            <Truck size={15} color={COLORS.secondary} />
            <Text style={styles.shipperName}>Bưu tá: {order.assignedShipperName}</Text>
            {order.assignedShipperPhone ? (
              <TouchableOpacity onPress={() => Linking.openURL(`tel:${order.assignedShipperPhone}`)}>
                <Phone size={15} color={COLORS.emerald} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Người gửi & Người nhận</Text>
        <Text style={styles.bold}>Từ: {order.senderName} • {order.senderPhone}</Text>
        <Text style={styles.sub}>{order.senderAddress}</Text>
        <View style={styles.divider} />
        <Text style={styles.bold}>Đến: {order.receiverName} • {order.receiverPhone}</Text>
        <Text style={styles.sub}>{order.receiverAddress}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Chi tiết Cước phí & COD ({order.billableWeightGram}g)</Text>
        <View style={styles.pRow}><Text style={styles.l}>Cước vận chuyển chính:</Text><Text style={styles.v}>{formatVnd(order.shippingFee)}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Phí thu hộ COD (1%):</Text><Text style={styles.v}>{formatVnd(order.codFee)}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Bảo hiểm + Lấy tận nơi:</Text><Text style={styles.v}>{formatVnd((order.insuranceFee || 0) + (order.pickupFee || 0))}</Text></View>
        <View style={styles.pRow}><Text style={styles.l}>Bên trả cước:</Text><Text style={styles.v}>{order.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'}</Text></View>
        <View style={[styles.pRow, styles.divider]}>
          <Text style={styles.bold}>Tổng cước:</Text>
          <Text style={[styles.bold, { color: COLORS.secondary }]}>{formatVnd(order.totalFee)}</Text>
        </View>
        <View style={styles.pRow}>
          <Text style={styles.bold}>Tiền thu hộ COD:</Text>
          <Text style={[styles.bold, { color: COLORS.primary }]}>{formatVnd(order.codAmount)}</Text>
        </View>
        <View style={styles.pRow}>
          <Text style={styles.l}>Thực nhận về Ví Shop (khi giao xong):</Text>
          <Text style={[styles.v, { color: COLORS.emerald }]}>{formatVnd(computeShopNetWalletCredit(order))}</Text>
        </View>
      </View>

      {order.serviceType === 'INSTANT' && order.instantDriverId ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Tài xế Hỏa tốc &amp; Đánh giá</Text>
            <View style={styles.avgRatingPill}>
              <Star size={12} color="#D97706" fill="#F59E0B" />
              <Text style={styles.avgRatingText}>
                {getEffectiveInstantRatingDisplay(order).averageRating.toFixed(1)}/5 (
                {getEffectiveInstantRatingDisplay(order).ratingCount} đơn)
              </Text>
            </View>
          </View>
          <Text style={styles.bold}>
            {order.instantDriverName || `Tài xế #${order.instantDriverId}`}
            {order.instantDriverPhone ? ` • ${order.instantDriverPhone}` : ''}
          </Text>
          {(order.instantDriverVehiclePlate || order.instantDriverVehicleBrand) ? (
            <Text style={styles.sub}>
              Xe: {order.instantDriverVehiclePlate || '—'}
              {order.instantDriverVehicleBrand ? ` (${order.instantDriverVehicleBrand})` : ''}
            </Text>
          ) : null}

          {canOpenOrderChat(order, user?.userId, user?.roles) ? (
            <TouchableOpacity
              style={[
                styles.chatOpenBtn,
                !isOrderChatWritable(order, null, user?.userId) && styles.chatOpenBtnClosed,
              ]}
              onPress={() => setChatModalOpen(true)}
            >
              <MessageCircle size={15} color="#FFFFFF" />
              <Text style={styles.chatOpenBtnText}>
                {isOrderChatWritable(order, null, user?.userId)
                  ? 'Nhắn tin với tài xế'
                  : 'Xem lại lịch sử chat (Đã kết thúc)'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {order.currentStatus === 'DELIVERED' ? (
            <View style={styles.ratingBox}>
              {(() => {
                const ratingDisplay = getEffectiveInstantRatingDisplay(order);
                const canRate = canRateInstantDriverOrder(order, user?.userId, user?.roles);
                return (
                  <>
                    <View style={styles.rowBetween}>
                      <Text style={styles.ratingTitle}>
                        Đánh giá đơn này: {ratingDisplay.rating}/5 sao
                      </Text>
                      <Text
                        style={[
                          styles.ratingStatusTag,
                          ratingDisplay.isDefault ? styles.ratingDefaultTag : styles.ratingDoneTag,
                        ]}
                      >
                        {ratingDisplay.isDefault ? 'Mặc định 5★' : 'Đã đánh giá'}
                      </Text>
                    </View>
                    {order.driverRatingComment ? (
                      <Text style={styles.ratingCommentText}>
                        Ghi chú: {order.driverRatingComment}
                      </Text>
                    ) : (
                      <Text style={styles.ratingHelper}>
                        Mặc định hệ thống chấm 5★ cho tài xế nếu không đánh giá thủ công. Tài xế điểm cao sẽ được ưu tiên nhận đơn trước.
                      </Text>
                    )}

                    {canRate ? (
                      <View style={styles.ratingForm}>
                        <View style={styles.starsRow}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <TouchableOpacity
                              key={star}
                              onPress={() => setRatingValue(star)}
                              style={styles.starBtn}
                            >
                              <Star
                                size={26}
                                color={star <= ratingValue ? '#D97706' : '#CBD5E1'}
                                fill={star <= ratingValue ? '#F59E0B' : 'transparent'}
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                        <TextInput
                          style={styles.ratingInput}
                          value={ratingComment}
                          onChangeText={setRatingComment}
                          placeholder="Ghi chú đánh giá tài xế (thái độ, tốc độ...)"
                          placeholderTextColor={COLORS.textLight}
                          multiline
                          maxLength={1000}
                        />
                        <TouchableOpacity
                          style={[styles.ratingSubmitBtn, submittingRating && { opacity: 0.65 }]}
                          onPress={handleSubmitRating}
                          disabled={submittingRating}
                        >
                          {submittingRating ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.ratingSubmitText}>
                              Gửi đánh giá ({ratingValue} sao)
                            </Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </>
                );
              })()}
            </View>
          ) : null}
        </View>
      ) : null}

      {(order.podPhotoUrl || order.podSignatureUrl) && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Bằng chứng giao hàng (POD)</Text>
          {order.podReceiverName ? <Text style={styles.sub}>Người nhận thực tế: {order.podReceiverName}</Text> : null}
          {order.podPhotoUrl ? <Image source={{ uri: order.podPhotoUrl }} style={styles.podImg} /> : null}
          {order.podSignatureUrl ? <Image source={{ uri: order.podSignatureUrl }} style={styles.sigImg} resizeMode="contain" /> : null}
        </View>
      )}

      {timeline.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Hành trình đơn hàng ({timeline.length})</Text>
          {timeline.map((log, i) => (
            <View key={log.id || i} style={styles.logRow}>
              <MapPin size={14} color={i === 0 ? COLORS.primary : COLORS.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>{log.locationName}</Text>
                <Text style={styles.sub}>{log.description}</Text>
                <Text style={styles.time}>{new Date(log.createdAt).toLocaleString('vi-VN')}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <OrderChatModal
        visible={chatModalOpen}
        trackingCode={order.trackingCode}
        initialOrder={order}
        onClose={() => setChatModalOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  empty: { color: COLORS.textMuted, fontSize: 13 },
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: SPACING.lg, gap: 12 },
  qrIconBtn: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border },
  card: { backgroundColor: '#FFFFFF', borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  eta: { fontSize: 12, fontWeight: '700', color: COLORS.emerald },
  shipperRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  shipperName: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  bold: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  divider: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 6, marginTop: 4 },
  pRow: { flexDirection: 'row', justifyContent: 'space-between' },
  l: { fontSize: 12, color: COLORS.textMuted },
  v: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  podImg: { width: '100%', height: 190, borderRadius: RADIUS.md },
  sigImg: { width: '100%', height: 110, backgroundColor: '#F8FAFC', borderRadius: RADIUS.sm },
  logRow: { flexDirection: 'row', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  time: { fontSize: 10, color: COLORS.textLight, marginTop: 2 },
  avgRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  avgRatingText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  ratingBox: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  ratingTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  ratingStatusTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  ratingDefaultTag: { backgroundColor: '#FEF3C7', color: '#B45309' },
  ratingDoneTag: { backgroundColor: '#DCFCE7', color: '#15803D' },
  ratingCommentText: { fontSize: 12, color: COLORS.text },
  ratingHelper: { fontSize: 11, color: COLORS.textMuted, lineHeight: 16 },
  ratingForm: { marginTop: 4, gap: 8 },
  starsRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  starBtn: { padding: 4 },
  ratingInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 62,
    textAlignVertical: 'top',
    fontSize: 12,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  ratingSubmitBtn: {
    backgroundColor: '#D97706',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingSubmitText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  chatOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    marginTop: 4,
  },
  chatOpenBtnClosed: {
    backgroundColor: '#475569',
  },
  chatOpenBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
