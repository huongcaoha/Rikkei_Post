import React, { useEffect, useState } from 'react';
import {
  Modal,
  Form,
  InputNumber,
  Input,
  Select,
  Button,
  Tag,
  Divider,
  message,
  Row,
  Col,
} from 'antd';
import {
  Plus,
  Trash2,
  Coins,
  Calculator,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { PayrollAdjustmentItem, PayrollRecord, UpdatePayrollRequest } from '../types';
import { payrollApi } from '../api/payroll';

interface PayrollEditModalProps {
  open: boolean;
  payroll: PayrollRecord | null;
  onCancel: () => void;
  onSaved: (updated: PayrollRecord) => void;
}

const HOURS_PER_WORKDAY = 8;
const OVERTIME_RATE_PER_HOUR = 50000;

const SECTION1_FIELDS = new Set([
  'standardWorkDays',
  'actualWorkDays',
  'totalWorkHours',
  'overtimeHours',
  'deliveredOrdersCount',
  'pickedOrdersCount',
  'totalTripKm',
  'sortedPackagesCount',
]);

interface Section1Metrics {
  standardWorkDays: number;
  actualWorkDays: number;
  totalWorkHours: number;
  overtimeHours: number;
  deliveredOrdersCount: number;
  pickedOrdersCount: number;
  totalTripKm: number;
  sortedPackagesCount: number;
}

/**
 * Tự động quy đổi cơ cấu lương 3P & phụ cấp (Mục 2) khớp theo công thức backend
 * mỗi khi Kế toán điều chỉnh thông số chấm công / sản lượng ở Mục 1.
 */
function computeSection2FromMetrics(
  roleName: string,
  metrics: Section1Metrics,
  initialProductionP2: number
) {
  const stdDays = Math.max(1, metrics.standardWorkDays || 26);
  const actDays = Math.max(0, metrics.actualWorkDays || 0);
  const otHours = Math.max(0, metrics.overtimeHours || 0);
  const delivered = Math.max(0, metrics.deliveredOrdersCount || 0);
  const picked = Math.max(0, metrics.pickedOrdersCount || 0);
  const tripKm = Math.max(0, metrics.totalTripKm || 0);
  const sortedPkgs = Math.max(0, metrics.sortedPackagesCount || 0);

  const workRatio = Math.min(1, actDays / stdDays);
  const prorate = (fullAmount: number) =>
    workRatio > 0 ? Math.round(fullAmount * workRatio) : 0;

  const otPay = Math.round(otHours * OVERTIME_RATE_PER_HOUR);
  const shipperOrderP2 =
    Math.min(500, delivered) * 4000 +
    Math.max(0, delivered - 500) * 5000 +
    picked * 2500;
  const driverKmP2 = Math.round(tripKm * 3500);
  const sortedPkgP2 = sortedPkgs * 1500;
  const crossMetricP2 = shipperOrderP2 + driverKmP2 + sortedPkgP2;

  let baseSalaryP1 = 0;
  let productionSalaryP2 = 0;
  let bonusKpiP3 = 0;
  let fuelAllowance = 0;
  let phoneAllowance = 0;
  let otherAllowances = 0;

  switch (roleName) {
    case 'ROLE_SHIPPER':
      baseSalaryP1 = prorate(4500000);
      productionSalaryP2 = crossMetricP2;
      if (actDays > 0) {
        fuelAllowance = prorate(500000);
        phoneAllowance = prorate(300000);
        if (delivered > 0) {
          bonusKpiP3 = prorate(1000000);
        }
      }
      otherAllowances = otPay;
      break;
    case 'ROLE_TRUCK_DRIVER':
      baseSalaryP1 = prorate(6000000);
      productionSalaryP2 = crossMetricP2;
      if (actDays > 0) {
        phoneAllowance = prorate(300000);
        if (tripKm > 0) {
          bonusKpiP3 = prorate(1500000);
          otherAllowances = prorate(800000);
        }
      }
      otherAllowances += otPay;
      break;
    case 'ROLE_WAREHOUSE_STAFF':
      baseSalaryP1 = prorate(6500000);
      productionSalaryP2 = crossMetricP2;
      if (actDays > 0) {
        otherAllowances = prorate(500000);
        if (sortedPkgs > 0) {
          bonusKpiP3 = prorate(800000);
        }
      }
      otherAllowances += otPay;
      break;
    case 'ROLE_POST_OFFICE_MANAGER':
      baseSalaryP1 = prorate(10000000);
      productionSalaryP2 =
        crossMetricP2 > 0
          ? crossMetricP2
          : actDays > 0 && initialProductionP2 > 0
            ? initialProductionP2
            : 0;
      if (actDays > 0) {
        bonusKpiP3 = prorate(2000000);
        phoneAllowance = prorate(500000);
      }
      otherAllowances = otPay;
      break;
    case 'ROLE_BRANCH_MANAGER':
      baseSalaryP1 = prorate(15000000);
      productionSalaryP2 =
        crossMetricP2 > 0
          ? crossMetricP2
          : actDays > 0 && initialProductionP2 > 0
            ? initialProductionP2
            : 0;
      if (actDays > 0) {
        bonusKpiP3 = prorate(3500000);
        phoneAllowance = prorate(800000);
      }
      otherAllowances = otPay;
      break;
    case 'ROLE_ACCOUNTANT':
      baseSalaryP1 = prorate(8500000);
      productionSalaryP2 = (actDays > 0 ? prorate(1500000) : 0) + crossMetricP2;
      if (actDays > 0) {
        bonusKpiP3 = prorate(1000000);
        otherAllowances = prorate(800000);
      }
      otherAllowances += otPay;
      break;
    default:
      baseSalaryP1 = prorate(7000000);
      productionSalaryP2 = (actDays > 0 ? prorate(1000000) : 0) + crossMetricP2;
      if (actDays > 0) {
        bonusKpiP3 = prorate(500000);
        phoneAllowance = prorate(300000);
      }
      otherAllowances = otPay;
      break;
  }

  return {
    baseSalaryP1,
    productionSalaryP2,
    bonusKpiP3,
    fuelAllowance,
    phoneAllowance,
    otherAllowances,
  };
}

const SALARY_FIELDS: Array<{ name: string; label: string; step: number }> = [
  { name: 'baseSalaryP1', label: 'P1 Lương vị trí', step: 100000 },
  { name: 'productionSalaryP2', label: 'P2 Lương sản lượng', step: 50000 },
  { name: 'bonusKpiP3', label: 'P3 Thưởng KPI', step: 100000 },
  { name: 'fuelAllowance', label: 'Phụ cấp xăng xe', step: 50000 },
  { name: 'phoneAllowance', label: 'Phụ cấp điện thoại', step: 50000 },
  { name: 'otherAllowances', label: 'Phụ cấp khác', step: 50000 },
  { name: 'violationDeductions', label: 'Khấu trừ vi phạm', step: 50000 },
  { name: 'codPendingHolding', label: 'Tạm giữ COD chưa nộp', step: 50000 },
];

const formatVndInput = (val: string | number | undefined) =>
  `${val ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const parseVndInput = (val: string | undefined): number =>
  Number((val || '').replace(/,/g, '') || 0);

const ADJUSTMENT_PRESETS: Array<{
  itemType: string;
  direction: 'ADDITION' | 'DEDUCTION';
  title: string;
}> = [
  { itemType: 'OVERTIME', direction: 'ADDITION', title: 'Tăng ca' },
  { itemType: 'TET_BONUS', direction: 'ADDITION', title: 'Thưởng Tết' },
  { itemType: 'HOLIDAY_BONUS', direction: 'ADDITION', title: 'Thưởng ngày lễ' },
  { itemType: 'EXCELLENCE_BONUS', direction: 'ADDITION', title: 'Thưởng nhân viên xuất sắc' },
  { itemType: 'LATE_PENALTY', direction: 'DEDUCTION', title: 'Phạt đi muộn' },
  { itemType: 'INCOMPLETE_WORK_PENALTY', direction: 'DEDUCTION', title: 'Phạt không hoàn thành công việc' },
  { itemType: 'EQUIPMENT_DAMAGE_PENALTY', direction: 'DEDUCTION', title: 'Phạt làm hỏng thiết bị' },
  { itemType: 'OTHER_ADDITION', direction: 'ADDITION', title: 'Khoản cộng lương khác' },
  { itemType: 'OTHER_DEDUCTION', direction: 'DEDUCTION', title: 'Khoản khấu trừ khác' },
];

export const PayrollEditModal: React.FC<PayrollEditModalProps> = ({
  open,
  payroll,
  onCancel,
  onSaved,
}) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [adjustments, setAdjustments] = useState<PayrollAdjustmentItem[]>([]);

  const watchedValues = Form.useWatch([], form);

  useEffect(() => {
    if (open && payroll) {
      form.setFieldsValue({
        standardWorkDays: payroll.standardWorkDays ?? 26,
        actualWorkDays: payroll.actualWorkDays ?? 0,
        totalWorkHours: payroll.totalWorkHours ?? 0,
        overtimeHours: payroll.overtimeHours ?? 0,
        deliveredOrdersCount: payroll.deliveredOrdersCount ?? 0,
        pickedOrdersCount: payroll.pickedOrdersCount ?? 0,
        totalTripKm: payroll.totalTripKm ?? 0,
        sortedPackagesCount: payroll.sortedPackagesCount ?? 0,
        baseSalaryP1: payroll.baseSalaryP1 ?? 0,
        productionSalaryP2: payroll.productionSalaryP2 ?? 0,
        bonusKpiP3: payroll.bonusKpiP3 ?? 0,
        fuelAllowance: payroll.fuelAllowance ?? 0,
        phoneAllowance: payroll.phoneAllowance ?? 0,
        otherAllowances: payroll.otherAllowances ?? 0,
        violationDeductions: payroll.violationDeductions ?? 0,
        codPendingHolding: payroll.codPendingHolding ?? 0,
      });
      setAdjustments(
        Array.isArray(payroll.adjustmentItems)
          ? payroll.adjustmentItems.map((i) => ({
              id: i.id,
              itemType: i.itemType || (i.direction === 'DEDUCTION' ? 'OTHER_DEDUCTION' : 'OTHER_ADDITION'),
              direction: i.direction === 'DEDUCTION' ? 'DEDUCTION' : 'ADDITION',
              title: i.title || '',
              amount: Number(i.amount || 0),
              notes: i.notes || '',
            }))
          : []
      );
    } else if (!open) {
      form.resetFields();
      setAdjustments([]);
    }
  }, [open, payroll, form]);

  const syncSection2FromSection1 = (
    allValues: Record<string, any>,
    changedValues?: Record<string, any>
  ) => {
    if (!payroll) return;

    const stdDays = Math.max(1, Number(allValues.standardWorkDays ?? 26));
    const actDays = Math.max(0, Number(allValues.actualWorkDays ?? 0));
    let otHours = Math.max(0, Number(allValues.overtimeHours ?? 0));
    let totalHours = Math.max(0, Number(allValues.totalWorkHours ?? 0));

    const patch: Record<string, number> = {};

    if (!changedValues || !('totalWorkHours' in changedValues)
      || 'actualWorkDays' in changedValues
      || 'standardWorkDays' in changedValues
      || 'overtimeHours' in changedValues) {
      totalHours = Number((actDays * HOURS_PER_WORKDAY + otHours).toFixed(2));
      patch.totalWorkHours = totalHours;
    } else {
      otHours = Math.max(0, Number((totalHours - actDays * HOURS_PER_WORKDAY).toFixed(2)));
      patch.overtimeHours = otHours;
    }

    const recalculated = computeSection2FromMetrics(
      payroll.roleName,
      {
        standardWorkDays: stdDays,
        actualWorkDays: actDays,
        totalWorkHours: totalHours,
        overtimeHours: otHours,
        deliveredOrdersCount: Math.max(0, Number(allValues.deliveredOrdersCount ?? 0)),
        pickedOrdersCount: Math.max(0, Number(allValues.pickedOrdersCount ?? 0)),
        totalTripKm: Math.max(0, Number(allValues.totalTripKm ?? 0)),
        sortedPackagesCount: Math.max(0, Number(allValues.sortedPackagesCount ?? 0)),
      },
      Number(payroll.productionSalaryP2 ?? 0)
    );

    form.setFieldsValue({
      ...patch,
      ...recalculated,
    });
  };

  const handleValuesChange = (changedValues: Record<string, any>, allValues: Record<string, any>) => {
    const changedKeys = Object.keys(changedValues);
    if (!changedKeys.some((k) => SECTION1_FIELDS.has(k))) {
      return;
    }
    syncSection2FromSection1(allValues, changedValues);
  };

  const handleResetSection2FromMetrics = () => {
    syncSection2FromSection1(form.getFieldsValue());
    message.success('Đã đồng bộ lại Tổng giờ làm và Cơ cấu lương 3P theo Mục 1!');
  };

  const handleAddPreset = (preset: {
    itemType: string;
    direction: 'ADDITION' | 'DEDUCTION';
    title: string;
  }) => {
    setAdjustments((prev) => [
      ...prev,
      {
        itemType: preset.itemType,
        direction: preset.direction,
        title: preset.title,
        amount: 0,
        notes: '',
      },
    ]);
  };

  const handleUpdateAdjustment = (idx: number, patch: Partial<PayrollAdjustmentItem>) => {
    setAdjustments((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleTypeSelect = (idx: number, newType: string) => {
    const matched = ADJUSTMENT_PRESETS.find((p) => p.itemType === newType);
    if (matched) {
      handleUpdateAdjustment(idx, {
        itemType: matched.itemType,
        direction: matched.direction,
        title: matched.title,
      });
    } else {
      handleUpdateAdjustment(idx, { itemType: newType });
    }
  };

  const handleRemoveAdjustment = (idx: number) => {
    setAdjustments((prev) => prev.filter((_, i) => i !== idx));
  };

  // Live preview totals
  const p1 = Number(watchedValues?.baseSalaryP1 ?? payroll?.baseSalaryP1 ?? 0);
  const p2 = Number(watchedValues?.productionSalaryP2 ?? payroll?.productionSalaryP2 ?? 0);
  const p3 = Number(watchedValues?.bonusKpiP3 ?? payroll?.bonusKpiP3 ?? 0);
  const fuel = Number(watchedValues?.fuelAllowance ?? payroll?.fuelAllowance ?? 0);
  const phone = Number(watchedValues?.phoneAllowance ?? payroll?.phoneAllowance ?? 0);
  const other = Number(watchedValues?.otherAllowances ?? payroll?.otherAllowances ?? 0);
  const violation = Number(watchedValues?.violationDeductions ?? payroll?.violationDeductions ?? 0);
  const cod = Number(watchedValues?.codPendingHolding ?? payroll?.codPendingHolding ?? 0);

  const extraAdditions = adjustments
    .filter((a) => a.direction === 'ADDITION')
    .reduce((sum, a) => sum + Math.max(0, Number(a.amount || 0)), 0);
  const extraDeductions = adjustments
    .filter((a) => a.direction === 'DEDUCTION')
    .reduce((sum, a) => sum + Math.max(0, Number(a.amount || 0)), 0);

  const totalGross = p1 + p2 + p3 + fuel + phone + other + extraAdditions;
  const totalDeductions = violation + cod + extraDeductions;
  const previewNet = Math.max(0, totalGross - totalDeductions);

  const handleSave = async () => {
    if (!payroll) return;
    try {
      const vals = await form.validateFields();
      for (let i = 0; i < adjustments.length; i++) {
        const adj = adjustments[i];
        if (!adj.title || !adj.title.trim()) {
          message.warning(`Khoản lương thứ #${i + 1} chưa nhập tên khoản mục!`);
          return;
        }
        if (adj.amount === undefined || adj.amount === null || Number(adj.amount) < 0) {
          message.warning(`Khoản "${adj.title}" có số tiền không hợp lệ!`);
          return;
        }
      }

      setSaving(true);
      const payload: UpdatePayrollRequest = {
        ...vals,
        adjustmentItems: adjustments.map((a) => ({
          id: a.id,
          itemType: a.itemType,
          direction: a.direction,
          title: a.title.trim(),
          amount: Math.max(0, Number(a.amount || 0)),
          notes: a.notes?.trim() || undefined,
        })),
      };

      const updated = await payrollApi.updatePayrollRecord(payroll.id, payload);
      message.success(`Đã cập nhật bảng lương tháng ${payroll.month}/${payroll.year} cho ${payroll.employeeName}!`);
      onSaved(updated);
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(err.response?.data?.message || 'Lưu chỉnh sửa bảng lương thất bại!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center space-x-2 text-base font-bold text-gray-900">
          <Calculator className="text-red-600" size={20} />
          <span>
            Chỉnh Sửa Bảng Lương Tháng {payroll?.month}/{payroll?.year} — {payroll?.employeeName}
          </span>
        </div>
      }
      open={open}
      onCancel={onCancel}
      width={940}
      style={{ top: 24 }}
      footer={[
        <Button key="cancel" onClick={onCancel} className="rounded-xl">
          Hủy bỏ
        </Button>,
        <Button
          key="save"
          type="primary"
          loading={saving}
          onClick={handleSave}
          className="bg-red-600 hover:bg-red-700 font-bold rounded-xl px-6"
        >
          Lưu Bảng Lương & Tính Thực Lĩnh
        </Button>,
      ]}
    >
      {payroll && (
        <div className="space-y-4 pt-2 max-h-[75vh] overflow-y-auto pr-1">
          {/* Header Meta Info */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Mã phiếu: <strong className="font-mono text-gray-900">{payroll.payrollCode}</strong>
              </span>
              <span>|</span>
              <span>
                Nhân viên: <strong className="text-gray-900">{payroll.employeeName}</strong> (ID: {payroll.userId})
              </span>
              <span>|</span>
              <Tag color="geekblue">{payroll.roleName?.replace('ROLE_', '')}</Tag>
              <span>
                Đơn vị: <strong>{payroll.warehouseName || 'Văn phòng điều hành'}</strong>
              </span>
            </div>
            <Tag color="blue" className="font-semibold">
              Kỳ Tháng {payroll.month}/{payroll.year}
            </Tag>
          </div>

          <Form form={form} layout="vertical" size="small" onValuesChange={handleValuesChange}>
            {/* Section 1: Chấm công & Sản lượng */}
            <div className="bg-white border border-gray-200 rounded-xl p-3 mb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-xs font-bold uppercase tracking-wide text-gray-700 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-purple-600" />
                  1. Thông Số Chấm Công & Sản Lượng Thực Tế Trong Tháng
                </div>
                <span className="text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                  Tự động tính Tổng giờ làm & Mục 2 khi thay đổi
                </span>
              </div>
              <Row gutter={12}>
                <Col xs={12} sm={6}>
                  <Form.Item label="Công chuẩn" name="standardWorkDays" className="mb-2">
                    <InputNumber min={1} max={31} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Công thực tế" name="actualWorkDays" className="mb-2">
                    <InputNumber min={0} max={31} step={0.5} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Tổng giờ làm (h)" name="totalWorkHours" className="mb-2">
                    <InputNumber min={0} step={0.5} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Giờ tăng ca OT (h)" name="overtimeHours" className="mb-2">
                    <InputNumber min={0} step={0.5} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Đơn giao thành công" name="deliveredOrdersCount" className="mb-1">
                    <InputNumber min={0} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Đơn lấy thành công" name="pickedOrdersCount" className="mb-1">
                    <InputNumber min={0} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Cự ly xe tải (km)" name="totalTripKm" className="mb-1">
                    <InputNumber min={0} step={0.5} className="w-full" />
                  </Form.Item>
                </Col>
                <Col xs={12} sm={6}>
                  <Form.Item label="Số kiện chia chọn" name="sortedPackagesCount" className="mb-1">
                    <InputNumber min={0} className="w-full" />
                  </Form.Item>
                </Col>
              </Row>
            </div>

            {/* Section 2: Cơ cấu thu nhập 3P & Khấu trừ cơ bản */}
            <div className="bg-white border border-gray-200 rounded-xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-xs font-bold uppercase tracking-wide text-gray-700 flex items-center gap-1.5">
                  <Coins size={14} className="text-emerald-600" />
                  2. Cơ Cấu Lương 3P, Phụ Cấp & Khấu Trừ Hệ Thống (VNĐ)
                </div>
                <Button
                  type="link"
                  size="small"
                  onClick={handleResetSection2FromMetrics}
                  className="text-xs font-semibold p-0 h-auto text-emerald-700"
                >
                  Tính lại 3P theo Mục 1
                </Button>
              </div>
              <Row gutter={12}>
                {SALARY_FIELDS.map((field) => (
                  <Col xs={12} sm={6} key={field.name}>
                    <Form.Item label={field.label} name={field.name} className="mb-2">
                      <InputNumber<number>
                        min={0}
                        step={field.step}
                        className="w-full"
                        formatter={formatVndInput}
                        parser={parseVndInput}
                      />
                    </Form.Item>
                  </Col>
                ))}
              </Row>
            </div>
          </Form>

          {/* Section 3: Các khoản lương khác (Tăng ca / Thưởng / Phạt) */}
          <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-gray-800 flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-amber-600" />
                  3. Các Khoản Lương Khác (Tăng Ca / Thưởng / Phạt & Khấu Trừ)
                </div>
                <div className="text-[11px] text-gray-500">
                  Thêm nhiều khoản cộng hoặc trừ chi tiết cho nhân viên trong kỳ lương này.
                </div>
              </div>
              <Button
                type="dashed"
                size="small"
                icon={<Plus size={14} />}
                onClick={() =>
                  handleAddPreset({
                    itemType: 'OTHER_ADDITION',
                    direction: 'ADDITION',
                    title: 'Khoản cộng lương khác',
                  })
                }
                className="rounded-lg font-semibold text-xs border-amber-400 text-amber-800"
              >
                + Thêm mục khoản mới
              </Button>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {ADJUSTMENT_PRESETS.map((preset) => (
                <button
                  key={preset.itemType}
                  type="button"
                  onClick={() => handleAddPreset(preset)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                    preset.direction === 'ADDITION'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  {preset.direction === 'ADDITION' ? '+' : '-'} {preset.title}
                </button>
              ))}
            </div>

            {adjustments.length === 0 ? (
              <div className="text-center py-4 bg-white rounded-xl border border-dashed border-gray-300 text-xs text-gray-400">
                Chưa có khoản thưởng, tăng ca hoặc phạt bổ sung nào. Bấm các nút gợi ý phía trên hoặc "+ Thêm mục khoản mới" để thêm.
              </div>
            ) : (
              <div className="space-y-2">
                {adjustments.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border bg-white grid grid-cols-1 md:grid-cols-12 gap-2 items-center ${
                      item.direction === 'DEDUCTION' ? 'border-rose-200' : 'border-emerald-200'
                    }`}
                  >
                    <div className="md:col-span-3">
                      <Select
                        size="small"
                        value={item.itemType}
                        onChange={(val) => handleTypeSelect(idx, val)}
                        className="w-full"
                        options={ADJUSTMENT_PRESETS.map((p) => ({
                          label: `${p.direction === 'ADDITION' ? '➕' : '➖'} ${p.title}`,
                          value: p.itemType,
                        }))}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Select
                        size="small"
                        value={item.direction}
                        onChange={(val) => handleUpdateAdjustment(idx, { direction: val })}
                        className="w-full"
                        options={[
                          { label: '➕ Cộng (+)', value: 'ADDITION' },
                          { label: '➖ Trừ (-)', value: 'DEDUCTION' },
                        ]}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <Input
                        size="small"
                        value={item.title}
                        onChange={(e) => handleUpdateAdjustment(idx, { title: e.target.value })}
                        placeholder="Tên khoản lương/thưởng/phạt"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <InputNumber<number>
                        size="small"
                        min={0}
                        step={50000}
                        value={item.amount}
                        onChange={(val) => handleUpdateAdjustment(idx, { amount: Number(val || 0) })}
                        formatter={formatVndInput}
                        parser={parseVndInput}
                        className="w-full"
                        placeholder="Số tiền"
                      />
                    </div>
                    <div className="md:col-span-2 flex items-center gap-1">
                      <Input
                        size="small"
                        value={item.notes}
                        onChange={(e) => handleUpdateAdjustment(idx, { notes: e.target.value })}
                        placeholder="Ghi chú..."
                      />
                      <Button
                        size="small"
                        danger
                        type="text"
                        icon={<Trash2 size={14} />}
                        onClick={() => handleRemoveAdjustment(idx)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Divider className="my-2" />

          {/* Live Summary Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div className="text-gray-500">Tổng Gross (3P + Phụ cấp):</div>
              <div className="font-bold text-gray-900 text-sm">
                {(p1 + p2 + p3 + fuel + phone + other).toLocaleString()} đ
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
              <div className="text-emerald-700 font-semibold">Thưởng / Tăng ca bổ sung:</div>
              <div className="font-bold text-emerald-700 text-sm">+{extraAdditions.toLocaleString()} đ</div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5">
              <div className="text-rose-700 font-semibold">Tổng Phạt & Khấu trừ:</div>
              <div className="font-bold text-rose-700 text-sm">-{totalDeductions.toLocaleString()} đ</div>
            </div>
            <div className="bg-emerald-600 text-white rounded-xl p-2.5 shadow-xs">
              <div className="text-emerald-100 font-semibold">Thực Lĩnh Dự Kiến (Net):</div>
              <div className="font-black text-base">{previewNet.toLocaleString()} đ</div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
