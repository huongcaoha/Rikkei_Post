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
  message,
  Tabs,
  Badge,
  Row,
  Col,
  Alert,
  Tooltip,
} from 'antd';
import {
  Sparkles,
  Calendar,
  Share2,
  RefreshCw,
  ExternalLink,
  Eye,
  Send,
  MessageSquare,
  TrendingUp,
  Globe,
  Bot,
  Zap,
  CheckCircle2,
  Clock,
  PlusCircle,
} from 'lucide-react';
import {
  adminAiApi,
  AutoBlogLogItem,
  SocialLeadItem,
} from '../../api/adminAi';

export const AdminAiMarketingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('blog');
  const [loading, setLoading] = useState<boolean>(false);

  // Auto-Blog state
  const [blogLogs, setBlogLogs] = useState<AutoBlogLogItem[]>([]);
  const [isBlogModalOpen, setIsBlogModalOpen] = useState<boolean>(false);
  const [triggeringBlog, setTriggeringBlog] = useState<boolean>(false);
  const [blogForm] = Form.useForm();

  // Social Outreach state
  const [socialLeads, setSocialLeads] = useState<SocialLeadItem[]>([]);
  const [scanningSocial, setScanningSocial] = useState<boolean>(false);
  const [isSimulateModalOpen, setIsSimulateModalOpen] = useState<boolean>(false);
  const [simulating, setSimulating] = useState<boolean>(false);
  const [simulateForm] = Form.useForm();

  const fetchData = async () => {
    setLoading(true);
    try {
      const [logs, leads] = await Promise.all([
        adminAiApi.getAutoBlogLogs(),
        adminAiApi.getSocialLeads(),
      ]);
      setBlogLogs(logs || []);
      setSocialLeads(leads || []);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tải dữ liệu AI Marketing');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- Handlers Auto Blog ---
  const handleTriggerAutoBlog = async () => {
    try {
      const values = await blogForm.validateFields();
      setTriggeringBlog(true);
      const res = await adminAiApi.triggerAutoBlog(values.customOccasion || undefined);
      message.success(`Đã tự động tạo và xuất bản bài viết: "${res.title}" lên Trang Home!`);
      setIsBlogModalOpen(false);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi kích hoạt AI Auto-Blogging');
    } finally {
      setTriggeringBlog(false);
    }
  };

  // --- Handlers Social Outreach ---
  const handleScanSocialLeads = async () => {
    setScanningSocial(true);
    try {
      const res = await adminAiApi.scanSocialLeads();
      message.success(`AI đã phát hiện và tự động đăng bình luận tư vấn cho ${res.length} khách hàng tiềm năng!`);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi quét mạng xã hội');
    } finally {
      setScanningSocial(false);
    }
  };

  const handleSimulateLead = async () => {
    try {
      const values = await simulateForm.validateFields();
      setSimulating(true);
      const res = await adminAiApi.simulateSocialLead(values);
      message.success(`AI đã tương tác và phản hồi bình luận cho ${res.authorName}!`);
      setIsSimulateModalOpen(false);
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi tương tác thử nghiệm');
    } finally {
      setSimulating(false);
    }
  };

  const platformBadge = (platform: string) => {
    const map: Record<string, { label: string; color: string }> = {
      FACEBOOK: { label: 'Facebook Group', color: 'blue' },
      GOOGLE: { label: 'Google Search / Maps', color: 'red' },
      TIKTOK: { label: 'TikTok Shop / Video', color: 'purple' },
      INSTAGRAM: { label: 'Instagram Direct', color: 'magenta' },
    };
    const p = map[platform] || { label: platform, color: 'default' };
    return <Tag color={p.color}>{p.label}</Tag>;
  };

  const blogColumns = [
    {
      title: 'Bài Viết AI Đã Xuất Bản',
      key: 'title',
      render: (_: any, record: AutoBlogLogItem) => (
        <div className="flex items-start gap-3">
          <img
            src={record.thumbnailUrl}
            alt={record.title}
            className="w-16 h-12 object-cover rounded-lg border border-gray-100 shrink-0 mt-0.5"
          />
          <div>
            <div className="font-semibold text-gray-900 text-sm">{record.title}</div>
            <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{record.summary}</p>
          </div>
        </div>
      ),
    },
    {
      title: 'Chủ Đề & Dịp Lễ',
      key: 'occasion',
      render: (_: any, record: AutoBlogLogItem) => (
        <Space direction="vertical" size={2}>
          <Tag color="cyan" className="font-medium text-xs">
            {record.occasion}
          </Tag>
          <span className="text-[11px] text-gray-400 font-mono">{record.category}</span>
        </Space>
      ),
    },
    {
      title: 'Hình Thức Tạo',
      key: 'type',
      render: (_: any, record: AutoBlogLogItem) => (
        <Tag color={record.generationType === 'SCHEDULED' ? 'geekblue' : 'gold'}>
          {record.generationType === 'SCHEDULED' ? '⏰ Chạy Định Kỳ (06:00)' : '⚡ Kích Hoạt Nhanh'}
        </Tag>
      ),
    },
    {
      title: 'Lượt Xem',
      dataIndex: 'viewCount',
      key: 'viewCount',
      render: (v: number) => (
        <span className="inline-flex items-center gap-1 text-xs text-gray-600 font-medium">
          <Eye className="w-3.5 h-3.5 text-gray-400" /> {v || 0}
        </span>
      ),
    },
    {
      title: 'Thời Gian Đăng',
      key: 'createdAt',
      render: (_: any, record: AutoBlogLogItem) => (
        <span className="text-xs text-gray-500">
          {record.createdAt ? new Date(record.createdAt).toLocaleString('vi-VN') : '—'}
        </span>
      ),
    },
    {
      title: 'Trang Home',
      key: 'action',
      render: (_: any, record: AutoBlogLogItem) => (
        <a
          href={`/posts/${record.slug}`}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-red-600 hover:text-red-700 flex items-center gap-1 font-medium"
        >
          Xem bài viết <ExternalLink className="w-3.5 h-3.5" />
        </a>
      ),
    },
  ];

  const socialColumns = [
    {
      title: 'Nền Tảng',
      key: 'platform',
      render: (_: any, record: SocialLeadItem) => platformBadge(record.platform),
    },
    {
      title: 'Khách Hàng & Thảo Luận Trên Mạng Xã Hội',
      key: 'inquiry',
      render: (_: any, record: SocialLeadItem) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
            <span className="text-blue-700">@{record.authorName}</span>
            {record.sourceContext && (
              <span className="text-gray-400 font-normal">trong nhóm {record.sourceContext}</span>
            )}
          </div>
          <p className="text-xs text-gray-600 italic bg-gray-50 p-2 rounded-lg border border-gray-100">
            "{record.inquiryContent}"
          </p>
        </div>
      ),
    },
    {
      title: 'Bình Luận Tư Vấn Của Rikkei Post',
      key: 'comment',
      render: (_: any, record: SocialLeadItem) => (
        <div className="bg-red-50/50 border border-red-100 p-2.5 rounded-lg text-xs text-gray-800 leading-relaxed max-w-xl whitespace-pre-line font-normal">
          {record.aiComment || record.aiGeneratedComment}
        </div>
      ),
    },
    {
      title: 'Trạng Thái',
      key: 'status',
      render: (_: any, record: SocialLeadItem) => (
        <Badge
          status={record.status === 'REPLIED' || record.status === 'COMMENTED' ? 'success' : 'processing'}
          text={
            <span className="text-xs font-medium text-emerald-700">
              {record.status === 'REPLIED' || record.status === 'COMMENTED' ? 'Đã bình luận' : record.status}
            </span>
          }
        />
      ),
    },
    {
      title: 'Thời Gian',
      key: 'time',
      render: (_: any, record: SocialLeadItem) => (
        <span className="text-xs text-gray-400 font-mono">
          {record.createdAt ? new Date(record.createdAt).toLocaleTimeString('vi-VN') : '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">AI Marketing & Tự Động Hóa Tiếp Thị</h1>
              <p className="text-xs text-gray-500">
                Tự động viết bài ngày lễ & tin tức chính phủ lên Trang chủ; Quét và bình luận tìm khách hàng trên Mạng xã hội
              </p>
            </div>
          </div>
        </div>
        <Space>
          <Button icon={<RefreshCw className="w-4 h-4" />} onClick={fetchData} loading={loading}>
            Làm mới
          </Button>
        </Space>
      </div>

      {/* KPI Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Bài Viết AI Đã Xuất Bản</p>
                <h3 className="text-xl font-bold text-gray-800 mt-1">{blogLogs.length} bài viết</h3>
                <span className="text-xs text-emerald-600 font-medium">Lên sóng trực tiếp trên Home</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-red-600">
                <Calendar className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Khách Hàng Mạng Xã Hội Tiếp Cận</p>
                <h3 className="text-xl font-bold text-blue-700 mt-1">{socialLeads.length} leads</h3>
                <span className="text-xs text-blue-500 font-medium">Facebook, TikTok, Google, IG</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <Share2 className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" bodyStyle={{ padding: '16px 20px' }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Lịch Trình Tự Động Hóa</p>
                <h3 className="text-xl font-bold text-purple-700 mt-1">@Scheduled 06:00</h3>
                <span className="text-xs text-purple-600">Kiểm tra sự kiện lễ & tin tức hàng ngày</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Tabs Chức Năng */}
      <Card className="shadow-sm border-gray-100 rounded-xl" bodyStyle={{ padding: '16px' }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'blog',
              label: (
                <span className="flex items-center gap-2 font-semibold">
                  <Calendar className="w-4 h-4 text-red-600" />
                  AI Tự Động Viết Bài Ngày Lễ & Tin Chính Phủ ({blogLogs.length})
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <p className="text-xs text-gray-500">
                      AI tự động phân tích các ngày kỷ niệm lớn của đất nước (Quốc khánh 2/9, Tết, Trung thu, 20/10) hoặc các chính sách mở rộng logistics chính phủ để tạo bài viết thu hút tương tác.
                    </p>
                    <Button
                      type="primary"
                      icon={<Sparkles className="w-4 h-4" />}
                      className="bg-red-600 hover:bg-red-700 font-medium shrink-0"
                      onClick={() => {
                        blogForm.resetFields();
                        setIsBlogModalOpen(true);
                      }}
                    >
                      Kích Hoạt AI Viết Bài Mới Ngay
                    </Button>
                  </div>

                  <Table
                    dataSource={blogLogs}
                    columns={blogColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 5 }}
                    locale={{ emptyText: 'Chưa có bài viết AI nào. Bấm nút Kích Hoạt để tạo bài ngay.' }}
                  />
                </div>
              ),
            },
            {
              key: 'social',
              label: (
                <span className="flex items-center gap-2 font-semibold">
                  <Share2 className="w-4 h-4 text-blue-600" />
                  AI Quét & Bình Luận Mạng Xã Hội Tìm Khách ({socialLeads.length})
                </span>
              ),
              children: (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <p className="text-xs text-gray-500">
                      Tự động quét các hội nhóm bán hàng online, diễn đàn hỏi đáp (FB, Google Maps, TikTok, IG). Khi phát hiện người hỏi tìm bên giao hàng uy tín, AI tự động để lại bình luận giải pháp, cam kết đền bù 100% và hotline.
                    </p>
                    <Space>
                      <Button
                        icon={<PlusCircle className="w-4 h-4" />}
                        onClick={() => {
                          simulateForm.resetFields();
                          setIsSimulateModalOpen(true);
                        }}
                      >
                        Mô Phỏng Thảo Luận Mới
                      </Button>
                      <Button
                        type="primary"
                        icon={<Zap className="w-4 h-4 text-amber-300" />}
                        className="bg-blue-600 hover:bg-blue-700 font-medium"
                        loading={scanningSocial}
                        onClick={handleScanSocialLeads}
                      >
                        Quét & Đăng Bình Luận Ngay
                      </Button>
                    </Space>
                  </div>

                  <Table
                    dataSource={socialLeads}
                    columns={socialColumns}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 5 }}
                    locale={{ emptyText: 'Chưa có thảo luận nào. Bấm Quét hoặc Mô Phỏng để xem AI tương tác.' }}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      {/* Modal Kích Hoạt Viết Bài AI */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-gray-800">
            <Sparkles className="w-5 h-5 text-red-600" />
            Kích Hoạt AI Tạo Bài Viết Xuất Bản Trang Home
          </div>
        }
        open={isBlogModalOpen}
        onCancel={() => setIsBlogModalOpen(false)}
        footer={null}
        width={520}
      >
        <Form form={blogForm} layout="vertical" onFinish={handleTriggerAutoBlog} className="mt-4">
          <Form.Item
            name="customOccasion"
            label={<span className="font-semibold text-xs">Chủ đề sự kiện / Ngày lễ mong muốn</span>}
            help="Để trống để AI tự động kiểm tra ngày hôm nay hoặc tin tức chính phủ mới nhất"
          >
            <Select
              allowClear
              placeholder="Chọn ngày lễ hoặc nhập chủ đề tự do..."
              options={[
                { label: '🇻🇳 Đại Lễ Quốc Khánh 2/9 - Chuyển Phát Xuyên Lễ', value: 'Đại Lễ Quốc Khánh 2/9' },
                { label: '🧧 Tết Nguyên Đán Giáp Thìn - Bứt Phá Doanh Thu', value: 'Tết Nguyên Đán Giáp Thìn' },
                { label: '🌕 Tết Trung Thu Đoàn Viên - Giao Quà Trao Yêu Thương', value: 'Tết Trung Thu Đoàn Viên' },
                { label: '🌸 Chúc Mừng Ngày Phụ Nữ Việt Nam 20/10', value: 'Ngày Phụ Nữ Việt Nam 20/10' },
                { label: '🏛️ Nghị Quyết Chính Phủ Phát Triển Hạ Tầng Logistics Số 2026', value: 'Nghị quyết chính phủ phát triển Logistics' },
              ]}
            />
          </Form.Item>

          <Alert
            message="Quy trình tự động của AI"
            description="AI sẽ tự động: 1. Tạo tiêu đề hấp dẫn; 2. Viết nội dung chuẩn SEO bằng HTML; 3. Lựa chọn ảnh Unsplash chất lượng cao; 4. Xuất bản trực tiếp lên trang chủ để khách hàng nhìn thấy."
            type="info"
            showIcon
            className="text-xs mb-4"
          />

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button onClick={() => setIsBlogModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={triggeringBlog}
              className="bg-red-600 hover:bg-red-700 font-medium"
            >
              Bắt Đầu Tạo Bài Viết
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Modal Mô Phỏng Lead Mạng Xã Hội */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-gray-800">
            <Share2 className="w-5 h-5 text-blue-600" />
            Mô Phỏng Thảo Luận Mạng Xã Hội Cần Giao Hàng
          </div>
        }
        open={isSimulateModalOpen}
        onCancel={() => setIsSimulateModalOpen(false)}
        footer={null}
        width={560}
      >
        <Form form={simulateForm} layout="vertical" onFinish={handleSimulateLead} className="mt-4">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="platform"
                label={<span className="font-semibold text-xs">Mạng Xã Hội</span>}
                initialValue="FACEBOOK"
                rules={[{ required: true }]}
              >
                <Select
                  options={[
                    { label: 'Facebook Group', value: 'FACEBOOK' },
                    { label: 'TikTok Shop / Video', value: 'TIKTOK' },
                    { label: 'Google Search / Maps', value: 'GOOGLE' },
                    { label: 'Instagram', value: 'INSTAGRAM' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="author"
                label={<span className="font-semibold text-xs">Tên khách hàng / Shop</span>}
                initialValue="Shop Mẹ & Bé Sài Gòn"
                rules={[{ required: true }]}
              >
                <Input placeholder="e.g. Shop Thời Trang Minh Anh" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="inquiryText"
            label={<span className="font-semibold text-xs">Câu hỏi tìm bên vận chuyển</span>}
            initialValue="Có bên ship nào ở HCM lấy hàng tận nơi miễn phí, đền bù 100% nếu bể vỡ không ạ? Bên cũ giao làm vỡ đồ mà không chịu đền chán quá..."
            rules={[{ required: true, message: 'Vui lòng nhập nội dung câu hỏi' }]}
          >
            <Input.TextArea rows={3} placeholder="Nội dung thảo luận của người dùng trên MXH..." />
          </Form.Item>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button onClick={() => setIsSimulateModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={simulating}
              className="bg-blue-600 hover:bg-blue-700 font-medium"
            >
              AI Đăng Bình Luận Phản Hồi
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
export default AdminAiMarketingPage;
