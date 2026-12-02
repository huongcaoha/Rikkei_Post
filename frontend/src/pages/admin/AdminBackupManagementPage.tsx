import React, { useState, useEffect, useRef } from 'react';
import {
  Card,
  Table,
  Button,
  Tag,
  Space,
  message,
  Tabs,
  Row,
  Col,
  Alert,
  Popconfirm,
  Tooltip,
  Badge,
} from 'antd';
import {
  Database,
  CloudUpload,
  Cloud,
  Download,
  RotateCcw,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  Upload,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import {
  backupApi,
  BackupHistoryItem,
  BackupStatusData,
  R2ObjectItem,
} from '../../api/backup';

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AdminBackupManagementPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [triggering, setTriggering] = useState<boolean>(false);
  const [restoringUpload, setRestoringUpload] = useState<boolean>(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [status, setStatus] = useState<BackupStatusData | null>(null);
  const [history, setHistory] = useState<BackupHistoryItem[]>([]);
  const [r2Objects, setR2Objects] = useState<R2ObjectItem[]>([]);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [st, hist, objs] = await Promise.all([
        backupApi.getStatus(),
        backupApi.getHistory(),
        backupApi.listR2Objects().catch(() => []),
      ]);
      setStatus(st);
      setHistory(hist || []);
      setR2Objects(objs || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải trạng thái sao lưu CSDL & Cloudflare R2');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleTriggerBackup = async () => {
    setTriggering(true);
    try {
      const res = await backupApi.triggerBackup();
      if (res.storageLocation === 'LOCAL_AND_R2') {
        message.success(`Đã sao lưu CSDL (${res.fileSizeFormatted}) và đẩy thành công lên Cloudflare R2!`);
      } else {
        message.warning(`Đã tạo bản sao lưu cục bộ (${res.fileSizeFormatted}). Cloudflare R2: ${res.r2ErrorMessage || 'chưa đồng bộ'}`);
      }
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Sao lưu CSDL thất bại');
    } finally {
      setTriggering(false);
    }
  };

  const handleSyncToR2 = async (record: BackupHistoryItem) => {
    setSyncingId(record.id);
    try {
      await backupApi.syncToR2(record.id);
      message.success(`Đã đồng bộ ${record.fileName} lên Cloudflare R2!`);
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Đồng bộ R2 thất bại');
    } finally {
      setSyncingId(null);
    }
  };

  const handleDownloadHistory = async (record: BackupHistoryItem) => {
    try {
      const blob = await backupApi.downloadBackupBlob(record.id);
      triggerBlobDownload(blob, record.fileName);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tải tệp sao lưu thất bại');
    }
  };

  const handleRestoreHistory = async (record: BackupHistoryItem) => {
    try {
      const res = await backupApi.restoreFromHistory(record.id);
      message.success(res.message || 'Khôi phục CSDL thành công!');
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Khôi phục CSDL thất bại');
    }
  };

  const handleDownloadR2 = async (obj: R2ObjectItem) => {
    try {
      const blob = await backupApi.downloadR2Blob(obj.objectKey);
      triggerBlobDownload(blob, obj.fileName);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Tải tệp từ Cloudflare R2 thất bại');
    }
  };

  const handleRestoreR2 = async (obj: R2ObjectItem) => {
    try {
      const res = await backupApi.restoreFromR2(obj.objectKey);
      message.success(res.message || 'Khôi phục dữ liệu từ Cloudflare R2 thành công!');
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Khôi phục từ R2 thất bại');
    }
  };

  const handleDeleteR2 = async (obj: R2ObjectItem) => {
    try {
      await backupApi.deleteR2Object(obj.objectKey);
      message.success(`Đã xóa ${obj.fileName} trên Cloudflare R2`);
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Xóa object trên R2 thất bại');
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoringUpload(true);
    try {
      const res = await backupApi.restoreFromUpload(file);
      message.success(res.message || 'Khôi phục CSDL từ file thành công!');
      await loadAll();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Khôi phục từ file thất bại');
    } finally {
      setRestoringUpload(false);
    }
  };

  const historyColumns = [
    {
      title: 'Bản Sao Lưu & Checksum SHA-256',
      key: 'fileName',
      width: 320,
      render: (_: any, r: BackupHistoryItem) => (
        <div className="space-y-1">
          <div className="font-semibold text-xs text-gray-900 font-mono">{r.fileName}</div>
          {r.sha256Checksum && (
            <div className="text-[11px] text-gray-400 font-mono truncate max-w-[300px]" title={r.sha256Checksum}>
              SHA256: {r.sha256Checksum}
            </div>
          )}
          {r.r2ObjectKey && (
            <div className="text-[11px] text-sky-700 font-mono truncate max-w-[300px]">
              R2 Key: {r.r2ObjectKey}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Loại',
      dataIndex: 'backupType',
      key: 'backupType',
      width: 110,
      render: (t: string) => (
        <Tag color={t === 'MANUAL' ? 'blue' : 'purple'} className="font-semibold text-xs">
          {t === 'MANUAL' ? 'Thủ công' : 'Tự động'}
        </Tag>
      ),
    },
    {
      title: 'Dung Lượng',
      dataIndex: 'fileSizeFormatted',
      key: 'size',
      width: 110,
      render: (s: string) => <span className="font-mono text-xs font-semibold text-gray-700">{s || '—'}</span>,
    },
    {
      title: 'Vị Trí Lưu Trữ',
      key: 'storage',
      width: 165,
      render: (_: any, r: BackupHistoryItem) => {
        if (r.storageLocation === 'LOCAL_AND_R2') {
          return (
            <Tag color="green" className="font-semibold flex items-center gap-1 w-fit text-xs">
              <Cloud size={12} /> Local + Cloudflare R2
            </Tag>
          );
        }
        if (r.storageLocation === 'R2_ONLY') {
          return (
            <Tag color="cyan" className="font-semibold flex items-center gap-1 w-fit text-xs">
              <Cloud size={12} /> Cloudflare R2
            </Tag>
          );
        }
        return (
          <Tooltip title={r.r2ErrorMessage || 'Chưa đồng bộ lên Cloudflare R2'}>
            <Tag color="orange" className="font-semibold flex items-center gap-1 w-fit text-xs">
              <HardDrive size={12} /> Chỉ Local
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: 'Trạng Thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (st: string) => (
        <Badge
          status={st === 'SUCCESS' ? 'success' : st === 'FAILED' ? 'error' : 'processing'}
          text={<span className="text-xs font-semibold">{st}</span>}
        />
      ),
    },
    {
      title: 'Thời Gian Tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (v: string) => (
        <span className="text-xs font-mono text-gray-500">
          {v ? new Date(v).toLocaleString('vi-VN') : '—'}
        </span>
      ),
    },
    {
      title: 'Thao Tác',
      key: 'actions',
      fixed: 'right' as const,
      width: 245,
      render: (_: any, r: BackupHistoryItem) => (
        <Space size={4} wrap={false}>
          {r.status === 'SUCCESS' && (
            <>
              <Button
                size="small"
                icon={<Download size={13} />}
                onClick={() => handleDownloadHistory(r)}
              >
                Tải về
              </Button>
              {!r.r2ObjectKey && (
                <Button
                  size="small"
                  type="primary"
                  ghost
                  loading={syncingId === r.id}
                  icon={<CloudUpload size={13} />}
                  onClick={() => handleSyncToR2(r)}
                >
                  Đẩy R2
                </Button>
              )}
              <Popconfirm
                title="Xác nhận khôi phục CSDL từ bản sao lưu này?"
                description="Dữ liệu hiện tại sẽ được khôi phục theo file backup đã chọn."
                onConfirm={() => handleRestoreHistory(r)}
                okText="Khôi phục"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button size="small" danger icon={<RotateCcw size={13} />}>
                  Khôi phục
                </Button>
              </Popconfirm>
            </>
          )}
        </Space>
      ),
    },
  ];

  const r2Columns = [
    {
      title: 'Object Key Trên Cloudflare R2 / S3',
      key: 'objectKey',
      width: 340,
      render: (_: any, r: R2ObjectItem) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-xs text-gray-900 font-mono">{r.fileName}</div>
          <div className="text-[11px] text-sky-700 font-mono truncate max-w-[320px]">{r.objectKey}</div>
        </div>
      ),
    },
    {
      title: 'Dung Lượng',
      dataIndex: 'sizeFormatted',
      key: 'sizeFormatted',
      width: 110,
      render: (s: string) => <span className="font-mono text-xs font-semibold">{s}</span>,
    },
    {
      title: 'ETag (MD5)',
      dataIndex: 'etag',
      key: 'etag',
      width: 180,
      render: (e: string) => <span className="font-mono text-[11px] text-gray-500 truncate">{e}</span>,
    },
    {
      title: 'Cập Nhật Trên R2',
      dataIndex: 'lastModified',
      key: 'lastModified',
      width: 165,
      render: (v: string) => (
        <span className="text-xs font-mono text-gray-500">
          {v ? new Date(v).toLocaleString('vi-VN') : '—'}
        </span>
      ),
    },
    {
      title: 'Thao Tác R2',
      key: 'actions',
      fixed: 'right' as const,
      width: 245,
      render: (_: any, r: R2ObjectItem) => (
        <Space size={4} wrap={false}>
          <Button size="small" icon={<Download size={13} />} onClick={() => handleDownloadR2(r)}>
            Tải R2
          </Button>
          <Popconfirm
            title="Khôi phục PostgreSQL từ bản sao lưu Cloudflare R2?"
            description="Hệ thống sẽ tải tệp .sql.gz từ R2 và nạp lại CSDL."
            onConfirm={() => handleRestoreR2(r)}
            okText="Khôi phục"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" type="primary" ghost icon={<RotateCcw size={13} />}>
              Khôi phục
            </Button>
          </Popconfirm>
          <Popconfirm
            title="Xóa bản sao lưu này khỏi Cloudflare R2?"
            onConfirm={() => handleDeleteR2(r)}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<Trash2 size={13} />}>
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <input
        ref={restoreInputRef}
        type="file"
        accept=".sql,.gz,.sql.gz"
        className="hidden"
        onChange={handleRestoreFileChange}
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Sao Lưu & Khôi Phục Cơ Sở Dữ Liệu (Cloudflare R2 / S3)
            </h1>
            <p className="text-xs text-gray-500">
              Trích xuất PostgreSQL (.sql.gz), kiểm tra toàn vẹn SHA-256 và đồng bộ tự động lên Cloudflare R2 Object Storage.
            </p>
          </div>
        </div>

        <Space wrap>
          <Button icon={<RefreshCw size={15} />} onClick={loadAll} loading={loading}>
            Làm mới
          </Button>
          <Button
            icon={<Upload size={15} />}
            loading={restoringUpload}
            onClick={() => restoreInputRef.current?.click()}
          >
            Khôi phục từ file
          </Button>
          <Button
            type="primary"
            icon={<CloudUpload size={16} />}
            loading={triggering}
            onClick={handleTriggerBackup}
            className="bg-sky-600 hover:bg-sky-700 font-semibold"
          >
            Sao Lưu CSDL & Đẩy Lên R2 Ngay
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Kết Nối Cloudflare R2 / S3</p>
                <h3 className={`text-lg font-bold mt-1 ${status?.r2Connected ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {status?.r2Connected ? 'Đã kết nối S3' : status?.r2Configured ? 'Chưa phản hồi' : 'Chưa cấu hình'}
                </h3>
                <span className="text-xs text-gray-500 font-mono">Bucket: {status?.r2BucketName || '—'}</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-sky-50 flex items-center justify-center text-sky-600">
                <Cloud className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Bản Lưu Trên Cloudflare R2</p>
                <h3 className="text-lg font-bold text-sky-700 mt-1">
                  {status?.r2TotalObjects ?? 0} tệp ({status?.r2TotalStorageFormatted || '0 B'})
                </h3>
                <span className="text-xs text-gray-400">Prefix: backups/postgres/</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Tổng Lịch Sử Sao Lưu</p>
                <h3 className="text-lg font-bold text-gray-800 mt-1">
                  {status?.totalBackups ?? 0} lần ({status?.totalStorageFormatted || '0 B'})
                </h3>
                <span className="text-xs text-gray-400">
                  Lần gần nhất: {status?.lastBackupStatus || 'NONE'}
                </span>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                <HardDrive className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Lịch Tự Động Hàng Ngày</p>
                <h3 className="text-lg font-bold text-purple-700 mt-1 font-mono">
                  {status?.cronExpression || '0 0 1 * * ?'}
                </h3>
                <span className="text-xs text-gray-500">
                  {status?.lastBackupTime
                    ? `Gần nhất: ${new Date(status.lastBackupTime).toLocaleString('vi-VN')}`
                    : 'Chưa có lịch sử'}
                </span>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {status && (
        <Alert
          type={status.r2Connected ? 'success' : 'warning'}
          showIcon
          icon={status.r2Connected ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          message={
            <span className="font-semibold text-xs">
              Trạng thái Cloudflare R2 / S3: {status.r2Message}
            </span>
          }
          description={
            status.r2Endpoint ? (
              <span className="text-xs font-mono text-gray-600">
                S3 Endpoint: {status.r2Endpoint} | Bucket: {status.r2BucketName}
              </span>
            ) : undefined
          }
          className="rounded-xl"
        />
      )}

      <Card className="shadow-sm border-gray-100 rounded-xl" styles={{ body: { padding: '16px' } }}>
        <Tabs
          items={[
            {
              key: 'history',
              label: (
                <span className="font-semibold flex items-center gap-1.5">
                  <Database size={15} /> Lịch Sử Sao Lưu Hệ Thống ({history.length})
                </span>
              ),
              children: (
                <Table
                  dataSource={history}
                  columns={historyColumns}
                  rowKey="id"
                  loading={loading}
                  scroll={{ x: 1180 }}
                  pagination={{ pageSize: 8 }}
                />
              ),
            },
            {
              key: 'r2',
              label: (
                <span className="font-semibold flex items-center gap-1.5">
                  <Cloud size={15} className="text-sky-600" /> Kho Lưu Trữ Cloudflare R2 ({r2Objects.length})
                </span>
              ),
              children: (
                <Table
                  dataSource={r2Objects}
                  columns={r2Columns}
                  rowKey="objectKey"
                  loading={loading}
                  scroll={{ x: 1050 }}
                  pagination={{ pageSize: 8 }}
                  locale={{ emptyText: 'Chưa có tệp sao lưu nào trên bucket Cloudflare R2.' }}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};
export default AdminBackupManagementPage;
