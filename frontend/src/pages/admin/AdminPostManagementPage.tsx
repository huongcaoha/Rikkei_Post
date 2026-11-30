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
} from 'antd';
import {
  Newspaper,
  Plus,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  Eye,
  Calendar,
  CheckCircle,
  Clock,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { postApi } from '../../api/post';
import { Post, PostSummary } from '../../types';
import { CkeditorField } from '../../components/CkeditorField';

export const AdminPostManagementPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Filters
  const [keyword, setKeyword] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [formLoading, setFormLoading] = useState<boolean>(false);
  const [form] = Form.useForm();

  const loadPosts = async () => {
    setLoading(true);
    try {
      const res = await postApi.getAdminPosts({
        keyword: keyword || undefined,
        category: selectedCategory !== 'ALL' ? selectedCategory : undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        page: page - 1,
        size: pageSize,
      });
      setPosts(res.data?.items || []);
      setTotal(res.data?.totalElements || 0);
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Không thể tải danh sách bài viết');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, [page, pageSize, selectedCategory, selectedStatus]);

  const handleSearch = () => {
    setPage(1);
    loadPosts();
  };

  const handleOpenCreate = () => {
    setEditingPost(null);
    form.resetFields();
    form.setFieldsValue({
      status: 'PUBLISHED',
      category: 'NEWS',
      isFeatured: false,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = async (record: PostSummary) => {
    setFormLoading(true);
    setIsModalOpen(true);
    try {
      const res = await postApi.getPostById(record.id);
      setEditingPost(res.data);
      form.setFieldsValue({
        title: res.data.title,
        slug: res.data.slug,
        category: res.data.category,
        status: res.data.status,
        isFeatured: res.data.isFeatured,
        thumbnailUrl: res.data.thumbnailUrl,
        summary: res.data.summary,
        content: res.data.content,
      });
    } catch (err) {
      message.error('Không thể lấy chi tiết bài viết');
      setIsModalOpen(false);
    } finally {
      setFormLoading(false);
    }
  };

  const handleSave = async (values: any) => {
    setFormLoading(true);
    try {
      if (editingPost) {
        await postApi.updatePost(editingPost.id, values);
        message.success('Cập nhật bài viết thành công!');
      } else {
        await postApi.createPost(values);
        message.success('Tạo và đăng bài viết thành công!');
      }
      setIsModalOpen(false);
      loadPosts();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Lưu bài viết thất bại');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await postApi.deletePost(id);
      message.success('Đã xóa bài viết thành công!');
      loadPosts();
    } catch (err: any) {
      message.error(err.response?.data?.message || 'Xóa bài viết thất bại');
    }
  };

  const renderCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'POLICY':
        return <Tag color="blue" className="font-semibold">📜 Chính sách & Quy định</Tag>;
      case 'PROMOTION':
        return <Tag color="orange" className="font-semibold">🎁 Khuyến mãi & Ưu đãi</Tag>;
      case 'GUIDE':
        return <Tag color="purple" className="font-semibold">📖 Cẩm nang gửi hàng</Tag>;
      default:
        return <Tag color="green" className="font-semibold">📰 Tin tức & Sự kiện</Tag>;
    }
  };

  const columns = [
    {
      title: 'Ảnh đại diện',
      dataIndex: 'thumbnailUrl',
      key: 'thumbnail',
      width: 100,
      render: (url: string) => (
        <div className="w-16 h-12 rounded-lg overflow-hidden bg-gray-100 border border-gray-200 flex items-center justify-center">
          {url ? (
            <img src={url} alt="thumbnail" className="w-full h-full object-cover" />
          ) : (
            <Newspaper size={20} className="text-gray-400" />
          )}
        </div>
      ),
    },
    {
      title: 'Tiêu đề & Slug',
      key: 'title',
      render: (_: any, r: PostSummary) => (
        <div className="max-w-md">
          <div className="font-bold text-gray-900 text-sm hover:text-purple-600 transition-colors line-clamp-2">
            {r.title}
          </div>
          <div className="text-xs font-mono text-gray-400 mt-0.5 truncate">
            /{r.slug}
          </div>
          {r.summary && (
            <div className="text-xs text-gray-500 mt-1 line-clamp-1 italic">
              {r.summary}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Danh mục',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => renderCategoryBadge(cat),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (st: string, r: PostSummary) => (
        <div className="space-y-1">
          {st === 'PUBLISHED' ? (
            <Tag color="success" className="font-bold flex items-center gap-1 w-fit">
              <CheckCircle size={12} /> Đã xuất bản
            </Tag>
          ) : (
            <Tag color="default" className="font-bold flex items-center gap-1 w-fit">
              <Clock size={12} /> Bản nháp
            </Tag>
          )}
          {r.isFeatured && (
            <Tag color="gold" className="font-bold flex items-center gap-1 text-[11px] w-fit">
              <Sparkles size={11} /> Nổi bật Home
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Lượt xem',
      dataIndex: 'viewCount',
      key: 'viewCount',
      render: (vc: number) => (
        <span className="font-bold text-gray-700 flex items-center gap-1 text-xs">
          <Eye size={13} className="text-gray-400" /> {Number(vc || 0).toLocaleString('vi-VN')}
        </span>
      ),
    },
    {
      title: 'Ngày đăng / Tác giả',
      key: 'author',
      render: (_: any, r: PostSummary) => (
        <div className="text-xs space-y-0.5">
          <div className="font-semibold text-gray-800">{r.authorName || 'Ban Quản Trị'}</div>
          <div className="text-gray-400 flex items-center gap-1">
            <Calendar size={11} />
            {r.publishedAt ? new Date(r.publishedAt).toLocaleDateString('vi-VN') : new Date(r.createdAt).toLocaleDateString('vi-VN')}
          </div>
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: any, r: PostSummary) => (
        <Space>
          <Tooltip title="Xem trên Trang Chủ">
            <Button
              type="text"
              size="small"
              icon={<ExternalLink size={15} />}
              onClick={() => window.open(`/posts/${r.slug}`, '_blank')}
            />
          </Tooltip>
          <Tooltip title="Chỉnh sửa bài viết">
            <Button
              type="text"
              size="small"
              icon={<Edit2 size={15} className="text-blue-600" />}
              onClick={() => handleOpenEdit(r)}
            />
          </Tooltip>
          <Popconfirm
            title="Xác nhận xóa bài viết này?"
            description="Thao tác này không thể khôi phục!"
            onConfirm={() => handleDelete(r.id)}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Tooltip title="Xóa bài viết">
              <Button
                type="text"
                size="small"
                danger
                icon={<Trash2 size={15} />}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-purple-700 uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse"></span>
            Hệ Thống Quản Lý Nội Dung & Tin Tức Trang Chủ
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2.5">
            <Newspaper className="text-purple-600" size={30} />
            Quản Lý Bài Viết, Chính Sách & Tin Tức Doanh Nghiệp
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Đăng tải và quản lý các bài viết tin tức, thông báo chính sách, ưu đãi khuyến mãi hiển thị trên trang chủ Rikkei Post.
          </p>
        </div>

        <Space wrap>
          <Button icon={<RefreshCw size={15} />} onClick={loadPosts} loading={loading} className="rounded-xl h-10 font-medium">
            Làm mới
          </Button>

          <Button
            type="primary"
            icon={<Plus size={16} />}
            onClick={handleOpenCreate}
            className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-5 shadow-sm"
          >
            + Viết Bài Mới
          </Button>
        </Space>
      </div>

      {/* Filter Card */}
      <Card className="rounded-2xl border-gray-200 shadow-xs p-1">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Tìm kiếm tiêu đề, tóm tắt..."
              prefix={<Search size={15} className="text-gray-400" />}
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              onPressEnter={handleSearch}
              allowClear
              className="w-72 rounded-xl"
            />
            <Button onClick={handleSearch} className="rounded-xl font-medium">
              Tìm kiếm
            </Button>

            <Select
              value={selectedCategory}
              onChange={val => {
                setSelectedCategory(val);
                setPage(1);
              }}
              className="w-56"
              options={[
                { label: 'Tất cả danh mục', value: 'ALL' },
                { label: '📰 Tin tức & Sự kiện', value: 'NEWS' },
                { label: '📜 Chính sách & Quy định', value: 'POLICY' },
                { label: '🎁 Khuyến mãi & Ưu đãi', value: 'PROMOTION' },
                { label: '📖 Cẩm nang gửi hàng', value: 'GUIDE' },
              ]}
            />

            <Select
              value={selectedStatus}
              onChange={val => {
                setSelectedStatus(val);
                setPage(1);
              }}
              className="w-44"
              options={[
                { label: 'Tất cả trạng thái', value: 'ALL' },
                { label: '✅ Đã xuất bản', value: 'PUBLISHED' },
                { label: '⏳ Bản nháp', value: 'DRAFT' },
              ]}
            />
          </div>

          <div className="text-xs font-semibold text-gray-500">
            Tổng cộng: <b className="text-purple-700">{total}</b> bài viết
          </div>
        </div>

        <Table
          dataSource={posts}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            current: page,
            pageSize,
            total,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
            showSizeChanger: true,
          }}
          className="rounded-xl overflow-hidden"
        />
      </Card>

      {/* Modal Soạn thảo Bài viết tích hợp CKEditor 5 */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-lg font-black text-gray-900 border-b pb-3">
            <Newspaper className="text-purple-600" size={22} />
            {editingPost ? 'Chỉnh Sửa Bài Viết' : 'Soạn Thảo Bài Viết Mới Cho Trang Chủ'}
          </div>
        }
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
        destroyOnClose
        width={900}
        className="top-6"
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
          className="mt-4 space-y-3"
          disabled={formLoading}
        >
          <Form.Item
            name="title"
            label={<span className="font-bold text-gray-700">Tiêu đề bài viết</span>}
            rules={[{ required: true, message: 'Vui lòng nhập tiêu đề bài viết' }]}
          >
            <Input placeholder="Ví dụ: Rikkei Post mở rộng mạng lưới 63 tỉnh thành..." size="large" className="rounded-xl font-bold" />
          </Form.Item>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Form.Item
              name="category"
              label={<span className="font-bold text-gray-700">Chuyên mục</span>}
              rules={[{ required: true, message: 'Chọn danh mục' }]}
            >
              <Select
                size="large"
                options={[
                  { label: '📰 Tin tức & Sự kiện', value: 'NEWS' },
                  { label: '📜 Chính sách & Quy định', value: 'POLICY' },
                  { label: '🎁 Khuyến mãi & Ưu đãi', value: 'PROMOTION' },
                  { label: '📖 Cẩm nang gửi hàng', value: 'GUIDE' },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="status"
              label={<span className="font-bold text-gray-700">Trạng thái xuất bản</span>}
              rules={[{ required: true, message: 'Chọn trạng thái' }]}
            >
              <Select
                size="large"
                options={[
                  { label: '✅ Xuất bản ngay lên Trang Chủ', value: 'PUBLISHED' },
                  { label: '⏳ Lưu bản nháp (DRAFT)', value: 'DRAFT' },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="isFeatured"
              label={<span className="font-bold text-gray-700">Ghim nổi bật Trang Chủ?</span>}
              valuePropName="checked"
            >
              <Switch checkedChildren="Nổi bật" unCheckedChildren="Thường" />
            </Form.Item>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Form.Item
              name="slug"
              label={<span className="font-bold text-gray-700">Đường dẫn tĩnh (Slug URL)</span>}
              extra="Để trống hệ thống sẽ tự động tạo slug từ tiêu đề"
            >
              <Input placeholder="tu-dong-tao-slug" className="font-mono text-xs rounded-xl" />
            </Form.Item>

            <Form.Item
              name="thumbnailUrl"
              label={<span className="font-bold text-gray-700">Link ảnh đại diện (Thumbnail URL)</span>}
            >
              <Input placeholder="https://images.unsplash.com/..." className="rounded-xl" />
            </Form.Item>
          </div>

          <Form.Item
            name="summary"
            label={<span className="font-bold text-gray-700">Đoạn tóm tắt ngắn (Lead / Teaser)</span>}
          >
            <Input.TextArea
              rows={2}
              placeholder="Tóm tắt ngắn gọn nội dung bài viết (hiển thị trên thẻ card trang chủ)..."
              maxLength={1000}
              showCount
              className="rounded-xl"
            />
          </Form.Item>

          <Form.Item
            name="content"
            label={
              <div className="flex items-center justify-between w-full">
                <span className="font-bold text-gray-700">Nội dung chi tiết bài viết (Trình soạn thảo CKEditor 5)</span>
                <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                  ✨ Hỗ trợ Tiêu đề, Định dạng, Bảng, Trích dẫn & Danh sách
                </span>
              </div>
            }
            rules={[{ required: true, message: 'Vui lòng nhập nội dung bài viết' }]}
          >
            <CkeditorField placeholder="Bắt đầu soạn thảo nội dung phong phú cho bài viết tại đây..." />
          </Form.Item>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-100">
            <Button onClick={() => setIsModalOpen(false)} className="rounded-xl h-10 px-5">
              Hủy bỏ
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={formLoading}
              className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-6 shadow-sm"
            >
              {editingPost ? 'Lưu Thay Đổi' : 'Đăng Bài Viết'}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
};
