import React, { useEffect, useMemo, useState } from 'react';
import { Card, Table, Tag, Button, Select, Space, Modal, Form, Input, message, Descriptions, Divider } from 'antd';
import { AlertTriangle, CheckCircle2, Eye, Phone, RefreshCw, Search, Truck, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { complaintApi, OrderComplaintItem } from '../api/complaint';
import { useAuth } from '../context/AuthContext';

export const OrderComplaintsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userRoles = user?.roles || [];
  const isSupport = userRoles.includes('ROLE_SUPPORT');
  const isSupportOrManager = userRoles.some((r) =>
    ['ROLE_ADMIN', 'ROLE_BRANCH_MANAGER', 'ROLE_POST_OFFICE_MANAGER', 'ROLE_SUPPORT'].includes(r)
  );

  const [complaints, setComplaints] = useState<OrderComplaintItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [detailItem, setDetailItem] = useState<OrderComplaintItem | null>(null);
  const [resolvingItem, setResolvingItem] = useState<OrderComplaintItem | null>(null);
  const [submittingResolve, setSubmittingResolve] = useState(false);
  const [form] = Form.useForm();

  const fetchComplaints = async () => {
    setLoading(true);
    try {
      const data = isSupportOrManager
        ? await complaintApi.getAllComplaints(statusFilter, 0, 100)
        : await complaintApi.getMyComplaints(0, 100);
      const rows = data?.content || [];
      setComplaints(
        !isSupportOrManager && statusFilter !== 'ALL'
          ? rows.filter((item) => item.status === statusFilter)
          : rows
      );
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể tải danh sách khiếu nại');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, [statusFilter, isSupportOrManager]);

  const filteredComplaints = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    if (!kw) return complaints;
    return complaints.filter((c) =>
      [
        c.trackingCode,
        c.categoryLabel,
        c.description,
        c.merchantName,
        c.merchantPhone,
        c.senderName,
        c.senderPhone,
        c.receiverName,
        c.receiverPhone,
        c.driverName,
        c.driverPhone,
        c.driverVehiclePlate,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(kw))
    );
  }, [complaints, searchKeyword]);

  const stats = useMemo(() => {
    return {
      total: complaints.length,
      open: complaints.filter((c) => c.status === 'OPEN').length,
      investigating: complaints.filter((c) => c.status === 'INVESTIGATING').length,
      resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
    };
  }, [complaints]);

  const statusTag = (status: string) => {
    const map: Record<string, { color: string; label: string }> = {
      OPEN: { color: 'red', label: 'Mới tiếp nhận' },
      INVESTIGATING: { color: 'orange', label: 'Đang xác minh' },
      RESOLVED: { color: 'green', label: 'Đã xử lý' },
      REJECTED: { color: 'default', label: 'Từ chối khiếu nại' },
    };
    const cfg = map[status] || { color: 'default', label: status };
    return <Tag color={cfg.color} className="font-semibold">{cfg.label}</Tag>;
  };

  const openResolveModal = (item: OrderComplaintItem) => {
    setResolvingItem(item);
    form.setFieldsValue({
      status: item.status === 'OPEN' || item.status === 'INVESTIGATING' ? 'RESOLVED' : item.status,
      resolutionNote: item.resolutionNote || '',
    });
  };

  const handleResolveSubmit = async (values: {
    status: 'INVESTIGATING' | 'RESOLVED' | 'REJECTED';
    resolutionNote: string;
  }) => {
    if (!resolvingItem) return;
    setSubmittingResolve(true);
    try {
      const updated = await complaintApi.resolveComplaint(resolvingItem.id, values);
      message.success(
        values.status === 'RESOLVED'
          ? 'Đã chuyển trạng thái Đã xử lý và cập nhật kết quả cho khách hàng!'
          : 'Đã cập nhật xử lý khiếu nại thành công!'
      );
      setResolvingItem(null);
      if (detailItem && detailItem.id === updated.id) {
        setDetailItem(updated);
      }
      await fetchComplaints();
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể cập nhật xử lý khiếu nại');
    } finally {
      setSubmittingResolve(false);
    }
  };

  const columns = [
    {
      title: 'Đơn hàng & Nội dung khiếu nại',
      key: 'detail',
      render: (_: any, r: OrderComplaintItem) => (
        <div className="space-y-1.5 max-w-md">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="link"
              className="p-0 h-auto font-mono font-bold text-red-600"
              onClick={() => navigate(`/track/${r.trackingCode}`)}
            >
              #{r.trackingCode}
            </Button>
            {r.serviceType && (
              <Tag color={r.serviceType === 'INSTANT' ? 'volcano' : 'blue'} className="m-0 text-[10px]">
                {r.serviceType === 'INSTANT' ? 'Hỏa tốc' : r.serviceType}
              </Tag>
            )}
            {r.orderStatus && (
              <Tag className="m-0 text-[10px]">{r.orderStatus}</Tag>
            )}
          </div>
          <div className="font-bold text-gray-900 text-xs">{r.categoryLabel}</div>
          <div className="text-xs text-gray-700 leading-relaxed">{r.description}</div>
          {(r.itemName || r.codAmount !== undefined || r.totalFee !== undefined) && (
            <div className="text-[11px] text-gray-500 flex flex-wrap gap-x-3 gap-y-0.5">
              {r.itemName && <span>Hàng: <strong>{r.itemName}</strong></span>}
              {r.codAmount !== undefined && (
                <span>COD: <strong className="text-red-600">{Number(r.codAmount).toLocaleString('vi-VN')}đ</strong></span>
              )}
              {r.totalFee !== undefined && (
                <span>Cước: <strong>{Number(r.totalFee).toLocaleString('vi-VN')}đ</strong></span>
              )}
            </div>
          )}
          {r.resolutionNote && (
            <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-2 mt-1 space-y-0.5">
              <div className="font-bold text-emerald-800">
                Kết quả xử lý {r.status === 'RESOLVED' ? '(Đã xử lý)' : ''}:
              </div>
              <div>{r.resolutionNote}</div>
              {(r.resolvedByName || r.resolvedAt) && (
                <div className="text-[10px] text-emerald-700">
                  {r.resolvedByName ? `Nhân viên: ${r.resolvedByName}` : ''}
                  {r.resolvedAt ? ` • ${new Date(r.resolvedAt).toLocaleString('vi-VN')}` : ''}
                </div>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Thông tin Khách hàng (Shop & Người nhận)',
      key: 'customer',
      render: (_: any, r: OrderComplaintItem) => (
        <div className="text-xs space-y-1.5 min-w-[210px]">
          <div className="bg-blue-50/70 border border-blue-100 rounded-lg p-2 space-y-0.5">
            <div className="font-bold text-blue-900 flex items-center justify-between gap-1">
              <span>Shop: {r.merchantName || r.senderName || `#${r.merchantId}`}</span>
            </div>
            {(r.merchantPhone || r.senderPhone) && (
              <div>
                <a
                  href={`tel:${r.merchantPhone || r.senderPhone}`}
                  className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                >
                  <Phone size={11} />
                  <span>{r.merchantPhone || r.senderPhone}</span>
                </a>
              </div>
            )}
            {r.senderAddress && (
              <div className="text-[11px] text-gray-600 line-clamp-2">{r.senderAddress}</div>
            )}
          </div>

          {(r.receiverName || r.receiverPhone) && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-2 space-y-0.5">
              <div className="font-semibold text-gray-800">Khách nhận: {r.receiverName || '-'}</div>
              {r.receiverPhone && (
                <div>
                  <a
                    href={`tel:${r.receiverPhone}`}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
                  >
                    <Phone size={11} />
                    <span>{r.receiverPhone}</span>
                  </a>
                </div>
              )}
              {r.receiverAddress && (
                <div className="text-[11px] text-gray-500 line-clamp-2">{r.receiverAddress}</div>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Thông tin Tài xế',
      key: 'driver',
      render: (_: any, r: OrderComplaintItem) => (
        <div className="text-xs min-w-[180px]">
          {r.driverId || r.driverName ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2 space-y-1">
              <div className="flex items-center gap-2">
                {r.driverAvatarUrl ? (
                  <img
                    src={r.driverAvatarUrl}
                    alt={r.driverName || 'Tài xế'}
                    className="w-8 h-8 rounded-full object-cover border border-white shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                    {(r.driverName || 'TX').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="font-bold text-gray-900">{r.driverName || `Tài xế #${r.driverId}`}</div>
                  <div className="text-[10px] text-amber-800 font-medium">
                    {r.driverTypeLabel || 'Tài xế giao hàng'}
                  </div>
                </div>
              </div>
              {r.driverPhone && (
                <div>
                  <a
                    href={`tel:${r.driverPhone}`}
                    className="inline-flex items-center gap-1 font-bold text-red-700 hover:underline"
                  >
                    <Phone size={11} />
                    <span>{r.driverPhone}</span>
                  </a>
                </div>
              )}
              {(r.driverVehiclePlate || r.driverVehicleBrand) && (
                <div className="text-[11px] text-gray-700 flex items-center gap-1">
                  <Truck size={11} className="text-gray-500" />
                  <span>
                    {r.driverVehiclePlate || '-'}
                    {r.driverVehicleBrand ? ` (${r.driverVehicleBrand})` : ''}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <span className="text-gray-400">Chưa gắn tài xế</span>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái & Ngày gửi',
      key: 'status',
      render: (_: any, r: OrderComplaintItem) => (
        <div className="space-y-1 text-xs">
          <div>{statusTag(r.status)}</div>
          <div className="text-[11px] text-gray-500">
            {r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN') : '-'}
          </div>
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: OrderComplaintItem) => (
        <Space direction="vertical" size={6}>
          <Button size="small" icon={<Eye size={13} />} onClick={() => setDetailItem(r)} block>
            Chi tiết
          </Button>
          {isSupportOrManager && (
            <Button
              size="small"
              type="primary"
              icon={<CheckCircle2 size={13} />}
              onClick={() => openResolveModal(r)}
              block
            >
              {r.status === 'RESOLVED' ? 'Cập nhật lại' : 'Xử lý'}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-gray-200">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <AlertTriangle className="text-red-600" size={24} />
            <span>
              {isSupportOrManager
                ? isSupport
                  ? 'Trung tâm Hỗ trợ & Xử lý Khiếu nại (CSKH)'
                  : 'Quản lý & Xử lý Khiếu nại Đơn hàng'
                : 'Khiếu nại Đơn hàng của Shop'}
            </span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            {isSupportOrManager
              ? 'Xem chi tiết khách hàng, tài xế, gọi điện xác minh trực tiếp và cập nhật kết quả Đã xử lý cho khách hàng.'
              : 'Theo dõi tiến trình và kết quả xử lý từ nhân viên Hỗ trợ / CSKH đối với các khiếu nại bạn đã gửi.'}
          </p>
        </div>

        <Space wrap>
          <Input
            allowClear
            placeholder="Tìm mã đơn, tên/SĐT khách, tài xế..."
            prefix={<Search size={14} className="text-gray-400" />}
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
            style={{ width: 250 }}
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 175 }}
            options={[
              { value: 'ALL', label: 'Tất cả trạng thái' },
              { value: 'OPEN', label: 'Mới tiếp nhận' },
              { value: 'INVESTIGATING', label: 'Đang xác minh' },
              { value: 'RESOLVED', label: 'Đã xử lý' },
              { value: 'REJECTED', label: 'Từ chối khiếu nại' },
            ]}
          />
          <Button icon={<RefreshCw size={14} />} onClick={fetchComplaints} loading={loading}>
            Làm mới
          </Button>
        </Space>
      </div>

      {/* Thống kê nhanh */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="rounded-xl border-gray-200" bodyStyle={{ padding: '12px 16px' }}>
          <div className="text-xs text-gray-500 font-medium">Tổng khiếu nại</div>
          <div className="text-2xl font-black text-gray-900 mt-0.5">{stats.total}</div>
        </Card>
        <Card className="rounded-xl border-red-200 bg-red-50/40" bodyStyle={{ padding: '12px 16px' }}>
          <div className="text-xs text-red-700 font-medium">Mới tiếp nhận</div>
          <div className="text-2xl font-black text-red-600 mt-0.5">{stats.open}</div>
        </Card>
        <Card className="rounded-xl border-amber-200 bg-amber-50/40" bodyStyle={{ padding: '12px 16px' }}>
          <div className="text-xs text-amber-700 font-medium">Đang xác minh</div>
          <div className="text-2xl font-black text-amber-600 mt-0.5">{stats.investigating}</div>
        </Card>
        <Card className="rounded-xl border-emerald-200 bg-emerald-50/40" bodyStyle={{ padding: '12px 16px' }}>
          <div className="text-xs text-emerald-700 font-medium">Đã xử lý</div>
          <div className="text-2xl font-black text-emerald-600 mt-0.5">{stats.resolved}</div>
        </Card>
      </div>

      <Card className="rounded-2xl border-gray-200 shadow-xs overflow-hidden" bodyStyle={{ padding: 0 }}>
        <Table
          dataSource={filteredComplaints}
          columns={columns}
          rowKey="id"
          loading={loading}
          scroll={{ x: 960 }}
          pagination={{ pageSize: 15 }}
          locale={{ emptyText: 'Chưa có khiếu nại nào.' }}
        />
      </Card>

      {/* Modal Xem chi tiết đầy đủ cho nhân viên tổng đài / Shop */}
      <Modal
        open={Boolean(detailItem)}
        onCancel={() => setDetailItem(null)}
        width={720}
        title={
          detailItem ? (
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-red-600" />
              <span>Chi tiết Khiếu nại #{detailItem.trackingCode}</span>
              {statusTag(detailItem.status)}
            </div>
          ) : (
            'Chi tiết khiếu nại'
          )
        }
        footer={
          detailItem
            ? [
                <Button key="track" onClick={() => navigate(`/track/${detailItem.trackingCode}`)}>
                  Xem hành trình đơn
                </Button>,
                isSupportOrManager ? (
                  <Button
                    key="resolve"
                    type="primary"
                    icon={<CheckCircle2 size={14} />}
                    onClick={() => {
                      const target = detailItem;
                      setDetailItem(null);
                      openResolveModal(target);
                    }}
                  >
                    Xử lý & Cập nhật kết quả
                  </Button>
                ) : null,
                <Button key="close" onClick={() => setDetailItem(null)}>
                  Đóng
                </Button>,
              ].filter(Boolean)
            : null
        }
      >
        {detailItem && (
          <div className="space-y-4">
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Chủ đề" span={2}>
                <strong>{detailItem.categoryLabel}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Nội dung phản ánh" span={2}>
                {detailItem.description}
              </Descriptions.Item>
              {detailItem.evidenceUrls && (
                <Descriptions.Item label="Bằng chứng đính kèm" span={2}>
                  {detailItem.evidenceUrls}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Hàng hóa">
                {detailItem.itemName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Tiền COD / Tổng cước">
                COD: <strong>{Number(detailItem.codAmount ?? 0).toLocaleString('vi-VN')}đ</strong> • Cước:{' '}
                <strong>{Number(detailItem.totalFee ?? 0).toLocaleString('vi-VN')}đ</strong>
              </Descriptions.Item>
            </Descriptions>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="border border-blue-200 bg-blue-50/50 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="font-bold text-blue-900 flex items-center gap-1.5">
                  <UserIcon size={14} />
                  <span>Thông tin Khách hàng (Shop & Người nhận)</span>
                </div>
                <Divider className="my-1" />
                <div>
                  <strong>Chủ Shop:</strong> {detailItem.merchantName || detailItem.senderName || '-'}
                </div>
                <div>
                  <strong>SĐT Shop:</strong>{' '}
                  {detailItem.merchantPhone || detailItem.senderPhone ? (
                    <a
                      href={`tel:${detailItem.merchantPhone || detailItem.senderPhone}`}
                      className="text-blue-700 font-bold hover:underline"
                    >
                      {detailItem.merchantPhone || detailItem.senderPhone}
                    </a>
                  ) : (
                    '-'
                  )}
                </div>
                <div>
                  <strong>Địa chỉ lấy hàng:</strong> {detailItem.senderAddress || '-'}
                </div>
                <Divider className="my-1" />
                <div>
                  <strong>Người nhận:</strong> {detailItem.receiverName || '-'}
                </div>
                <div>
                  <strong>SĐT Người nhận:</strong>{' '}
                  {detailItem.receiverPhone ? (
                    <a href={`tel:${detailItem.receiverPhone}`} className="text-emerald-700 font-bold hover:underline">
                      {detailItem.receiverPhone}
                    </a>
                  ) : (
                    '-'
                  )}
                </div>
                <div>
                  <strong>Địa chỉ giao:</strong> {detailItem.receiverAddress || '-'}
                </div>
              </div>

              <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <Truck size={14} />
                  <span>Thông tin Tài xế phụ trách</span>
                </div>
                <Divider className="my-1" />
                <div>
                  <strong>Họ tên tài xế:</strong> {detailItem.driverName || 'Chưa gắn tài xế'}
                </div>
                <div>
                  <strong>Phân loại:</strong> {detailItem.driverTypeLabel || '-'}
                </div>
                <div>
                  <strong>Số điện thoại:</strong>{' '}
                  {detailItem.driverPhone ? (
                    <a href={`tel:${detailItem.driverPhone}`} className="text-red-700 font-bold hover:underline">
                      {detailItem.driverPhone}
                    </a>
                  ) : (
                    '-'
                  )}
                </div>
                <div>
                  <strong>Biển số xe:</strong> {detailItem.driverVehiclePlate || '-'}
                </div>
                <div>
                  <strong>Hãng / Loại xe:</strong> {detailItem.driverVehicleBrand || '-'}
                </div>
              </div>
            </div>

            {detailItem.resolutionNote && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
                <div className="font-bold text-emerald-900">
                  Kết quả xử lý ({detailItem.status === 'RESOLVED' ? 'Đã xử lý' : detailItem.status}):
                </div>
                <div className="text-emerald-800">{detailItem.resolutionNote}</div>
                <div className="text-[11px] text-emerald-700">
                  {detailItem.resolvedByName ? `Nhân viên xử lý: ${detailItem.resolvedByName}` : ''}
                  {detailItem.resolvedAt ? ` • Lúc: ${new Date(detailItem.resolvedAt).toLocaleString('vi-VN')}` : ''}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal cập nhật xử lý khiếu nại */}
      <Modal
        open={Boolean(resolvingItem)}
        onCancel={() => setResolvingItem(null)}
        footer={null}
        destroyOnClose
        title={resolvingItem ? `Xử lý khiếu nại #${resolvingItem.trackingCode}` : 'Xử lý khiếu nại'}
      >
        {resolvingItem && (
          <div className="mb-3 bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs space-y-1">
            <div>
              <strong>Chủ Shop:</strong> {resolvingItem.merchantName || resolvingItem.senderName} • SĐT:{' '}
              <strong>{resolvingItem.merchantPhone || resolvingItem.senderPhone || '-'}</strong>
            </div>
            <div>
              <strong>Tài xế:</strong> {resolvingItem.driverName || '-'} • SĐT:{' '}
              <strong>{resolvingItem.driverPhone || '-'}</strong>
            </div>
          </div>
        )}
        <Form form={form} layout="vertical" onFinish={handleResolveSubmit}>
          <Form.Item
            name="status"
            label="Trạng thái khiếu nại"
            rules={[{ required: true, message: 'Vui lòng chọn trạng thái' }]}
          >
            <Select
              options={[
                { value: 'INVESTIGATING', label: 'Đang xác minh (INVESTIGATING)' },
                { value: 'RESOLVED', label: 'Đã xử lý (RESOLVED)' },
                { value: 'REJECTED', label: 'Từ chối khiếu nại (REJECTED)' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="resolutionNote"
            label="Kết quả xử lý / Phản hồi cho khách hàng"
            rules={[{ required: true, message: 'Vui lòng nhập kết quả xử lý' }]}
          >
            <Input.TextArea
              rows={4}
              placeholder="VD: Đã liên hệ xác minh với tài xế và Chủ Shop. Tài xế đã hoàn lại 25.000đ thu dư cho khách hàng..."
            />
          </Form.Item>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setResolvingItem(null)} disabled={submittingResolve}>
              Hủy
            </Button>
            <Button type="primary" htmlType="submit" loading={submittingResolve}>
              Lưu & Cập nhật trạng thái
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
