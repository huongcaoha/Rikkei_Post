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
} from 'antd';
import {
  KeyRound,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  ShieldCheck,
  Zap,
  Globe,
  Sliders,
  Cpu,
} from 'lucide-react';
import { adminAiApi, LlmConfigItem, CreateLlmConfigRequest, UpdateLlmConfigRequest } from '../../api/adminAi';

export const AdminLlmConfigPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [configs, setConfigs] = useState<LlmConfigItem[]>([]);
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
      const data = await adminAiApi.getLlmConfigs();
      setConfigs(data || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải danh sách cấu hình LLM');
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
      description: 'Cấu hình mô hình xử lý CSKH & Phân tích',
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
      baseUrl: record.baseUrl,
      temperature: record.temperature,
      maxTokens: record.maxTokens,
      isActive: record.isActive,
      isDefault: record.isDefault,
      description: record.description,
    });
    setIsModalOpen(true);
  };

  const handleTestInModal = async () => {
    try {
      const values = await form.validateFields(['provider', 'apiKey', 'modelName', 'baseUrl']);
      if (!values.apiKey && !editingConfig) {
        message.warning('Vui lòng nhập API Key để kiểm tra');
        return;
      }
      setTestingModalKey(true);
      setTestResult(null);

      const res = await adminAiApi.testLlmKey({
        provider: values.provider,
        apiKey: values.apiKey || 'REUSE_CURRENT',
        modelName: values.modelName,
        baseUrl: values.baseUrl,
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
        provider: record.provider,
        apiKey: '', // Server sẽ dùng apiKey hiện tại của cấu hình này
        modelName: record.modelName,
        baseUrl: record.baseUrl,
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
          modelName: values.modelName,
          apiKey: values.apiKey?.trim() ? values.apiKey.trim() : undefined,
          baseUrl: values.baseUrl,
          temperature: values.temperature,
          maxTokens: values.maxTokens,
          isActive: values.isActive,
          isDefault: values.isDefault,
          description: values.description,
        };
        await adminAiApi.updateLlmConfig(editingConfig.id, payload);
        message.success('Cập nhật cấu hình LLM thành công');
      } else {
        const payload: CreateLlmConfigRequest = {
          provider: values.provider,
          modelName: values.modelName,
          apiKey: values.apiKey.trim(),
          baseUrl: values.baseUrl,
          temperature: values.temperature,
          maxTokens: values.maxTokens,
          isActive: values.isActive,
          isDefault: values.isDefault,
          description: values.description,
        };
        await adminAiApi.createLlmConfig(payload);
        message.success('Thêm cấu hình LLM thành công');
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
          {record.baseUrl && (
            <span className="text-xs text-gray-400 flex items-center gap-1">
              <Globe className="w-3 h-3" /> {record.baseUrl}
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
      title: 'Trạng Thái & Kiểm Tra',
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
            {record.lastTestedAt ? (
              <div className="flex items-center gap-1 text-xs">
                {record.lastTestStatus === 'SUCCESS' ? (
                  <span className="text-emerald-600 flex items-center gap-1 font-mono">
                    <CheckCircle2 className="w-3 h-3" /> {record.lastTestLatencyMs} ms
                  </span>
                ) : (
                  <span className="text-red-500 flex items-center gap-1">
                    <XCircle className="w-3 h-3" /> Lỗi kết nối
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs text-gray-400 italic">Chưa kiểm tra</span>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Mô Tả',
      dataIndex: 'description',
      key: 'description',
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

  return (
    <div className="p-6 space-y-6">
      {/* Tiêu đề trang & Nút hành động */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Quản Trị API Key LLM Động</h1>
              <p className="text-xs text-gray-500">
                Lưu trữ an toàn, chuyển đổi nóng API Key (Gemini, OpenAI, Anthropic, DeepSeek) không cần restart server
              </p>
            </div>
          </div>
        </div>
        <Space>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchConfigs} loading={loading}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<Plus className="w-4 h-4" />}
            className="bg-red-600 hover:bg-red-700 font-medium"
            onClick={handleOpenCreateModal}
          >
            Thêm Cấu Hình LLM
          </Button>
        </Space>
      </div>

      {/* Thẻ thống kê & Bảo mật */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Model Đang Sử Dụng</p>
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
                <p className="text-xs text-gray-500 font-medium">Độ Trễ Phản Hồi (Latency)</p>
                <h3 className="text-lg font-bold text-emerald-600 mt-1">
                  {defaultKey?.lastTestLatencyMs ? `${defaultKey.lastTestLatencyMs} ms` : 'Sẵn sàng'}
                </h3>
                <span className="text-xs text-gray-400">Đo lường thời gian thực</span>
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
                <p className="text-xs text-gray-500 font-medium">Cấu Hình Đang Kích Hoạt</p>
                <h3 className="text-lg font-bold text-purple-700 mt-1">
                  {activeCount} / {configs.length}
                </h3>
                <span className="text-xs text-gray-400">Sẵn sàng dự phòng (Fallback)</span>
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
              • <strong>Bảo vệ API Key:</strong> Toàn bộ API Key khi lưu vào Database đều được mã hóa và chỉ trả về dạng mặt nạ (e.g., <code className="font-mono bg-gray-100 px-1">AIzaSy***kL89</code>).
            </p>
            <p>
              • <strong>Zero-downtime Switch:</strong> Khi một API Key bị hết hạn ngạch (quota) hoặc bị lộ, bạn chỉ cần thêm Key mới và bấm <em>Đặt làm mặc định</em>. Mọi dịch vụ AI (Trợ lý CSKH, RAG Search, Auto-Blogging) sẽ chuyển sang Key mới ngay lập tức mà không gián đoạn người dùng.
            </p>
            <p>
              • <strong>Chống Prompt Injection:</strong> Mọi truy vấn người dùng đều được bọc qua bộ đệm sandbox <code className="font-mono bg-gray-100 px-1">&lt;user_query&gt;</code> và lọc kiểm các mẫu câu chiếm quyền điều khiển (jailbreak/override).
            </p>
          </div>
        }
        type="info"
        showIcon
        className="rounded-lg border-blue-100 bg-blue-50/50"
      />

      {/* Bảng danh sách Cấu hình */}
      <Card className="shadow-sm border-gray-100 rounded-xl" bodyStyle={{ padding: '12px' }}>
        <Table
          dataSource={configs}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={false}
          locale={{ emptyText: 'Chưa có cấu hình API Key nào. Vui lòng bấm Thêm Cấu Hình LLM.' }}
        />
      </Card>

      {/* Modal Thêm / Chỉnh Sửa */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-gray-800">
            <KeyRound className="w-5 h-5 text-red-600" />
            {editingConfig ? 'Chỉnh Sửa Cấu Hình LLM' : 'Thêm Cấu Hình API Key Mới'}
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
                        description: suggestion.desc,
                      });
                    }
                  }}
                  options={[
                    { label: 'Google Gemini (Đề xuất)', value: 'GEMINI' },
                    { label: 'OpenAI (GPT-4o / GPT-4o-mini)', value: 'OPENAI' },
                    { label: 'Anthropic Claude (Claude 3.5)', value: 'ANTHROPIC' },
                    { label: 'DeepSeek (V3 / R1)', value: 'DEEPSEEK' },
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
                name="baseUrl"
                label={<span className="font-semibold text-xs">Base URL (Tùy chọn cho Proxy hoặc Private Gateway)</span>}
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

          <Form.Item name="description" label={<span className="font-semibold text-xs">Ghi chú mục đích sử dụng</span>}>
            <Input placeholder="Ghi chú về dự án, hạn ngạch mức chi tiêu hoặc mục đích sử dụng..." />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="isActive" valuePropName="checked">
                <div className="flex items-center gap-2">
                  <Switch defaultChecked />
                  <span className="text-xs font-medium">Kích hoạt cấu hình này</span>
                </div>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="isDefault" valuePropName="checked">
                <div className="flex items-center gap-2">
                  <Switch />
                  <span className="text-xs font-medium">Đặt làm mô hình LLM mặc định</span>
                </div>
              </Form.Item>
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
