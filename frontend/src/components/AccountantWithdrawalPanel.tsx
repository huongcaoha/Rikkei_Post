import React, { useEffect, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Statistic,
  DatePicker,
  Button,
  Table,
  Tag,
  Input,
  Select,
  Space,
  Modal,
  Progress,
  Tabs,
  message,
} from 'antd';
import {
  Wallet,
  Calendar,
  Download,
  Search,
  CheckCircle,
  XCircle,
  Edit,
  TrendingUp,
  Users,
  BarChart3,
} from 'lucide-react';
import dayjs, { Dayjs } from 'dayjs';
import { billingApi } from '../api/billing';
import { AccountantWithdrawalItem, WithdrawalStatsResponse } from '../types';

interface Props {
  onMutated?: () => void;
}

export const AccountantWithdrawalPanel: React.FC<Props> = ({ onMutated }) => {
  const [selectedDay, setSelectedDay] = useState<Dayjs>(dayjs());
  const [selectedMonthYear, setSelectedMonthYear] = useState<Dayjs>(dayjs());
  const [tableScope, setTableScope] = useState<'ALL' | 'DAY' | 'MONTH' | 'YEAR' | 'RANGE'>('ALL');
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const [stats, setStats] = useState<WithdrawalStatsResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(false);

  const [rows, setRows] = useState<AccountantWithdrawalItem[]>([]);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [tableLoading, setTableLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const [reviewOpen, setReviewOpen] = useState<boolean>(false);
  const [reviewItem, setReviewItem] = useState<AccountantWithdrawalItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<string>('COMPLETED');
  const [reviewNote, setReviewNote] = useState<string>('');
  const [savingReview, setSavingReview] = useState<boolean>(false);

  const buildFilterParams = () => {
    const params: Record<string, any> = {
      status: statusFilter,
      search: searchText.trim() || undefined,
    };
    if (tableScope === 'DAY') {
      params.day = selectedDay.format('YYYY-MM-DD');
    } else if (tableScope === 'MONTH') {
      params.month = selectedMonthYear.month() + 1;
      params.year = selectedMonthYear.year();
    } else if (tableScope === 'YEAR') {
      params.year = selectedMonthYear.year();
    } else if (tableScope === 'RANGE' && dateRange) {
      params.startDate = dateRange[0].format('YYYY-MM-DD');
      params.endDate = dateRange[1].format('YYYY-MM-DD');
    }
    return params;
  };

  const loadStats = async () => {
    setStatsLoading(true);
    try {
      const res = await billingApi.getAccountantWithdrawalStats({
        date: selectedDay.format('YYYY-MM-DD'),
        month: selectedMonthYear.month() + 1,
        year: selectedMonthYear.year(),
      });
      setStats(res.data.data);
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi tải thống kê rút tiền!');
    } finally {
      setStatsLoading(false);
    }
  };

  const loadWithdrawals = async (targetPage = page, targetSize = pageSize) => {
    setTableLoading(true);
    try {
      const res = await billingApi.getAccountantWithdrawals({
        ...buildFilterParams(),
        page: targetPage,
        size: targetSize,
      });
      setRows(res.data.data.content || []);
      setTotalElements(res.data.data.totalElements || 0);
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lỗi tải lịch sử rút tiền!');
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [selectedDay, selectedMonthYear]);

  useEffect(() => {
    loadWithdrawals(0, pageSize);
    setPage(0);
  }, [tableScope, selectedDay, selectedMonthYear, dateRange, statusFilter]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await billingApi.downloadWithdrawalsCsv(buildFilterParams());
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lich-su-rut-tien-${dayjs().format('YYYYMMDD-HHmm')}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('Đã xuất file CSV lịch sử rút tiền!');
    } catch (err: any) {
      message.error('Xuất file CSV thất bại!');
    } finally {
      setExporting(false);
    }
  };

  const openReviewModal = (item: AccountantWithdrawalItem) => {
    setReviewItem(item);
    setReviewStatus(item.status);
    setReviewNote(item.auditNote || '');
    setReviewOpen(true);
  };

  const handleSaveReview = async () => {
    if (!reviewItem) return;
    setSavingReview(true);
    try {
      await billingApi.updateWithdrawalStatus(reviewItem.id, {
        status: reviewStatus,
        auditNote: reviewNote,
      });
      message.success(`Đã cập nhật kiểm duyệt giao dịch ${reviewItem.transactionCode}`);
      setReviewOpen(false);
      await Promise.all([loadStats(), loadWithdrawals(page, pageSize)]);
      onMutated?.();
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Cập nhật thất bại!');
    } finally {
      setSavingReview(false);
    }
  };

  const getStatusTag = (st: string) => {
    if (st === 'COMPLETED') return <Tag color="green" className="font-semibold">Đã chuyển tiền</Tag>;
    if (st === 'PENDING') return <Tag color="gold" className="font-semibold">Chờ xử lý</Tag>;
    if (st === 'REJECTED' || st === 'FAILED') return <Tag color="red" className="font-semibold">Từ chối / Hoàn ví</Tag>;
    return <Tag>{st}</Tag>;
  };

  const activeDaysInMonth = (stats?.dailyBreakdownInMonth || []).filter((d) => d.count > 0);
  const maxDayAmount = Math.max(1, ...activeDaysInMonth.map((d) => Number(d.totalAmount || 0)));
  const maxMonthAmount = Math.max(1, ...(stats?.monthlyBreakdownInYear || []).map((m) => Number(m.totalAmount || 0)));
  const maxYearAmount = Math.max(1, ...(stats?.yearlyBreakdown || []).map((y) => Number(y.totalAmount || 0)));

  return (
    <div className="space-y-5 pt-2">
      {/* Bộ chọn mốc thống kê Ngày / Tháng / Năm */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <BarChart3 size={18} className="text-emerald-600" />
          <span>Thống kê Lịch sử Rút tiền theo Ngày / Tháng / Năm</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-gray-600">Ngày:</span>
            <DatePicker
              value={selectedDay}
              onChange={(d) => d && setSelectedDay(d)}
              format="DD/MM/YYYY"
              allowClear={false}
              className="rounded-lg"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-gray-600">Tháng / Năm:</span>
            <DatePicker
              picker="month"
              value={selectedMonthYear}
              onChange={(d) => d && setSelectedMonthYear(d)}
              format="MM/YYYY"
              allowClear={false}
              className="rounded-lg"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-gray-600">Năm:</span>
            <DatePicker
              picker="year"
              value={selectedMonthYear}
              onChange={(d) => d && setSelectedMonthYear(selectedMonthYear.year(d.year()))}
              format="YYYY"
              allowClear={false}
              className="rounded-lg w-24"
            />
          </div>
        </div>
      </div>

      {/* 4 Cards KPI Ngày / Tháng / Năm / Lũy kế */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={statsLoading} className="rounded-2xl border-blue-200 bg-blue-50/40 shadow-xs h-full">
            <Statistic
              title={<span className="text-xs font-bold text-blue-700 uppercase">Rút tiền Ngày {selectedDay.format('DD/MM/YYYY')}</span>}
              value={stats?.dayTotalAmount || 0}
              precision={0}
              suffix="đ"
              prefix={<Calendar size={16} className="text-blue-600 mr-1" />}
              valueStyle={{ color: '#1d4ed8', fontWeight: 900, fontSize: '1.25rem' }}
            />
            <div className="text-xs text-blue-700 mt-1.5 font-medium">
              Số lượt rút trong ngày: <b>{stats?.dayCount || 0} giao dịch</b>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card loading={statsLoading} className="rounded-2xl border-emerald-200 bg-emerald-50/40 shadow-xs h-full">
            <Statistic
              title={<span className="text-xs font-bold text-emerald-700 uppercase">Rút tiền Tháng {selectedMonthYear.format('MM/YYYY')}</span>}
              value={stats?.monthTotalAmount || 0}
              precision={0}
              suffix="đ"
              prefix={<TrendingUp size={16} className="text-emerald-600 mr-1" />}
              valueStyle={{ color: '#047857', fontWeight: 900, fontSize: '1.25rem' }}
            />
            <div className="text-xs text-emerald-700 mt-1.5 font-medium">
              Số lượt rút trong tháng: <b>{stats?.monthCount || 0} giao dịch</b>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card loading={statsLoading} className="rounded-2xl border-purple-200 bg-purple-50/40 shadow-xs h-full">
            <Statistic
              title={<span className="text-xs font-bold text-purple-700 uppercase">Rút tiền Năm {selectedMonthYear.format('YYYY')}</span>}
              value={stats?.yearTotalAmount || 0}
              precision={0}
              suffix="đ"
              prefix={<Wallet size={16} className="text-purple-600 mr-1" />}
              valueStyle={{ color: '#6d28d9', fontWeight: 900, fontSize: '1.25rem' }}
            />
            <div className="text-xs text-purple-700 mt-1.5 font-medium">
              Số lượt rút cả năm: <b>{stats?.yearCount || 0} giao dịch</b>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card loading={statsLoading} className="rounded-2xl border-amber-200 bg-amber-50/40 shadow-xs h-full">
            <Statistic
              title={<span className="text-xs font-bold text-amber-800 uppercase">Tổng Rút Toàn Thời Gian</span>}
              value={stats?.allTimeTotalAmount || 0}
              precision={0}
              suffix="đ"
              prefix={<Users size={16} className="text-amber-600 mr-1" />}
              valueStyle={{ color: '#b45309', fontWeight: 900, fontSize: '1.25rem' }}
            />
            <div className="text-xs text-amber-800 mt-1.5 font-medium">
              <b>{stats?.allTimeCount || 0}</b> lượt · <b>{stats?.uniqueUsersCount || 0}</b> chủ ví · TB {Number(stats?.avgWithdrawalAmount || 0).toLocaleString()} đ/lượt
            </div>
          </Card>
        </Col>
      </Row>

      {/* Biểu đồ chi tiết theo Ngày / Tháng / Năm */}
      <Card className="rounded-2xl border-gray-200 shadow-xs">
        <Tabs
          defaultActiveKey="byMonth"
          items={[
            {
              key: 'byDay',
              label: `Chi tiết từng Ngày (Tháng ${selectedMonthYear.format('MM/YYYY')})`,
              children: activeDaysInMonth.length === 0 ? (
                <div className="text-center py-6 text-xs text-gray-400">
                  Không có giao dịch rút tiền nào trong tháng {selectedMonthYear.format('MM/YYYY')}.
                </div>
              ) : (
                <Row gutter={[12, 12]}>
                  {activeDaysInMonth.map((b) => (
                    <Col xs={24} sm={12} md={8} lg={6} key={b.key}>
                      <div className="p-3 rounded-xl border border-gray-100 bg-gray-50 space-y-1">
                        <div className="flex justify-between text-xs font-bold text-gray-700">
                          <span>Ngày {b.label}</span>
                          <span className="text-blue-600">{b.count} lượt</span>
                        </div>
                        <div className="font-mono font-bold text-sm text-emerald-700">
                          {Number(b.totalAmount || 0).toLocaleString('vi-VN')} đ
                        </div>
                        <Progress
                          percent={Math.round((Number(b.totalAmount || 0) / maxDayAmount) * 100)}
                          showInfo={false}
                          size="small"
                          strokeColor="#2563eb"
                        />
                      </div>
                    </Col>
                  ))}
                </Row>
              ),
            },
            {
              key: 'byMonth',
              label: `Chi tiết 12 Tháng (Năm ${selectedMonthYear.format('YYYY')})`,
              children: (
                <Row gutter={[12, 12]}>
                  {(stats?.monthlyBreakdownInYear || []).map((b) => (
                    <Col xs={12} sm={8} md={6} lg={4} key={b.key}>
                      <div className={`p-2.5 rounded-xl border space-y-1 ${b.count > 0 ? 'border-emerald-200 bg-emerald-50/40' : 'border-gray-100 bg-gray-50/50'}`}>
                        <div className="flex justify-between text-xs font-bold text-gray-700">
                          <span>{b.label}</span>
                          <span className="text-gray-500">{b.count} lượt</span>
                        </div>
                        <div className={`font-mono font-bold text-xs ${b.count > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
                          {Number(b.totalAmount || 0).toLocaleString('vi-VN')} đ
                        </div>
                        <Progress
                          percent={b.count > 0 ? Math.max(5, Math.round((Number(b.totalAmount || 0) / maxMonthAmount) * 100)) : 0}
                          showInfo={false}
                          size="small"
                          strokeColor="#059669"
                        />
                      </div>
                    </Col>
                  ))}
                </Row>
              ),
            },
            {
              key: 'byYear',
              label: 'Tổng hợp qua các Năm',
              children: (
                <Row gutter={[12, 12]}>
                  {(stats?.yearlyBreakdown || []).map((b) => (
                    <Col xs={24} sm={12} md={8} key={b.key}>
                      <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-1.5">
                        <div className="flex justify-between items-center text-sm font-bold text-purple-900">
                          <span>{b.label}</span>
                          <Tag color="purple">{b.count} giao dịch</Tag>
                        </div>
                        <div className="font-mono font-black text-base text-purple-700">
                          {Number(b.totalAmount || 0).toLocaleString('vi-VN')} đ
                        </div>
                        <Progress
                          percent={b.count > 0 ? Math.max(5, Math.round((Number(b.totalAmount || 0) / maxYearAmount) * 100)) : 0}
                          showInfo={false}
                          size="small"
                          strokeColor="#7c3aed"
                        />
                      </div>
                    </Col>
                  ))}
                </Row>
              ),
            },
          ]}
        />
      </Card>

      {/* Bộ lọc & Danh sách tất cả lịch sử rút tiền */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-gray-600">Lọc danh sách:</span>
            {([
              ['ALL', 'Tất cả'],
              ['DAY', `Ngày ${selectedDay.format('DD/MM')}`],
              ['MONTH', `Tháng ${selectedMonthYear.format('MM/YYYY')}`],
              ['YEAR', `Năm ${selectedMonthYear.format('YYYY')}`],
              ['RANGE', 'Khoảng ngày'],
            ] as const).map(([key, label]) => (
              <Button
                key={key}
                size="small"
                type={tableScope === key ? 'primary' : 'default'}
                onClick={() => setTableScope(key)}
                className={tableScope === key ? 'bg-emerald-600' : ''}
              >
                {label}
              </Button>
            ))}
            {tableScope === 'RANGE' && (
              <DatePicker.RangePicker
                size="small"
                format="DD/MM/YYYY"
                value={dateRange}
                onChange={(dates) => setDateRange(dates && dates[0] && dates[1] ? [dates[0], dates[1]] : null)}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              size="small"
              placeholder="Tìm tên, SĐT, mã GD, STK..."
              prefix={<Search size={13} className="text-gray-400" />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onPressEnter={() => loadWithdrawals(0, pageSize)}
              className="w-56 rounded-lg"
            />
            <Select
              size="small"
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 155 }}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'COMPLETED', label: 'Đã chuyển tiền' },
                { value: 'PENDING', label: 'Chờ xử lý' },
                { value: 'REJECTED', label: 'Đã từ chối' },
              ]}
            />
            <Button size="small" type="primary" onClick={() => loadWithdrawals(0, pageSize)} className="bg-blue-600 rounded-lg">
              Tìm kiếm
            </Button>
            <Button size="small" icon={<Download size={13} />} loading={exporting} onClick={handleExportCsv} className="rounded-lg font-semibold">
              Xuất CSV
            </Button>
          </div>
        </div>

        <Table
          dataSource={rows}
          rowKey="id"
          loading={tableLoading}
          scroll={{ x: 960 }}
          pagination={{
            current: page + 1,
            pageSize,
            total: totalElements,
            onChange: (p, ps) => {
              setPage(p - 1);
              setPageSize(ps);
              loadWithdrawals(p - 1, ps);
            },
          }}
          columns={[
            {
              title: 'Mã GD Rút Tiền',
              dataIndex: 'transactionCode',
              key: 'transactionCode',
              render: (code: string, r: AccountantWithdrawalItem) => (
                <div>
                  <div className="font-mono font-bold text-gray-900 text-xs">{code}</div>
                  <div className="text-[11px] text-gray-400">
                    {r.createdAt ? dayjs(r.createdAt).format('DD/MM/YYYY HH:mm') : '-'}
                  </div>
                </div>
              ),
            },
            {
              title: 'Chủ Tài Khoản Ví',
              key: 'owner',
              render: (_: any, r: AccountantWithdrawalItem) => (
                <div>
                  <div className="font-bold text-gray-800 text-xs">{r.ownerName}</div>
                  <div className="text-[11px] text-gray-500 font-mono">
                    {r.ownerUsername} · {r.ownerPhone || 'N/A'}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(r.ownerRoles || []).map((role) => (
                      <Tag key={role} color="blue" className="text-[10px] m-0">
                        {role.replace('ROLE_', '')}
                      </Tag>
                    ))}
                  </div>
                </div>
              ),
            },
            {
              title: 'Ngân Hàng Nhận Tiền',
              key: 'bank',
              render: (_: any, r: AccountantWithdrawalItem) => (
                <div className="text-xs">
                  <div className="font-semibold text-gray-800">{r.bankName || 'Ngân hàng liên kết'}</div>
                  <div className="font-mono text-gray-600">{r.bankAccountNumber || r.referenceCode || '-'}</div>
                  {r.bankAccountHolder && <div className="text-[11px] text-gray-400">{r.bankAccountHolder}</div>}
                </div>
              ),
            },
            {
              title: 'Số Tiền Rút',
              dataIndex: 'amount',
              key: 'amount',
              render: (amt: number, r: AccountantWithdrawalItem) => (
                <div>
                  <div className="font-black text-rose-600 text-sm font-mono">
                    -{Number(amt || 0).toLocaleString('vi-VN')} đ
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Số dư sau rút: <b>{Number(r.balanceAfter || 0).toLocaleString('vi-VN')} đ</b>
                  </div>
                </div>
              ),
            },
            {
              title: 'Trạng Thái & Ghi Chú',
              key: 'status',
              render: (_: any, r: AccountantWithdrawalItem) => (
                <div className="space-y-1">
                  {getStatusTag(r.status)}
                  {r.auditNote && <div className="text-[11px] text-gray-600 italic">{r.auditNote}</div>}
                  {r.reviewedByName && (
                    <div className="text-[10px] text-gray-400">Duyệt: {r.reviewedByName}</div>
                  )}
                </div>
              ),
            },
            {
              title: 'Thao Tác',
              key: 'actions',
              fixed: 'right',
              width: 120,
              render: (_: any, r: AccountantWithdrawalItem) => (
                <Space>
                  <Button
                    size="small"
                    icon={<Edit size={13} />}
                    onClick={() => openReviewModal(r)}
                    className="text-xs rounded-lg"
                  >
                    Kiểm duyệt
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </div>

      {/* Modal kiểm duyệt giao dịch rút tiền */}
      <Modal
        title={`Kiểm duyệt Giao dịch Rút tiền (${reviewItem?.transactionCode || ''})`}
        open={reviewOpen}
        onCancel={() => setReviewOpen(false)}
        onOk={handleSaveReview}
        confirmLoading={savingReview}
        okText="Lưu kiểm duyệt"
        cancelText="Đóng"
      >
        {reviewItem && (
          <div className="space-y-4 pt-2">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 text-xs space-y-1">
              <div>Chủ tài khoản: <b>{reviewItem.ownerName}</b> ({reviewItem.ownerPhone})</div>
              <div>Số tiền rút: <b className="text-rose-600">{Number(reviewItem.amount || 0).toLocaleString('vi-VN')} đ</b></div>
              <div>Tài khoản nhận: <b>{reviewItem.bankName} - {reviewItem.bankAccountNumber}</b></div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Trạng thái xử lý</label>
              <Select
                value={reviewStatus}
                onChange={setReviewStatus}
                className="w-full"
                disabled={reviewItem.status === 'REJECTED' || reviewItem.status === 'FAILED'}
                options={[
                  {
                    value: 'COMPLETED',
                    label: (
                      <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <CheckCircle size={14} /> COMPLETED — Đã chuyển tiền thành công
                      </span>
                    ),
                  },
                  {
                    value: 'PENDING',
                    label: 'PENDING — Đang chờ xử lý',
                  },
                  {
                    value: 'REJECTED',
                    label: (
                      <span className="flex items-center gap-1.5 text-rose-600 font-semibold">
                        <XCircle size={14} /> REJECTED — Từ chối & Hoàn tiền lại vào ví
                      </span>
                    ),
                  },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Ghi chú kế toán / Mã ủy nhiệm chi</label>
              <Input.TextArea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Nhập mã giao dịch ngân hàng hoặc lý do kiểm duyệt..."
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
