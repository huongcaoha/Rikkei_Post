import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, MessageCircle, Phone, PlusCircle, QrCode, Search, Star, X } from 'lucide-react-native';
import { orderApi, shipperApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { webSocketService } from '../../services/websocket';
import { CompleteDeliveryRequest, Order, OrderChatMessage, OrderChatThreadSummary } from '../../types';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { OrderChatModal } from '../../components/OrderChatModal';
import { StatusBadge } from '../../components/StatusBadge';
import { applyIncomingChatWsEventToThreads, isOrderChatWritable } from '../../utils/instantChat';
import {
  buildDeliveryCashConfirmPrompt,
  buildTelUrl,
  formatDisplayDate,
  formatLocalDate,
  formatVnd,
  getDaysInMonth,
  isHighValueOrder,
  shiftIsoDate,
  toIsoDateParts,
} from '../../services/cashCalculator';
import { enqueueOfflineAction } from '../../services/offlineQueue';
import { getScreenBottomPadding, getScreenTopPadding } from '../../utils/safeArea';

const DEFAULT_STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'CREATED', label: 'Mới tạo' },
  { key: 'DELIVERING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Thành công' },
  { key: 'DELIVERY_FAILED', label: 'Thất bại' },
];

const SHIPPER_STATUS_TABS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DELIVERING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Thành công' },
  { key: 'DELIVERY_FAILED', label: 'Thất bại' },
  { key: 'PICKED_UP', label: 'Đã lấy' },
  { key: 'CREATED', label: 'Cần lấy' },
];

export default function OrdersScreen() {
  const { user, isMerchantOrCustomer, isShipper } = useAuth();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(() => formatLocalDate(new Date()));
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const [pickerMonth, setPickerMonth] = useState(() => new Date().getMonth() + 1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [completingOrderId, setCompletingOrderId] = useState<number | null>(null);
  const [chatThreads, setChatThreads] = useState<OrderChatThreadSummary[]>([]);
  const [unreadByCode, setUnreadByCode] = useState<Record<string, number>>({});
  const [chatModalOrder, setChatModalOrder] = useState<Partial<Order> | null>(null);
  const [liveChatBanner, setLiveChatBanner] = useState<{
    trackingCode: string;
    senderName: string;
    content: string;
  } | null>(null);
  const activeChatCodeRef = useRef<string | null>(null);

  useEffect(() => {
    activeChatCodeRef.current = chatModalOrder?.trackingCode || null;
  }, [chatModalOrder?.trackingCode]);

  const todayIso = formatLocalDate(new Date());
  const yesterdayIso = shiftIsoDate(todayIso, -1);

  const handleCallPhone = (phone?: string | null) => {
    const telUrl = buildTelUrl(phone);
    if (!telUrl) {
      Alert.alert('Thiếu số điện thoại', 'Đơn hàng chưa có số điện thoại khách hàng hợp lệ.');
      return;
    }
    Linking.openURL(telUrl).catch(() => {
      Alert.alert('Không thể mở trình gọi điện', `Số điện thoại khách hàng: ${phone}`);
    });
  };

  const loadOrders = useCallback(async () => {
    try {
      const [data, sessions] = await Promise.all([
        orderApi.getMyOrders(0, 50, status, selectedDate ?? undefined),
        isMerchantOrCustomer ? orderApi.getMyChatSessions().catch(() => []) : Promise.resolve([]),
      ]);
      setOrders(data?.content || []);
      if (isMerchantOrCustomer) {
        setChatThreads(sessions);
      }
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status, selectedDate, isMerchantOrCustomer]);

  const openChatForOrder = useCallback((target: Partial<Order> | OrderChatThreadSummary) => {
    const code = target.trackingCode || '';
    if (!code) return;
    setChatModalOrder({
      trackingCode: code,
      serviceType: 'INSTANT',
      currentStatus: target.currentStatus || 'PICKED_UP',
      instantDispatchStatus: target.instantDispatchStatus ?? undefined,
      instantDriverId:
        (target as Partial<Order>).instantDriverId ??
        (target as OrderChatThreadSummary).driverId ??
        undefined,
      instantDriverName:
        (target as Partial<Order>).instantDriverName ??
        (target as OrderChatThreadSummary).driverName ??
        undefined,
      instantDriverPhone:
        (target as Partial<Order>).instantDriverPhone ??
        (target as OrderChatThreadSummary).driverPhone ??
        undefined,
      merchantId:
        (target as Partial<Order>).merchantId ??
        (target as OrderChatThreadSummary).shopId ??
        user?.userId,
    });
    setUnreadByCode((prev) => {
      if (!prev[code]) return prev;
      const next = { ...prev };
      delete next[code];
      return next;
    });
    setLiveChatBanner((prev) => (prev?.trackingCode === code ? null : prev));
  }, [user?.userId]);

  useEffect(() => {
    if (!isMerchantOrCustomer || !user?.userId) return;
    const unsub = webSocketService.subscribe(`/topic/merchant/${user.userId}`, (evt: any) => {
      if (evt?.type === 'CHAT_MESSAGE' && evt.message) {
        const msg = evt.message as OrderChatMessage;
        const code = String(evt.trackingCode || msg.trackingCode || '').trim();
        if (!code) return;
        setChatThreads((prev) => applyIncomingChatWsEventToThreads(prev, evt, user.userId));
        const isFromSelf = msg.senderUserId === user.userId || msg.senderRole === 'SHOP';
        if (!isFromSelf && activeChatCodeRef.current !== code) {
          setUnreadByCode((prev) => ({
            ...prev,
            [code]: (prev[code] || 0) + 1,
          }));
          setLiveChatBanner({
            trackingCode: code,
            senderName: msg.senderName || 'Tài xế',
            content: msg.content,
          });
        }
      } else if (evt?.type === 'CHAT_CLOSED') {
        setChatThreads((prev) => applyIncomingChatWsEventToThreads(prev, evt, user.userId));
      } else if (
        evt?.type === 'INSTANT_DRIVER_ASSIGNED' ||
        evt?.type === 'ORDER_STATUS_UPDATED'
      ) {
        void loadOrders();
      }
    });

    return () => {
      unsub();
    };
  }, [isMerchantOrCustomer, user?.userId, loadOrders]);

  const openDatePicker = () => {
    const base = selectedDate || todayIso;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base);
    if (match) {
      setPickerYear(Number(match[1]));
      setPickerMonth(Number(match[2]));
    }
    setDateModalOpen(true);
  };

  const changePickerMonth = (delta: number) => {
    let m = pickerMonth + delta;
    let y = pickerYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setPickerMonth(m);
    setPickerYear(y);
  };

  useEffect(() => {
    setLoading(true);
    loadOrders();
  }, [loadOrders]);

  const executeCompleteDelivery = async (item: Order) => {
    if (isHighValueOrder(item)) {
      Alert.alert(
        'Đơn giá trị cao cần OTP',
        `Đơn [${item.trackingCode}] có giá trị >= 2.000.000đ nên cần nhập mã OTP 6 số từ khách hàng ở màn hình POD.`,
        [
          { text: 'Đóng', style: 'cancel' },
          {
            text: 'Mở màn hình POD',
            onPress: () => router.push({ pathname: '/shipper/pod', params: { code: item.trackingCode } }),
          },
        ]
      );
      return;
    }

    setCompletingOrderId(item.id);
    try {
      const payload: CompleteDeliveryRequest = {
        trackingCode: item.trackingCode,
        receiverName: item.receiverName,
        paymentMethod: 'CASH',
        cashCollectedConfirmed: true,
      };
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        await enqueueOfflineAction('COMPLETE_DELIVERY', payload);
        Alert.alert('Đã lưu ngoại tuyến', `Đơn [${item.trackingCode}] sẽ tự động đồng bộ hoàn thành khi có mạng.`);
        return;
      }

      await shipperApi.completeDelivery(payload);
      Alert.alert('Thành công', `Đã hoàn thành giao đơn [${item.trackingCode}]!`);
      await loadOrders();
    } catch (err: any) {
      Alert.alert(
        'Không thể hoàn thành',
        err?.response?.data?.message || err?.message || 'Lỗi xác nhận hoàn thành đơn hàng'
      );
    } finally {
      setCompletingOrderId(null);
    }
  };

  const handleCompleteOrderPress = (item: Order) => {
    const prompt = buildDeliveryCashConfirmPrompt(item);
    Alert.alert(prompt.title, prompt.message, [
      {
        text: prompt.requiresCashConfirm ? 'Chưa thu' : 'Hủy',
        style: 'cancel',
      },
      {
        text: prompt.requiresCashConfirm ? 'Đã thu đủ' : 'Hoàn thành đơn',
        onPress: () => {
          executeCompleteDelivery(item);
        },
      },
    ]);
  };

  const filtered = orders.filter((o) => {
    if (!search.trim()) return true;
    const kw = search.toLowerCase();
    return (
      o.trackingCode.toLowerCase().includes(kw) ||
      o.receiverName.toLowerCase().includes(kw) ||
      o.receiverPhone.includes(kw)
    );
  });

  return (
    <View style={[styles.container, { paddingTop: getScreenTopPadding(insets.top, 6) }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Danh sách Đơn hàng</Text>
        {isMerchantOrCustomer && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={[styles.createBtn, { backgroundColor: COLORS.secondary }]}
              onPress={() => router.push('/orders/batch')}
            >
              <Text style={styles.createBtnText}>Hàng loạt</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.createBtn} onPress={() => router.push('/orders/create')}>
              <PlusCircle size={16} color="#FFFFFF" />
              <Text style={styles.createBtnText}>Tạo đơn</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.searchBox}>
        <Search size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm mã vận đơn, tên hoặc SĐT người nhận..."
        />
      </View>

      {/* Date Filter Bar (Default: Today, supports day/month/year history) */}
      <View style={styles.dateBar}>
        <TouchableOpacity
          style={styles.dateStepBtn}
          onPress={() => setSelectedDate(shiftIsoDate(selectedDate || todayIso, -1))}
        >
          <ChevronLeft size={16} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.datePill} onPress={openDatePicker}>
          <Calendar size={14} color={COLORS.primary} />
          <Text style={styles.datePillText}>{formatDisplayDate(selectedDate)}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.dateStepBtn}
          onPress={() => setSelectedDate(shiftIsoDate(selectedDate || todayIso, 1))}
        >
          <ChevronRight size={16} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.dateChip, selectedDate === todayIso && styles.dateChipActive]}
          onPress={() => setSelectedDate(todayIso)}
        >
          <Text style={[styles.dateChipText, selectedDate === todayIso && styles.dateChipTextActive]}>Hôm nay</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.dateChip, selectedDate === yesterdayIso && styles.dateChipActive]}
          onPress={() => setSelectedDate(yesterdayIso)}
        >
          <Text style={[styles.dateChipText, selectedDate === yesterdayIso && styles.dateChipTextActive]}>Hôm qua</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.dateChip, !selectedDate && styles.dateChipAllActive]}
          onPress={() => setSelectedDate(null)}
        >
          <Text style={[styles.dateChipText, !selectedDate && styles.dateChipTextActive]}>Tất cả</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {(isShipper ? SHIPPER_STATUS_TABS : DEFAULT_STATUS_TABS).map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.chip, status === t.key && styles.chipActive]}
            onPress={() => setStatus(t.key)}
          >
            <Text style={[styles.chipText, status === t.key && styles.chipTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {liveChatBanner ? (
        <TouchableOpacity
          style={styles.liveChatBanner}
          onPress={() => {
            const matchedOrder = orders.find((o) => o.trackingCode === liveChatBanner.trackingCode);
            const matchedThread = chatThreads.find((t) => t.trackingCode === liveChatBanner.trackingCode);
            openChatForOrder(
              matchedOrder ||
                matchedThread || {
                  trackingCode: liveChatBanner.trackingCode,
                  serviceType: 'INSTANT',
                  currentStatus: 'PICKED_UP',
                }
            );
          }}
        >
          <MessageCircle size={17} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveChatBannerTitle}>
              💬 Tin nhắn mới từ {liveChatBanner.senderName} • #{liveChatBanner.trackingCode}
            </Text>
            <Text style={styles.liveChatBannerMsg} numberOfLines={1}>
              {liveChatBanner.content}
            </Text>
          </View>
          <Text style={styles.liveChatBannerCta}>Trả lời</Text>
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadOrders();
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>Không tìm thấy đơn hàng phù hợp.</Text>
          }
          renderItem={({ item }) => {
            const thread = chatThreads.find((t) => t.trackingCode === item.trackingCode);
            const unreadCount = unreadByCode[item.trackingCode] || 0;
            const overdue =
              item.estimatedDeliveryAt &&
              !['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED'].includes(item.currentStatus) &&
              new Date(item.estimatedDeliveryAt).getTime() < Date.now();
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/(tabs)/track', params: { code: item.trackingCode } })}
                  >
                    <Text style={styles.code}>{item.trackingCode}</Text>
                  </TouchableOpacity>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {overdue && (
                      <View style={styles.overdueTag}>
                        <Text style={styles.overdueTagText}>Quá hạn</Text>
                      </View>
                    )}
                    <StatusBadge status={item.currentStatus} />
                  </View>
                </View>

                <Text style={styles.receiver}>
                  {item.receiverName} • {item.receiverPhone}
                </Text>
                <Text style={styles.address} numberOfLines={2}>
                  {item.receiverAddress}
                </Text>

                <View style={styles.metaRow}>
                  <Text style={styles.meta}>COD: <Text style={styles.cod}>{formatVnd(item.codAmount)}</Text></Text>
                  <Text style={styles.meta}>
                    Cước: {formatVnd(item.totalFee)} ({item.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'})
                  </Text>
                </View>

                {item.serviceType === 'INSTANT' && item.currentStatus === 'DELIVERED' && item.instantDriverId ? (
                  <TouchableOpacity
                    style={styles.instantRatingStrip}
                    onPress={() => router.push(`/orders/${item.trackingCode}`)}
                  >
                    <Star size={13} color="#D97706" fill="#F59E0B" />
                    <Text style={styles.instantRatingText}>
                      {item.driverRatingIsDefault !== false && !item.driverRatedAt
                        ? `Tài xế ${item.driverRating ?? 5}★ (Mặc định) • Chạm để đánh giá`
                        : `Đã đánh giá ${item.driverRating ?? 5}★${item.driverRatingComment ? `: ${item.driverRatingComment}` : ''}`}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <View style={styles.actionsRow}>
                  {!isMerchantOrCustomer && buildTelUrl(item.receiverPhone) && (
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() => handleCallPhone(item.receiverPhone)}
                    >
                      <Phone size={14} color="#FFFFFF" />
                      <Text style={styles.callBtnText}>Gọi khách</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.outlineBtn}
                    onPress={() => router.push(`/orders/${item.trackingCode}`)}
                  >
                    <Text style={styles.outlineBtnText}>Chi tiết</Text>
                  </TouchableOpacity>
                  {isShipper ? (
                    item.currentStatus === 'DELIVERING' && (
                      <TouchableOpacity
                        style={styles.completeBtn}
                        disabled={completingOrderId === item.id}
                        onPress={() => handleCompleteOrderPress(item)}
                      >
                        {completingOrderId === item.id ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <CheckCircle2 size={14} color="#FFFFFF" />
                            <Text style={styles.completeBtnText}>Hoàn thành</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )
                  ) : (
                    <>
                      <TouchableOpacity
                        style={styles.outlineBtn}
                        onPress={() => router.push(`/orders/label/${item.trackingCode}`)}
                      >
                        <QrCode size={14} color={COLORS.text} />
                        <Text style={styles.outlineBtnText}>Tem QR</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.trackBtn}
                        onPress={() => router.push({ pathname: '/(tabs)/track', params: { code: item.trackingCode } })}
                      >
                        <Text style={styles.trackBtnText}>Hành trình</Text>
                      </TouchableOpacity>
                      {item.serviceType === 'INSTANT' && item.instantDriverId ? (
                        <TouchableOpacity
                          style={styles.chatQuickBtn}
                          onPress={() => openChatForOrder(item)}
                        >
                          <MessageCircle size={13} color="#FFFFFF" />
                          <Text style={styles.callBtnText}>
                            {isOrderChatWritable(item, null, user?.userId)
                              ? 'Nhắn tài xế'
                              : 'Lịch sử chat'}
                          </Text>
                          {unreadCount > 0 ? (
                            <View style={styles.unreadBadge}>
                              <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                            </View>
                          ) : null}
                        </TouchableOpacity>
                      ) : null}
                    </>
                  )}
                </View>

                {thread?.lastMessage ? (
                  <TouchableOpacity
                    style={styles.lastChatPreview}
                    onPress={() => openChatForOrder(item)}
                  >
                    <MessageCircle size={12} color="#2563EB" />
                    <Text style={styles.lastChatText} numberOfLines={1}>
                      <Text style={{ fontWeight: '800' }}>
                        {thread.lastSenderRole === 'SHOP'
                          ? 'Bạn: '
                          : `${thread.lastSenderName || 'Tài xế'}: `}
                      </Text>
                      {thread.lastMessage}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            );
          }}
        />
      )}

      <OrderChatModal
        visible={Boolean(chatModalOrder?.trackingCode)}
        trackingCode={chatModalOrder?.trackingCode || null}
        initialOrder={chatModalOrder}
        onClose={() => {
          setChatModalOrder(null);
          void loadOrders();
        }}
        onUnreadCleared={(code) => {
          setUnreadByCode((prev) => {
            if (!prev[code]) return prev;
            const next = { ...prev };
            delete next[code];
            return next;
          });
        }}
      />

      {/* Modal chọn Ngày / Tháng / Năm */}
      <Modal visible={dateModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBody, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Chọn Ngày / Tháng / Năm</Text>
              <TouchableOpacity onPress={() => setDateModalOpen(false)}>
                <X size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.monthNavRow}>
              <TouchableOpacity style={styles.monthNavBtn} onPress={() => setPickerYear((y) => y - 1)}>
                <Text style={styles.monthNavBtnText}>« Năm</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.monthNavBtn} onPress={() => changePickerMonth(-1)}>
                <ChevronLeft size={16} color={COLORS.text} />
              </TouchableOpacity>
              <Text style={styles.monthTitle}>
                Tháng {String(pickerMonth).padStart(2, '0')} / {pickerYear}
              </Text>
              <TouchableOpacity style={styles.monthNavBtn} onPress={() => changePickerMonth(1)}>
                <ChevronRight size={16} color={COLORS.text} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.monthNavBtn} onPress={() => setPickerYear((y) => y + 1)}>
                <Text style={styles.monthNavBtnText}>Năm »</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.daysGrid}>
              {Array.from({ length: getDaysInMonth(pickerYear, pickerMonth) }, (_, idx) => {
                const day = idx + 1;
                const iso = toIsoDateParts(pickerYear, pickerMonth, day);
                const isSelected = selectedDate === iso;
                const isToday = todayIso === iso;
                return (
                  <TouchableOpacity
                    key={iso}
                    style={[
                      styles.dayCell,
                      isToday && styles.dayCellToday,
                      isSelected && styles.dayCellActive,
                    ]}
                    onPress={() => {
                      setSelectedDate(iso);
                      setDateModalOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.dayCellText,
                        isToday && styles.dayCellTodayText,
                        isSelected && styles.dayCellActiveText,
                      ]}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalFooterBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => {
                  setSelectedDate(null);
                  setDateModalOpen(false);
                }}
              >
                <Text style={[styles.modalFooterBtnText, { color: COLORS.text }]}>Tất cả ngày</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalFooterBtn, { backgroundColor: COLORS.primary }]}
                onPress={() => {
                  setSelectedDate(todayIso);
                  setDateModalOpen(false);
                }}
              >
                <Text style={styles.modalFooterBtnText}>Hôm nay ({formatDisplayDate(todayIso)})</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, paddingTop: 50 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  createBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  searchBox: {
    marginHorizontal: SPACING.lg,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },
  dateBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    marginTop: 8,
  },
  dateStepBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  datePillText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  dateChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: '#E2E8F0',
  },
  dateChipActive: { backgroundColor: COLORS.primary },
  dateChipAllActive: { backgroundColor: '#1E293B' },
  dateChipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  dateChipTextActive: { color: '#FFFFFF' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalBody: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: 16, fontWeight: '900', color: COLORS.text },
  monthNavRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  monthNavBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  monthNavBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.text },
  monthTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayCell: {
    width: '12.8%',
    aspectRatio: 1,
    borderRadius: RADIUS.sm,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellToday: { borderColor: COLORS.primary, borderWidth: 1.5 },
  dayCellActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  dayCellText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  dayCellTodayText: { color: COLORS.primary, fontWeight: '900' },
  dayCellActiveText: { color: '#FFFFFF', fontWeight: '900' },
  modalFooter: { flexDirection: 'row', gap: 8, marginTop: 4 },
  modalFooterBtn: { flex: 1, paddingVertical: 11, borderRadius: RADIUS.md, alignItems: 'center' },
  modalFooterBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    marginVertical: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  list: { padding: SPACING.lg, paddingTop: 4, gap: 10 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  code: { fontSize: 15, fontWeight: '900', color: COLORS.primary },
  overdueTag: { backgroundColor: COLORS.dangerSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  overdueTagText: { color: COLORS.danger, fontSize: 10, fontWeight: '800' },
  receiver: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  address: { fontSize: 12, color: COLORS.textMuted },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  meta: { fontSize: 12, color: COLORS.textMuted },
  cod: { color: COLORS.primary, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.emerald,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  callBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  chatQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#2563EB',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  instantRatingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  instantRatingText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  completeBtn: {
    flex: 1,
    minWidth: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  completeBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  outlineBtn: {
    flex: 1,
    minWidth: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  trackBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.secondarySoft,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
  },
  trackBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  liveChatBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: SPACING.lg,
    marginBottom: 8,
    backgroundColor: '#1D4ED8',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  liveChatBannerTitle: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
  liveChatBannerMsg: { fontSize: 12, color: '#DBEAFE', marginTop: 1 },
  liveChatBannerCta: {
    fontSize: 11,
    fontWeight: '900',
    color: '#1D4ED8',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  unreadBadge: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: { fontSize: 10, fontWeight: '900', color: '#FFFFFF' },
  lastChatPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  lastChatText: { flex: 1, fontSize: 11.5, color: '#1E3A8A' },
});
