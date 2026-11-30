import React, { useState, useEffect } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  Button,
  Table,
  Tag,
  Progress,
  Alert,
  Space,
  Select,
  Tooltip,
  Badge,
  Modal,
} from 'antd';
import {
  Boxes,
  Building2,
  Package,
  Wrench,
  AlertTriangle,
  DollarSign,
  TrendingUp,
  RefreshCw,
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  PieChart as PieChartIcon,
  BarChart3,
  Layers,
  Send,
  Eye,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supplyApi } from '../api/supply';
import { SupplyDashboardStats, SupplyWarehouse, SupplyItem, SupplyTicket } from '../types';
import { useAuth } from '../context/AuthContext';

export const InventoryDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState<boolean>(false);
  const [stats, setStats] = useState<SupplyDashboardStats | null>(null);
  const [warehouses, setWarehouses] = useState<SupplyWarehouse[]>([]);
  const [recentTickets, setRecentTickets] = useState<SupplyTicket[]>([]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, whRes, ticketsRes] = await Promise.all([
        supplyApi.getDashboardStats(),
        supplyApi.getWarehouses(),
        supplyApi.getTickets(),
      ]);
      setStats(statsRes.data);
      setWarehouses(whRes.data || []);
      setRecentTickets((ticketsRes.data || []).slice(0, 6));
    } catch (err) {
      console.error('Failed to load inventory dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalInStock = stats?.totalInStock || 0;
  const totalDamaged = stats?.totalDamaged || 0;
  const totalDeployed = stats?.totalDeployedAssets || 0;
  const grandTotalItems = totalInStock + totalDamaged + totalDeployed;

  const inStockPct = grandTotalItems > 0 ? Math.round((totalInStock / grandTotalItems) * 100) : 0;
  const deployedPct = grandTotalItems > 0 ? Math.round((totalDeployed / grandTotalItems) * 100) : 0;
  const damagedPct = grandTotalItems > 0 ? Math.round((totalDamaged / grandTotalItems) * 100) : 0;

  const healthRate = stats?.stockHealthRate !== undefined ? Math.round(stats.stockHealthRate) : 95;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-purple-700 uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse"></span>
            Hệ Thống Báo Cáo Quản Trị Kho Vận & Vật Tư
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2.5">
            <Boxes className="text-purple-600" size={30} />
            Tổng Quan Quản Lý Kho Vật Tư & Trang Thiết Bị
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Theo dõi thời gian thực tình trạng tồn kho, tỷ lệ cấp phát, kiểm soát thiết bị hỏng và hiệu quả thu hồi vốn phế liệu.
          </p>
        </div>

        <Space wrap>
          <Button icon={<RefreshCw size={15} />} onClick={loadData} loading={loading} className="rounded-xl h-10 font-medium">
            Làm mới dữ liệu
          </Button>

          <Button
            type="primary"
            icon={<FileText size={15} />}
            onClick={() => navigate('/wms/supplies?tab=TICKETS')}
            className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-4 shadow-sm"
          >
            + Phiếu Xuất/Nhập
          </Button>

          <Button
            type="primary"
            icon={<DollarSign size={15} />}
            onClick={() => navigate('/wms/supplies?tab=SCRAP_SALES')}
            className="bg-amber-600 hover:bg-amber-700 font-bold rounded-xl h-10 px-4 shadow-sm"
          >
            + Xuất Bán Phế Liệu
          </Button>
        </Space>
      </div>

      {/* Low stock alert banner */}
      {stats && stats.lowStockAlerts && stats.lowStockAlerts.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="rounded-2xl border-amber-300 bg-amber-50/90 p-4 shadow-xs"
          message={
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <span className="font-bold text-amber-900 text-sm">
                  ⚠️ Cảnh báo thiếu hụt tồn kho: Có {stats.lowStockAlerts.length} mặt hàng đang chạm hoặc dưới ngưỡng an toàn!
                </span>
                <div className="text-xs text-amber-800 mt-0.5">
                  {stats.lowStockAlerts.map(i => `${i.itemName} (còn ${i.quantity} ${i.unit})`).join(', ')}.
                </div>
              </div>
              <Button
                size="small"
                type="primary"
                className="bg-amber-600 hover:bg-amber-700 font-bold rounded-lg shrink-0"
                onClick={() => navigate('/wms/supplies?tab=INVENTORY')}
              >
                Xem chi tiết & Lập phiếu nhập
              </Button>
            </div>
          }
        />
      )}

      {/* KPI Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-purple-100 bg-purple-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-purple-700 uppercase tracking-wide">Kho lưu trữ</span>
              <div className="w-8 h-8 rounded-lg bg-purple-100 flex items-center justify-center text-purple-700">
                <Building2 size={16} />
              </div>
            </div>
            <div className="text-3xl font-black text-gray-900 mt-2">{stats?.totalWarehouses || 0}</div>
            <div className="text-[11px] text-gray-500 mt-1 flex items-center gap-1">
              <span>Kho tổng & trung chuyển</span>
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-blue-100 bg-blue-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">Danh mục chuẩn</span>
              <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700">
                <Package size={16} />
              </div>
            </div>
            <div className="text-3xl font-black text-gray-900 mt-2">{stats?.totalItems || 0}</div>
            <div className="text-[11px] text-blue-700 font-medium mt-1">
              {stats?.totalImportTickets || 0} lần nhập kho
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-emerald-100 bg-emerald-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">Tồn kho sẵn sàng</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700">
                <Boxes size={16} />
              </div>
            </div>
            <div className="text-3xl font-black text-emerald-800 mt-2">{totalInStock.toLocaleString('vi-VN')}</div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1">
              Sẵn sàng cấp phát
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-indigo-100 bg-indigo-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wide">Đang cấp bưu cục</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-700">
                <ShieldCheck size={16} />
              </div>
            </div>
            <div className="text-3xl font-black text-indigo-900 mt-2">{totalDeployed.toLocaleString('vi-VN')}</div>
            <div className="text-[11px] text-indigo-700 mt-1">
              {stats?.totalExportTickets || 0} phiếu xuất cấp
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-red-100 bg-red-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-red-700 uppercase tracking-wide">Thiết bị hỏng</span>
              <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center text-red-700">
                <Wrench size={16} />
              </div>
            </div>
            <div className="text-3xl font-black text-red-700 mt-2">{totalDamaged.toLocaleString('vi-VN')}</div>
            <div className="text-[11px] text-red-600 font-medium mt-1">
              {stats?.pendingRecallTickets || 0} phiếu chờ thu hồi
            </div>
          </Card>
        </Col>

        <Col xs={12} sm={8} lg={4}>
          <Card className="rounded-2xl border-amber-100 bg-amber-50/40 shadow-xs hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 uppercase tracking-wide">Thu hồi phế liệu</span>
              <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700">
                <DollarSign size={16} />
              </div>
            </div>
            <div className="text-2xl font-black text-amber-800 mt-2 truncate">
              +{Number(stats?.totalScrapRevenue || 0).toLocaleString('vi-VN')} đ
            </div>
            <div className="text-[11px] text-amber-700 mt-1 font-semibold">
              {stats?.totalScrapSales || 0} đợt thanh lý
            </div>
          </Card>
        </Col>
      </Row>

      {/* Analytics & Charts Row */}
      <Row gutter={[16, 16]}>
        {/* Vòng đời vật tư & Sức khỏe tồn kho */}
        <Col xs={24} lg={8}>
          <Card className="rounded-2xl border-gray-100 shadow-xs h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <div className="font-bold text-gray-900 flex items-center gap-2">
                  <PieChartIcon size={18} className="text-purple-600" />
                  <span>Cơ Cấu Vòng Đời Vật Tư Toàn Mạng</span>
                </div>
                <Tag color={healthRate >= 80 ? 'success' : 'warning'} className="font-bold">
                  Sức khỏe kho: {healthRate}%
                </Tag>
              </div>

              {/* Stock health gauge */}
              <div className="py-4 text-center">
                <Progress
                  type="circle"
                  percent={healthRate}
                  strokeColor={{
                    '0%': '#10B981',
                    '100%': '#3B82F6',
                  }}
                  format={(p) => (
                    <div className="text-center">
                      <div className="text-2xl font-black text-gray-800">{p}%</div>
                      <div className="text-[10px] text-gray-400 font-semibold uppercase">Đạt chuẩn an toàn</div>
                    </div>
                  )}
                  size={140}
                />
              </div>

              {/* Lifecycle Distribution Bars */}
              <div className="space-y-3 pt-2">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-emerald-700 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Tồn kho sẵn sàng ({totalInStock} cái)
                    </span>
                    <span className="text-gray-700">{inStockPct}%</span>
                  </div>
                  <Progress percent={inStockPct} showInfo={false} strokeColor="#10B981" />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-indigo-700 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span> Đang cấp phát tại bưu cục ({totalDeployed} cái)
                    </span>
                    <span className="text-gray-700">{deployedPct}%</span>
                  </div>
                  <Progress percent={deployedPct} showInfo={false} strokeColor="#6366F1" />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-red-700 flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span> Thiết bị hỏng chờ thanh lý ({totalDamaged} cái)
                    </span>
                    <span className="text-gray-700">{damagedPct}%</span>
                  </div>
                  <Progress percent={damagedPct} showInfo={false} strokeColor="#EF4444" />
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span>Tổng lượng vật tư kiểm đếm:</span>
              <span className="font-bold text-gray-900">{grandTotalItems.toLocaleString('vi-VN')} đơn vị</span>
            </div>
          </Card>
        </Col>

        {/* Phân bổ theo 4 nhóm danh mục */}
        <Col xs={24} lg={10}>
          <Card className="rounded-2xl border-gray-100 shadow-xs h-full">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="font-bold text-gray-900 flex items-center gap-2">
                <BarChart3 size={18} className="text-blue-600" />
                <span>Phân Bổ Tồn Kho Theo Nhóm Vật Tư</span>
              </div>
              <span className="text-xs text-gray-400">4 nhóm quy chuẩn</span>
            </div>

            <div className="space-y-4">
              {stats?.categoryStats && stats.categoryStats.length > 0 ? (
                stats.categoryStats.map((cat, idx) => {
                  const total = cat.inStockQuantity + cat.damagedQuantity;
                  const inStock = cat.inStockQuantity;
                  const damaged = cat.damagedQuantity;
                  const ratio = totalInStock > 0 ? Math.round((inStock / totalInStock) * 100) : 0;

                  return (
                    <div key={idx} className="bg-gray-50/70 p-3.5 rounded-xl border border-gray-200/70">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="font-bold text-gray-900 text-sm flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                          {cat.categoryName}
                        </div>
                        <span className="text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {cat.itemCount} loại mã
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs my-2">
                        <div className="bg-white p-2 rounded-lg border border-gray-100">
                          <div className="text-gray-400 text-[10px]">Sẵn sàng</div>
                          <div className="font-black text-emerald-700">{inStock.toLocaleString('vi-VN')}</div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-gray-100">
                          <div className="text-gray-400 text-[10px]">Hỏng hóc</div>
                          <div className="font-black text-red-600">{damaged.toLocaleString('vi-VN')}</div>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-gray-100">
                          <div className="text-gray-400 text-[10px]">Tỷ trọng kho</div>
                          <div className="font-black text-purple-700">{ratio}%</div>
                        </div>
                      </div>

                      <Progress percent={ratio} strokeColor="#3B82F6" size="small" showInfo={false} />
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-8 text-gray-400 text-sm">Chưa có dữ liệu phân loại</div>
              )}
            </div>
          </Card>
        </Col>

        {/* AI Trợ lý phân tích kho vận & Quick Action */}
        <Col xs={24} lg={6}>
          <Card className="rounded-2xl border-purple-200 bg-gradient-to-br from-purple-50/60 via-white to-amber-50/60 shadow-xs h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-purple-700 font-bold text-sm mb-3">
                <Sparkles size={18} className="text-purple-600" />
                <span>AI Trợ Lý Quản Trị Kho Vận</span>
              </div>

              <div className="bg-white/90 p-3.5 rounded-xl border border-purple-100 text-xs space-y-2 text-gray-700 shadow-xs">
                <div className="font-bold text-purple-900 flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-600" />
                  Đánh giá vận hành: Tốt
                </div>
                <p className="leading-relaxed">
                  • <b>Tỷ lệ sẵn sàng cấp phát đạt {inStockPct}%</b>, đảm bảo nhu cầu mở rộng bưu cục và phục vụ mùa cao điểm.
                </p>
                <p className="leading-relaxed">
                  • Cần theo dõi <b>{stats?.lowStockAlerts?.length || 0} mặt hàng</b> đang chạm ngưỡng tồn kho tối thiểu để tránh gián đoạn khâu đóng gói & in vận đơn.
                </p>
                <p className="leading-relaxed">
                  • Đã thu hồi thành công <b>{Number(stats?.totalScrapRevenue || 0).toLocaleString('vi-VN')} đ</b> từ thanh lý vật tư hỏng, giảm thiểu khấu hao lãng phí.
                </p>
              </div>

              <div className="mt-4 space-y-2">
                <div className="text-xs font-bold text-gray-600 uppercase tracking-wide">Điều hướng nhanh phân hệ:</div>
                <Button
                  block
                  icon={<Boxes size={14} />}
                  onClick={() => navigate('/wms/supplies?tab=INVENTORY')}
                  className="text-left font-medium rounded-xl h-9"
                >
                  Tồn kho & Cảnh báo thiếu hụt
                </Button>
                <Button
                  block
                  icon={<ShieldCheck size={14} />}
                  onClick={() => navigate('/wms/supplies?tab=POST_OFFICE_ASSETS')}
                  className="text-left font-medium rounded-xl h-9"
                >
                  Tài sản cấp cho kho / bưu cục
                </Button>
                <Button
                  block
                  icon={<Wrench size={14} />}
                  onClick={() => navigate('/wms/supplies?tab=DAMAGED_SUPPLIES')}
                  className="text-left font-medium rounded-xl h-9"
                >
                  Vật tư bị hỏng lưu kho
                </Button>
                <Button
                  block
                  icon={<DollarSign size={14} />}
                  onClick={() => navigate('/wms/supplies?tab=SCRAP_SALES')}
                  className="text-left font-medium rounded-xl h-9"
                >
                  Phiếu xuất bán phế liệu
                </Button>
                <Button
                  block
                  icon={<AlertTriangle size={14} />}
                  onClick={() => navigate('/wms/supplies?tab=RECALL_TICKETS')}
                  className="text-left font-medium rounded-xl h-9"
                >
                  Phiếu thu hồi đồ hỏng
                </Button>
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Recent Activities & Low Stock Table */}
      <Row gutter={[16, 16]}>
        {/* Top mặt hàng cần nhập bổ sung */}
        <Col xs={24} lg={12}>
          <Card className="rounded-2xl border-gray-100 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3">
              <div className="font-bold text-gray-900 flex items-center gap-2">
                <AlertTriangle size={17} className="text-amber-600" />
                <span>Danh Mục Vật Tư Cần Nhập Bổ Sung Ngay</span>
              </div>
              <Button
                type="link"
                size="small"
                onClick={() => navigate('/wms/supplies?tab=INVENTORY')}
                className="font-bold text-blue-600 p-0"
              >
                Xem tất cả ({stats?.lowStockAlerts?.length || 0})
              </Button>
            </div>

            <Table
              dataSource={stats?.lowStockAlerts?.slice(0, 5) || []}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                {
                  title: 'Tên vật tư',
                  key: 'itemName',
                  render: (_: any, r: any) => (
                    <div>
                      <div className="font-bold text-gray-900">{r.itemName}</div>
                      <div className="text-[11px] font-mono text-gray-500">{r.itemCode}</div>
                    </div>
                  ),
                },
                {
                  title: 'Kho lưu trữ',
                  dataIndex: 'warehouseName',
                  key: 'warehouseName',
                  render: (w: string) => <span className="text-xs text-gray-600">{w || 'Kho Tổng'}</span>,
                },
                {
                  title: 'Hiện có',
                  dataIndex: 'quantity',
                  key: 'quantity',
                  render: (q: number, r: any) => (
                    <span className="font-black text-red-600">
                      {q} {r.unit || 'cái'}
                    </span>
                  ),
                },
                {
                  title: 'Định mức min',
                  dataIndex: 'minStockAlert',
                  key: 'minStockAlert',
                  render: (m: number) => <span className="text-xs font-semibold text-gray-500">{m || 5}</span>,
                },
                {
                  title: 'Hành động',
                  key: 'action',
                  render: () => (
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => navigate('/wms/supplies?tab=TICKETS')}
                      className="bg-purple-600 hover:bg-purple-700 text-xs font-semibold rounded-lg"
                    >
                      Nhập hàng
                    </Button>
                  ),
                },
              ]}
              locale={{ emptyText: 'Tất cả mặt hàng đều đảm bảo mức tồn kho an toàn!' }}
            />
          </Card>
        </Col>

        {/* Lịch sử giao dịch phiếu xuất nhập gần nhất */}
        <Col xs={24} lg={12}>
          <Card className="rounded-2xl border-gray-100 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-3">
              <div className="font-bold text-gray-900 flex items-center gap-2">
                <FileText size={17} className="text-purple-600" />
                <span>Phiếu Xuất - Nhập Cấp Phát Gần Đây</span>
              </div>
              <Button
                type="link"
                size="small"
                onClick={() => navigate('/wms/supplies?tab=TICKETS')}
                className="font-bold text-blue-600 p-0"
              >
                Xem tất cả ({stats?.totalImportTickets || 0 + (stats?.totalExportTickets || 0)})
              </Button>
            </div>

            <Table
              dataSource={recentTickets}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                {
                  title: 'Mã phiếu',
                  dataIndex: 'ticketCode',
                  key: 'ticketCode',
                  render: (code: string) => <span className="font-mono font-bold text-purple-700">{code}</span>,
                },
                {
                  title: 'Loại phiếu',
                  dataIndex: 'ticketType',
                  key: 'ticketType',
                  render: (t: string) => (
                    <Tag color={t === 'IMPORT' ? 'blue' : 'green'} className="font-bold">
                      {t === 'IMPORT' ? '📥 Nhập kho' : '📤 Xuất cấp phát'}
                    </Tag>
                  ),
                },
                {
                  title: 'Số lượng',
                  dataIndex: 'totalQuantity',
                  key: 'totalQuantity',
                  render: (q: number) => <span className="font-black text-gray-800">{q}</span>,
                },
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  key: 'status',
                  render: (st: string) => (
                    <Tag color={st === 'COMPLETED' ? 'success' : st === 'WAITING_RECEIVE' ? 'warning' : 'default'}>
                      {st === 'COMPLETED' ? 'Hoàn thành' : st === 'WAITING_RECEIVE' ? 'Chờ nhận' : st}
                    </Tag>
                  ),
                },
                {
                  title: 'Thời gian',
                  dataIndex: 'createdAt',
                  key: 'createdAt',
                  render: (d: string) => (
                    <span className="text-xs text-gray-500">
                      {d ? new Date(d).toLocaleDateString('vi-VN') : '—'}
                    </span>
                  ),
                },
              ]}
              locale={{ emptyText: 'Chưa có phiếu xuất/nhập nào' }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};
