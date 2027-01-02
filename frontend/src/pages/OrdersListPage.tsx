import React, { useEffect, useState } from 'react';
import { Badge, Card, Table, Tag, Button, Input, Select, Space, message, Modal, Form, DatePicker, Popconfirm, Rate } from 'antd';
import { Printer, Search, PlusCircle, RefreshCw, Eye, Edit3, Scan, Phone, MapPin, Calendar, XCircle, AlertTriangle, Star, MessageCircle } from 'lucide-react';
import dayjs, { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { orderApi } from '../api/order';
import { shipperApi } from '../api/shipper';
import { parseDriverCancelReasons } from '../api/complaint';
import { Order } from '../types';
import { useAuth } from '../context/AuthContext';
import { ContinuousScannerModal } from '../components/ContinuousScannerModal';
import { OrderComplaintModal } from '../components/OrderComplaintModal';
import { OrderChatModal } from '../components/OrderChatModal';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';

export const OrdersListPage: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(() => dayjs());

  // Trạng thái modal quét mã liên tục không cần xác nhận
  const [quickScannerOpen, setQuickScannerOpen] = useState<boolean>(false);

  // Trạng thái cập nhật trạng thái đơn hàng thủ công
  const [statusModalOpen, setStatusModalOpen] = useState<boolean>(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);
  const [cancelModalOrder, setCancelModalOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [rateModalOrder, setRateModalOrder] = useState<Order | null>(null);
  const [rateStars, setRateStars] = useState<number>(5);
  const [rateComment, setRateComment] = useState<string>('');
  const [submittingRating, setSubmittingRating] = useState<boolean>(false);
  const [complaintOrder, setComplaintOrder] = useState<Order | null>(null);
  const [chatTrackingCode, setChatTrackingCode] = useState<string | null>(null);
  const [chatUnreadByCode, setChatUnreadByCode] = useState<Record<string, number>>({});
  const [statusForm] = Form.useForm();

  const navigate = useNavigate();

  const userRoles = user?.roles || [];
  const isAdmin = userRoles.includes('ROLE_ADMIN');
  const isBranchManager = userRoles.includes('ROLE_BRANCH_MANAGER');
  const isPostOfficeManager = userRoles.includes('ROLE_POST_OFFICE_MANAGER');
  const isWarehouseStaff = userRoles.includes('ROLE_WAREHOUSE_STAFF');
  const isShipper = userRoles.includes('ROLE_SHIPPER');
  const isDispatcher = userRoles.includes('ROLE_DISPATCHER');
  const isSupport = userRoles.includes('ROLE_SUPPORT');
  const isSecurityGuard = userRoles.includes('ROLE_SECURITY_GUARD') || userRoles.includes('ROLE_SECURITY');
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
  // Chỉ Shop / Khách hàng thuần túy mới được tạo đơn hàng theo chỉ đạo
  const canCreateOrder = (userRoles.includes('ROLE_MERCHANT') || userRoles.includes('ROLE_CUSTOMER')) && !isStaffOrAdmin;
  // Bưu tá và các cấp quản lý bưu cục/kho có quyền cập nhật trạng thái đơn hàng (trừ bảo vệ & hỗ trợ CSKH)
  const canUpdateStatus = isStaffOrAdmin && !isSecurityGuard && !isSupport;
  // Chỉ nhân viên kho hoặc quản lý mới có quyền xác nhận đơn đã nhập kho (AT_SORTING_HUB)
  const canInboundWarehouse = isAdmin || isBranchManager || isPostOfficeManager || isWarehouseStaff;

  useEffect(() => {
    fetchOrders();

    const handleOrderUpdated = () => {
      fetchOrders();
    };
    const handleChatUnreadSync = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, number>>)?.detail;
      if (detail && typeof detail === 'object') {
        setChatUnreadByCode(detail);
      }
    };
    window.addEventListener('rikkei-order-updated', handleOrderUpdated);
    window.addEventListener('rikkei-order-chat-unread-sync', handleChatUnreadSync);
    return () => {
      window.removeEventListener('rikkei-order-updated', handleOrderUpdated);
      window.removeEventListener('rikkei-order-chat-unread-sync', handleChatUnreadSync);
    };
  }, [page, pageSize, statusFilter, selectedDate]);

  // Lắng nghe cập nhật đơn hàng realtime qua WebSocket (bỏ qua sự kiện chat để không reload bảng đơn)
  useOrderWebSocket({
    showNotification: false,
    onEvent: (evt) => {
      if (evt?.type === 'CHAT_MESSAGE' || evt?.type === 'CHAT_CLOSED') {
        return;
      }
      fetchOrders();
    },
  });

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const dateStr = selectedDate ? selectedDate.format('YYYY-MM-DD') : undefined;
      const res = await orderApi.getMyOrders(page, pageSize, statusFilter, dateStr, dateStr);
      setOrders(res.content);
      setTotal(res.totalElements);
    } catch (err: any) {
      message.error('Không thể tải danh sách đơn hàng: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenStatusModal = (order: Order) => {
    setSelectedOrder(order);
    statusForm.resetFields();
    let nextStatus = 'PICKED_UP';
    if (order.currentStatus === 'CREATED') nextStatus = 'PICKED_UP';
    else if (order.currentStatus === 'PICKED_UP') nextStatus = canInboundWarehouse ? 'AT_SORTING_HUB' : 'DELIVERING';
    else if (order.currentStatus === 'AT_SORTING_HUB' || order.currentStatus === 'IN_TRANSIT') nextStatus = 'DELIVERING';
    else if (order.currentStatus === 'DELIVERING') nextStatus = 'DELIVERED';
    else if (order.currentStatus === 'DELIVERY_FAILED') nextStatus = canInboundWarehouse ? 'AT_SORTING_HUB' : 'DELIVERING';
    else if (order.currentStatus === 'RETURNING') nextStatus = 'RETURNED';
    statusForm.setFieldsValue({ status: nextStatus, note: '' });
    setStatusModalOpen(true);
  };

  const executeStatusUpdate = async (values: any, cashConfirmed?: boolean) => {
    if (!selectedOrder) return;
    setUpdatingStatus(true);
    try {
      await shipperApi.updateStatus(selectedOrder.trackingCode, values.status, values.note, cashConfirmed);
      message.success(`Đã cập nhật trạng thái đơn [${selectedOrder.trackingCode}] thành công!`);
      setStatusModalOpen(false);
      fetchOrders();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi cập nhật trạng thái đơn hàng!');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveStatus = async (values: any) => {
    if (!selectedOrder) return;
    const isZeroCodSenderPays =
      (selectedOrder.codAmount || 0) <= 0 &&
      selectedOrder.paymentParty === 'SENDER' &&
      (selectedOrder.totalFee || 0) > 0 &&
      !selectedOrder.isPickupFeeCollected;

    if (values.status === 'PICKED_UP' && isZeroCodSenderPays) {
      Modal.confirm({
        title: 'Cảnh báo thu tiền ship của Shop trước khi lấy hàng',
        content: `Đơn [${selectedOrder.trackingCode}] không thu hộ COD và không thu tiền của khách. Vui lòng xác nhận bưu tá đã thu đủ ${Number(selectedOrder.totalFee).toLocaleString('vi-VN')} đ tiền ship của Shop chưa?`,
        okText: `Đã thu ${Number(selectedOrder.totalFee).toLocaleString('vi-VN')} đ & Lấy hàng`,
        cancelText: 'Chưa thu / Hủy',
        onOk: () => executeStatusUpdate(values, true),
      });
      return;
    }

    if (values.status === 'DELIVERED') {
      const totalCollectible =
        (selectedOrder.codAmount || 0) + (selectedOrder.paymentParty === 'RECEIVER' ? (selectedOrder.totalFee || 0) : 0);
      Modal.confirm({
        title: 'Xác nhận đã thu tiền trước khi hoàn thành đơn hàng',
        content:
          totalCollectible > 0
            ? `Đơn [${selectedOrder.trackingCode}] cần thu từ khách ${totalCollectible.toLocaleString('vi-VN')} đ (COD: ${(selectedOrder.codAmount || 0).toLocaleString('vi-VN')} đ${selectedOrder.paymentParty === 'RECEIVER' ? ` + Ship: ${(selectedOrder.totalFee || 0).toLocaleString('vi-VN')} đ` : ''}). Xác nhận bưu tá đã thu đủ tiền hàng & tiền ship chưa?`
            : `Đơn [${selectedOrder.trackingCode}] không thu tiền COD/tiền ship của người nhận (0 đ). Xác nhận hoàn thành giao hàng?`,
        okText: 'Xác nhận đã thu & Hoàn thành',
        cancelText: 'Quay lại kiểm tra',
        onOk: () => executeStatusUpdate(values, true),
      });
      return;
    }

    await executeStatusUpdate(values);
  };

  const handleCancelOrder = async (order: Order, reason?: string) => {
    setCancellingCode(order.trackingCode);
    try {
      await orderApi.cancelOrder(order.trackingCode, reason);
      message.success(`Đã hủy đơn hàng [${order.trackingCode}] thành công!`);
      setCancelModalOrder(null);
      setCancelReason('');
      await fetchOrders();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể hủy đơn hàng!');
    } finally {
      setCancellingCode(null);
    }
  };

  const handleOpenRateModal = (order: Order) => {
    setRateModalOrder(order);
    setRateStars(order.driverRating ?? 5);
    setRateComment(order.driverRatingComment || '');
  };

  const handleSubmitRating = async () => {
    if (!rateModalOrder) return;
    setSubmittingRating(true);
    try {
      await orderApi.rateInstantDriver(rateModalOrder.trackingCode, {
        rating: rateStars,
        comment: rateComment.trim() || undefined,
      });
      message.success(`Đã gửi đánh giá ${rateStars} sao cho tài xế đơn [${rateModalOrder.trackingCode}]!`);
      setRateModalOrder(null);
      setRateComment('');
      await fetchOrders();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể gửi đánh giá tài xế!');
    } finally {
      setSubmittingRating(false);
    }
  };

  const isTerminalOrderStatus = (status: string) =>
    ['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED', 'RETURNED_TO_SENDER'].includes(status);

  const canCancelOrderRecord = (order: Order) => {
    if (order.serviceType === 'INSTANT' && (isAdmin || isSupport)) {
      return !isTerminalOrderStatus(order.currentStatus);
    }
    const isOwnerOrAdmin = isAdmin || canCreateOrder || (user?.id != null && order.merchantId === user.id);
    return isOwnerOrAdmin && order.currentStatus === 'CREATED';
  };

  const canRateInstantDriverRecord = (order: Order) => {
    const isOwnerOrStaff =
      isAdmin ||
      isSupport ||
      canCreateOrder ||
      (user?.id != null && order.merchantId === user.id);
    return (
      isOwnerOrStaff &&
      order.serviceType === 'INSTANT' &&
      order.currentStatus === 'DELIVERED' &&
      Boolean(order.instantDriverId) &&
      order.driverRatingIsDefault !== false &&
      !order.driverRatedAt
    );
  };

  const canOpenInstantChatRecord = (order: Order) => {
    const hasAccess =
      isAdmin ||
      isSupport ||
      canCreateOrder ||
      (user?.id != null && order.merchantId === user.id) ||
      (user?.id != null && order.instantDriverId === user.id);
    return hasAccess && order.serviceType === 'INSTANT' && Boolean(order.instantDriverId);
  };

  const canComplainOrderRecord = (order: Order) => {
    const isOwnerOrAdmin = isAdmin || canCreateOrder || (user?.id != null && order.merchantId === user.id);
    return isOwnerOrAdmin && ['DELIVERED', 'RETURNED'].includes(order.currentStatus);
  };

  const getStatusTag = (status: string) => {
    const map: Record<string, { color: string; label: string }> = {
      CREATED: { color: 'blue', label: 'Mới tạo' },
      PICKED_UP: { color: 'cyan', label: 'Đã lấy hàng' },
      IN_TRANSIT: { color: 'purple', label: 'Đang luân chuyển' },
      AT_SORTING_HUB: { color: 'geekblue', label: 'Đang ở kho (Chờ phát)' },
      IN_WAREHOUSE: { color: 'geekblue', label: 'Đang ở kho (Chờ phát)' },
      DELIVERING: { color: 'orange', label: 'Đang đi giao' },
      DELIVERED: { color: 'green', label: 'Giao thành công' },
      DELIVERY_FAILED: { color: 'red', label: 'Giao thất bại' },
      RETURNING: { color: 'volcano', label: 'Đang chuyển hoàn về Shop' },
      RETURNED: { color: 'magenta', label: 'Đã hoàn về Shop (Kết thúc)' },
      CANCELLED: { color: 'default', label: 'Đã hủy' },
    };
    const s = map[status] || { color: 'default', label: status };
    return <Tag color={s.color}>{s.label}</Tag>;
  };

  const columns = [
    {
      title: 'Mã vận đơn',
      dataIndex: 'trackingCode',
      key: 'trackingCode',
      render: (code: string) => (
        <span
          className="font-mono font-bold text-red-600 hover:underline cursor-pointer"
          onClick={() => navigate(`/track/${code}`)}
        >
          {code}
        </span>
      ),
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString('vi-VN'),
    },
    {
      title: 'Người nhận & Địa chỉ',
      key: 'receiver',
      render: (_: any, record: Order) => (
        <div className="max-w-xs">
          <div className="font-bold text-gray-900">{record.receiverName} - <span className="font-mono text-gray-600">{record.receiverPhone}</span></div>
          <div className="text-xs text-gray-500 truncate" title={record.receiverAddress}>
            {record.receiverAddress}
          </div>
        </div>
      ),
    },
    {
      title: 'Hàng hóa / Khối lượng',
      key: 'package',
      render: (_: any, record: Order) => (
        <div>
          <div className="font-medium text-gray-800">{record.itemName}</div>
          <div className="text-xs text-gray-400">
            Thực: {record.actualWeightGram}g | Tính cước: <b>{record.billableWeightGram}g</b>
          </div>
        </div>
      ),
    },
    {
      title: 'Tiền thu hộ (COD)',
      dataIndex: 'codAmount',
      key: 'codAmount',
      render: (val: number) => (
        <span className="font-bold text-red-600">
          {Number(val).toLocaleString('vi-VN')} đ
        </span>
      ),
    },
    {
      title: 'Tổng cước',
      dataIndex: 'totalFee',
      key: 'totalFee',
      render: (val: number, record: Order) => (
        <div>
          <div className="font-semibold text-gray-800">{Number(val).toLocaleString('vi-VN')} đ</div>
          {record.codFee && record.codFee > 0 ? (
            <div className="text-[11px] text-orange-600">
              (gồm phí COD 1%: {Number(record.codFee).toLocaleString('vi-VN')} đ)
            </div>
          ) : null}
          <div className="text-[11px] text-gray-400">
            {record.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'}
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái & Bưu tá',
      key: 'status',
      render: (_: any, record: Order) => (
        <div className="space-y-1">
          <div>{getStatusTag(record.currentStatus)}</div>
          {(record.driverCancelCount || 0) > 0 && (
            <div className="text-[11px] bg-red-50 border border-red-200 text-red-700 rounded-md p-1.5 space-y-0.5 max-w-xs">
              <div className="font-bold">
                {(record.driverCancelCount || 0) > 5
                  ? `Tự động hủy (Quá 5 lần tài xế hủy: ${record.driverCancelCount} lần)`
                  : `Tài xế đã hủy nhận đơn ${record.driverCancelCount}/5 lần`}
              </div>
              {parseDriverCancelReasons(record.driverCancelReasons).map((entry, idx) => (
                <div key={idx} className="text-[10px] text-red-600 leading-tight">
                  • Lần {entry.attempt || idx + 1}
                  {entry.driverName ? ` (${entry.driverName})` : ''}: {entry.reason}
                </div>
              ))}
            </div>
          )}
          {record.currentStatus === 'DELIVERING' && record.assignedShipperName && (
            <div className="text-xs text-orange-700 font-semibold">
              Bưu tá giao: {record.assignedShipperName} ({record.assignedShipperPhone || ''})
            </div>
          )}
          {record.currentStatus === 'PICKED_UP' && record.assignedShipperName && (
            <div className="text-xs text-cyan-700 font-semibold">
              Bưu tá lấy: {record.assignedShipperName} ({record.assignedShipperPhone || ''})
            </div>
          )}
          {(record.currentStatus === 'AT_SORTING_HUB' || record.currentStatus === 'IN_WAREHOUSE') && (
            <div className="text-xs text-blue-700 font-semibold">
              Kho hiện tại: {record.postOfficeName || (record.assignedPostOfficeId ? `Bưu cục #${record.assignedPostOfficeId}` : 'Kho bưu cục')}
            </div>
          )}
          <div className="text-[11px] text-gray-500">
            {record.pickupType === 'DOOR_PICKUP' ? '⚡ Bưu tá đến lấy tại Shop' : '🏢 Shop gửi tại bưu cục'}
          </div>
          {record.serviceType === 'INSTANT' && record.currentStatus === 'DELIVERED' && record.instantDriverId && (
            <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-800 rounded-md px-2 py-1 mt-1 max-w-xs">
              <div className="flex items-center gap-1 font-bold">
                <Star size={12} className="text-amber-500 fill-amber-500" />
                <span>Đánh giá TX: {record.driverRating ?? 5}/5 sao</span>
                {record.driverRatingIsDefault !== false ? (
                  <Tag color="gold" className="text-[10px] m-0">Mặc định 5★</Tag>
                ) : (
                  <Tag color="green" className="text-[10px] m-0">Đã đánh giá</Tag>
                )}
              </div>
              {record.driverRatingComment && (
                <div className="text-[10px] text-amber-700 mt-0.5 truncate" title={record.driverRatingComment}>
                  Ghi chú: {record.driverRatingComment}
                </div>
              )}
            </div>
          )}
          {record.estimatedDeliveryAt && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="text-[11px] text-emerald-700 font-medium">
                Dự kiến giao:{' '}
                {new Date(record.estimatedDeliveryAt).toLocaleString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  day: '2-digit',
                  month: '2-digit',
                })}
              </span>
              {!['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED', 'RETURNED_TO_SENDER'].includes(record.currentStatus) &&
                new Date(record.estimatedDeliveryAt).getTime() < Date.now() && (
                  <Tag color="red" className="text-[10px] font-bold m-0">
                    Quá hạn dự kiến
                  </Tag>
                )}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      render: (_: any, record: Order) => (
        <Space size="small" wrap>
          {canCancelOrderRecord(record) && (
            (isAdmin || isSupport) && record.serviceType === 'INSTANT' ? (
              <Button
                size="small"
                danger
                icon={<XCircle size={13} />}
                loading={cancellingCode === record.trackingCode}
                onClick={() => {
                  setCancelModalOrder(record);
                  setCancelReason('');
                }}
                className="flex items-center text-xs font-semibold"
              >
                Hủy Hỏa tốc
              </Button>
            ) : (
              <Popconfirm
                title="Xác nhận hủy đơn hàng?"
                description={`Bạn có chắc muốn hủy đơn hàng [${record.trackingCode}]?`}
                onConfirm={() => handleCancelOrder(record)}
                okText="Hủy đơn"
                cancelText="Không"
                okButtonProps={{ danger: true }}
              >
                <Button
                  size="small"
                  danger
                  icon={<XCircle size={13} />}
                  loading={cancellingCode === record.trackingCode}
                  className="flex items-center text-xs font-semibold"
                >
                  Hủy đơn
                </Button>
              </Popconfirm>
            )
          )}
          {canRateInstantDriverRecord(record) && (
            <Button
              size="small"
              icon={<Star size={13} className="text-amber-500" />}
              onClick={() => handleOpenRateModal(record)}
              className="flex items-center text-xs font-semibold border-amber-400 text-amber-700 hover:text-amber-800"
            >
              Đánh giá TX
            </Button>
          )}
          {canUpdateStatus && (
            <Button
              size="small"
              type="primary"
              icon={<RefreshCw size={13} />}
              onClick={() => handleOpenStatusModal(record)}
              className="bg-amber-600 hover:bg-amber-700 border-amber-600 text-xs font-semibold flex items-center"
            >
              Cập nhật trạng thái
            </Button>
          )}
          <Button
            size="small"
            icon={<Printer size={14} />}
            onClick={() => navigate(`/orders/print/${record.trackingCode}`)}
            className="flex items-center text-xs"
          >
            In tem
          </Button>
          <Button
            size="small"
            type="primary"
            ghost
            icon={<Eye size={14} />}
            onClick={() => navigate(`/track/${record.trackingCode}`)}
            className="flex items-center text-xs"
          >
            Xem
          </Button>
          {canOpenInstantChatRecord(record) && (
            <Badge count={chatUnreadByCode[record.trackingCode] || 0} size="small" offset={[-2, 2]}>
              <Button
                size="small"
                icon={<MessageCircle size={13} />}
                onClick={() => setChatTrackingCode(record.trackingCode)}
                className="flex items-center text-xs font-semibold text-blue-700 border-blue-300"
              >
                {isTerminalOrderStatus(record.currentStatus) ? 'Xem chat' : 'Nhắn tài xế'}
              </Button>
            </Badge>
          )}
          {canComplainOrderRecord(record) && (
            <Button
              size="small"
              danger
              icon={<AlertTriangle size={13} />}
              onClick={() => setComplaintOrder(record)}
              className="flex items-center text-xs font-semibold"
            >
              Khiếu nại
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const filteredOrders = orders.filter((o) => {
    if (!searchKeyword.trim()) return true;
    const kw = searchKeyword.toLowerCase();
    return (
      o.trackingCode.toLowerCase().includes(kw) ||
      o.receiverName.toLowerCase().includes(kw) ||
      o.receiverPhone.includes(kw) ||
      o.itemName.toLowerCase().includes(kw)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">Quản lý Đơn hàng</h1>
          <p className="text-gray-500 text-sm mt-1">Danh sách bưu gửi, in tem nhãn nhiệt và theo dõi trạng thái.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canInboundWarehouse && (
            <Button
              type="primary"
              icon={<Scan size={16} />}
              onClick={() => setQuickScannerOpen(true)}
              className="bg-red-600 hover:bg-red-700 font-bold flex items-center shadow-xs"
            >
              Quét mã nhập kho
            </Button>
          )}
          {isShipper && !canInboundWarehouse && (
            <Button
              type="primary"
              icon={<Scan size={16} />}
              onClick={() => setQuickScannerOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 font-bold flex items-center shadow-xs"
            >
              Quét mã lấy hàng
            </Button>
          )}
          {(canCreateOrder || isAdmin || isSupport) && (
            <Button
              danger
              icon={<AlertTriangle size={16} />}
              onClick={() => navigate('/complaints')}
              className="flex items-center font-semibold"
            >
              {isSupport || isAdmin ? 'Xử lý Khiếu nại' : 'Khiếu nại của Shop'}
            </Button>
          )}
          <Button
            icon={<RefreshCw size={16} />}
            onClick={fetchOrders}
            className="flex items-center"
          >
            Làm mới
          </Button>
          {canCreateOrder && (
            <Button
              type="primary"
              icon={<PlusCircle size={16} />}
              onClick={() => navigate('/orders/create')}
              className="bg-red-600 hover:bg-red-700 font-semibold flex items-center shadow-md rounded-xl"
            >
              Tạo đơn mới
            </Button>
          )}
        </div>
      </div>

      <Card className="rounded-2xl border-gray-200 shadow-xs">
        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Input
            placeholder="Tìm theo mã vận đơn, người nhận, số điện thoại..."
            prefix={<Search size={16} className="text-gray-400 mr-1" />}
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            className="w-full md:w-80 rounded-lg"
          />

          <Select
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            className="w-full md:w-56"
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'CREATED', label: 'Mới tạo' },
              { value: 'PICKED_UP', label: 'Đã lấy hàng' },
              { value: 'IN_TRANSIT', label: 'Đang luân chuyển' },
              { value: 'AT_SORTING_HUB', label: 'Tại Hub chia chọn' },
              { value: 'DELIVERING', label: 'Đang giao hàng' },
              { value: 'DELIVERED', label: 'Giao thành công' },
              { value: 'DELIVERY_FAILED', label: 'Giao thất bại' },
              { value: 'RETURNING', label: 'Đang chuyển hoàn về Shop' },
              { value: 'RETURNED', label: 'Đã hoàn về Shop' },
              { value: 'CANCELLED', label: 'Đã hủy' },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <DatePicker
              format="DD/MM/YYYY"
              value={selectedDate}
              onChange={(d) => {
                setSelectedDate(d);
                setPage(0);
              }}
              placeholder="Chọn ngày (DD/MM/YYYY)"
              allowClear
              suffixIcon={<Calendar size={14} className="text-gray-400" />}
              className="w-44 rounded-lg"
            />
            <Button
              size="small"
              type={selectedDate && selectedDate.isSame(dayjs(), 'day') ? 'primary' : 'default'}
              onClick={() => {
                setSelectedDate(dayjs());
                setPage(0);
              }}
              className={selectedDate && selectedDate.isSame(dayjs(), 'day') ? 'bg-red-600 border-red-600' : ''}
            >
              Hôm nay
            </Button>
            <Button
              size="small"
              type={selectedDate && selectedDate.isSame(dayjs().subtract(1, 'day'), 'day') ? 'primary' : 'default'}
              onClick={() => {
                setSelectedDate(dayjs().subtract(1, 'day'));
                setPage(0);
              }}
              className={selectedDate && selectedDate.isSame(dayjs().subtract(1, 'day'), 'day') ? 'bg-red-600 border-red-600' : ''}
            >
              Hôm qua
            </Button>
            <Button
              size="small"
              type={!selectedDate ? 'primary' : 'default'}
              onClick={() => {
                setSelectedDate(null);
                setPage(0);
              }}
              className={!selectedDate ? 'bg-gray-800 border-gray-800' : ''}
            >
              Tất cả ngày
            </Button>
          </div>
        </div>

        {/* Desktop View (>= md): Ant Design Table */}
        <div className="hidden md:block">
          <Table
            dataSource={filteredOrders}
            columns={columns}
            rowKey="id"
            loading={loading}
            pagination={{
              current: page + 1,
              pageSize: pageSize,
              total: total,
              showSizeChanger: true,
              onChange: (p, ps) => {
                setPage(p - 1);
                setPageSize(ps);
              },
            }}
            className="overflow-x-auto"
          />
        </div>

        {/* Mobile View (< md): Touch-Friendly Mobile Order Cards */}
        <div className="block md:hidden space-y-3">
          {loading ? (
            <div className="py-8 text-center text-gray-400 text-sm">Đang tải danh sách đơn hàng...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-8 text-center text-gray-400 text-sm">Không tìm thấy đơn hàng nào phù hợp.</div>
          ) : (
            filteredOrders.map((order) => (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <div>
                    <span
                      className="font-mono font-bold text-base text-red-600 cursor-pointer"
                      onClick={() => navigate(`/track/${order.trackingCode}`)}
                    >
                      {order.trackingCode}
                    </span>
                    <div className="text-[11px] text-gray-400">
                      {new Date(order.createdAt).toLocaleString('vi-VN')}
                    </div>
                  </div>
                  <div>{getStatusTag(order.currentStatus)}</div>
                </div>

                <div className="text-xs space-y-1.5 text-gray-700">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-gray-900">{order.receiverName}</div>
                      <div className="text-gray-500 text-[11px] mt-0.5">{order.receiverAddress}</div>
                    </div>
                    {order.receiverPhone && (
                      <a
                        href={`tel:${order.receiverPhone}`}
                        className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center space-x-1 shrink-0 ml-2 shadow-xs"
                      >
                        <Phone size={13} />
                        <span>Gọi</span>
                      </a>
                    )}
                  </div>

                  <div className="bg-gray-50 p-2.5 rounded-xl space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Hàng hóa:</span>
                      <span className="font-semibold text-gray-800">{order.itemName} ({order.billableWeightGram}g)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Tiền thu hộ COD:</span>
                      <span className="font-bold text-red-600">{Number(order.codAmount).toLocaleString('vi-VN')} đ</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Tổng cước:</span>
                      <span className="font-semibold text-gray-700">{Number(order.totalFee).toLocaleString('vi-VN')} đ ({order.paymentParty === 'SENDER' ? 'Shop trả' : 'Khách trả'})</span>
                    </div>
                  </div>

                  {order.serviceType === 'INSTANT' && order.currentStatus === 'DELIVERED' && order.instantDriverId && (
                    <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="flex items-center gap-1">
                          <Star size={12} className="text-amber-500 fill-amber-500" />
                          Đánh giá tài xế: {order.driverRating ?? 5}/5 sao
                        </span>
                        <Tag color={order.driverRatingIsDefault !== false ? 'gold' : 'green'} className="text-[10px] m-0">
                          {order.driverRatingIsDefault !== false ? 'Mặc định 5★' : 'Đã đánh giá'}
                        </Tag>
                      </div>
                      {order.driverRatingComment && (
                        <div className="text-[10px] text-amber-700">Ghi chú: {order.driverRatingComment}</div>
                      )}
                    </div>
                  )}

                  {order.assignedShipperName && (
                    <div className="text-[11px] text-blue-700 font-semibold bg-blue-50/70 p-1.5 rounded-lg">
                      Bưu tá: {order.assignedShipperName} ({order.assignedShipperPhone || ''})
                    </div>
                  )}
                  {(order.driverCancelCount || 0) > 0 && (
                    <div className="text-[11px] bg-red-50 border border-red-200 text-red-700 p-2 rounded-lg space-y-0.5">
                      <div className="font-bold">
                        {(order.driverCancelCount || 0) > 5
                          ? `Đơn tự động hủy (${order.driverCancelCount} lần tài xế hủy)`
                          : `Tài xế đã hủy ${order.driverCancelCount}/5 lần`}
                      </div>
                      {parseDriverCancelReasons(order.driverCancelReasons).map((entry, idx) => (
                        <div key={idx}>
                          • Lần {entry.attempt || idx + 1}
                          {entry.driverName ? ` (${entry.driverName})` : ''}: {entry.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2 border-t border-gray-100 flex-wrap gap-y-1">
                  {canComplainOrderRecord(order) && (
                    <Button
                      size="small"
                      danger
                      icon={<AlertTriangle size={12} />}
                      onClick={() => setComplaintOrder(order)}
                      className="text-xs font-semibold"
                    >
                      Khiếu nại
                    </Button>
                  )}
                  {canRateInstantDriverRecord(order) && (
                    <Button
                      size="small"
                      icon={<Star size={12} className="text-amber-500" />}
                      onClick={() => handleOpenRateModal(order)}
                      className="text-xs font-semibold border-amber-400 text-amber-700"
                    >
                      Đánh giá TX
                    </Button>
                  )}
                  {canCancelOrderRecord(order) && (
                    (isAdmin || isSupport) && order.serviceType === 'INSTANT' ? (
                      <Button
                        size="small"
                        danger
                        icon={<XCircle size={12} />}
                        loading={cancellingCode === order.trackingCode}
                        onClick={() => {
                          setCancelModalOrder(order);
                          setCancelReason('');
                        }}
                        className="text-xs font-semibold"
                      >
                        Hủy Hỏa tốc
                      </Button>
                    ) : (
                      <Popconfirm
                        title="Xác nhận hủy đơn hàng?"
                        description={`Bạn có chắc muốn hủy đơn hàng [${order.trackingCode}]?`}
                        onConfirm={() => handleCancelOrder(order)}
                        okText="Hủy đơn"
                        cancelText="Không"
                        okButtonProps={{ danger: true }}
                      >
                        <Button
                          size="small"
                          danger
                          icon={<XCircle size={12} />}
                          loading={cancellingCode === order.trackingCode}
                          className="text-xs font-semibold"
                        >
                          Hủy đơn
                        </Button>
                      </Popconfirm>
                    )
                  )}
                  {canUpdateStatus && (
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => handleOpenStatusModal(order)}
                      className="bg-amber-600 hover:bg-amber-700 text-xs font-semibold"
                    >
                      Cập nhật
                    </Button>
                  )}
                  <Button
                    size="small"
                    onClick={() => navigate(`/orders/print/${order.trackingCode}`)}
                    className="text-xs"
                  >
                    In tem
                  </Button>
                  <Button
                    size="small"
                    type="default"
                    onClick={() => navigate(`/track/${order.trackingCode}`)}
                    className="text-xs font-semibold text-red-600"
                  >
                    Hành trình
                  </Button>
                  {canOpenInstantChatRecord(order) && (
                    <Badge count={chatUnreadByCode[order.trackingCode] || 0} size="small" offset={[-2, 2]}>
                      <Button
                        size="small"
                        icon={<MessageCircle size={12} />}
                        onClick={() => setChatTrackingCode(order.trackingCode)}
                        className="text-xs font-semibold text-blue-700 border-blue-300"
                      >
                        {isTerminalOrderStatus(order.currentStatus) ? 'Xem chat' : 'Nhắn tài xế'}
                      </Button>
                    </Badge>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Phân trang mobile */}
          <div className="flex items-center justify-between pt-3 px-1">
            <span className="text-xs text-gray-500">Tổng: {total} đơn</span>
            <div className="flex space-x-2">
              <Button
                size="small"
                disabled={page <= 0}
                onClick={() => setPage(page - 1)}
              >
                Trang trước
              </Button>
              <Button
                size="small"
                disabled={(page + 1) * pageSize >= total}
                onClick={() => setPage(page + 1)}
              >
                Trang sau
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Modal Cập Nhật Trạng Thái Đơn Hàng Thủ Công Cho Bưu Tá / Quản Lý */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800 border-b pb-3">
            <RefreshCw className="text-red-600" size={18} />
            <span>Cập nhật trạng thái bưu gửi: {selectedOrder?.trackingCode}</span>
          </div>
        }
        open={statusModalOpen}
        onCancel={() => setStatusModalOpen(false)}
        footer={null}
        destroyOnClose
        width={500}
      >
        {selectedOrder && (
          <div className="pt-2 space-y-4">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 text-xs space-y-1">
              <div>Người nhận: <b>{selectedOrder.receiverName}</b> - {selectedOrder.receiverPhone}</div>
              <div>Địa chỉ: {selectedOrder.receiverAddress}{selectedOrder.receiverWardName ? `, ${selectedOrder.receiverWardName}` : ''}</div>
              <div className="flex items-center space-x-2 pt-1">
                <span>Trạng thái hiện tại:</span>
                {getStatusTag(selectedOrder.currentStatus)}
              </div>
            </div>

            <Form form={statusForm} layout="vertical" onFinish={handleSaveStatus}>
              <Form.Item
                name="status"
                label="Trạng thái chuyển tiếp"
                rules={[{ required: true, message: 'Vui lòng chọn trạng thái mới' }]}
              >
                <Select
                  options={[
                    { label: 'Đã lấy hàng từ Shop (PICKED_UP)', value: 'PICKED_UP' },
                    ...(canInboundWarehouse
                      ? [{ label: 'Đã nhập kho bưu cục (AT_SORTING_HUB)', value: 'AT_SORTING_HUB' }]
                      : []),
                    { label: 'Đang trên đường đi phát (DELIVERING)', value: 'DELIVERING' },
                    { label: 'Giao hàng thành công (DELIVERED)', value: 'DELIVERED' },
                    { label: 'Giao hàng thất bại (DELIVERY_FAILED)', value: 'DELIVERY_FAILED' },
                    {
                      label: (selectedOrder?.deliveryAttempts || 0) >= 3
                        ? 'Đang chuyển hoàn về shop (RETURNING)'
                        : `Đang chuyển hoàn về shop (RETURNING) - Cần phát đủ 3 lần (${selectedOrder?.deliveryAttempts || 0}/3)`,
                      value: 'RETURNING',
                      disabled: (selectedOrder?.deliveryAttempts || 0) < 3,
                    },
                    {
                      label: 'Đã hoàn trả tận tay cho Shop (RETURNED - Kết thúc đơn hàng)',
                      value: 'RETURNED',
                      disabled: selectedOrder?.currentStatus !== 'RETURNING',
                    },
                  ]}
                />
                {selectedOrder?.currentStatus === 'DELIVERY_FAILED' && (
                  <div className="text-[11px] text-blue-600 mt-1 font-medium">
                    * Đơn giao thất bại: Vui lòng chuyển sang [Đã nhập kho bưu cục (AT_SORTING_HUB)] để lưu kho và phát lại vào hôm sau. Chỉ khi giao không thành công đủ 3 lần mới được phép chuyển hoàn về Shop.
                  </div>
                )}
                {!canInboundWarehouse && (
                  <div className="text-[11px] text-amber-600 mt-1 italic">
                    * Quyền hạn bưu tá: Trạng thái [Đã nhập kho bưu cục] chỉ do Nhân viên kho hoặc Quản lý kho tiếp nhận và xác nhận khi bạn mang hàng về bưu cục.
                  </div>
                )}
              </Form.Item>

              <Form.Item name="note" label="Ghi chú tác nghiệp / Lý do (nếu giao thất bại hoặc hẹn lại)">
                <Input.TextArea rows={3} placeholder="Ví dụ: Đã nhận hàng từ chủ shop / Khách hẹn phát lại buổi chiều..." />
              </Form.Item>

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <Button onClick={() => setStatusModalOpen(false)}>Hủy</Button>
                <Button type="primary" htmlType="submit" loading={updatingStatus} className="bg-red-600 hover:bg-red-700">
                  Xác nhận cập nhật
                </Button>
              </div>
            </Form>
          </div>
        )}
      </Modal>

      {/* Modal Quét Mã Tự Động Cho Kho / Bưu Tá */}
      <ContinuousScannerModal
        open={quickScannerOpen}
        onClose={() => setQuickScannerOpen(false)}
        defaultMode={canInboundWarehouse ? 'INBOUND' : 'PICKUP'}
        canInbound={canInboundWarehouse}
        canPickup={isShipper || isAdmin}
        onOrderUpdated={fetchOrders}
      />

      {/* Modal Hủy đơn Hỏa tốc (Admin / Nhân viên hỗ trợ) */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-red-600 font-bold">
            <XCircle size={18} />
            <span>Hủy đơn Hỏa tốc [{cancelModalOrder?.trackingCode}]</span>
          </div>
        }
        open={Boolean(cancelModalOrder)}
        onCancel={() => {
          setCancelModalOrder(null);
          setCancelReason('');
        }}
        onOk={() => cancelModalOrder && handleCancelOrder(cancelModalOrder, cancelReason)}
        confirmLoading={Boolean(cancelModalOrder && cancellingCode === cancelModalOrder.trackingCode)}
        okText="Xác nhận hủy đơn"
        cancelText="Đóng"
        okButtonProps={{ danger: true }}
      >
        <div className="space-y-3 mt-2 text-sm">
          <p className="text-gray-600">
            Hành động này sẽ hủy đơn Hỏa tốc <strong>{cancelModalOrder?.trackingCode}</strong> (trạng thái hiện tại:{' '}
            <Tag color="red">{cancelModalOrder?.currentStatus}</Tag>), đồng thời giải phóng đơn khỏi màn hình tài xế mà không tính lỗi hủy cho tài xế.
          </p>
          <div>
            <div className="text-xs font-semibold text-gray-700 mb-1">Lý do hỗ trợ hủy đơn</div>
            <Input.TextArea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ví dụ: Khách hàng liên hệ CSKH yêu cầu hủy đơn do sự cố / đổi địa chỉ..."
              maxLength={500}
            />
          </div>
        </div>
      </Modal>

      {/* Modal Đánh giá Tài xế Hỏa tốc (1-5 sao + ghi chú) */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-amber-600 font-bold">
            <Star size={18} className="fill-amber-500 text-amber-500" />
            <span>Đánh giá tài xế đơn [{rateModalOrder?.trackingCode}]</span>
          </div>
        }
        open={Boolean(rateModalOrder)}
        onCancel={() => {
          setRateModalOrder(null);
          setRateComment('');
        }}
        onOk={handleSubmitRating}
        confirmLoading={submittingRating}
        okText="Gửi đánh giá"
        cancelText="Hủy"
      >
        <div className="space-y-4 mt-2">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
            Tài xế phụ trách: <strong>{rateModalOrder?.instantDriverName || `#${rateModalOrder?.instantDriverId}`}</strong>
            {rateModalOrder?.instantDriverPhone ? ` (${rateModalOrder.instantDriverPhone})` : ''}
            <div className="text-[11px] text-amber-700 mt-1">
              Mặc định hệ thống chấm 5★ nếu không gửi đánh giá thủ công. Tài xế điểm trung bình cao sẽ được ưu tiên bắn đơn trước.
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-gray-700 mb-1.5">Số sao đánh giá (1 - 5 sao)</div>
            <div className="flex items-center gap-3">
              <Rate value={rateStars} onChange={(v) => setRateStars(v || 5)} />
              <Tag color="gold" className="font-bold">{rateStars} / 5 sao</Tag>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-gray-700 mb-1.5">Ghi chú đánh giá (tuỳ chọn)</div>
            <Input.TextArea
              rows={3}
              value={rateComment}
              onChange={(e) => setRateComment(e.target.value)}
              placeholder="Nhận xét về thái độ, tốc độ giao nhận, bảo quản hàng hóa..."
              maxLength={1000}
              showCount
            />
          </div>
        </div>
      </Modal>

      {complaintOrder && (
        <OrderComplaintModal
          open={Boolean(complaintOrder)}
          trackingCode={complaintOrder.trackingCode}
          driverName={complaintOrder.instantDriverName || complaintOrder.assignedShipperName}
          onClose={() => setComplaintOrder(null)}
          onSubmitted={() => {
            setComplaintOrder(null);
          }}
        />
      )}

      <OrderChatModal
        open={Boolean(chatTrackingCode)}
        trackingCode={chatTrackingCode}
        onClose={() => setChatTrackingCode(null)}
      />
    </div>
  );
};
