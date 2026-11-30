import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Modal,
  Drawer,
  Form,
  Space,
  Upload,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  Row,
  Col,
  Alert,
  Divider,
} from 'antd';
import {
  BookOpen,
  UploadCloud,
  Search,
  Trash2,
  FileText,
  Sparkles,
  RefreshCw,
  Cpu,
  Layers,
  CheckCircle2,
  HelpCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  Send,
  Eye,
  FileSpreadsheet,
  File,
  AlertTriangle,
  Scissors,
  CheckSquare,
} from 'lucide-react';
import {
  adminAiApi,
  RagDocumentItem,
  RagQueryTestResponse,
  RagChunkItem,
} from '../../api/adminAi';

export const AdminKnowledgeBasePage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [documents, setDocuments] = useState<RagDocumentItem[]>([]);

  // Upload modal state
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [selectedFileList, setSelectedFileList] = useState<any[]>([]);
  const [uploadForm] = Form.useForm();

  // Test Semantic Query State
  const [testQueryText, setTestQueryText] = useState<string>('Nếu hàng hóa bị mất mát thì mức bồi thường của Rikkei Post là bao nhiêu?');
  const [topK, setTopK] = useState<number>(3);
  const [querying, setQuerying] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<RagQueryTestResponse | null>(null);

  // Chunks Drawer State (Quản lý và xóa đoạn trích cũ/sai lệch)
  const [isChunksDrawerOpen, setIsChunksDrawerOpen] = useState<boolean>(false);
  const [selectedDocForChunks, setSelectedDocForChunks] = useState<RagDocumentItem | null>(null);
  const [chunksList, setChunksList] = useState<RagChunkItem[]>([]);
  const [chunksLoading, setChunksLoading] = useState<boolean>(false);
  const [selectedChunkRowKeys, setSelectedChunkRowKeys] = useState<React.Key[]>([]);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const data = await adminAiApi.getRagDocuments();
      setDocuments(data || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách tài liệu RAG');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleOpenUpload = () => {
    setSelectedFileList([]);
    uploadForm.resetFields();
    uploadForm.setFieldsValue({
      documentType: 'POLICY',
    });
    setIsUploadOpen(true);
  };

  const handleUploadSubmit = async () => {
    try {
      const values = await uploadForm.validateFields();
      if (selectedFileList.length === 0) {
        message.warning('Vui lòng chọn 1 file tài liệu để tải lên');
        return;
      }
      setUploading(true);

      const formData = new FormData();
      formData.append('file', selectedFileList[0]);
      if (values.title?.trim()) {
        formData.append('title', values.title.trim());
      }
      formData.append('documentType', values.documentType);

      await adminAiApi.uploadRagDocument(formData);
      message.success('Tải lên và lập chỉ mục Vector đa định dạng thành công!');
      setIsUploadOpen(false);
      fetchDocuments();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xử lý tài liệu');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDocument = async (id: number) => {
    try {
      await adminAiApi.deleteRagDocument(id);
      message.success('Đã xóa hoàn toàn tài liệu và tất cả các vector chunks liên quan');
      if (selectedDocForChunks && selectedDocForChunks.id === id) {
        setIsChunksDrawerOpen(false);
      }
      fetchDocuments();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi xóa tài liệu');
    }
  };

  // Quản lý đoạn trích (Chunks Management)
  const handleOpenChunks = async (doc: RagDocumentItem) => {
    setSelectedDocForChunks(doc);
    setSelectedChunkRowKeys([]);
    setIsChunksDrawerOpen(true);
    setChunksLoading(true);
    try {
      const data = await adminAiApi.getDocumentChunks(doc.id);
      setChunksList(data || []);
    } catch (err: any) {
      message.error('Lỗi khi tải danh sách đoạn trích');
    } finally {
      setChunksLoading(false);
    }
  };

  const handleDeleteChunk = async (chunkId: number) => {
    try {
      await adminAiApi.deleteChunk(chunkId);
      message.success('Đã xóa đoạn trích Vector khỏi hệ thống');
      if (selectedDocForChunks) {
        const data = await adminAiApi.getDocumentChunks(selectedDocForChunks.id);
        setChunksList(data || []);
      }
      fetchDocuments();
    } catch (err: any) {
      message.error('Lỗi khi xóa đoạn trích');
    }
  };

  const handleBulkDeleteChunks = async () => {
    if (selectedChunkRowKeys.length === 0) {
      message.warning('Vui lòng chọn ít nhất 1 đoạn trích để xóa');
      return;
    }
    try {
      await adminAiApi.bulkDeleteChunks(selectedChunkRowKeys as number[]);
      message.success(`Đã xóa ${selectedChunkRowKeys.length} đoạn trích Vector được chọn`);
      setSelectedChunkRowKeys([]);
      if (selectedDocForChunks) {
        const data = await adminAiApi.getDocumentChunks(selectedDocForChunks.id);
        setChunksList(data || []);
      }
      fetchDocuments();
    } catch (err: any) {
      message.error('Lỗi khi xóa các đoạn trích');
    }
  };

  const handleDeleteAllChunksOfDoc = async (docId: number) => {
    try {
      await adminAiApi.deleteDocumentChunks(docId);
      message.success('Đã xóa toàn bộ các đoạn trích Vector của tài liệu này');
      if (selectedDocForChunks && selectedDocForChunks.id === docId) {
        setChunksList([]);
      }
      fetchDocuments();
    } catch (err: any) {
      message.error('Lỗi khi xóa các đoạn trích');
    }
  };

  const handleRunTestQuery = async () => {
    if (!testQueryText.trim()) {
      message.warning('Vui lòng nhập câu hỏi thử nghiệm');
      return;
    }
    setQuerying(true);
    try {
      const res = await adminAiApi.testRagQuery({
        query: testQueryText.trim(),
        topK,
      });
      setTestResult(res);
      message.success(`Tìm thấy ${res.relevantChunks.length} trích đoạn ngữ nghĩa trong ${res.searchTimeMs}ms`);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi truy vấn vector');
    } finally {
      setQuerying(false);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileName: string) => {
    const fn = (fileName || '').toLowerCase();
    if (fn.endsWith('.pdf')) {
      return (
        <div className="w-8 h-8 rounded bg-red-50 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
          <FileText className="w-4 h-4" />
        </div>
      );
    }
    if (fn.endsWith('.docx') || fn.endsWith('.doc')) {
      return (
        <div className="w-8 h-8 rounded bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
          <File className="w-4 h-4" />
        </div>
      );
    }
    if (fn.endsWith('.xlsx') || fn.endsWith('.xls') || fn.endsWith('.csv')) {
      return (
        <div className="w-8 h-8 rounded bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
          <FileSpreadsheet className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
        <FileText className="w-4 h-4" />
      </div>
    );
  };

  const docTypeBadge = (type: string) => {
    const map: Record<string, { label: string; color: string }> = {
      POLICY: { label: 'Chính sách', color: 'blue' },
      GUIDE: { label: 'Cẩm nang / Hướng dẫn', color: 'green' },
      PRICING: { label: 'Biểu phí & Cước', color: 'purple' },
      FAQ: { label: 'Hỏi đáp nghiệp vụ', color: 'orange' },
      WORD: { label: 'Word (.docx)', color: 'cyan' },
      SHEET: { label: 'Excel (.xlsx)', color: 'geekblue' },
      MARKDOWN: { label: 'Markdown (.md)', color: 'volcano' },
      PDF: { label: 'Tài liệu PDF', color: 'magenta' },
    };
    const t = map[type] || { label: type, color: 'default' };
    return <Tag color={t.color}>{t.label}</Tag>;
  };

  const columns = [
    {
      title: 'Tài Liệu Đa Định Dạng',
      key: 'title',
      render: (_: any, record: RagDocumentItem) => (
        <div className="flex items-start gap-2.5">
          {getFileIcon(record.fileName)}
          <div>
            <div className="font-semibold text-gray-900 text-sm">{record.title}</div>
            <div className="text-xs text-gray-500 font-mono mt-0.5">{record.fileName}</div>
          </div>
        </div>
      ),
    },
    {
      title: 'Phân Loại',
      key: 'documentType',
      render: (_: any, record: RagDocumentItem) => docTypeBadge(record.documentType),
    },
    {
      title: 'Dung Lượng',
      dataIndex: 'fileSize',
      key: 'fileSize',
      render: (size: number) => <span className="text-xs text-gray-600">{formatFileSize(size)}</span>,
    },
    {
      title: 'Vector Chunks',
      key: 'chunkCount',
      render: (_: any, record: RagDocumentItem) => (
        <Tooltip title="Bấm để xem và quản lý chi tiết từng đoạn trích">
          <button
            type="button"
            onClick={() => handleOpenChunks(record)}
            className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-blue-600" /> {record.chunkCount || 0} đoạn trích
          </button>
        </Tooltip>
      ),
    },
    {
      title: 'Trạng Thái',
      key: 'status',
      render: (_: any, record: RagDocumentItem) => {
        if (record.status === 'INDEXED') {
          return <Badge status="success" text={<span className="text-xs text-green-700 font-medium">Đã nạp Vector</span>} />;
        }
        if (record.status === 'CHUNKS_PURGED' || record.status === 'EMPTY_PURGED') {
          return <Badge status="warning" text={<span className="text-xs text-amber-600 font-medium">Đã xóa Chunks</span>} />;
        }
        return <Badge status="processing" text={<span className="text-xs text-blue-600 font-medium">{record.status}</span>} />;
      },
    },
    {
      title: 'Người Nạp & Thời Gian',
      key: 'uploadedBy',
      render: (_: any, record: RagDocumentItem) => (
        <div className="text-xs text-gray-500">
          <div>{record.uploadedBy || 'Admin'}</div>
          <div className="text-[11px] text-gray-400">
            {record.createdAt ? new Date(record.createdAt).toLocaleDateString('vi-VN') : '—'}
          </div>
        </div>
      ),
    },
    {
      title: 'Thao Tác & Quản Lý Đoạn Cũ',
      key: 'actions',
      render: (_: any, record: RagDocumentItem) => (
        <Space size="small">
          <Tooltip title="Xem & Xóa các đoạn trích của tài liệu này">
            <Button
              size="small"
              icon={<Eye className="w-3.5 h-3.5 text-blue-600" />}
              onClick={() => handleOpenChunks(record)}
            >
              Xem Chunks
            </Button>
          </Tooltip>

          <Popconfirm
            title="Xóa tất cả các đoạn trích Vector của tài liệu này?"
            description="Dữ liệu vector trong database sẽ bị xóa sạch khi chính sách thay đổi."
            onConfirm={() => handleDeleteAllChunksOfDoc(record.id)}
            okText="Xóa Chunks"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Tooltip title="Xóa toàn bộ các đoạn trích vector (Giữ lại thông tin file)">
              <Button size="small" icon={<Scissors className="w-3.5 h-3.5 text-amber-600" />} />
            </Tooltip>
          </Popconfirm>

          <Popconfirm
            title="Xóa hoàn toàn tài liệu này khỏi hệ thống?"
            description="Tài liệu và tất cả các đoạn trích vector liên quan sẽ bị xóa vĩnh viễn."
            onConfirm={() => handleDeleteDocument(record.id)}
            okText="Xóa Hết"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Tooltip title="Xóa toàn bộ tài liệu & các vector chunks">
              <Button size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const totalChunks = documents.reduce((sum, d) => sum + (d.chunkCount || 0), 0);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">RAG Knowledge Base & Tika Document Vector Store</h1>
              <p className="text-xs text-gray-500">
                Hỗ trợ tải lên đa định dạng văn bản (DOCX, XLSX, SHEET, TEXT, MD, PDF...), phân đoạn vector & xóa dữ liệu cũ khi chính sách thay đổi
              </p>
            </div>
          </div>
        </div>
        <Space>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchDocuments} loading={loading}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<UploadCloud className="w-4 h-4" />}
            className="bg-red-600 hover:bg-red-700 font-medium"
            onClick={handleOpenUpload}
          >
            Tải Lên Tài Liệu Đa Định Dạng
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Tài Liệu Cơ Sở Tri Thức</p>
                <h3 className="text-xl font-bold text-gray-800 mt-1">{documents.length} văn bản</h3>
                <span className="text-xs text-gray-400">DOCX, XLSX, PDF, MD, TXT</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <FileText className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Tổng Số Vector Chunks Đang Lưu</p>
                <h3 className="text-xl font-bold text-indigo-700 mt-1">{totalChunks} vector nhúng</h3>
                <span className="text-xs text-indigo-500 font-medium">Quản lý & xóa đoạn cũ linh hoạt</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600">
                <Layers className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Bộ Phân Tích & Vector Engine</p>
                <h3 className="text-xl font-bold text-emerald-600 mt-1">Spring AI + Tika Parser</h3>
                <span className="text-xs text-emerald-600">Vector Embedding 128-dim Cosine Similarity</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                <Cpu className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Bảng danh sách tài liệu */}
      <Card
        title={
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
              <Layers className="w-4 h-4 text-red-600" />
              Danh Sách Tài Liệu Đã Nạp Vào Vector Store ({documents.length})
            </div>
            <span className="text-xs font-normal text-gray-400">
              Bấm "Xem Chunks" để kiểm tra hoặc chọn xóa từng đoạn trích cũ/sai lệch khi chính sách thay đổi
            </span>
          </div>
        }
        className="shadow-sm border-gray-100 rounded-xl"
        bodyStyle={{ padding: '12px' }}
      >
        <Table
          dataSource={documents}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          locale={{ emptyText: 'Chưa có tài liệu nào. Vui lòng bấm Tải Lên Tài Liệu Đa Định Dạng.' }}
        />
      </Card>

      {/* Khu vực Thử Nghiệm Truy Vấn Ngữ Nghĩa (Interactive Vector Search Testbed) */}
      <Card
        title={
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2 text-base font-bold text-gray-800">
              <Sparkles className="w-5 h-5 text-amber-500" />
              Khu Vực Thử Nghiệm Truy Vấn Ngữ Nghĩa (RAG Semantic Search Testbed)
            </div>
            <span className="text-xs font-normal text-gray-400">
              Kiểm tra trực tiếp kết quả đối chiếu ngữ cảnh vector trước khi cấp cho Trợ lý AI
            </span>
          </div>
        }
        className="shadow-sm border-gray-100 rounded-xl bg-gradient-to-br from-white via-white to-orange-50/20"
        bodyStyle={{ padding: '20px' }}
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                size="large"
                prefix={<Search className="w-4 h-4 text-gray-400 mr-1" />}
                placeholder="Nhập câu hỏi nghiệp vụ cần thử nghiệm ngữ nghĩa..."
                value={testQueryText}
                onChange={(e) => setTestQueryText(e.target.value)}
                onPressEnter={handleRunTestQuery}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 shrink-0">Top-K:</span>
              <Select
                size="large"
                value={topK}
                onChange={setTopK}
                options={[
                  { label: '3 trích đoạn', value: 3 },
                  { label: '5 trích đoạn', value: 5 },
                ]}
                className="w-32"
              />
              <Button
                type="primary"
                size="large"
                icon={<Send className="w-4 h-4" />}
                loading={querying}
                onClick={handleRunTestQuery}
                className="bg-amber-600 hover:bg-amber-700 font-medium"
              >
                Truy Vấn Vector
              </Button>
            </div>
          </div>

          {/* Gợi ý câu hỏi mẫu */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
            <span>Thử nhanh:</span>
            {[
              'Nếu hàng bị mất mát bồi thường bao nhiêu?',
              'Có được gửi pin dự phòng bằng máy bay không?',
              'Cước gửi hàng nội tỉnh bao nhiêu tiền?',
              'Quy cách đóng gói hàng gốm sứ dễ vỡ như thế nào?',
            ].map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setTestQueryText(q)}
                className="px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs transition"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Kết quả truy vấn */}
          {testResult && (
            <div className="mt-5 space-y-4 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span className="font-semibold text-gray-800">
                  Kết quả trả về cho: <span className="text-blue-600">"{testResult.query}"</span>
                </span>
                <span className="flex items-center gap-1 text-emerald-600 font-mono">
                  <Clock className="w-3.5 h-3.5" /> Thời gian truy vấn: {testResult.searchTimeMs} ms
                </span>
              </div>

              {/* Trích đoạn Chunks tìm thấy */}
              <div>
                <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Trích đoạn Vector tương đồng cao nhất ({testResult.relevantChunks.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {testResult.relevantChunks.map((chunk: RagChunkItem, idx: number) => {
                    const pct = Math.round((chunk.similarityScore || 0) * 100);
                    return (
                      <div
                        key={idx}
                        className="p-3 bg-white border border-gray-200 rounded-lg shadow-2xs space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-gray-800 truncate" title={chunk.title}>
                            {chunk.title}
                          </span>
                          <Tag color={pct > 75 ? 'green' : pct > 50 ? 'blue' : 'orange'} className="mr-0 font-mono">
                            Độ khớp: {pct}%
                          </Tag>
                        </div>
                        <p className="text-gray-600 leading-relaxed text-[11px] line-clamp-4">{chunk.content}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Câu trả lời AI sinh ra dựa trên ngữ cảnh */}
              <div className="p-4 bg-orange-50/60 border border-orange-200 rounded-xl">
                <div className="flex items-center gap-2 text-xs font-bold text-orange-900 mb-2">
                  <Sparkles className="w-4 h-4 text-orange-600" />
                  Câu Trả Lời Trợ Lý AI Sinh Ra (Context-Grounded Answer):
                </div>
                <div className="text-xs text-gray-800 leading-relaxed whitespace-pre-line">
                  {testResult.generatedAnswer}
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Drawer Xem & Quản Lý / Xóa Từng Đoạn Trích (Chunks Management) */}
      <Drawer
        title={
          <div className="flex items-center justify-between w-full pr-4">
            <div className="flex items-center gap-2 text-base font-bold text-gray-800">
              <Layers className="w-5 h-5 text-blue-600" />
              Chi Tiết Các Đoạn Trích Vector Của File:
              <span className="text-blue-700 font-semibold">{selectedDocForChunks?.title}</span>
            </div>
            {selectedDocForChunks && (
              <span className="text-xs text-gray-500 font-mono">
                {selectedDocForChunks.fileName} ({chunksList.length} đoạn)
              </span>
            )}
          </div>
        }
        open={isChunksDrawerOpen}
        onClose={() => setIsChunksDrawerOpen(false)}
        width={850}
      >
        <div className="space-y-4">
          <Alert
            message="Quản lý đoạn trích & Xóa dữ liệu cũ do chính sách thay đổi"
            description="Mỗi tài liệu khi tải lên được chia nhỏ thành nhiều đoạn và lưu vector trong database. Khi chính sách công ty thay đổi hoặc có đoạn dữ liệu bị lỗi thời, bạn có thể xóa riêng lẻ từng đoạn trích hoặc chọn nhiều đoạn để xóa hàng loạt mà không làm mất toàn bộ file."
            type="info"
            showIcon
            className="text-xs"
          />

          {/* Action bar for chunks */}
          <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200">
            <Space>
              <Button
                danger
                icon={<Trash2 className="w-4 h-4" />}
                disabled={selectedChunkRowKeys.length === 0}
                onClick={handleBulkDeleteChunks}
              >
                Xóa các đoạn đã chọn ({selectedChunkRowKeys.length})
              </Button>
            </Space>

            {selectedDocForChunks && (
              <Popconfirm
                title="Xóa TẤT CẢ các đoạn trích vector của tài liệu này?"
                description="Hành động này sẽ xóa sạch dữ liệu vector của file này trong Database."
                onConfirm={() => handleDeleteAllChunksOfDoc(selectedDocForChunks.id)}
                okText="Xóa Hết Chunks"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button danger type="dashed" icon={<Scissors className="w-4 h-4" />}>
                  Xóa toàn bộ {chunksList.length} đoạn của file này
                </Button>
              </Popconfirm>
            )}
          </div>

          {/* Chunks Table */}
          <Table
            dataSource={chunksList}
            rowKey="id"
            loading={chunksLoading}
            pagination={{ pageSize: 6 }}
            rowSelection={{
              selectedRowKeys: selectedChunkRowKeys,
              onChange: (keys) => setSelectedChunkRowKeys(keys),
            }}
            columns={[
              {
                title: 'Đoạn #',
                key: 'chunkIndex',
                width: 80,
                render: (_: any, r: RagChunkItem) => (
                  <Tag color="blue" className="font-mono font-semibold">
                    #{r.chunkIndex}
                  </Tag>
                ),
              },
              {
                title: 'Tiêu Đề & Nội Dung Đoạn Trích',
                key: 'content',
                render: (_: any, r: RagChunkItem) => (
                  <div className="space-y-1">
                    <div className="font-semibold text-xs text-gray-800">{r.title}</div>
                    <div className="text-xs text-gray-600 leading-relaxed bg-white p-2.5 rounded border border-gray-100 whitespace-pre-line font-mono text-[11px]">
                      {r.content}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Tokens',
                dataIndex: 'tokenCount',
                key: 'tokenCount',
                width: 90,
                render: (tc: number) => (
                  <span className="text-xs font-mono text-gray-500">{tc || 0} từ</span>
                ),
              },
              {
                title: 'Thao Tác',
                key: 'actions',
                width: 90,
                render: (_: any, r: RagChunkItem) => (
                  <Popconfirm
                    title="Xóa đoạn trích này khỏi Vector Store?"
                    description="Đoạn văn bản này sẽ không còn xuất hiện khi AI tra cứu nữa."
                    onConfirm={() => handleDeleteChunk(r.id)}
                    okText="Xóa"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                  >
                    <Button size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />}>
                      Xóa
                    </Button>
                  </Popconfirm>
                ),
              },
            ]}
            locale={{ emptyText: 'Tài liệu này hiện chưa có đoạn trích vector nào (hoặc đã bị xóa hết).' }}
          />
        </div>
      </Drawer>

      {/* Modal Tải lên Tài liệu Đa Định Dạng */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-gray-800">
            <UploadCloud className="w-5 h-5 text-red-600" />
            Tải Lên Tài Liệu Đa Định Dạng & Lập Chỉ Mục Vector (Spring AI + Tika)
          </div>
        }
        open={isUploadOpen}
        onCancel={() => setIsUploadOpen(false)}
        footer={null}
        width={600}
      >
        <Form form={uploadForm} layout="vertical" onFinish={handleUploadSubmit} className="mt-4">
          <Form.Item
            name="title"
            label={<span className="font-semibold text-xs">Tiêu đề tài liệu / Quy định</span>}
            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề tài liệu' }]}
          >
            <Input placeholder="e.g. Chính sách bồi thường 2026, Biểu phí cước hỏa tốc, Cẩm nang đóng gói..." />
          </Form.Item>

          <Form.Item
            name="documentType"
            label={<span className="font-semibold text-xs">Phân loại nghiệp vụ</span>}
            rules={[{ required: true, message: 'Vui lòng chọn loại tài liệu' }]}
          >
            <Select
              options={[
                { label: 'Chính sách bồi thường & dịch vụ (POLICY)', value: 'POLICY' },
                { label: 'Cẩm nang đóng gói & gửi hàng (GUIDE)', value: 'GUIDE' },
                { label: 'Biểu phí & bảng giá cước (PRICING)', value: 'PRICING' },
                { label: 'Hỏi đáp nghiệp vụ bưu cục (FAQ)', value: 'FAQ' },
                { label: 'Văn bản Word (.docx / .doc)', value: 'WORD' },
                { label: 'Bảng tính Excel (.xlsx / .csv)', value: 'SHEET' },
                { label: 'Tài liệu Markdown (.md)', value: 'MARKDOWN' },
                { label: 'Văn bản PDF (.pdf)', value: 'PDF' },
              ]}
            />
          </Form.Item>

          <Form.Item
            label={<span className="font-semibold text-xs">Tệp tin tài liệu (Đa định dạng)</span>}
            required
          >
            <Upload.Dragger
              accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md,.html,.pptx"
              maxCount={1}
              fileList={selectedFileList}
              beforeUpload={(file) => {
                const isLt20M = file.size / 1024 / 1024 < 25;
                if (!isLt20M) {
                  message.error('Dung lượng file tối đa là 25MB!');
                  return Upload.LIST_IGNORE;
                }
                setSelectedFileList([file]);
                if (!uploadForm.getFieldValue('title')) {
                  uploadForm.setFieldsValue({
                    title: file.name.replace(/\.[^/.]+$/, ''),
                  });
                }
                return false;
              }}
              onRemove={() => setSelectedFileList([])}
            >
              <p className="ant-upload-drag-icon text-red-500">
                <UploadCloud className="w-10 h-10 mx-auto" />
              </p>
              <p className="ant-upload-text text-sm font-medium text-gray-700">
                Kéo thả file vào đây hoặc bấm để chọn file
              </p>
              <p className="ant-upload-hint text-xs text-gray-500">
                Hỗ trợ: <strong>Word (.docx, .doc)</strong>, <strong>Excel (.xlsx, .xls, .csv)</strong>, <strong>PDF (.pdf)</strong>, <strong>Markdown (.md)</strong>, <strong>Text (.txt)</strong>...
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                Tự động bóc tách văn bản chuẩn xác bằng Apache Tika (Spring AI Document Reader)
              </p>
            </Upload.Dragger>
          </Form.Item>

          <div className="flex justify-end gap-2 pt-3 border-t mt-4">
            <Button onClick={() => setIsUploadOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={uploading}
              className="bg-red-600 hover:bg-red-700 font-medium"
            >
              Bắt Đầu Lập Chỉ Mục Vector
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
export default AdminKnowledgeBasePage;
