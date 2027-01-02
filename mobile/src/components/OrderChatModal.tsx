import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock, Send, X } from 'lucide-react-native';
import { orderApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { webSocketService } from '../services/websocket';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { Order, OrderChatMessage, OrderChatSession } from '../types';
import { isOrderChatWritable, mergeOrderChatMessages } from '../utils/instantChat';
import { getScreenBottomPadding } from '../utils/safeArea';

interface OrderChatModalProps {
  visible: boolean;
  trackingCode: string | null;
  initialOrder?: Partial<Order> | null;
  onClose: () => void;
  onUnreadCleared?: (trackingCode: string) => void;
}

export const OrderChatModal: React.FC<OrderChatModalProps> = ({
  visible,
  trackingCode,
  initialOrder,
  onClose,
  onUnreadCleared,
}) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [session, setSession] = useState<OrderChatSession | null>(null);
  const [messages, setMessages] = useState<OrderChatMessage[]>([]);
  const [inputText, setInputText] = useState('');

  const loadSession = useCallback(
    async (silent: boolean = false) => {
      if (!trackingCode) return;
      if (!silent) setLoading(true);
      try {
        const data = await orderApi.getOrderChat(trackingCode);
        setSession(data);
        setMessages((prev) =>
          mergeOrderChatMessages(silent ? prev : [], data.messages || [], user?.userId)
        );
      } catch {
        // Keep current chat state on transient network glitch
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [trackingCode, user?.userId]
  );

  useEffect(() => {
    if (!visible || !trackingCode) {
      setInputText('');
      setSession(null);
      setMessages([]);
      return;
    }
    onUnreadCleared?.(trackingCode);
    void loadSession(false);

    const unsub = webSocketService.subscribe(`/topic/orders/${trackingCode}/chat`, (evt: any) => {
      if (evt?.type === 'CHAT_MESSAGE' && evt.message) {
        setMessages((prev) =>
          mergeOrderChatMessages(prev, evt.message as OrderChatMessage, user?.userId)
        );
      } else if (evt?.type === 'CHAT_CLOSED') {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                chatOpen: false,
                closedReason:
                  evt.closedReason || 'Đơn hàng đã hoàn thành — phiên trò chuyện đã kết thúc',
              }
            : prev
        );
      }
    });

    const timer = setInterval(() => {
      void loadSession(true);
    }, 2500);

    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [visible, trackingCode, loadSession, user?.userId, onUnreadCleared]);

  const effectiveOrder: Partial<Order> | null = session
    ? {
        id: session.orderId,
        trackingCode: session.trackingCode,
        serviceType: session.serviceType,
        currentStatus: session.currentStatus,
        instantDispatchStatus: session.instantDispatchStatus ?? undefined,
        instantDriverId: session.driverId ?? undefined,
        merchantId: session.shopId ?? undefined,
      }
    : (initialOrder ?? null);

  const writable = isOrderChatWritable(effectiveOrder, session, user?.userId);

  const handleSend = async () => {
    if (!trackingCode || sending) return;
    const trimmed = inputText.trim();
    if (!trimmed) return;
    if (!writable) {
      Alert.alert(
        'Phiên trò chuyện đã đóng',
        session?.closedReason || 'Đơn hàng đã hoàn thành/kết thúc, không thể nhắn thêm.'
      );
      return;
    }
    setSending(true);
    try {
      const sent = await orderApi.sendOrderChatMessage(trackingCode, trimmed);
      setMessages((prev) => mergeOrderChatMessages(prev, sent, user?.userId));
      setInputText('');
    } catch (err: any) {
      Alert.alert(
        'Không thể gửi tin nhắn',
        err?.response?.data?.message || 'Phiên trò chuyện đã kết thúc hoặc kết nối gián đoạn.'
      );
      void loadSession(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={[styles.body, { paddingBottom: getScreenBottomPadding(insets.bottom, 16) }]}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Trao đổi với Tài xế • #{trackingCode}</Text>
              <Text style={styles.sub}>
                {session?.driverName ||
                  initialOrder?.instantDriverName ||
                  (initialOrder?.instantDriverId
                    ? `Tài xế #${initialOrder.instantDriverId}`
                    : 'Đơn Hỏa tốc')}
                {session?.driverPhone
                  ? ` • ${session.driverPhone}`
                  : initialOrder?.instantDriverPhone
                    ? ` • ${initialOrder.instantDriverPhone}`
                    : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <X size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          {loading && messages.length === 0 ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.sub}>Đang tải tin nhắn...</Text>
            </View>
          ) : (
            <FlatList
              data={messages}
              keyExtractor={(item) => String(item.id)}
              style={styles.messagesList}
              contentContainerStyle={{ gap: 8, paddingVertical: 6 }}
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Text style={styles.sub}>
                    Chưa có tin nhắn nào giữa Shop và Tài xế cho đơn này.
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.rowWrap,
                    item.mine ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' },
                  ]}
                >
                  <View style={[styles.bubble, item.mine ? styles.bubbleMine : styles.bubblePeer]}>
                    <Text style={[styles.sender, item.mine && { color: '#DBEAFE' }]}>
                      {item.mine
                        ? 'Bạn (Shop)'
                        : `${item.senderName} (${item.senderRole === 'DRIVER' ? 'Tài xế' : 'Shop'})`}
                    </Text>
                    <Text style={[styles.content, item.mine && { color: '#FFFFFF' }]}>
                      {item.content}
                    </Text>
                    <Text style={[styles.time, item.mine && { color: '#BFDBFE' }]}>
                      {new Date(item.createdAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              )}
            />
          )}

          {!loading && !writable ? (
            <View style={styles.closedNotice}>
              <Lock size={15} color="#991B1B" />
              <Text style={styles.closedNoticeText}>
                {session?.closedReason ||
                  'Đơn hàng đã hoàn thành/kết thúc — phiên trò chuyện đã đóng.'}
              </Text>
            </View>
          ) : (
            <View style={styles.inputRow}>
              <TextInput
                style={styles.textInput}
                value={inputText}
                onChangeText={setInputText}
                placeholder="Nhập tin nhắn gửi tài xế..."
                placeholderTextColor={COLORS.textLight}
                maxLength={2000}
                multiline
              />
              <TouchableOpacity
                style={[styles.sendBtn, (sending || !inputText.trim()) && { opacity: 0.5 }]}
                disabled={sending || !inputText.trim()}
                onPress={handleSend}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={16} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  body: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: 10,
    maxHeight: '84%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 14, fontWeight: '900', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted },
  centerState: { paddingVertical: 28, alignItems: 'center', gap: 6 },
  messagesList: { maxHeight: 280, minHeight: 150 },
  rowWrap: { flexDirection: 'row' },
  bubble: {
    maxWidth: '82%',
    borderRadius: RADIUS.md,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 2,
  },
  bubbleMine: { backgroundColor: '#2563EB' },
  bubblePeer: { backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  sender: { fontSize: 10, fontWeight: '800', color: '#475569' },
  content: { fontSize: 13, color: COLORS.text, lineHeight: 18 },
  time: { fontSize: 9.5, color: COLORS.textLight, textAlign: 'right' },
  closedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  closedNoticeText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#991B1B' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
    backgroundColor: '#F8FAFC',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
