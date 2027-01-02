import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Empty, Input, Modal, Spin, Tag, message } from 'antd';
import { Lock, MessageCircle, Send } from 'lucide-react';
import { orderApi } from '../api/order';
import { useAuth } from '../context/AuthContext';
import { OrderChatMessage, OrderChatSession } from '../types';
import { webSocketService } from '../services/websocket';

interface OrderChatModalProps {
  open: boolean;
  trackingCode: string | null;
  onClose: () => void;
}

const TERMINAL_CHAT_STATUSES = new Set([
  'DELIVERED',
  'RETURNED',
  'CANCELLED',
  'COMPLETED',
  'RETURNED_TO_SENDER',
]);

function mergeMessages(
  existing: OrderChatMessage[],
  incoming: OrderChatMessage | OrderChatMessage[] | undefined,
  currentShopOrUserId?: number
): OrderChatMessage[] {
  if (!incoming) return existing;
  const list = Array.isArray(incoming) ? incoming : [incoming];
  if (list.length === 0) return existing;
  const map = new Map<number, OrderChatMessage>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of list) {
    if (item && typeof item.id === 'number') {
      const resolvedMine =
        typeof item.mine === 'boolean' && item.mine
          ? true
          : currentShopOrUserId != null
            ? item.senderUserId === currentShopOrUserId
            : Boolean(item.mine);
      map.set(item.id, { ...item, mine: resolvedMine });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}

export const OrderChatModal: React.FC<OrderChatModalProps> = ({
  open,
  trackingCode,
  onClose,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [session, setSession] = useState<OrderChatSession | null>(null);
  const [messages, setMessages] = useState<OrderChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadSession = useCallback(
    async (silent = false) => {
      if (!trackingCode) return;
      if (!silent) setLoading(true);
      try {
        const data = await orderApi.getOrderChat(trackingCode);
        setSession(data);
        setMessages((prev) =>
          silent
            ? mergeMessages(prev, data.messages || [], user?.id ?? data.shopId ?? undefined)
            : mergeMessages([], data.messages || [], user?.id ?? data.shopId ?? undefined)
        );
      } catch (err: any) {
        if (!silent) {
          message.error(err?.response?.data?.message || 'Không thể tải lịch sử trò chuyện đơn hàng');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [trackingCode, user?.id]
  );

  useEffect(() => {
    if (!open || !trackingCode) {
      setInputValue('');
      setSession(null);
      setMessages([]);
      return;
    }
    window.dispatchEvent(new CustomEvent('rikkei-order-chat-read', { detail: { trackingCode } }));
    void loadSession(false);

    const unsubscribe = webSocketService.subscribe(`/topic/orders/${trackingCode}/chat`, (evt: any) => {
      if (evt?.type === 'CHAT_MESSAGE' && evt.message) {
        window.dispatchEvent(new CustomEvent('rikkei-order-chat-read', { detail: { trackingCode } }));
        setMessages((prev) =>
          mergeMessages(prev, evt.message as OrderChatMessage, user?.id ?? undefined)
        );
      } else if (evt?.type === 'CHAT_CLOSED') {
        setSession((prev) =>
          prev
            ? {
                ...prev,
                chatOpen: false,
                closedReason: evt.closedReason || 'Đơn hàng đã hoàn thành — phiên trò chuyện đã kết thúc',
              }
            : prev
        );
      }
    });

    const pollTimer = setInterval(() => {
      void loadSession(true);
    }, 3000);

    return () => {
      unsubscribe();
      clearInterval(pollTimer);
    };
  }, [open, trackingCode, loadSession, user?.id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, open]);

  const isWritable = Boolean(
    session &&
      session.chatAvailable &&
      session.chatOpen &&
      !TERMINAL_CHAT_STATUSES.has(String(session.currentStatus || '').toUpperCase())
  );

  const handleSend = async () => {
    if (!trackingCode || !isWritable || sending) return;
    const text = inputValue.trim();
    if (!text) return;
    setSending(true);
    try {
      const sent = await orderApi.sendOrderChatMessage(trackingCode, text);
      setMessages((prev) => mergeMessages(prev, sent, sent.senderUserId));
      setInputValue('');
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể gửi tin nhắn');
      void loadSession(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={560}
      title={
        <div className="flex items-center justify-between pr-6 gap-2">
          <div className="flex items-center gap-2 text-blue-700 font-bold">
            <MessageCircle size={18} />
            <span>Nhắn tin đơn Hỏa tốc #{trackingCode}</span>
          </div>
          {session && (
            <Tag color={isWritable ? 'green' : 'red'} className="font-bold m-0">
              {isWritable ? 'Đang mở' : 'Đã kết thúc'}
            </Tag>
          )}
        </div>
      }
    >
      <div className="space-y-3 mt-2">
        {session?.driverName && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
            <div>
              Tài xế: <strong>{session.driverName}</strong>
              {session.driverPhone ? ` • ${session.driverPhone}` : ''}
            </div>
            <span className="text-[11px] text-blue-700 font-semibold">
              Trạng thái: {session.currentStatus}
            </span>
          </div>
        )}

        <div className="h-72 overflow-y-auto bg-slate-50 border border-gray-200 rounded-2xl p-3 space-y-2.5">
          {loading && messages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <Spin />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <Empty description="Chưa có tin nhắn nào giữa Shop và Tài xế" />
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                    m.mine
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-gray-200 text-gray-800'
                  }`}
                >
                  <div className={`text-[10px] font-bold mb-0.5 ${m.mine ? 'text-blue-100' : 'text-gray-500'}`}>
                    {m.mine ? 'Bạn' : `${m.senderName} (${m.senderRole === 'DRIVER' ? 'Tài xế' : 'Shop'})`}
                  </div>
                  <div className="whitespace-pre-wrap break-words leading-relaxed text-[13px]">
                    {m.content}
                  </div>
                  <div className={`text-[10px] mt-1 text-right ${m.mine ? 'text-blue-100' : 'text-gray-400'}`}>
                    {new Date(m.createdAt).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {!loading && !isWritable ? (
          <Alert
            type="warning"
            showIcon
            icon={<Lock size={16} />}
            className="rounded-xl"
            message="Phiên trò chuyện đã đóng"
            description={
              session?.closedReason ||
              'Đơn hàng đã hoàn thành hoặc kết thúc, không thể gửi thêm tin nhắn mới.'
            }
          />
        ) : (
          <div className="flex items-end gap-2">
            <Input.TextArea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Nhập tin nhắn trao đổi với tài xế (Enter để gửi)..."
              autoSize={{ minRows: 2, maxRows: 4 }}
              maxLength={2000}
              disabled={!isWritable || sending}
            />
            <Button
              type="primary"
              icon={<Send size={15} />}
              loading={sending}
              disabled={!isWritable || !inputValue.trim()}
              onClick={() => void handleSend()}
              className="h-10 font-semibold"
            >
              Gửi
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
};
