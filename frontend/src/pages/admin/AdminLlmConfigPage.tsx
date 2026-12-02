import React, { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  Tag,
  Modal,
  Form,
  Space,
  Switch,
  message,
  Popconfirm,
  Tooltip,
  Badge,
  InputNumber,
  Row,
  Col,
  Alert,
  Tabs,
} from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  KeyRound,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Sparkles,
  ShieldCheck,
  Zap,
  Globe,
  Sliders,
  Cpu,
  ShoppingBag,
  ExternalLink,
} from 'lucide-react';
import { adminAiApi, LlmConfigItem, CreateLlmConfigRequest, UpdateLlmConfigRequest, SystemApiKeyItem } from '../../api/adminAi';

export const AdminLlmConfigPage: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState<boolean>(false);
  const [configs, setConfigs] = useState<LlmConfigItem[]>([]);
  const [systemKeys, setSystemKeys] = useState<SystemApiKeyItem[]>([]);
  const [testingId, setTestingId] = useState<number | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingConfig, setEditingConfig] = useState<LlmConfigItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);
  const [testingModalKey, setTestingModalKey] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latencyMs: number } | null>(null);
  const [form] = Form.useForm();

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const [llmData, sysData] = await Promise.all([
        adminAiApi.getLlmConfigs(),
        adminAiApi.getSystemKeys().catch(() => []),
      ]);
      setConfigs(llmData || []);
      setSystemKeys(sysData || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách cấu hình API Key');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigs();
  }, []);

  const handleOpenCreateModal = () => {
    setEditingConfig(null);
    setTestResult(null);
    form.resetFields();
    form.setFieldsValue({
      provider: 'GEMINI',
      modelName: 'gemini-1.5-flash',
      temperature: 0.7,
      maxTokens: 2048,
      isActive: true,
      isDefault: configs.length === 0,
      notes: 'Cấu hình mô hình xử lý CSKH & Phân tích',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (record: LlmConfigItem) => {
    setEditingConfig(record);
    setTestResult(null);
    form.resetFields();
    form.setFieldsValue({
      provider: record.provider,
      modelName: record.modelName,
      apiKey: '', // Để trống nếu không muốn đổi key
      apiEndpoint: record.apiEndpoint,
      temperature: record.temperature,
      maxTokens: record.maxTokens,
      isActive: record.isActive,
      isDefault: record.isDefault,
      notes: record.notes,
    });
    setIsModalOpen(true);
  };

  const handleTestInModal = async () => {
    try {
      const values = await form.validateFields(['provider', 'apiKey', 'modelName', 'apiEndpoint']);
      if (!values.apiKey && !editingConfig) {
        message.warning('Vui lòng nhập API Key để kiểm tra');
        return;
      }
      setTestingModalKey(true);
      setTestResult(null);

      const res = await adminAiApi.testLlmKey({
        configId: editingConfig?.id,
        provider: values.provider,
        apiKey: values.apiKey?.trim() || '',
        modelName: values.modelName,
        apiEndpoint: values.apiEndpoint,
      });

      setTestResult(res);
      if (res.success) {
        message.success(`Kết nối thành công! Độ trễ: ${res.latencyMs} ms`);
      } else {
        message.error(`Kiểm tra thất bại: ${res.message}`);
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.response?.data?.message || err.message || 'Lỗi không xác định khi kết nối',
        latencyMs: 0,
      });
    } finally {
      setTestingModalKey(false);
    }
  };

  const handleTestRowKey = async (record: LlmConfigItem) => {
    setTestingId(record.id);
    try {
      const res = await adminAiApi.testLlmKey({
        configId: record.id,
        provider: record.provider,
        apiKey: '', // Server sẽ dùng apiKey hiện tại trong DB theo configId
        modelName: record.modelName,
        apiEndpoint: record.apiEndpoint,
      });
      if (res.success) {
        message.success(`Key ${record.provider} hợp lệ! Độ trễ: ${res.latencyMs} ms`);
      } else {
        message.warning(`Key phản hồi: ${res.message}`);
      }
      fetchConfigs();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi kiểm tra kết nối API Key');
    } finally {
      setTestingId(null);
    }
  };

  const handleSetDefault = async (record: LlmConfigItem) => {
    try {
      await adminAiApi.setDefaultLlmConfig(record.id);
      message.success(`Đã đặt ${record.provider} (${record.modelName}) làm cấu hình LLM mặc định`);
      fetchConfigs();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi đặt cấu hình mặc định');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await adminAiApi.deleteLlmConfig(id);
      message.success('Đã xóa cấu hình LLM');
      fetchConfigs();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể xóa cấu hình này');
    }
  };

  const handleSubmitModal = async () => {
    try {
      const values = await form.validateFields();
      setFormSubmitting(true);

      if (editingConfig) {
        const payload: UpdateLlmConfigRequest = {
          provider: values.provider,
          modelName: values.modelName,
          apiKey: values.apiKey?.trim() ? values.apiKey.trim() : undefined,
          apiEndpoint: values.apiEndpoint,
          temperature: values.temperature,
          maxTokens: values.maxTokens,
          isActive: values.isActive,
          isDefault: values.isDefault,
          notes: values.notes,
        };
        await adminAiApi.updateLlmConfig(editingConfig.id, payload);
        message.success('Cập nhật cấu hình API Key thành công');
      } else {
        const payload: CreateLlmConfigRequest = {
          provider: values.provider,
          modelName: values.modelName,
          apiKey: values.apiKey.trim(),
          apiEndpoint: values.apiEndpoint,
          temperature: values.temperature,
          maxTokens: values.maxTokens,
          isActive: values.isActive,
          isDefault: values.isDefault,
          notes: values.notes,
        };
        await adminAiApi.createLlmConfig(payload);
        message.success('Thêm cấu hình API Key thành công');
      }

      setIsModalOpen(false);
      fetchConfigs();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu cấu hình');
    } finally {
      setFormSubmitting(false);
    }
  };

  const defaultProviderSuggestions: Record<string, { model: string; desc: string }> = {
    GEMINI: { model: 'gemini-1.5-flash', desc: 'Google Gemini 1.5 Flash (Tốc độ cao, đa ngữ cảnh, RAG tối ưu)' },
    OPENAI: { model: 'gpt-4o-mini', desc: 'OpenAI GPT-4o Mini (Thông minh, hỗ trợ function call nhanh)' },
    ANTHROPIC: { model: 'claude-3-5-sonnet-20241022', desc: 'Claude 3.5 Sonnet (Tư duy xuất sắc, an toàn cao)' },
    DEEPSEEK: { model: 'deepseek-chat', desc: 'DeepSeek V3 (Chi phí siêu rẻ, lập luận mạnh mẽ)' },
    SERPER: { model: 'google-search-24h', desc: 'Serper.dev Google Search API (Quét bài đăng thực tế FB/TikTok/Threads/Web trong 24h)' },
  };

  const columns = [
    {
      title: 'Nhà Cung Cấp (Provider)',
      key: 'provider',
      render: (_: any, record: LlmConfigItem) => {
        const colorMap: Record<string, string> = {
          GEMINI: 'blue',
          OPENAI: 'green',
          ANTHROPIC: 'purple',
          DEEPSEEK: 'orange',
          SERPER: 'cyan',
        };
        return (
          <Space direction="vertical" size={2}>
            <Space size={6}>
              <Tag color={colorMap[record.provider] || 'default'} className="font-semibold px-2 py-0.5 text-sm">
                {record.provider}
              </Tag>
              {record.isDefault && (
                <Tag color="gold" className="font-medium text-xs">
                  ⭐ Mặc định
                </Tag>
              )}
            </Space>
            <span className="text-xs text-gray-500 font-mono">{record.modelName}</span>
          </Space>
        );
      },
    },
    {
      title: 'Mặt Nạ API Key',
      key: 'maskedApiKey',
      render: (_: any, record: LlmConfigItem) => (
        <Space direction="vertical" size={2}>
          <div className="flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-gray-400" />
            <code className="bg-gray-100 text-gray-800 px-2 py-0.5 rounded text-xs font-mono font-medium">
              {record.maskedApiKey}
            </code>
          </div>
          {record.apiEndpoint && (
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <Globe className="w-3 h-3" /> {record.apiEndpoint}
            </span>
          )}
        </Space>
      ),
    },
    {
      title: 'Tham Số Model',
      key: 'params',
      render: (_: any, record: LlmConfigItem) => (
        <div className="text-xs space-y-1 text-gray-600">
          <div>Temp: <span className="font-mono font-semibold text-gray-800">{record.temperature}</span></div>
          <div>Max Tokens: <span className="font-mono font-semibold text-gray-800">{record.maxTokens}</span></div>
        </div>
      ),
    },
    {
      title: 'Trạng Thái & Hoạt Động',
      key: 'status',
      render: (_: any, record: LlmConfigItem) => {
        return (
          <Space direction="vertical" size={3}>
            <Badge
              status={record.isActive ? 'success' : 'default'}
              text={
                <span className={`text-xs font-medium ${record.isActive ? 'text-green-700' : 'text-gray-400'}`}>
                  {record.isActive ? 'Đang kích hoạt' : 'Tạm dừng'}
                </span>
              }
            />
            {record.lastUsedAt ? (
              <span className="text-xs text-emerald-600 font-mono">
                Dùng lần cuối: {new Date(record.lastUsedAt).toLocaleDateString('vi-VN')}
              </span>
            ) : (
              <span className="text-xs text-gray-400 italic">Sẵn sàng kết nối</span>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Ghi Chú',
      dataIndex: 'notes',
      key: 'notes',
      render: (text: string) => <span className="text-xs text-gray-500 max-w-xs block truncate">{text || '—'}</span>,
    },
    {
      title: 'Thao Tác',
      key: 'actions',
      render: (_: any, record: LlmConfigItem) => (
        <Space size="small">
          <Tooltip title="Kiểm tra kết nối đo độ trễ Latency">
            <Button
              size="small"
              icon={<Zap className="w-3.5 h-3.5 text-amber-500" />}
              loading={testingId === record.id}
              onClick={() => handleTestRowKey(record)}
            >
              Test
            </Button>
          </Tooltip>

          {!record.isDefault && (
            <Tooltip title="Đặt làm mô hình mặc định cho hệ thống">
              <Button size="small" onClick={() => handleSetDefault(record)}>
                Mặc định
              </Button>
            </Tooltip>
          )}

          <Tooltip title="Chỉnh sửa cấu hình hoặc cập nhật API Key">
            <Button size="small" icon={<Edit2 className="w-3.5 h-3.5" />} onClick={() => handleOpenEditModal(record)} />
          </Tooltip>

          {!record.isDefault && (
            <Popconfirm
              title="Xóa cấu hình này?"
              description="Hành động này không thể hoàn tác."
              onConfirm={() => handleDelete(record.id)}
              okText="Xóa"
              cancelText="Hủy"
              okButtonProps={{ danger: true }}
            >
              <Button size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const defaultKey = configs.find((c) => c.isDefault);
  const activeCount = configs.filter((c) => c.isActive).length;
  const configuredSysCount = systemKeys.filter((s) => s.configured).length;

  const systemKeyColumns = [
    {
      title: 'Dịch Vụ / Cổng Tích Hợp',
      dataIndex: 'serviceName',
      key: 'serviceName',
      render: (name: string, r: SystemApiKeyItem) => (
        <div>
          <div className="font-bold text-gray-800 text-sm">{name}</div>
          <div className="text-xs text-gray-500">{r.description}</div>
        </div>
      ),
    },
    {
      title: 'Nhóm',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => <Tag color="blue" className="font-mono text-xs">{cat}</Tag>,
    },
    {
      title: 'Identifier / Cloud Name / App ID',
      dataIndex: 'identifier',
      key: 'identifier',
      render: (val: string) => <code className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-xs font-mono">{val}</code>,
    },
    {
      title: 'Mặt Nạ API Key / Secret',
      dataIndex: 'maskedKey',
      key: 'maskedKey',
      render: (val: string) => <code className="bg-gray-100 text-gray-800 px-2 py-0.5 rounded text-xs font-mono font-semibold">{val}</code>,
    },
    {
      title: 'Trạng Thái',
      dataIndex: 'configured',
      key: 'configured',
      render: (ok: boolean) => ok ? (
        <Tag color="success" className="font-semibold">Đang hoạt động</Tag>
      ) : (
        <Tag color="warning">Chưa cấu hình</Tag>
      ),
    },
  ];

  return (
    <div className="p-2 sm:p-4 space-y-6">
      {/* Tiêu đề trang & Nút hành động */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Quản Lý API Key Hệ Thống & AI LLM</h1>
              <p className="text-xs text-gray-500">
                Quản trị tập trung toàn bộ API Key AI (Gemini, OpenAI, Anthropic, DeepSeek), Cloudinary, PayOS, SSO và Open API Sàn TMĐT
              </p>
            </div>
          </div>
        </div>
        <Space wrap>
          <Button
            icon={<ShoppingBag className="w-4 h-4 text-orange-600" />}
            onClick={() => navigate('/ecommerce/channels')}
          >
            Open API Sàn TMĐT <ExternalLink className="w-3 h-3 ml-1 inline" />
          </Button>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchConfigs} loading={loading}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            className="bg-red-600 hover:bg-red-700 font-medium"
            onClick={handleOpenCreateModal}
          >
            Thêm API Key LLM
          </Button>
        </Space>
      </div>

      {/* Thẻ thống kê & Bảo mật */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Model AI Mặc Định</p>
                <h3 className="text-lg font-bold text-gray-800 mt-1">
                  {defaultKey ? defaultKey.provider : 'Chưa thiết lập'}
                </h3>
                <span className="text-xs font-mono text-blue-600">{defaultKey?.modelName || '—'}</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <Cpu className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Key LLM Hoạt Động</p>
                <h3 className="text-lg font-bold text-purple-700 mt-1">
                  {activeCount} / {configs.length}
                </h3>
                <span className="text-xs text-gray-400">Chuyển đổi nóng không cần restart</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                <Sliders className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Cổng API Hệ Thống</p>
                <h3 className="text-lg font-bold text-emerald-600 mt-1">
                  {configuredSysCount} / {systemKeys.length} Đã kết nối
                </h3>
                <span className="text-xs text-gray-400">Cloudinary, PayOS, OAuth2</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                <Zap className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Bảo Mật API & Prompt</p>
                <h3 className="text-lg font-bold text-emerald-700 mt-1">Chuẩn Cấp Cao</h3>
                <span className="text-xs text-emerald-600 font-medium">Mặt nạ key + Prompt Guard</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Thông tin cảnh báo / Hướng dẫn */}
      <Alert
        message={
          <span className="font-semibold text-gray-800 text-sm">
            💡 Cơ chế bảo mật và chuyển đổi API Key an toàn
          </span>
        }
        description={
          <div className="text-xs text-gray-600 mt-1 space-y-1">
            <p>
              • <strong>Bảo vệ API Key:</strong> Toàn bộ API Key được lưu bảo mật và chỉ hiển thị dạng mặt nạ (ví dụ <code className="font-mono bg-gray-100 px-1">AIzaSy***kL89</code>), không bao giờ gửi Secret gốc xuống trình duyệt.
            </p>
            <p>
              • <strong>Zero-downtime Switch:</strong> Khi một API Key AI hết hạn ngạch (quota), chỉ cần thêm Key mới và bấm <em>Mặc định</em>. Cache Redis tự động làm mới để trợ lý CSKH, RAG và Auto-Blogging sử dụng Key mới ngay lập tức.
            </p>
          </div>
        }
        type="info"
        showIcon
        className="rounded-lg border-blue-100 bg-blue-50/50"
      />

      {/* Tabs Quản Lý API Key */}
      <Card className="shadow-sm border-gray-100 rounded-xl" bodyStyle={{ padding: '12px 16px' }}>
        <Tabs
          defaultActiveKey="llm"
          items={[
            {
              key: 'llm',
              label: (
                <span className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-red-600" />
                  API Key Mô Hình AI LLM ({configs.length})
                </span>
              ),
              children: (
                <Table
                  dataSource={configs}
                  columns={columns}
                  rowKey="id"
                  loading={loading}
                  pagination={false}
                  locale={{ emptyText: 'Chưa có cấu hình API Key LLM nào. Vui lòng bấm Thêm API Key LLM.' }}
                />
              ),
            },
            {
              key: 'system',
              label: (
                <span className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  API Key Tích Hợp Hệ Thống ({systemKeys.length})
                </span>
              ),
              children: (
                <Table
                  dataSource={systemKeys}
                  columns={systemKeyColumns}
                  rowKey="serviceName"
                  loading={loading}
                  pagination={false}
                />
              ),
            },
          ]}
        />
      </Card>

      {/* Modal Thêm / Chỉnh Sửa */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-gray-800">
            <KeyRound className="w-5 h-5 text-red-600" />
            {editingConfig ? 'Chỉnh Sửa Cấu Hình API Key LLM' : 'Thêm Cấu Hình API Key Mới'}
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmitModal} className="mt-4">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="provider"
                label={<span className="font-semibold text-xs">Nhà cung cấp LLM</span>}
                rules={[{ required: true, message: 'Vui lòng chọn provider' }]}
              >
                <Select
                  onChange={(val) => {
                    const suggestion = defaultProviderSuggestions[val];
                    if (suggestion) {
                      form.setFieldsValue({
                        modelName: suggestion.model,
                        notes: suggestion.desc,
                      });
                    }
                  }}
                  options={[
                    { label: 'Google Gemini (Đề xuất)', value: 'GEMINI' },
                    { label: 'OpenAI (GPT-4o / GPT-4o-mini)', value: 'OPENAI' },
                    { label: 'Anthropic Claude (Claude 3.5)', value: 'ANTHROPIC' },
                    { label: 'DeepSeek (V3 / R1)', value: 'DEEPSEEK' },
                    { label: 'Serper.dev (Google Search 24h MXH)', value: 'SERPER' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="modelName"
                label={<span className="font-semibold text-xs">Tên Model</span>}
                rules={[{ required: true, message: 'Vui lòng nhập tên model' }]}
              >
                <Input placeholder="e.g. gemini-1.5-flash, gpt-4o-mini" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="apiKey"
            label={
              <div className="flex justify-between items-center w-full">
                <span className="font-semibold text-xs">
                  API Key {editingConfig && <span className="text-gray-400 font-normal">(Để trống nếu giữ nguyên key cũ)</span>}
                </span>
                {editingConfig && (
                  <span className="text-xs text-gray-400 font-mono">Đang dùng: {editingConfig.maskedApiKey}</span>
                )}
              </div>
            }
            rules={editingConfig ? [] : [{ required: true, message: 'Vui lòng nhập API Key' }]}
          >
            <Input.Password placeholder="Nhập API Key mới..." />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="apiEndpoint"
                label={<span className="font-semibold text-xs">API Endpoint (Tùy chọn cho Proxy / Gateway)</span>}
              >
                <Input placeholder="Để trống nếu dùng API chuẩn chính thức" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="temperature"
                label={<span className="font-semibold text-xs">Temperature (0.0 - 2.0)</span>}
              >
                <InputNumber min={0} max={2} step={0.1} className="w-full" />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="maxTokens"
                label={<span className="font-semibold text-xs">Max Tokens</span>}
              >
                <InputNumber min={128} max={8192} step={256} className="w-full" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="notes" label={<span className="font-semibold text-xs">Ghi chú mục đích sử dụng</span>}>
            <Input placeholder="Ghi chú về dự án, hạn ngạch mức chi tiêu hoặc mục đích sử dụng..." />
          </Form.Item>

          <Row gutter={16} className="mb-4">
            <Col span={12}>
              <div className="flex items-center gap-2">
                <Form.Item name="isActive" valuePropName="checked" noStyle>
                  <Switch />
                </Form.Item>
                <span className="text-xs font-medium">Kích hoạt cấu hình này</span>
              </div>
            </Col>
            <Col span={12}>
              <div className="flex items-center gap-2">
                <Form.Item name="isDefault" valuePropName="checked" noStyle>
                  <Switch />
                </Form.Item>
                <span className="text-xs font-medium">Đặt làm mô hình LLM mặc định</span>
              </div>
            </Col>
          </Row>

          {/* Hộp kết quả kiểm tra key */}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs mb-4 ${
                testResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <div className="font-semibold flex items-center gap-1.5">
                {testResult.success ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {testResult.success ? 'API Key kết nối thành công!' : 'Kiểm tra thất bại'}
              </div>
              <div className="mt-1 font-mono">{testResult.message}</div>
              {testResult.success && <div>Thời gian phản hồi: {testResult.latencyMs} ms</div>}
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t">
            <Button
              icon={<Zap className="w-4 h-4 text-amber-500" />}
              loading={testingModalKey}
              onClick={handleTestInModal}
            >
              Kiểm Tra Kết Nối
            </Button>
            <Space>
              <Button onClick={() => setIsModalOpen(false)}>Hủy</Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={formSubmitting}
                className="bg-red-600 hover:bg-red-700 font-medium"
              >
                {editingConfig ? 'Lưu Thay Đổi' : 'Thêm Cấu Hình'}
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
export default AdminLlmConfigPage;
