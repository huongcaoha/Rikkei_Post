import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Table, Tag, Button, Modal, Descriptions, DatePicker, Alert, Empty, message } from 'antd';
import {
  Coins,
  Sparkles,
  Eye,
  Wallet,
} from 'lucide-react';
import dayjs from 'dayjs';
import { payrollApi } from '../api/payroll';
import { PayrollRecord } from '../types';
import { AiExplanationPreview } from '../components/AiExplanationPreview';

export const MyPayrollPage: React.FC = () => {
  const navigate = useNavigate();
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [filterPeriod, setFilterPeriod] = useState<dayjs.Dayjs | null>(null);
  const [selectedPayroll, setSelectedPayroll] = useState<PayrollRecord | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const m = filterPeriod ? filterPeriod.month() + 1 : undefined;
      const y = filterPeriod ? filterPeriod.year() : undefined;
      const data = await payrollApi.getMyPayrolls(m, y);
      setPayrolls(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setPayrolls([]);
      message.error(err.response?.data?.message || 'Lỗi khi tải thông tin phiếu lương!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterPeriod]);

  const latestPayroll = payrolls.length > 0 ? payrolls[0] : null;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return <Tag color="green" className="font-semibold">Kế toán đã duyệt & Chi trả</Tag>;
      default:
        return <Tag color="blue">{status}</Tag>;
    }
  };

  const columns = [
    {
      title: 'Kỳ Lương',
      key: 'period',
      render: (_: any, r: PayrollRecord) => (
        <div className="font-bold text-gray-800">
          Tháng {r.month}/{r.year}
        </div>
      ),
    },
    {
      title: 'Mã Phiếu',
      dataIndex: 'payrollCode',
      key: 'payrollCode',
      render: (code: string) => <span className="font-mono text-gray-600 text-xs">{code}</span>,
    },
    {
      title: 'Ngày Công Hợp Lệ',
      key: 'workdays',
      render: (_: any, r: PayrollRecord) => (
        <div className="text-xs">
          <span className="font-bold text-emerald-600">{r.actualWorkDays}</span> / {r.standardWorkDays} ngày
        </div>
      ),
    },
    {
      title: 'Lương Vị Trí (P1)',
      dataIndex: 'baseSalaryP1',
      key: 'baseSalaryP1',
      render: (amt: number) => <span className="text-xs">{amt?.toLocaleString()} đ</span>,
    },
    {
      title: 'Lương Sản Lượng (P2)',
      dataIndex: 'productionSalaryP2',
      key: 'productionSalaryP2',
      render: (amt: number) => <span className="text-xs font-bold text-purple-700">+{amt?.toLocaleString()} đ</span>,
    },
    {
      title: 'Phụ Cấp & Thưởng',
      key: 'allowances',
      render: (_: any, r: PayrollRecord) => {
        const total =
          (r.bonusKpiP3 || 0) +
          (r.fuelAllowance || 0) +
          (r.phoneAllowance || 0) +
          (r.otherAllowances || 0) +
          (r.extraAdditions || 0);
        return <span className="text-xs text-emerald-600">+{total.toLocaleString()} đ</span>;
      },
    },
    {
      title: 'Khấu Trừ & Phạt',
      key: 'deductions',
      render: (_: any, r: PayrollRecord) => {
        const total =
          (r.violationDeductions || 0) +
          (r.codPendingHolding || 0) +
          (r.extraDeductions || 0);
        return <span className="text-xs text-rose-600">-{total.toLocaleString()} đ</span>;
      },
    },
    {
      title: 'Thực Lĩnh (Net)',
      dataIndex: 'netSalary',
      key: 'netSalary',
      render: (net: number) => (
        <div className="font-black text-emerald-600 text-sm">
          {net?.toLocaleString()} đ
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
      title: 'Thao Tác',
      key: 'action',
      render: (_: any, r: PayrollRecord) => (
        <Button
          size="small"
          icon={<Eye size={14} />}
          onClick={() => {
            setSelectedPayroll(r);
            setDetailModalOpen(true);
          }}
          className="text-xs rounded-lg"
        >
          Xem chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center">
            <Coins className="mr-2 text-emerald-600" size={28} />
            Phiếu Lương Của Tôi & Thu Nhập 3P
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Theo dõi thu nhập minh bạch đã được Kế toán kiểm tra và phê duyệt chi trả
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            icon={<Wallet size={15} />}
            onClick={() => navigate('/billing/reconciliation')}
            className="rounded-xl h-10 font-semibold border-emerald-200 text-emerald-700 hover:border-emerald-400 flex items-center"
          >
            Xem Ví Tiền Cá Nhân
          </Button>

          <DatePicker
            picker="month"
            value={filterPeriod}
            onChange={(d) => setFilterPeriod(d)}
            format="MM/YYYY"
            placeholder="Lọc theo tháng/năm"
            allowClear
            className="rounded-xl h-10 w-48"
          />
        </div>
      </div>

      <Alert
        type="info"
        showIcon
        message="Lưu ý: Bảng lương cá nhân chỉ hiển thị sau khi Kế toán hoàn tất rà soát chấm công, sản lượng và phê duyệt chi trả chính thức. Khi được duyệt, tiền lương sẽ tự động cộng vào Ví cá nhân của bạn."
      />

      {/* Thẻ tóm tắt kỳ lương gần nhất */}
      {latestPayroll && (
        <Card className="shadow-xs border-emerald-100 bg-gradient-to-br from-emerald-50/50 via-white to-white">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Kỳ lương mới nhất:</span>
                <Tag color="green" className="font-bold">
                  Tháng {latestPayroll.month}/{latestPayroll.year}
                </Tag>
                {getStatusBadge(latestPayroll.status)}
              </div>
              <div className="text-3xl font-black text-emerald-600 mt-2">
                {latestPayroll.netSalary?.toLocaleString()} đ
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Số ngày công chấm công hợp lệ: <span className="font-bold text-gray-800">{latestPayroll.actualWorkDays} ngày</span> ({latestPayroll.totalWorkHours}h)
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-white p-2.5 rounded-xl border border-gray-100">
                <div className="text-gray-400">P1 Vị trí:</div>
                <div className="font-bold text-gray-800">{latestPayroll.baseSalaryP1?.toLocaleString()} đ</div>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100">
                <div className="text-purple-600 font-semibold">P2 Sản lượng:</div>
                <div className="font-bold text-purple-700">+{latestPayroll.productionSalaryP2?.toLocaleString()} đ</div>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100">
                <div className="text-gray-400">Thưởng & Phụ cấp:</div>
                <div className="font-bold text-emerald-600">
                  +
                  {(
                    (latestPayroll.bonusKpiP3 || 0) +
                    (latestPayroll.fuelAllowance || 0) +
                    (latestPayroll.phoneAllowance || 0) +
                    (latestPayroll.otherAllowances || 0) +
                    (latestPayroll.extraAdditions || 0)
                  ).toLocaleString()}{' '}
                  đ
                </div>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-gray-100">
                <div className="text-gray-400">Khấu trừ & Phạt:</div>
                <div className="font-bold text-rose-600">
                  -
                  {(
                    (latestPayroll.violationDeductions || 0) +
                    (latestPayroll.codPendingHolding || 0) +
                    (latestPayroll.extraDeductions || 0)
                  ).toLocaleString()}{' '}
                  đ
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Lịch sử phiếu lương */}
      <Card title="Lịch Sử Bảng Kê Lương Đã Được Kế Toán Duyệt" className="shadow-xs border-gray-200">
        {!loading && payrolls.length === 0 ? (
          <Empty
            description="Hiện chưa có bảng lương nào được Kế toán phê duyệt trong kỳ đã chọn."
            className="py-8"
          />
        ) : (
          <Table
            dataSource={Array.isArray(payrolls) ? payrolls : []}
            columns={columns}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 8 }}
          />
        )}
      </Card>

      {/* Modal Chi tiết & Giải trình */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800">
            <Sparkles className="text-purple-600" size={20} />
            <span>Chi Tiết Thu Nhập & Giải Trình Kỳ Tháng {selectedPayroll?.month}/{selectedPayroll?.year}</span>
          </div>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalOpen(false)} className="rounded-lg">
            Đóng
          </Button>,
        ]}
        width={700}
      >
        {selectedPayroll && (
          <div className="space-y-4 pt-2">
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Mã bảng lương">{selectedPayroll.payrollCode}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái">{getStatusBadge(selectedPayroll.status)}</Descriptions.Item>
              <Descriptions.Item label="Ngày công hợp lệ">{selectedPayroll.actualWorkDays} / {selectedPayroll.standardWorkDays} ngày</Descriptions.Item>
              <Descriptions.Item label="Tổng giờ làm">{selectedPayroll.totalWorkHours}h (OT: {selectedPayroll.overtimeHours}h)</Descriptions.Item>
              {selectedPayroll.deliveredOrdersCount > 0 && (
                <Descriptions.Item label="Đơn giao thành công">{selectedPayroll.deliveredOrdersCount} đơn</Descriptions.Item>
              )}
              {selectedPayroll.totalTripKm > 0 && (
                <Descriptions.Item label="Cự ly chuyến xe">{selectedPayroll.totalTripKm.toFixed(1)} km</Descriptions.Item>
              )}
            </Descriptions>

            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 text-xs">
              <h4 className="font-bold text-gray-800 mb-2">CHI TIẾT 3P & KHOẢN MỤC THU NHẬP</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="bg-white p-2 rounded-lg border">
                  <div className="text-gray-500">P1 Lương vị trí:</div>
                  <div className="font-bold text-gray-800">{selectedPayroll.baseSalaryP1?.toLocaleString()} đ</div>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <div className="text-purple-600 font-semibold">P2 Sản lượng:</div>
                  <div className="font-bold text-purple-700">{selectedPayroll.productionSalaryP2?.toLocaleString()} đ</div>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <div className="text-blue-600 font-semibold">P3 Thưởng KPI:</div>
                  <div className="font-bold text-blue-700">{selectedPayroll.bonusKpiP3?.toLocaleString()} đ</div>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <div className="text-gray-500">Phụ cấp & Thưởng thêm:</div>
                  <div className="font-bold text-emerald-600">
                    +
                    {(
                      (selectedPayroll.fuelAllowance || 0) +
                      (selectedPayroll.phoneAllowance || 0) +
                      (selectedPayroll.otherAllowances || 0) +
                      (selectedPayroll.extraAdditions || 0)
                    ).toLocaleString()}{' '}
                    đ
                  </div>
                </div>
                <div className="bg-white p-2 rounded-lg border">
                  <div className="text-gray-500">Khấu trừ & Phạt:</div>
                  <div className="font-bold text-rose-600">
                    -
                    {(
                      (selectedPayroll.violationDeductions || 0) +
                      (selectedPayroll.codPendingHolding || 0) +
                      (selectedPayroll.extraDeductions || 0)
                    ).toLocaleString()}{' '}
                    đ
                  </div>
                </div>
                <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                  <div className="text-emerald-800 font-bold">Thực lĩnh:</div>
                  <div className="font-black text-emerald-700 text-sm">{selectedPayroll.netSalary?.toLocaleString()} đ</div>
                </div>
              </div>
            </div>

            {selectedPayroll.adjustmentItems && selectedPayroll.adjustmentItems.length > 0 && (
              <div className="bg-amber-50/50 p-3 rounded-xl border border-amber-200">
                <h4 className="font-bold text-gray-800 text-xs mb-2">
                  CHI TIẾT KHOẢN THƯỞNG / TĂNG CA / PHẠT BỔ SUNG
                </h4>
                <div className="space-y-1.5 text-xs">
                  {selectedPayroll.adjustmentItems.map((adj, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border"
                    >
                      <div>
                        <span className="font-semibold text-gray-800">{adj.title}</span>
                        {adj.notes && <span className="text-gray-400 ml-2">({adj.notes})</span>}
                      </div>
                      <span
                        className={`font-bold ${
                          adj.direction === 'DEDUCTION' ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {adj.direction === 'DEDUCTION' ? '-' : '+'}
                        {Number(adj.amount || 0).toLocaleString()} đ
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <AiExplanationPreview content={selectedPayroll.aiExplanation} />
          </div>
        )}
      </Modal>
    </div>
  );
};
