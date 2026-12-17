import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  message,
  Row,
  Col,
  Popconfirm,
} from 'antd';
import {
  Receipt,
  PlusCircle,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  UserCheck,
  Check,
  X,
} from 'lucide-react';
import dayjs from 'dayjs';
import { paymentVoucherApi } from '../api/voucher';
import { locationApi } from '../api/location';
import { PaymentVoucher, CreateVoucherRequest, Warehouse } from '../types';
import { useAuth } from '../context/AuthContext';
import { webSocketService } from '../services/websocket';

const { TextArea } = Input;
const { Option } = Select;

export const VoucherManagementPage: React.FC = () => {
  const { user } = useAuth();
  const [vouchers, setVouchers] = useState<PaymentVoucher[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [rejectModalOpen, setRejectModalOpen] = useState<boolean>(false);
  const [selectedVoucherId, setSelectedVoucherId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [filterStatus, setFilterFilterStatus] = useState<string>('ALL');
  const [form] = Form.useForm();

  const userRoles = user?.roles || [];
  const isAccountant = userRoles.includes('ROLE_ACCOUNTANT');
  const isAdmin = userRoles.includes('ROLE_ADMIN');

  const loadData = async () => {
    setLoading(true);
    try {
      let data: PaymentVoucher[];
      if (isAccountant || isAdmin) {
        data = await paymentVoucherApi.getAllVouchers();
      } else {
        data = await paymentVoucherApi.getMyVouchers();
      }
      setVouchers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setVouchers([]);
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách phiếu thu chi!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (!user?.assignedPostOfficeId) {
      locationApi
        .getWarehouses(user?.managedProvinceId)
        .then((list) => setWarehouses(Array.isArray(list) ? list : []))
        .catch(() => setWarehouses([]));
    }
    // Lắng nghe cập nhật realtime qua WebSocket
    const unsub = webSocketService.subscribe('/topic/vouchers', () => {
      loadData();
    });
    return () => unsub();
  }, [user]);

  const handleCreateVoucher = async (values: any) => {
    try {
      const resolvedWarehouseId = user?.assignedPostOfficeId || values.warehouseId || undefined;
      const payload: CreateVoucherRequest = {
        voucherType: values.voucherType as 'RECEIPT' | 'PAYMENT',
        amount: values.amount,
        category: values.category,
        title: values.title || values.category,
        description: values.description,
        warehouseId: resolvedWarehouseId,
      };

      await paymentVoucherApi.createVoucher(payload);
      message.success('Tạo đề xuất chi phát sinh thành công! Đã gửi thông báo thời gian thực tới Kế toán.');
      setIsModalOpen(false);
      form.resetFields();
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tạo phiếu thất bại!');
    }
  };

  const handleApprove = async (id: number) => {
    try {
      await paymentVoucherApi.approveVoucher(id, { disbursementMethod: 'INTERNAL_WALLET' });
      message.success('Đã phê duyệt đề xuất chi thành công! Số tiền đã được cộng trực tiếp vào ví của người đề xuất.');
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi phê duyệt phiếu!');
    }
  };

  const handleReject = async () => {
    if (!selectedVoucherId || !rejectionReason.trim()) {
      message.warning('Vui lòng nhập lý do từ chối!');
      return;
    }
    try {
      await paymentVoucherApi.rejectVoucher(selectedVoucherId, { rejectionReason: rejectionReason.trim() });
      message.success('Đã từ chối phiếu đề xuất chi thành công!');
      setRejectModalOpen(false);
      setRejectionReason('');
      setSelectedVoucherId(null);
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi từ chối phiếu!');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <Tag color="gold" className="flex items-center gap-1 font-semibold">
            <Clock size={12} /> Chờ kế toán duyệt
          </Tag>
        );
      case 'APPROVED':
        return (
          <Tag color="green" className="flex items-center gap-1 font-semibold">
            <CheckCircle size={12} /> Đã duyệt & Giải ngân
          </Tag>
        );
      case 'REJECTED':
        return (
          <Tag color="red" className="flex items-center gap-1 font-semibold">
            <XCircle size={12} /> Bị từ chối
          </Tag>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  const filteredVouchers = vouchers.filter((v) => {
    if (filterStatus === 'ALL') return true;
    return v.status === filterStatus;
  });

  const columns = [
    {
      title: 'Mã Phiếu',
      dataIndex: 'voucherCode',
      key: 'voucherCode',
      render: (code: string, r: PaymentVoucher) => (
        <div>
          <div className="font-mono font-bold text-gray-800">{code}</div>
          <div className="text-[11px] text-gray-500">
            {r.voucherType === 'RECEIPT' ? (
              <Tag color="blue" className="m-0 text-[10px]">Phiếu Thu (+)</Tag>
            ) : (
              <Tag color="red" className="m-0 text-[10px]">Phiếu Chi (-)</Tag>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Số Tiền Đề Xuất',
      dataIndex: 'amount',
      key: 'amount',
      render: (amt: number, r: PaymentVoucher) => (
        <div className={`font-black text-sm ${r.voucherType === 'RECEIPT' ? 'text-emerald-600' : 'text-rose-600'}`}>
          {r.voucherType === 'RECEIPT' ? '+' : '-'}{amt?.toLocaleString()} đ
        </div>
      ),
    },
    {
      title: 'Danh Mục & Lý Do Diễn Giải',
      key: 'desc',
      render: (_: any, r: PaymentVoucher) => (
        <div className="text-xs">
          <div className="font-bold text-gray-800">{r.category}</div>
          <div className="text-gray-600 mt-0.5">{r.description || r.title}</div>
          {r.disbursementMethod && (
            <div className="text-blue-600 font-mono mt-0.5">Phương thức: {r.disbursementMethod}</div>
          )}
          {r.rejectionReason && (
            <div className="text-rose-600 bg-rose-50 p-1.5 rounded mt-1 border border-rose-200">
              <span className="font-semibold">Lý do từ chối:</span> {r.rejectionReason}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Người Đề Xuất',
      key: 'creator',
      render: (_: any, r: PaymentVoucher) => (
        <div className="text-xs">
          <div className="font-bold text-gray-800 flex items-center gap-1">
            <UserCheck size={13} className="text-blue-600" />
            {r.createdByUserName || 'N/A'}
          </div>
          <div className="text-[11px] text-gray-500">
            <span className="text-purple-600 font-medium">{r.createdByUserRole || 'STAFF'}</span>
            {r.warehouseName ? ` • ${r.warehouseName}` : ''}
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng Thái',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => getStatusBadge(st),
    },
    {
      title: 'Thời Gian Tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (dt: string) => (
        <div className="text-xs text-gray-500">
          {dt ? dayjs(dt).format('DD/MM/YYYY HH:mm') : '-'}
        </div>
      ),
    },
    {
      title: 'Xét Duyệt',
      key: 'approval',
      render: (_: any, r: PaymentVoucher) => (
        <div className="text-xs">
          {r.approvedByUserName ? (
            <div>
              <div className="text-gray-800 font-medium">{r.approvedByUserName}</div>
              <div className="text-gray-400 text-[11px]">{r.approvedAt ? dayjs(r.approvedAt).format('DD/MM/YYYY HH:mm') : ''}</div>
            </div>
          ) : (
            <span className="text-gray-400 italic">Đang chờ xử lý...</span>
          )}
        </div>
      ),
    },
    ...((isAccountant || isAdmin) ? [
      {
        title: 'Thao Tác Kế Toán',
        key: 'actions',
        render: (_: any, r: PaymentVoucher) => {
          if (r.status !== 'PENDING') return <span className="text-gray-400 text-xs">Đã xử lý</span>;
          return (
            <div className="flex items-center gap-1.5">
              <Popconfirm
                title="Xác nhận phê duyệt đề xuất chi?"
                description="Số tiền sẽ được cộng trực tiếp vào ví của người đề xuất ngay lập tức!"
                onConfirm={() => handleApprove(r.id)}
                okText="Phê duyệt & Giải ngân"
                cancelText="Hủy"
                okButtonProps={{ className: 'bg-emerald-600 hover:bg-emerald-700' }}
              >
                <Button
                  size="small"
                  type="primary"
                  className="bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold rounded-lg flex items-center gap-1"
                >
                  <Check size={12} /> Duyệt
                </Button>
              </Popconfirm>

              <Button
                size="small"
                danger
                onClick={() => {
                  setSelectedVoucherId(r.id);
                  setRejectionReason('');
                  setRejectModalOpen(true);
                }}
                className="text-xs font-semibold rounded-lg flex items-center gap-1"
              >
                <X size={12} /> Từ chối
              </Button>
            </div>
          );
        },
      }
    ] : [])
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center">
            <Receipt className="mr-2 text-red-600" size={28} />
            Quản Lý Phiếu Đề Xuất Thu - Chi (Vouchers)
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Tạo đề xuất chi tiêu bưu cục, chi phí vận hành, sửa chữa phương tiện và nhận giải ngân từ Kế toán
          </p>
        </div>

        <Button
          type="primary"
          icon={<PlusCircle size={16} />}
          onClick={() => {
            form.resetFields();
            setIsModalOpen(true);
          }}
          className="bg-red-600 hover:bg-red-700 font-semibold rounded-xl h-10 px-5 shadow-xs"
        >
          + Tạo Phiếu Đề Xuất Chi Mới
        </Button>
      </div>

      <Card className="shadow-xs border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-gray-600">Lọc theo trạng thái:</span>
            <Button
              size="small"
              type={filterStatus === 'ALL' ? 'primary' : 'default'}
              onClick={() => setFilterFilterStatus('ALL')}
              className="rounded-lg"
            >
              Tất cả ({vouchers.length})
            </Button>
            <Button
              size="small"
              type={filterStatus === 'PENDING' ? 'primary' : 'default'}
              onClick={() => setFilterFilterStatus('PENDING')}
              className="rounded-lg bg-amber-500 hover:bg-amber-600 text-white"
            >
              Chờ duyệt ({vouchers.filter((v) => v.status === 'PENDING').length})
            </Button>
            <Button
              size="small"
              type={filterStatus === 'APPROVED' ? 'primary' : 'default'}
              onClick={() => setFilterFilterStatus('APPROVED')}
              className="rounded-lg"
            >
              Đã duyệt & Giải ngân ({vouchers.filter((v) => v.status === 'APPROVED').length})
            </Button>
            <Button
              size="small"
              type={filterStatus === 'REJECTED' ? 'primary' : 'default'}
              onClick={() => setFilterFilterStatus('REJECTED')}
              className="rounded-lg"
            >
              Bị từ chối ({vouchers.filter((v) => v.status === 'REJECTED').length})
            </Button>
          </div>

          <Button onClick={loadData} loading={loading} size="small" className="rounded-lg">
            Làm mới
          </Button>
        </div>

        <Table
          dataSource={Array.isArray(filteredVouchers) ? filteredVouchers : []}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Modal Tạo Phiếu Thu / Chi */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800 border-b pb-3">
            <Receipt className="text-red-600" size={20} />
            <span>Khởi Tạo Phiếu Đề Xuất Chi / Thu Phát Sinh</span>
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        destroyOnClose
        width={620}
      >
        {/* Thông tin người đề xuất hiển thị tự động, không cần nhập */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 my-3 text-xs">
          <div className="font-bold text-gray-800 mb-2 flex items-center gap-1.5">
            <UserCheck size={15} className="text-blue-600" />
            <span>Thông Tin Người Đề Xuất (Tự động lưu vào phiếu):</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-gray-600">
            <div>Họ và tên: <b className="text-gray-900">{user?.fullName || 'N/A'}</b></div>
            <div>Tài khoản: <b className="text-gray-900 font-mono">{user?.username || 'N/A'}</b></div>
            <div>Vai trò: <b className="text-purple-700">{user?.roles?.join(', ') || 'N/A'}</b></div>
            <div>Đơn vị: <b className="text-gray-900">{user?.postOfficeName || user?.managedProvinceName || 'Kho trung tâm'}</b></div>
          </div>
          <div className="text-[11px] text-gray-400 mt-2 italic">
            * Mặc định hệ thống tự động lưu thông tin người đề xuất vào phiếu đề xuất chi mà không cần phải nhập.
          </div>
        </div>

        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateVoucher}
          initialValues={{
            voucherType: 'PAYMENT',
            category: 'Chi phí văn phòng phẩm & bao bì',
          }}
          className="pt-1"
        >
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="voucherType"
                label="Loại phiếu"
                rules={[{ required: true, message: 'Vui lòng chọn loại phiếu' }]}
              >
                <Select className="w-full">
                  <Option value="PAYMENT">Phiếu Chi (Đề xuất giải ngân chi tiêu)</Option>
                  <Option value="RECEIPT">Phiếu Thu (Nộp tiền mặt/COD về công ty)</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="amount"
                label="Số tiền đề xuất chi (VNĐ)"
                rules={[{ required: true, message: 'Vui lòng nhập số tiền' }]}
              >
                <InputNumber
                  className="w-full"
                  min={1000}
                  step={50000}
                  formatter={(val) => `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={(val) => val!.replace(/\$\s?|(,*)/g, '') as any}
                  placeholder="e.g. 500,000"
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="category"
            label="Danh mục chi phí phát sinh"
            rules={[{ required: true, message: 'Vui lòng chọn danh mục' }]}
          >
            <Select>
              <Option value="Chi phí văn phòng phẩm & bao bì">Chi phí văn phòng phẩm & bao bì kẹp chì</Option>
              <Option value="Xăng dầu phương tiện bưu tá / xe tải">Xăng dầu phương tiện bưu tá / xe tải</Option>
              <Option value="Sửa chữa bảo dưỡng xe tải / xe máy">Sửa chữa bảo dưỡng xe tải / xe máy</Option>
              <Option value="Tiền điện nước mặt bằng kho bãi">Tiền điện nước mặt bằng kho bãi phát sinh</Option>
              <Option value="Tạm ứng công tác phí trung chuyển">Tạm ứng công tác phí trung chuyển</Option>
              <Option value="Mua sắm công cụ dụng cụ đột xuất">Mua sắm công cụ dụng cụ đột xuất</Option>
              <Option value="Khác">Khoản chi phí phát sinh khác</Option>
            </Select>
          </Form.Item>

          {!user?.assignedPostOfficeId && (
            <Form.Item
              name="warehouseId"
              label="Kho / Bưu cục phát sinh (Tùy chọn)"
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="children"
                placeholder="Chọn kho / bưu cục (nếu áp dụng cho 1 bưu cục cụ thể)"
              >
                {warehouses.map((w) => (
                  <Option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </Option>
                ))}
              </Select>
            </Form.Item>
          )}

          <Form.Item
            name="title"
            label="Tiêu đề đề xuất chi"
            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề phiếu' }]}
          >
            <Input placeholder="Ví dụ: Đề xuất thanh toán tiền sửa chữa máy in đơn bưu cục" />
          </Form.Item>

          <Form.Item
            name="description"
            label="Mô tả lý do phát sinh chi phí chi tiết (Căn cứ giải trình với Kế toán)"
            rules={[{ required: true, message: 'Vui lòng nhập mô tả chi tiết' }]}
          >
            <TextArea
              rows={3}
              placeholder="Chi tiết nguyên nhân phát sinh chi phí, số tiền cụ thể, thông tin hóa đơn chứng từ..."
            />
          </Form.Item>

          <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs text-amber-800 flex items-start gap-2 mb-4">
            <AlertCircle size={16} className="text-amber-600 mt-0.5 shrink-0" />
            <span>
              Đơn này sẽ được chuyển trực tiếp tới phòng Kế toán theo thời gian thực. Sau khi Kế toán phê duyệt, số tiền đề xuất chi sẽ được cộng trực tiếp vào ví/tài khoản của bạn.
            </span>
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t">
            <Button onClick={() => setIsModalOpen(false)}>Hủy bỏ</Button>
            <Button type="primary" htmlType="submit" className="bg-red-600 hover:bg-red-700 font-semibold">
              Gửi Kế Toán Phê Duyệt
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Kế Toán Từ Chối Phiếu */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-rose-600 font-bold">
            <XCircle size={20} />
            <span>Từ Chối Phiếu Đề Xuất Chi</span>
          </div>
        }
        open={rejectModalOpen}
        onCancel={() => {
          setRejectModalOpen(false);
          setRejectionReason('');
          setSelectedVoucherId(null);
        }}
        onOk={handleReject}
        okText="Xác nhận từ chối"
        okButtonProps={{ danger: true }}
        cancelText="Quay lại"
        destroyOnClose
      >
        <div className="space-y-3 pt-2">
          <p className="text-xs text-gray-500">
            Vui lòng nhập lý do từ chối để thông báo lại cho người đề xuất được biết nguyên nhân:
          </p>
          <TextArea
            rows={4}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Ví dụ: Thiếu hóa đơn VAT hợp lệ, chi phí vượt định mức cho phép hoặc đề xuất chưa rõ ràng..."
          />
        </div>
      </Modal>
    </div>
  );
};
