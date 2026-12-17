import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Table,
  Button,
  Tag,
  DatePicker,
  Modal,
  Select,
  Popconfirm,
  Alert,
  message,
  Space,
  Descriptions,
} from 'antd';
import {
  BrainCircuit,
  Coins,
  CheckCircle,
  Eye,
  Sparkles,
  Building2,
  RefreshCw,
  Edit,
  ShieldAlert,
} from 'lucide-react';
import dayjs from 'dayjs';
import { payrollApi } from '../api/payroll';
import { locationApi } from '../api/location';
import { PayrollRecord, Warehouse } from '../types';
import { useAuth } from '../context/AuthContext';
import { AiExplanationPreview } from '../components/AiExplanationPreview';
import { PayrollEditModal } from '../components/PayrollEditModal';

export const HubPayrollApprovalPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const userRoles: string[] = Array.isArray(user?.roles)
    ? user.roles.map((r: any) => (typeof r === 'string' ? r : r.roleName))
    : [];
  const isAccountant = userRoles.includes('ROLE_ACCOUNTANT');
  const isAdmin = userRoles.includes('ROLE_ADMIN');
  const isBranchManager = userRoles.includes('ROLE_BRANCH_MANAGER');
  const isPostOfficeManager = userRoles.includes('ROLE_POST_OFFICE_MANAGER');
  const canViewHubPayroll = isAccountant || isAdmin || isBranchManager || isPostOfficeManager;
  const canManagerApprove = isAdmin || isBranchManager || isPostOfficeManager;

  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<number | undefined>(
    isPostOfficeManager && !isAdmin && !isAccountant ? user?.assignedPostOfficeId : undefined
  );
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [loading, setLoading] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [recalculatingId, setRecalculatingId] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number>(dayjs().month() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(dayjs().year());

  const [selectedPayroll, setSelectedPayroll] = useState<PayrollRecord | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [editingPayroll, setEditingPayroll] = useState<PayrollRecord | null>(null);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);

  const loadWarehouses = async () => {
    try {
      const provId =
        isBranchManager && !isAdmin && !isAccountant ? user?.managedProvinceId : undefined;
      const list = await locationApi.getWarehouses(provId);
      const safeList = Array.isArray(list) ? list : [];
      if (isPostOfficeManager && !isAdmin && !isAccountant && user?.assignedPostOfficeId) {
        setWarehouses(safeList.filter((w) => w.id === user.assignedPostOfficeId));
      } else {
        setWarehouses(safeList);
      }
    } catch {
      setWarehouses([]);
    }
  };

  const loadData = async () => {
    if (!canViewHubPayroll) return;
    setLoading(true);
    try {
      const effectiveWarehouseId =
        isPostOfficeManager && !isAdmin && !isAccountant && user?.assignedPostOfficeId
          ? user.assignedPostOfficeId
          : selectedWarehouseId;
      const data = await payrollApi.getPayrollList({
        warehouseId: effectiveWarehouseId,
        month: selectedMonth,
        year: selectedYear,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
      });
      setPayrolls(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setPayrolls([]);
      message.error(err.response?.data?.message || 'Lỗi khi tải bảng kê lương!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canViewHubPayroll) {
      loadWarehouses();
    }
  }, [canViewHubPayroll]);

  useEffect(() => {
    if (canViewHubPayroll) {
      loadData();
    }
  }, [canViewHubPayroll, selectedMonth, selectedYear, selectedWarehouseId, selectedStatus]);

  // Chỉ Kế toán được AI Generate Payroll từ dữ liệu thật
  const handleGeneratePayroll = async () => {
    if (!isAccountant) return;
    setGenerating(true);
    try {
      const res = await payrollApi.generateMonthlyPayroll({
        warehouseId: selectedWarehouseId,
        month: selectedMonth,
        year: selectedYear,
      });
      const list = Array.isArray(res) ? res : [];
      message.success(
        `AI đã tổng hợp dữ liệu chấm công hợp lệ & sản lượng đơn hàng thực tế cho ${list.length} nhân viên!`
      );
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tính lương tự động thất bại!');
    } finally {
      setGenerating(false);
    }
  };

  // Chấm lại lương cho riêng 1 nhân viên
  const handleRecalculateSingle = async (record: PayrollRecord) => {
    if (!isAccountant) return;
    setRecalculatingId(record.id);
    try {
      const updated = await payrollApi.recalculateSinglePayroll(record.id);
      message.success(
        `Đã chấm lại lương tháng ${record.month}/${record.year} cho ${record.employeeName} (Thực lĩnh: ${updated.netSalary?.toLocaleString()} đ)!`
      );
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Chấm lại lương thất bại!');
    } finally {
      setRecalculatingId(null);
    }
  };

  // Quản lý Bưu cục / Chi nhánh / Admin duyệt bước Quản lý (trước bước Kế toán chi trả)
  const handleManagerApprove = async (record: PayrollRecord) => {
    if (!canManagerApprove) return;
    try {
      await payrollApi.managerApprovePayroll(record.id);
      message.success(
        `Đã duyệt quản lý bảng lương tháng ${record.month}/${record.year} cho ${record.employeeName} và chuyển sang Kế toán chi trả!`
      );
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Duyệt bảng lương (cấp Quản lý) thất bại!');
    }
  };

  // Kế toán duyệt & chi trả lương (nhân viên sẽ xem được sau bước này)
  const handleAccountantApprove = async (record: PayrollRecord) => {
    if (!isAccountant) return;
    try {
      await payrollApi.approveByAccountant(record.id);
      message.success(
        `Kế toán đã duyệt và giải ngân lương tháng ${record.month}/${record.year} cho ${record.employeeName}. Nhân viên đã có thể xem phiếu lương cá nhân!`
      );
      loadData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Duyệt bảng lương thất bại!');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'GENERATED':
        return <Tag color="blue" className="font-semibold">AI đã tạo (Chờ duyệt)</Tag>;
      case 'PENDING_MANAGER_APPROVAL':
        return <Tag color="orange" className="font-semibold">Chờ Quản lý duyệt</Tag>;
      case 'PENDING_ACCOUNTANT_APPROVAL':
        return <Tag color="cyan" className="font-semibold">Chờ Kế toán duyệt & Chi</Tag>;
      case 'PAID':
        return <Tag color="green" className="font-semibold">Đã duyệt & Trả lương</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  if (!canViewHubPayroll) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <Card className="border-red-200 shadow-xs">
          <div className="flex flex-col items-center text-center space-y-4 py-4">
            <ShieldAlert size={48} className="text-red-600" />
            <h2 className="text-xl font-bold text-gray-900">
              Không Có Quyền Truy Cập Bảng Lương Hub / Bưu Cục
            </h2>
            <p className="text-sm text-gray-600">
              Chỉ tài khoản <strong>Kế toán</strong>, <strong>Quản trị viên</strong>, <strong>Quản lý Chi nhánh</strong> hoặc <strong>Quản lý Bưu cục</strong> mới được phép xem và phê duyệt bảng lương trong phạm vi quản lý.
            </p>
            <Button
              type="primary"
              onClick={() => navigate('/payroll/my')}
              className="bg-red-600 hover:bg-red-700 font-semibold rounded-xl"
            >
              Xem Phiếu Lương Của Tôi
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const columns = [
    {
      title: 'Mã Phiếu',
      dataIndex: 'payrollCode',
      key: 'payrollCode',
      render: (code: string) => <span className="font-mono font-bold text-gray-800">{code}</span>,
    },
    {
      title: 'Nhân Viên',
      key: 'employee',
      render: (_: any, r: PayrollRecord) => (
        <div>
          <div className="font-bold text-gray-800">{r.employeeName}</div>
          <div className="text-xs text-gray-500 font-mono">
            ID: {r.userId} | {r.roleName?.replace('ROLE_', '')}
          </div>
          {r.warehouseName && (
            <div className="text-[11px] text-gray-400">{r.warehouseName}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Chấm Công & Sản Lượng Thực Tế',
      key: 'metrics',
      render: (_: any, r: PayrollRecord) => (
        <div className="text-xs space-y-0.5">
          <div>
            Công hợp lệ:{' '}
            <span className={`font-bold ${r.actualWorkDays > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
              {r.actualWorkDays} / {r.standardWorkDays}
            </span>
          </div>
          {r.deliveredOrdersCount > 0 && (
            <div>
              Đơn giao thành công: <span className="font-bold text-blue-600">{r.deliveredOrdersCount} đơn</span>
            </div>
          )}
          {r.pickedOrdersCount > 0 && (
            <div>
              Đơn lấy thành công: <span className="font-bold text-indigo-600">{r.pickedOrdersCount} đơn</span>
            </div>
          )}
          {r.totalTripKm > 0 && (
            <div>
              Cự ly xe tải: <span className="font-bold text-amber-600">{r.totalTripKm.toFixed(1)} km</span>
            </div>
          )}
          {r.sortedPackagesCount > 0 && (
            <div>
              Kiện chia chọn: <span className="font-bold text-purple-600">{r.sortedPackagesCount} kiện</span>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Cơ Cấu Thu Nhập 3P',
      key: 'breakdown',
      render: (_: any, r: PayrollRecord) => {
        const totalAllowances = (r.fuelAllowance || 0) + (r.phoneAllowance || 0) + (r.otherAllowances || 0);
        const extraAdd = r.extraAdditions || 0;
        const totalDeductions = (r.violationDeductions || 0) + (r.codPendingHolding || 0) + (r.extraDeductions || 0);
        const adjCount = r.adjustmentItems?.length || 0;
        return (
          <div className="text-xs space-y-0.5">
            <div>P1 (Vị trí): {r.baseSalaryP1?.toLocaleString()} đ</div>
            <div>
              P2 (Sản lượng): <span className="font-semibold text-purple-700">{r.productionSalaryP2?.toLocaleString()} đ</span>
            </div>
            <div>P3 (KPI): +{r.bonusKpiP3?.toLocaleString()} đ | PC: +{totalAllowances.toLocaleString()} đ</div>
            {extraAdd > 0 && (
              <div className="text-emerald-700 font-semibold">Thưởng/Tăng ca: +{extraAdd.toLocaleString()} đ</div>
            )}
            {totalDeductions > 0 && (
              <div className="text-rose-600 font-semibold">Khấu trừ/Phạt: -{totalDeductions.toLocaleString()} đ</div>
            )}
            {adjCount > 0 && (
              <Tag color="gold" className="mt-1 text-[10px]">
                {adjCount} khoản điều chỉnh
              </Tag>
            )}
          </div>
        );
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
        <Space size="small" wrap>
          <Button
            size="small"
            icon={<Eye size={14} />}
            onClick={() => {
              setSelectedPayroll(r);
              setDetailModalOpen(true);
            }}
            className="text-xs rounded-lg"
          >
            AI Giải trình
          </Button>

          {canManagerApprove &&
            (r.status === 'GENERATED' || r.status === 'PENDING_MANAGER_APPROVAL') && (
              <Popconfirm
                title={`Xác nhận duyệt cấp Quản lý cho ${r.employeeName}?`}
                description="Sau khi Quản lý duyệt, bảng lương sẽ chuyển sang trạng thái Chờ Kế toán duyệt & chi trả."
                okText="Duyệt Quản lý"
                cancelText="Hủy"
                onConfirm={() => handleManagerApprove(r)}
              >
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircle size={14} />}
                  className="bg-emerald-600 hover:bg-emerald-700 text-xs rounded-lg font-semibold"
                >
                  Quản lý duyệt
                </Button>
              </Popconfirm>
            )}

          {isAccountant && r.status !== 'PAID' && (
            <>
              <Button
                size="small"
                icon={<RefreshCw size={14} />}
                loading={recalculatingId === r.id}
                onClick={() => handleRecalculateSingle(r)}
                className="text-xs rounded-lg text-blue-700 border-blue-200 hover:border-blue-400"
              >
                Chấm lại lương
              </Button>

              <Button
                size="small"
                icon={<Edit size={14} />}
                onClick={() => {
                  setEditingPayroll(r);
                  setEditModalOpen(true);
                }}
                className="text-xs rounded-lg text-amber-700 border-amber-200 hover:border-amber-400"
              >
                Sửa
              </Button>

              <Popconfirm
                title={`Duyệt & chi trả lương cho ${r.employeeName}?`}
                description={`Thực lĩnh ${r.netSalary?.toLocaleString()} đ. Sau khi duyệt, nhân viên sẽ xem được phiếu lương và tự động hạch toán phiếu chi.`}
                okText="Duyệt chi trả"
                cancelText="Hủy"
                onConfirm={() => handleAccountantApprove(r)}
              >
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircle size={14} />}
                  className="bg-red-600 hover:bg-red-700 text-xs rounded-lg font-semibold"
                >
                  Duyệt bảng lương
                </Button>
              </Popconfirm>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center">
            <Coins className="mr-2 text-red-600" size={28} />
            Bảng Kê Lương 3P & Phê Duyệt Kế Toán
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Tính toán tự động theo ngày công chấm công hợp lệ (FaceID + GPS) và số đơn giao/lấy thực tế của từng nhân viên
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            placeholder="Tất cả Kho / Bưu cục"
            allowClear={!(isPostOfficeManager && !isAdmin && !isAccountant && !!user?.assignedPostOfficeId)}
            disabled={isPostOfficeManager && !isAdmin && !isAccountant && !!user?.assignedPostOfficeId}
            value={selectedWarehouseId}
            onChange={setSelectedWarehouseId}
            className="w-56"
            options={warehouses.map((w) => ({ label: w.name, value: w.id }))}
          />

          <Select
            value={selectedStatus}
            onChange={setSelectedStatus}
            className="w-48"
            options={[
              { label: 'Tất cả trạng thái', value: 'ALL' },
              { label: 'AI đã tạo (Chờ duyệt)', value: 'GENERATED' },
              { label: 'Chờ Quản lý duyệt', value: 'PENDING_MANAGER_APPROVAL' },
              { label: 'Chờ Kế toán duyệt', value: 'PENDING_ACCOUNTANT_APPROVAL' },
              { label: 'Đã duyệt & Trả lương', value: 'PAID' },
            ]}
          />

          <DatePicker
            picker="month"
            value={dayjs().year(selectedYear).month(selectedMonth - 1)}
            onChange={(d) => {
              if (d) {
                setSelectedMonth(d.month() + 1);
                setSelectedYear(d.year());
              }
            }}
            format="MM/YYYY"
            allowClear={false}
            className="rounded-xl h-10 font-semibold"
          />

          {isAccountant && (
            <Button
              type="primary"
              icon={<Sparkles size={16} />}
              onClick={handleGeneratePayroll}
              loading={generating}
              className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-4 shadow-xs flex items-center"
            >
              Sử Dụng AI Tính Lương Tháng
            </Button>
          )}
        </div>
      </div>

      <Alert
        type="info"
        showIcon
        message="Quy trình Kế toán: Hệ thống chỉ tính ngày công chấm công hợp lệ (đúng vị trí GPS & khuôn mặt FaceID) và sản lượng thực tế. Bạn có thể bấm 'Chấm lại lương' cho từng nhân viên, 'Sửa' để thêm khoản tăng ca/thưởng/phạt, rồi bấm 'Duyệt bảng lương' để nhân viên xem được phiếu lương."
      />

      <Card className="shadow-xs border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2 text-sm text-gray-600">
            <Building2 size={16} className="text-red-600" />
            <span>
              Kỳ lương: <span className="font-bold text-gray-800">Tháng {selectedMonth}/{selectedYear}</span>
            </span>
            <span className="text-gray-300">|</span>
            <span>
              Số nhân viên: <span className="font-bold text-gray-800">{payrolls.length}</span>
            </span>
          </div>

          <Button onClick={loadData} loading={loading} size="small" className="rounded-lg">
            Làm mới danh sách
          </Button>
        </div>

        <Table
          dataSource={Array.isArray(payrolls) ? payrolls : []}
          columns={columns}
          rowKey="id"
          loading={loading || generating}
          scroll={{ x: 1100 }}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      {/* Modal Chi tiết & Giải trình AI */}
      <Modal
        title={
          <div className="flex items-center space-x-2 text-base font-bold text-gray-800">
            <BrainCircuit className="text-purple-600" size={20} />
            <span>Giải Trình Chi Tiết Thu Nhập 3P ({selectedPayroll?.payrollCode})</span>
          </div>
        }
        open={detailModalOpen}
        onCancel={() => setDetailModalOpen(false)}
        footer={[
          <Button key="close" onClick={() => setDetailModalOpen(false)} className="rounded-lg">
            Đóng
          </Button>,
          canManagerApprove &&
            selectedPayroll &&
            (selectedPayroll.status === 'GENERATED' ||
              selectedPayroll.status === 'PENDING_MANAGER_APPROVAL') && (
              <Button
                key="manager-approve"
                type="primary"
                icon={<CheckCircle size={15} />}
                onClick={() => {
                  handleManagerApprove(selectedPayroll);
                  setDetailModalOpen(false);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 rounded-lg font-semibold"
              >
                Duyệt cấp Quản lý
              </Button>
            ),
          isAccountant && selectedPayroll?.status !== 'PAID' && (
            <Button
              key="edit"
              icon={<Edit size={15} />}
              onClick={() => {
                if (selectedPayroll) {
                  setDetailModalOpen(false);
                  setEditingPayroll(selectedPayroll);
                  setEditModalOpen(true);
                }
              }}
              className="rounded-lg font-semibold"
            >
              Sửa / Thêm khoản lương
            </Button>
          ),
          isAccountant && selectedPayroll?.status !== 'PAID' && (
            <Button
              key="approve"
              type="primary"
              icon={<CheckCircle size={15} />}
              onClick={() => {
                if (selectedPayroll) {
                  handleAccountantApprove(selectedPayroll);
                  setDetailModalOpen(false);
                }
              }}
              className="bg-red-600 hover:bg-red-700 rounded-lg font-semibold"
            >
              Duyệt & Chi Trả Lương
            </Button>
          ),
        ]}
        width={760}
      >
        {selectedPayroll && (
          <div className="space-y-4 pt-2">
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Họ tên nhân viên">{selectedPayroll.employeeName}</Descriptions.Item>
              <Descriptions.Item label="Mã nhân sự (ID)">{selectedPayroll.userId}</Descriptions.Item>
              <Descriptions.Item label="Chức danh">{selectedPayroll.roleName}</Descriptions.Item>
              <Descriptions.Item label="Trạng thái">{getStatusBadge(selectedPayroll.status)}</Descriptions.Item>
              <Descriptions.Item label="Ngày công hợp lệ">
                {selectedPayroll.actualWorkDays} / {selectedPayroll.standardWorkDays} ngày
              </Descriptions.Item>
              <Descriptions.Item label="Tổng giờ làm">
                {selectedPayroll.totalWorkHours}h (OT: {selectedPayroll.overtimeHours}h)
              </Descriptions.Item>
              {selectedPayroll.deliveredOrdersCount > 0 && (
                <Descriptions.Item label="Đơn giao thành công">
                  {selectedPayroll.deliveredOrdersCount} đơn
                </Descriptions.Item>
              )}
              {selectedPayroll.pickedOrdersCount > 0 && (
                <Descriptions.Item label="Đơn lấy thành công">
                  {selectedPayroll.pickedOrdersCount} đơn
                </Descriptions.Item>
              )}
            </Descriptions>

            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
              <h4 className="font-bold text-gray-800 text-xs mb-2">BÓC TÁCH KHOẢN MỤC THU NHẬP (3P)</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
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
                  <div className="font-black text-emerald-700 text-sm">
                    {selectedPayroll.netSalary?.toLocaleString()} đ
                  </div>
                </div>
              </div>
            </div>

            {selectedPayroll.adjustmentItems && selectedPayroll.adjustmentItems.length > 0 && (
              <div className="bg-amber-50/50 p-3 rounded-xl border border-amber-200">
                <h4 className="font-bold text-gray-800 text-xs mb-2">
                  CHI TIẾT CÁC KHOẢN LƯƠNG / THƯỞNG / PHẠT BỔ SUNG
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

      {/* Modal Chỉnh Sửa Toàn Bộ Bảng Lương & Các Khoản Thưởng / Phạt */}
      <PayrollEditModal
        open={editModalOpen}
        payroll={editingPayroll}
        onCancel={() => {
          setEditModalOpen(false);
          setEditingPayroll(null);
        }}
        onSaved={() => {
          setEditModalOpen(false);
          setEditingPayroll(null);
          loadData();
        }}
      />
    </div>
  );
};
