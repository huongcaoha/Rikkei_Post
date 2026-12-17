import React, { useEffect, useState } from 'react';
import { Card, Button, Table, Tag, Input, Spin, message, DatePicker, Row, Col } from 'antd';
import {
  Package,
  Truck,
  CheckCircle,
  AlertCircle,
  DollarSign,
  PlusCircle,
  Printer,
  Search,
  ArrowRight,
  Scan,
  Calendar,
  Users,
  Wallet,
  Building2,
  Boxes,
  ShieldCheck,
  Route as RouteIcon,
  Layers,
  ExternalLink,
  Clock,
  Phone,
} from 'lucide-react';
import dayjs, { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { orderApi } from '../api/order';
import { Order, OverdueOrderItem, RoleOverviewCard, RoleOverviewResponse } from '../types';
import { useAuth } from '../context/AuthContext';
import { ContinuousScannerModal } from '../components/ContinuousScannerModal';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';

const TONE_CLASSES: Record<string, { bg: string; text: string; border: string }> = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-100' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', border: 'border-emerald-100' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600', border: 'border-amber-100' },
  red: { bg: 'bg-red-50', text: 'text-red-600', border: 'border-red-100' },
  purple: { bg: 'bg-purple-50', text: 'text-purple-600', border: 'border-purple-100' },
  cyan: { bg: 'bg-cyan-50', text: 'text-cyan-600', border: 'border-cyan-100' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600', border: 'border-indigo-100' },
  slate: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },
};

const renderCardIcon = (icon: string, size = 22) => {
  switch (icon) {
    case 'users':
      return <Users size={size} />;
    case 'wallet':
      return <Wallet size={size} />;
    case 'building':
      return <Building2 size={size} />;
    case 'boxes':
      return <Boxes size={size} />;
    case 'truck':
      return <Truck size={size} />;
    case 'check':
      return <CheckCircle size={size} />;
    case 'alert':
      return <AlertCircle size={size} />;
    case 'dollar':
      return <DollarSign size={size} />;
    case 'shield':
      return <ShieldCheck size={size} />;
    case 'route':
      return <RouteIcon size={size} />;
    case 'layers':
      return <Layers size={size} />;
    default:
      return <Package size={size} />;
  }
};

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [overview, setOverview] = useState<RoleOverviewResponse | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchCode, setSearchCode] = useState<string>('');
  const [quickScannerOpen, setQuickScannerOpen] = useState<boolean>(false);
  const navigate = useNavigate();

  const [startDate, setStartDate] = useState<string | undefined>(undefined);
  const [endDate, setEndDate] = useState<string | undefined>(undefined);
  const [datePreset, setDatePreset] = useState<'today' | '7days' | '30days' | 'all'>('all');

  const userRoles = user?.roles || [];
  const isAdmin = userRoles.includes('ROLE_ADMIN');
  const isBranchManager = userRoles.includes('ROLE_BRANCH_MANAGER');
  const isPostOfficeManager = userRoles.includes('ROLE_POST_OFFICE_MANAGER');
  const isWarehouseStaff = userRoles.includes('ROLE_WAREHOUSE_STAFF');
  const isShipper = userRoles.includes('ROLE_SHIPPER');
  const isStaffOrAdmin = userRoles.some((r) =>
    [
      'ROLE_ADMIN',
      'ROLE_BRANCH_MANAGER',
      'ROLE_POST_OFFICE_MANAGER',
      'ROLE_SHIPPER',
      'ROLE_WAREHOUSE_STAFF',
      'ROLE_TRUCK_DRIVER',
      'ROLE_ACCOUNTANT',
      'ROLE_INVENTORY_MANAGER',
      'ROLE_DISPATCHER',
      'ROLE_SECURITY_GUARD',
      'ROLE_SECURITY',
    ].includes(r)
  );
  const canCreateOrder = userRoles.includes('ROLE_MERCHANT') && !isStaffOrAdmin;
  const canInboundWarehouse = isAdmin || isBranchManager || isPostOfficeManager || isWarehouseStaff;

  useEffect(() => {
    fetchDashboardData(startDate, endDate);
  }, [startDate, endDate]);

  useOrderWebSocket({
    showNotification: false,
    onEvent: () => {
      fetchDashboardData(startDate, endDate);
    },
  });

  const fetchDashboardData = async (sDate?: string, eDate?: string) => {
    setLoading(true);
    try {
      const [overviewData, ordersData] = await Promise.all([
        orderApi.getRoleOverview(sDate, eDate),
        orderApi.getMyOrders(0, 6),
      ]);
      setOverview(overviewData);
      setRecentOrders(ordersData.content || []);
    } catch (err: any) {
      message.error('Không thể tải dữ liệu tổng quan: ' + (err?.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleApplyPreset = (preset: 'today' | '7days' | '30days' | 'all') => {
    setDatePreset(preset);
    const today = dayjs().format('YYYY-MM-DD');
    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === '7days') {
      setStartDate(dayjs().subtract(6, 'day').format('YYYY-MM-DD'));
      setEndDate(today);
    } else if (preset === '30days') {
      setStartDate(dayjs().subtract(29, 'day').format('YYYY-MM-DD'));
      setEndDate(today);
    } else {
      setStartDate(undefined);
      setEndDate(undefined);
    }
  };

  const handleRangePickerChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates && dates[0] && dates[1]) {
      setStartDate(dates[0].format('YYYY-MM-DD'));
      setEndDate(dates[1].format('YYYY-MM-DD'));
      setDatePreset('all');
    } else {
      setStartDate(undefined);
      setEndDate(undefined);
      setDatePreset('all');
    }
  };

  const handleQuickSearch = () => {
    if (searchCode.trim()) {
      navigate(`/track/${searchCode.trim()}`);
    }
  };

  const getStatusTag = (status: string) => {
    const map: Record<string, { color: string; label: string }> = {
      CREATED: { color: 'blue', label: 'Mới tạo' },
      PICKED_UP: { color: 'cyan', label: 'Đã lấy hàng' },
      IN_TRANSIT: { color: 'purple', label: 'Đang luân chuyển' },
      AT_SORTING_HUB: { color: 'geekblue', label: 'Tại Hub khai thác' },
      DELIVERING: { color: 'orange', label: 'Đang phát hàng' },
      DELIVERED: { color: 'green', label: 'Giao thành công' },
      DELIVERY_FAILED: { color: 'red', label: 'Giao thất bại' },
      RETURNING: { color: 'volcano', label: 'Đang hoàn hàng' },
      RETURNED: { color: 'magenta', label: 'Đã hoàn Shop' },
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
        <span className="font-mono font-bold text-red-600 hover:underline cursor-pointer" onClick={() => navigate(`/track/${code}`)}>
          {code}
        </span>
      ),
    },
    {
      title: 'Người nhận',
      dataIndex: 'receiverName',
      key: 'receiverName',
      render: (text: string, record: Order) => (
        <div>
          <div className="font-medium text-gray-800">{text}</div>
          <div className="text-xs text-gray-400">{record.receiverPhone}</div>
        </div>
      ),
    },
    {
      title: 'Hàng hóa',
      dataIndex: 'itemName',
      key: 'itemName',
      render: (text: string, record: Order) => (
        <div>
          <div className="text-sm">{text}</div>
          <div className="text-xs text-gray-400">{record.billableWeightGram}g</div>
        </div>
      ),
    },
    {
      title: 'Tiền thu hộ (COD)',
      dataIndex: 'codAmount',
      key: 'codAmount',
      render: (val: number) => (
        <span className="font-bold text-gray-800">{Number(val || 0).toLocaleString('vi-VN')} đ</span>
      ),
    },
    {
      title: 'Cước phí',
      dataIndex: 'totalFee',
      key: 'totalFee',
      render: (val: number) => (
        <span className="text-sm text-gray-600">{Number(val || 0).toLocaleString('vi-VN')} đ</span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'currentStatus',
      key: 'currentStatus',
      render: (status: string) => getStatusTag(status),
    },
    {
      title: 'Thao tác',
      key: 'action',
      render: (_: any, record: Order) => (
        <div className="flex space-x-2">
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
            onClick={() => navigate(`/track/${record.trackingCode}`)}
            className="text-xs"
          >
            Hành trình
          </Button>
        </div>
      ),
    },
  ];

  if (loading && !overview) {
    return (
      <div className="h-96 flex items-center justify-center">
        <Spin size="large" tip="Đang tổng hợp dữ liệu quản trị theo vai trò..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-black text-gray-900 tracking-tight m-0">
              {overview?.scopeTitle || 'Tổng quan Quản trị Vận hành'}
            </h1>
            {overview?.primaryRole && (
              <Tag color="red" className="font-bold rounded-full px-3">
                {overview.primaryRole.replace('ROLE_', '')}
              </Tag>
            )}
          </div>
          <p className="text-gray-500 text-sm m-0">
            {overview?.scopeSubtitle || 'Theo dõi toàn diện các hạng mục thuộc phạm vi tài khoản quản lý.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canInboundWarehouse && (
            <Button
              type="primary"
              size="large"
              icon={<Scan size={18} />}
              onClick={() => setQuickScannerOpen(true)}
              className="bg-red-600 hover:bg-red-700 font-bold h-11 flex items-center shadow-md rounded-xl"
            >
              Quét mã nhập kho
            </Button>
          )}
          {isShipper && !canInboundWarehouse && (
            <Button
              type="primary"
              size="large"
              icon={<Scan size={18} />}
              onClick={() => setQuickScannerOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 font-bold h-11 flex items-center shadow-md rounded-xl"
            >
              Quét mã lấy hàng
            </Button>
          )}
          {canCreateOrder && (
            <Button
              type="primary"
              size="large"
              icon={<PlusCircle size={18} />}
              onClick={() => navigate('/orders/create')}
              className="bg-red-600 hover:bg-red-700 font-semibold h-11 flex items-center shadow-md rounded-xl"
            >
              Tạo đơn mới
            </Button>
          )}
        </div>
      </div>

      {/* Date Range Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2 text-gray-700 font-semibold text-sm">
          <Calendar size={18} className="text-red-600" />
          <span>Khoảng thời gian thống kê đơn hàng & dòng tiền:</span>
          {startDate && endDate ? (
            <Tag color="red" className="ml-2 font-mono">
              {dayjs(startDate).format('DD/MM/YYYY')} - {dayjs(endDate).format('DD/MM/YYYY')}
            </Tag>
          ) : (
            <Tag color="default" className="ml-2">Toàn bộ đến hiện tại</Tag>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-gray-100 p-1 text-xs">
            {(['today', '7days', '30days', 'all'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className={`px-3 py-1.5 rounded-lg font-medium transition ${datePreset === preset ? 'bg-white text-red-600 shadow-xs font-bold' : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                {preset === 'today' ? 'Hôm nay' : preset === '7days' ? '7 ngày qua' : preset === '30days' ? '30 ngày qua' : 'Tất cả'}
              </button>
            ))}
          </div>
          <DatePicker.RangePicker
            format="DD/MM/YYYY"
            value={startDate && endDate ? [dayjs(startDate), dayjs(endDate)] : null}
            onChange={handleRangePickerChange}
            className="rounded-xl border-gray-300 h-9"
            placeholder={['Từ ngày', 'Đến ngày']}
          />
        </div>
      </div>

      {/* Role-Scoped Comprehensive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(overview?.cards || []).map((c: RoleOverviewCard) => {
          const tone = TONE_CLASSES[c.tone] || TONE_CLASSES.blue;
          return (
            <Card
              key={c.key}
              hoverable={Boolean(c.route)}
              onClick={() => {
                if (!c.route) return;
                if (c.route.startsWith('#')) {
                  document.getElementById(c.route.slice(1))?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  navigate(c.route);
                }
              }}
              className={`rounded-2xl border ${tone.border} shadow-xs hover:shadow-md transition cursor-pointer`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wider truncate">
                    {c.title}
                  </div>
                  <div className="text-2xl font-black text-gray-900 mt-1.5 truncate" title={c.value}>
                    {c.value}
                  </div>
                  <div className={`text-xs font-medium mt-1.5 ${tone.text} leading-snug`}>
                    {c.subtitle}
                  </div>
                </div>
                <div className={`w-11 h-11 rounded-xl ${tone.bg} ${tone.text} flex items-center justify-center shrink-0`}>
                  {renderCardIcon(c.icon)}
                </div>
              </div>
              {c.route && (
                <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
                  <span>Đơn vị: {c.unit}</span>
                  <span className="flex items-center text-gray-500 font-medium">
                    Xem chi tiết <ExternalLink size={11} className="ml-1" />
                  </span>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Overdue Delivery Alert Section for Post Office / Warehouse / Branch Managers */}
      {overview?.overdueOrders && overview.overdueOrders.length > 0 && (
        <Card
          id="overdue-alerts"
          className="rounded-2xl border-red-200 bg-red-50/40 shadow-xs"
          title={
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-2 text-red-700">
                <AlertCircle size={20} className="shrink-0" />
                <span className="font-extrabold text-base">
                  Cảnh báo Đơn hàng Quá hạn Dự kiến Giao ({overview.overdueOrders.length} đơn)
                </span>
              </div>
              <Tag color="error" className="font-bold text-xs">
                Cần đốc thúc giao gấp
              </Tag>
            </div>
          }
          extra={
            <Button size="small" type="link" onClick={() => navigate('/orders')} className="text-red-600 font-semibold">
              Xem danh sách đơn <ArrowRight size={13} className="ml-1 inline" />
            </Button>
          }
        >
          <p className="text-xs text-red-700/90 mb-3">
            Các đơn hàng dưới đây đang trong quá trình vận chuyển/giao hàng nhưng đã vượt quá thời gian dự kiến giao. Quản lý bưu cục / kho vui lòng liên hệ bưu tá phụ trách để đốc thúc giao hàng.
          </p>
          <Table<OverdueOrderItem>
            dataSource={overview.overdueOrders}
            rowKey="trackingCode"
            size="small"
            pagination={{ pageSize: 5, hideOnSinglePage: true }}
            scroll={{ x: 820 }}
            columns={[
              {
                title: 'Mã vận đơn',
                dataIndex: 'trackingCode',
                key: 'trackingCode',
                render: (code: string) => (
                  <button
                    type="button"
                    onClick={() => navigate(`/orders/print/${code}`)}
                    className="font-mono font-bold text-red-700 hover:underline cursor-pointer"
                  >
                    {code}
                  </button>
                ),
              },
              {
                title: 'Trạng thái & Bưu cục',
                key: 'status',
                render: (_: any, r: OverdueOrderItem) => {
                  const statusMap: Record<string, { label: string; color: string }> = {
                    PENDING_PICKUP: { label: 'Chờ lấy hàng', color: 'default' },
                    PICKED_UP: { label: 'Đã lấy hàng', color: 'cyan' },
                    IN_WAREHOUSE: { label: 'Nhập kho nguồn', color: 'blue' },
                    AT_SORTING_HUB: { label: 'Đang tại kho/trạm', color: 'geekblue' },
                    IN_TRANSIT: { label: 'Đang luân chuyển', color: 'purple' },
                    DELIVERING: { label: 'Đang giao hàng', color: 'orange' },
                    DELIVERY_FAILED: { label: 'Giao thất bại', color: 'red' },
                  };
                  const st = statusMap[r.currentStatus] || { label: r.currentStatus, color: 'default' };
                  return (
                    <div className="space-y-0.5">
                      <Tag color={st.color}>{st.label}</Tag>
                      {r.postOfficeName && <div className="text-[11px] text-gray-500">{r.postOfficeName}</div>}
                    </div>
                  );
                },
              },
              {
                title: 'Người nhận',
                key: 'receiver',
                render: (_: any, r: OverdueOrderItem) => (
                  <div>
                    <div className="font-semibold text-gray-900 text-xs">{r.receiverName}</div>
                    <div className="text-[11px] text-gray-500">{r.receiverPhone}</div>
                    <div className="text-[11px] text-gray-400 truncate max-w-[200px]" title={r.receiverAddress}>
                      {r.receiverAddress}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Bưu tá phụ trách',
                key: 'shipper',
                render: (_: any, r: OverdueOrderItem) =>
                  r.assignedShipperName ? (
                    <div className="text-xs">
                      <div className="font-semibold text-gray-800">{r.assignedShipperName}</div>
                      {r.assignedShipperPhone && (
                        <div className="text-blue-700 font-mono flex items-center gap-1 text-[11px]">
                          <Phone size={11} /> {r.assignedShipperPhone}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs italic text-gray-400">Chưa gán bưu tá</span>
                  ),
              },
              {
                title: 'Dự kiến giao & Mức quá hạn',
                key: 'overdue',
                render: (_: any, r: OverdueOrderItem) => (
                  <div className="space-y-1">
                    <div className="text-[11px] text-gray-600 flex items-center gap-1">
                      <Clock size={11} />
                      {new Date(r.estimatedDeliveryAt).toLocaleString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </div>
                    <Tag color="red" className="font-bold text-[11px]">
                      Quá hạn {r.overdueHours}g {r.overdueMinutes}p
                    </Tag>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* Role-Scoped Breakdown Sections */}
      {overview?.sections && overview.sections.length > 0 && (
        <Row gutter={[16, 16]}>
          {overview.sections.map((section) => (
            <Col xs={24} lg={overview.sections.length === 1 ? 24 : 12} key={section.key}>
              <Card
                title={
                  <div>
                    <div className="font-bold text-gray-900 text-base">{section.title}</div>
                    {section.description && (
                      <div className="text-xs font-normal text-gray-500 mt-0.5">{section.description}</div>
                    )}
                  </div>
                }
                className="rounded-2xl border-gray-200 shadow-xs h-full"
              >
                <div className="space-y-2.5">
                  {section.items.map((item, idx) => {
                    const tone = TONE_CLASSES[item.tone || 'blue'] || TONE_CLASSES.blue;
                    return (
                      <div
                        key={idx}
                        onClick={() => item.route && navigate(item.route)}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-gray-100/80 transition cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-gray-800 truncate">{item.label}</span>
                            {item.badge && (
                              <Tag color={item.tone === 'red' ? 'red' : item.tone === 'emerald' ? 'green' : item.tone === 'amber' ? 'gold' : 'blue'} className="text-[10px] font-bold m-0">
                                {item.badge}
                              </Tag>
                            )}
                          </div>
                          {item.subtext && (
                            <div className="text-xs text-gray-500 mt-0.5 truncate">{item.subtext}</div>
                          )}
                        </div>
                        <div className={`font-bold text-sm ${tone.text} whitespace-nowrap`}>
                          {item.value}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* Quick tracking search bar */}
      <div className="bg-gradient-to-r from-red-600 to-red-700 p-6 rounded-2xl text-white shadow-md">
        <div className="max-w-2xl">
          <h2 className="text-lg font-bold">Tra cứu nhanh bưu gửi</h2>
          <p className="text-xs text-red-100 mt-1 mb-3">
            Nhập mã vận đơn bưu chính (ví dụ: RKP...) để xem lộ trình di chuyển qua các Hub & Spoke.
          </p>
          <div className="flex space-x-2">
            <Input
              size="large"
              placeholder="Nhập mã vận đơn (VD: RKP261120000001)..."
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              onPressEnter={handleQuickSearch}
              className="rounded-xl border-0 font-mono text-gray-800"
            />
            <Button
              size="large"
              onClick={handleQuickSearch}
              className="bg-gray-900 hover:bg-black text-white border-0 font-bold px-6 rounded-xl flex items-center"
            >
              <Search size={18} className="mr-1" /> Tra cứu
            </Button>
          </div>
        </div>
      </div>

      {/* Recent Orders Section */}
      <Card
        title={
          <div className="flex items-center justify-between py-1">
            <span className="font-bold text-gray-900 text-base">Đơn hàng gần đây trong phạm vi</span>
            <Button
              type="link"
              onClick={() => navigate('/orders')}
              className="text-red-600 text-xs font-semibold flex items-center p-0"
            >
              Xem tất cả đơn hàng <ArrowRight size={14} className="ml-1" />
            </Button>
          </div>
        }
        className="rounded-2xl border-gray-200 shadow-xs"
      >
        <div className="hidden md:block">
          <Table
            dataSource={recentOrders}
            columns={columns}
            rowKey="id"
            pagination={false}
            className="overflow-x-auto"
          />
        </div>

        <div className="block md:hidden space-y-3">
          {recentOrders.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-400">Chưa có đơn hàng nào gần đây.</div>
          ) : (
            recentOrders.map((order) => (
              <div key={order.id} className="p-3 rounded-xl border border-gray-100 bg-gray-50/60 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-red-600" onClick={() => navigate(`/track/${order.trackingCode}`)}>
                    {order.trackingCode}
                  </span>
                  {getStatusTag(order.currentStatus)}
                </div>
                <div className="flex justify-between text-gray-600 text-[11px]">
                  <span>Người nhận: <b>{order.receiverName}</b></span>
                  <span className="font-bold text-red-600">{Number(order.codAmount || 0).toLocaleString('vi-VN')} đ</span>
                </div>
                <div className="text-[11px] text-gray-400 truncate">{order.receiverAddress}</div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Modal Quét Mã Tự Động */}
      <ContinuousScannerModal
        open={quickScannerOpen}
        onClose={() => setQuickScannerOpen(false)}
        defaultMode={canInboundWarehouse ? 'INBOUND' : 'PICKUP'}
        canInbound={canInboundWarehouse}
        canPickup={isShipper || isAdmin}
        onOrderUpdated={() => fetchDashboardData(startDate, endDate)}
      />
    </div>
  );
};
