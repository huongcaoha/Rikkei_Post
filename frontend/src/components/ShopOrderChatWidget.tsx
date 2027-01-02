import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Empty, Tag, notification } from 'antd';
import { MessageCircle, X, Lock, ChevronRight, Truck } from 'lucide-react';
import { orderApi } from '../api/order';
import { useAuth } from '../context/AuthContext';
import { webSocketService } from '../services/websocket';
import { OrderChatMessage, OrderChatThreadSummary } from '../types';
import { OrderChatModal } from './OrderChatModal';

/**
 * Floating real-time inbox widget for Shop/Merchant & Customer users to see
 * incoming Instant Driver messages anywhere in the Web portal and reply live.
 */
export const ShopOrderChatWidget: React.FC = () => {
  const { user } = useAuth();
  const [inboxOpen, setInboxOpen] = useState(false);
  const [threads, setThreads] = useState<OrderChatThreadSummary[]>([]);
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});
  const [activeTrackingCode, setActiveTrackingCode] = useState<string | null>(null);
  const activeCodeRef = useRef<string | null>(null);

  useEffect(() => {
    activeCodeRef.current = activeTrackingCode;
  }, [activeTrackingCode]);

  const userRoles = user?.roles || [];
  const isStaffOrAdmin = userRoles.some((r) =>
    [
      'ROLE_ADMIN',
      'ROLE_BRANCH_MANAGER',
      'ROLE_POST_OFFICE_MANAGER',
      'ROLE_SHIPPER',
      'ROLE_WAREHOUSE_STAFF',
      'ROLE_DISPATCHER',
      'ROLE_SUPPORT',
      'ROLE_SECURITY_GUARD',
      'ROLE_SECURITY',
    ].includes(r)
  );
  const isShopUser = Boolean(
    user?.id &&
      !isStaffOrAdmin &&
      (userRoles.includes('ROLE_MERCHANT') || userRoles.includes('ROLE_CUSTOMER') || userRoles.length === 0)
  );

  const loadThreads = useCallback(async () => {
    if (!isShopUser) return;
    try {
      const list = await orderApi.getMyOrderChatSessions();
      setThreads(Array.isArray(list) ? list : []);
    } catch {
      // Keep cached threads silently on transient errors
    }
  }, [isShopUser]);

  const openChatWithDriver = useCallback((trackingCode: string) => {
    setInboxOpen(false);
    setActiveTrackingCode(trackingCode);
    setUnreadMap((prev) => {
      if (!prev[trackingCode]) return prev;
      const next = { ...prev };
      delete next[trackingCode];
      return next;
    });
    window.dispatchEvent(new CustomEvent('rikkei-order-chat-read', { detail: { trackingCode } }));
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('rikkei-order-chat-unread-sync', { detail: unreadMap }));
  }, [unreadMap]);

  useEffect(() => {
    const handleRead = (e: Event) => {
      const code = (e as CustomEvent<{ trackingCode?: string }>)?.detail?.trackingCode;
      if (!code) return;
      setUnreadMap((prev) => {
        if (!prev[code]) return prev;
        const next = { ...prev };
        delete next[code];
        return next;
      });
    };
    window.addEventListener('rikkei-order-chat-read', handleRead);
    return () => window.removeEventListener('rikkei-order-chat-read', handleRead);
  }, []);

  useEffect(() => {
    if (!isShopUser || !user?.id) {
      setThreads([]);
      setUnreadMap({});
      return;
    }

    void loadThreads();
    const poll = setInterval(() => {
      void loadThreads();
    }, 15000);

    const unsub = webSocketService.subscribe(`/topic/merchant/${user.id}`, (evt: any) => {
      if (evt?.type === 'CHAT_MESSAGE' && evt.message) {
        const msg = evt.message as OrderChatMessage;
        const code = String(evt.trackingCode || msg.trackingCode || '').trim();
        if (!code) return;

        const isFromSelf = msg.senderUserId === user.id || msg.senderRole === 'SHOP';

        setThreads((prev) => {
          const idx = prev.findIndex((t) => t.trackingCode === code);
          if (idx >= 0) {
            const existing = prev[idx];
            const updated: OrderChatThreadSummary = {
              ...existing,
              chatOpen: true,
              lastMessage: msg.content,
              lastSenderRole: msg.senderRole,
              lastSenderName: msg.senderName,
              lastMessageAt: msg.createdAt,
              driverName:
                existing.driverName || (msg.senderRole === 'DRIVER' ? msg.senderName : existing.driverName),
              messageCount: (existing.messageCount || 0) + 1,
            };
            return [updated, ...prev.filter((_, i) => i !== idx)];
          }
          const created: OrderChatThreadSummary = {
            orderId: msg.orderId || Number(evt.orderId || 0),
            trackingCode: code,
            currentStatus: 'PICKED_UP',
            chatOpen: true,
            driverName: msg.senderRole === 'DRIVER' ? msg.senderName : undefined,
            lastMessage: msg.content,
            lastSenderRole: msg.senderRole,
            lastSenderName: msg.senderName,
            lastMessageAt: msg.createdAt,
            messageCount: 1,
          };
          return [created, ...prev];
        });

        window.dispatchEvent(new CustomEvent('rikkei-order-chat-event', { detail: evt }));

        if (!isFromSelf && activeCodeRef.current !== code) {
          setUnreadMap((prev) => ({
            ...prev,
            [code]: (prev[code] || 0) + 1,
          }));

          const notifKey = `shop-chat-${code}`;
          notification.open({
            key: notifKey,
            placement: 'topRight',
            duration: 6,
            message: (
              <span className="font-bold text-blue-700">
                💬 Tài xế {msg.senderName || 'Shipper'} nhắn tin (#{code})
              </span>
            ),
            description: (
              <div className="space-y-2">
                <div className="text-xs text-gray-700 line-clamp-2">{msg.content}</div>
                <Button
                  type="primary"
                  size="small"
                  className="bg-blue-600"
                  onClick={() => {
                    notification.destroy(notifKey);
                    openChatWithDriver(code);
                  }}
                >
                  Trả lời ngay
                </Button>
              </div>
            ),
          });
        }
      } else if (evt?.type === 'CHAT_CLOSED') {
        const code = String(evt.trackingCode || '').trim();
        if (!code) return;
        setThreads((prev) =>
          prev.map((t) =>
            t.trackingCode === code
              ? {
                  ...t,
                  chatOpen: false,
                  closedReason: evt.closedReason || 'Đơn hàng đã hoàn thành — phiên trò chuyện đã kết thúc',
                }
              : t
          )
        );
        window.dispatchEvent(new CustomEvent('rikkei-order-chat-event', { detail: evt }));
      } else if (
        evt?.type === 'INSTANT_DRIVER_ASSIGNED' ||
        evt?.type === 'ORDER_STATUS_UPDATED'
      ) {
        void loadThreads();
      }
    });

    return () => {
      unsub();
      clearInterval(poll);
    };
  }, [isShopUser, user?.id, loadThreads, openChatWithDriver]);

  const totalUnread = useMemo(
    () => Object.values(unreadMap).reduce((sum, count) => sum + count, 0),
    [unreadMap]
  );

  const openThreadsCount = useMemo(
    () => threads.filter((t) => t.chatOpen).length,
    [threads]
  );

  if (!isShopUser) return null;

  return (
    <>
      {/* Floating Inbox Launcher */}
      {!inboxOpen && (
        <div className="fixed bottom-24 right-6 z-40">
          <Badge count={totalUnread} overflowCount={99}>
            <button
              type="button"
              onClick={() => {
                setInboxOpen(true);
                void loadThreads();
              }}
              title="Tin nhắn với Tài xế Hỏa tốc"
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg border border-blue-500 transition-all cursor-pointer font-semibold text-xs"
            >
              <MessageCircle size={17} />
              <span className="hidden sm:inline">Chat Tài xế</span>
              {openThreadsCount > 0 && (
                <span className="bg-white/20 px-1.5 py-0.5 rounded-full text-[10px]">
                  {openThreadsCount}
                </span>
              )}
            </button>
          </Badge>
        </div>
      )}

      {/* Compact Real-time Driver Chat Inbox Drawer */}
      {inboxOpen && (
        <div className="fixed bottom-24 right-3 sm:right-6 z-50 w-[calc(100vw-24px)] sm:w-[370px] max-h-[460px] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="bg-linear-to-r from-blue-700 to-blue-600 text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <MessageCircle size={17} />
              <span>Hộp thư Tài xế Hỏa tốc</span>
              {totalUnread > 0 && (
                <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                  {totalUnread} mới
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setInboxOpen(false)}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-gray-100 bg-slate-50/40 max-h-[380px]">
            {threads.length === 0 ? (
              <div className="p-6">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có đơn Hỏa tốc nào được tài xế tiếp nhận"
                />
              </div>
            ) : (
              threads.map((thread) => {
                const unread = unreadMap[thread.trackingCode] || 0;
                return (
                  <button
                    key={thread.trackingCode}
                    type="button"
                    onClick={() => openChatWithDriver(thread.trackingCode)}
                    className={`w-full text-left px-4 py-3 hover:bg-blue-50/70 transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                      unread > 0 ? 'bg-blue-50/60' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-gray-900">
                          #{thread.trackingCode}
                        </span>
                        <Tag
                          color={thread.chatOpen ? 'green' : 'default'}
                          className="m-0 text-[10px] leading-tight"
                        >
                          {thread.chatOpen ? 'Đang mở' : 'Đã đóng'}
                        </Tag>
                        {unread > 0 && (
                          <span className="bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {unread} mới
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-[11px] text-blue-700 font-semibold truncate">
                        <Truck size={12} />
                        <span>{thread.driverName || `Tài xế #${thread.driverId || '?'}`}</span>
                        {thread.driverPhone ? `• ${thread.driverPhone}` : ''}
                      </div>

                      <div className="text-xs text-gray-600 truncate flex items-center gap-1">
                        {!thread.chatOpen && <Lock size={11} className="text-gray-400 shrink-0" />}
                        <span className={unread > 0 ? 'font-bold text-gray-900' : ''}>
                          {thread.lastMessage
                            ? `${thread.lastSenderRole === 'SHOP' ? 'Bạn: ' : ''}${thread.lastMessage}`
                            : 'Bấm để mở hội thoại với tài xế'}
                        </span>
                      </div>
                    </div>

                    <ChevronRight size={16} className="text-gray-400 shrink-0 mt-1" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      <OrderChatModal
        open={Boolean(activeTrackingCode)}
        trackingCode={activeTrackingCode}
        onClose={() => {
          setActiveTrackingCode(null);
          void loadThreads();
        }}
      />
    </>
  );
};
