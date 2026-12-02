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
  Popconfirm,
  Tooltip,
} from 'antd';
import {
  Sparkles,
  Calendar,
  Share2,
  RefreshCw,
  ExternalLink,
  Eye,
  Zap,
  Clock,
  Copy,
  Check,
  Trash2,
  Search,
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

  // Social Discovery state (dữ liệu thực tế trong ngày, không mô phỏng)
  const [socialLeads, setSocialLeads] = useState<SocialLeadItem[]>([]);
  const [scanningSocial, setScanningSocial] = useState<boolean>(false);
  const [searchTopic, setSearchTopic] = useState<string>('tìm đơn vị giao hàng uy tín');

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

  // --- Handlers Real Today Social Discovery ---
  const handleScanSocialLeads = async () => {
    setScanningSocial(true);
    try {
      const res: SocialLeadItem[] = await adminAiApi.scanSocialLeads(searchTopic.trim() || undefined);
      if (res && res.length > 0) {
        const withAi = res.filter((r) => Boolean(r.aiComment)).length;
        message.success(
          withAi > 0
            ? `Đã quét thực tế hôm nay: tìm thấy ${res.length} bài đăng mới (${withAi} bài đã có bình luận AI gợi ý).`
            : `Đã quét thực tế hôm nay: tìm thấy ${res.length} bài đăng mới (chưa tạo bình luận AI do hết quota hoặc chưa có LLM Key hoạt động).`
        );
      } else {
        message.info('Đã quét các nguồn thực tế hôm nay nhưng chưa có bài đăng mới nào khác các bài đã lưu.');
      }
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lỗi khi quét bài đăng thực tế hôm nay');
    } finally {
      setScanningSocial(false);
    }
  };

  const handleMarkReplied = async (id: number) => {
    try {
      await adminAiApi.markSocialLeadAsReplied(id);
      message.success('Đã đánh dấu đã bình luận cho bài đăng này');
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Cập nhật trạng thái thất bại');
    }
  };

  const handleDeleteLead = async (id: number) => {
    try {
      await adminAiApi.deleteSocialLead(id);
      message.success('Đã xóa bài đăng khỏi danh sách');
      fetchData();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Xóa bài đăng thất bại');
    }
  };

  const handleCopyComment = async (text?: string | null) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      message.success('Đã sao chép bình luận AI vào clipboard!');
    } catch {
      message.warning('Trình duyệt không cho phép sao chép tự động');
    }
  };

  const platformBadge = (platform: string) => {
    const map: Record<string, { label: string; color: string }> = {
      FACEBOOK: { label: 'Facebook', color: 'blue' },
      TIKTOK: { label: 'TikTok', color: 'purple' },
      THREADS: { label: 'Threads', color: 'geekblue' },
      INSTAGRAM: { label: 'Instagram', color: 'magenta' },
      GOOGLE: { label: 'Google / Tin tức', color: 'red' },
      WEB: { label: 'Diễn đàn / Web', color: 'cyan' },
    };
    const p = map[(platform || '').toUpperCase()] || { label: platform || 'WEB', color: 'default' };
    return <Tag color={p.color} className="font-semibold">{p.label}</Tag>;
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
          <span className="text-[11px] text-gray-400">
            {record.generationType === 'SCHEDULED' ? 'Cron tự động 06:00 AM' : 'Admin kích hoạt'}
          </span>
        </Space>
      ),
    },
    {
      title: 'Lượt Xem',
      dataIndex: 'viewCount',
      key: 'viewCount',
      render: (v: number) => (
        <span className="text-xs font-semibold text-gray-700 flex items-center gap-1">
          <Eye className="w-3.5 h-3.5 text-gray-400" /> {v || 0}
        </span>
      ),
    },
    {
      title: 'Thời Gian Tạo',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (val: string) => (
        <span className="text-xs text-gray-500 font-mono">
          {val ? new Date(val).toLocaleString('vi-VN') : '—'}
        </span>
      ),
    },
    {
      title: 'Xem Trên Web',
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
      width: 135,
      render: (_: any, record: SocialLeadItem) => platformBadge(record.platform),
    },
    {
      title: 'Thông Tin Bài Đăng',
      key: 'inquiry',
      width: 310,
      render: (_: any, record: SocialLeadItem) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-gray-800">
            <span className="text-blue-700">{record.sourceContext || record.authorName || record.platform}</span>
          </div>
          {record.postTitle && (
            <div className="text-xs font-semibold text-gray-900 line-clamp-2">{record.postTitle}</div>
          )}
          <p className="text-xs text-gray-600 bg-gray-50 p-2 rounded-lg border border-gray-100 line-clamp-3">
            {record.inquiryContent}
          </p>
        </div>
      ),
    },
    {
      title: 'Link Bài Đăng',
      key: 'postUrl',
      width: 170,
      render: (_: any, record: SocialLeadItem) =>
        record.postUrl ? (
          <a
            href={record.postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 underline break-all"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            Mở bài gốc
          </a>
        ) : (
          <span className="text-xs text-gray-400">Không có link</span>
        ),
    },
    {
      title: 'Bình Luận Tự Động Của AI (Nếu Có)',
      key: 'comment',
      width: 320,
      render: (_: any, record: SocialLeadItem) =>
        record.aiComment ? (
          <div className="space-y-1.5">
            <div className="bg-red-50/50 border border-red-100 p-2.5 rounded-lg text-xs text-gray-800 leading-relaxed whitespace-pre-line font-normal line-clamp-4">
              {record.aiComment}
            </div>
            <Button
              size="small"
              icon={<Copy className="w-3 h-3" />}
              onClick={() => handleCopyComment(record.aiComment)}
              className="text-[11px]"
            >
              Sao chép bình luận AI
            </Button>
          </div>
        ) : (
          <span className="text-xs italic text-gray-400">
            Chưa tạo bình luận AI (cần LLM API Key còn quota)
          </span>
        ),
    },
    {
      title: 'Trạng Thái',
      key: 'status',
      width: 155,
      render: (_: any, record: SocialLeadItem) => {
        if (record.status === 'REPLIED') {
          return (
            <Badge
              status="success"
              text={<span className="text-xs font-semibold text-emerald-700">Đã bình luận</span>}
            />
          );
        }
        if (record.status === 'AI_DRAFTED') {
          return (
            <Badge
              status="processing"
              text={<span className="text-xs font-semibold text-blue-700">AI đã soạn bình luận</span>}
            />
          );
        }
        return (
          <Badge
            status="warning"
            text={<span className="text-xs font-semibold text-amber-700">Mới phát hiện hôm nay</span>}
          />
        );
      },
    },
    {
      title: 'Thời Gian',
      key: 'time',
      width: 150,
      render: (_: any, record: SocialLeadItem) => {
        const dt = record.publishedAt || record.createdAt;
        return (
          <span className="text-xs text-gray-600 font-mono">
            {dt ? new Date(dt).toLocaleString('vi-VN') : '—'}
          </span>
        );
      },
    },
    {
      title: 'Thao Tác',
      key: 'actions',
      fixed: 'right' as const,
      width: 145,
      render: (_: any, record: SocialLeadItem) => (
        <Space size={4} wrap={false}>
          {record.status !== 'REPLIED' && (
            <Tooltip title="Đánh dấu đã bình luận">
              <Button
                size="small"
                type="primary"
                ghost
                icon={<Check className="w-3.5 h-3.5" />}
                onClick={() => handleMarkReplied(record.id)}
              >
                Đã TL
              </Button>
            </Tooltip>
          )}
          <Popconfirm
            title="Xóa bài đăng này?"
            onConfirm={() => handleDeleteLead(record.id)}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<Trash2 className="w-3.5 h-3.5" />} />
          </Popconfirm>
        </Space>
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
                Tự động viết bài ngày lễ & tin tức chính phủ lên Trang chủ; Quét bài đăng thực tế trong ngày tìm đơn vị giao hàng uy tín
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
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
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
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Bài Đăng Facebook Đã Quét</p>
                <h3 className="text-xl font-bold text-blue-700 mt-1">{socialLeads.length} bài</h3>
                <span className="text-xs text-blue-500 font-medium">Chỉ lọc bài nguồn Facebook trong ngày</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <Share2 className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card className="shadow-sm border-gray-100" styles={{ body: { padding: '16px 20px' } }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-medium">Lịch Trình Quét Tự Động</p>
                <h3 className="text-xl font-bold text-purple-700 mt-1">@Scheduled 4h/lần</h3>
                <span className="text-xs text-purple-600">Quét bài đăng thực tế trong ngày hiện tại</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Tabs Chức Năng */}
      <Card className="shadow-sm border-gray-100 rounded-xl" styles={{ body: { padding: '16px' } }}>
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
                      AI tự động phân tích các ngày kỷ niệm lớn của đất nước hoặc các chính sách mở rộng logistics để tạo bài viết thu hút tương tác.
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
                  <Alert
                    type="info"
                    showIcon
                    className="text-xs"
                    message="Quét bài đăng thực tế trên Facebook trong ngày hôm nay (không mô phỏng)"
                    description="Hệ thống chỉ tìm các bài đăng công khai từ nguồn Facebook (site:facebook.com) phát sinh trong ngày hôm nay về chủ đề tìm đơn vị giao hàng/vận chuyển uy tín, kèm đường link bài gốc và tự động soạn bình luận AI nếu LLM API Key đang khả dụng."
                  />

                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                    <Input
                      prefix={<Search className="w-4 h-4 text-gray-400" />}
                      value={searchTopic}
                      onChange={(e) => setSearchTopic(e.target.value)}
                      onPressEnter={handleScanSocialLeads}
                      placeholder="Nhập chủ đề quét hôm nay (VD: tìm đơn vị giao hàng uy tín)..."
                      className="sm:max-w-md"
                    />
                    <Button
                      type="primary"
                      icon={<Zap className="w-4 h-4 text-amber-300" />}
                      className="bg-blue-600 hover:bg-blue-700 font-medium shrink-0"
                      loading={scanningSocial}
                      onClick={handleScanSocialLeads}
                    >
                      Quét Bài Đăng Thực Tế Hôm Nay
                    </Button>
                  </div>

                  <Table
                    dataSource={socialLeads}
                    columns={socialColumns}
                    rowKey="id"
                    loading={loading}
                    scroll={{ x: 1380 }}
                    pagination={{ pageSize: 8 }}
                    locale={{ emptyText: 'Chưa có bài đăng nào được quét. Bấm "Quét Bài Đăng Thực Tế Hôm Nay" để tìm bài mới.' }}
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
    </div>
  );
};
export default AdminAiMarketingPage;
