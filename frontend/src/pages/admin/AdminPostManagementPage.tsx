import React, { useState, useEffect, useRef } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import {
  Card,
  Table,
  Button,
  Input,
  Select,
  DatePicker,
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
  UploadCloud,
  Image as ImageIcon,
} from 'lucide-react';
import { postApi } from '../../api/post';
import { Post, PostSummary } from '../../types';
import { CkeditorField } from '../../components/CkeditorField';

export const AdminPostManagementPage: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [total, setTotal] = useState<number>(0);

  // Filters & query (nguồn chân lý duy nhất tránh double-fetch hoặc bỏ sót reload)
  const [keyword, setKeyword] = useState<string>('');
  const [appliedQuery, setAppliedQuery] = useState<{
    page: number;
    pageSize: number;
    keyword: string;
    category: string;
    status: string;
    dateRange: [Dayjs | null, Dayjs | null] | null;
    tick: number;
  }>({
    page: 1,
    pageSize: 10,
    keyword: '',
    category: 'ALL',
    status: 'ALL',
    dateRange: null,
    tick: 0,
  });

  // Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [formLoading, setFormLoading] = useState<boolean>(false);
  const [uploadingThumb, setUploadingThumb] = useState<boolean>(false);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [existingThumbnailUrl, setExistingThumbnailUrl] = useState<string>('');
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState<string>('');
  const [contentError, setContentError] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const [form] = Form.useForm();

  const clearSelectedImage = (clearExisting: boolean = false) => {
    setLocalPreviewUrl(null);
    setSelectedImageFile(null);
    if (clearExisting) {
      setExistingThumbnailUrl('');
    }
  };

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const loadPosts = async (query = appliedQuery) => {
    setLoading(true);
    try {
      const res = await postApi.getAdminPosts({
        keyword: query.keyword.trim() || undefined,
        category: query.category !== 'ALL' ? query.category : undefined,
        status: query.status !== 'ALL' ? query.status : undefined,
        startDate: query.dateRange?.[0] ? query.dateRange[0].format('YYYY-MM-DD') : undefined,
        endDate: query.dateRange?.[1] ? query.dateRange[1].format('YYYY-MM-DD') : undefined,
        page: Math.max(0, query.page - 1),
        size: query.pageSize,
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
    loadPosts(appliedQuery);
  }, [appliedQuery]);

  const triggerReload = () => {
    setAppliedQuery((prev) => ({ ...prev, tick: prev.tick + 1 }));
  };

  const handleSearch = () => {
    setAppliedQuery((prev) => ({ ...prev, keyword, page: 1, tick: prev.tick + 1 }));
  };

  const handleResetFilters = () => {
    setKeyword('');
    setAppliedQuery((prev) => ({
      ...prev,
      page: 1,
      keyword: '',
      category: 'ALL',
      status: 'ALL',
      dateRange: null,
      tick: prev.tick + 1,
    }));
  };

  const handleCloseModal = () => {
    clearSelectedImage(true);
    setThumbnailError(null);
    setContentError(null);
    setEditorContent('');
    setEditingPost(null);
    setIsModalOpen(false);
  };

  const handleOpenCreate = () => {
    setEditingPost(null);
    clearSelectedImage(true);
    setThumbnailError(null);
    setContentError(null);
    setEditorContent('');
    form.resetFields();
    form.setFieldsValue({
      status: 'PUBLISHED',
      category: 'NEWS',
      isFeatured: false,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = async (record: PostSummary) => {
    clearSelectedImage(true);
    setThumbnailError(null);
    setContentError(null);
    setEditorContent('');
    form.resetFields();
    setFormLoading(true);
    try {
      const res = await postApi.getPostById(record.id);
      setEditingPost(res.data);
      setExistingThumbnailUrl(res.data.thumbnailUrl || '');
      setEditorContent(res.data.content || '');
      form.setFieldsValue({
        title: res.data.title,
        slug: res.data.slug,
        category: res.data.category,
        status: res.data.status,
        isFeatured: res.data.isFeatured,
        summary: res.data.summary,
      });
      setIsModalOpen(true);
    } catch (err) {
      message.error('Không thể lấy chi tiết bài viết');
      setIsModalOpen(false);
    } finally {
      setFormLoading(false);
    }
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

    if (!allowedTypes.includes(file.type.toLowerCase()) && !allowedExts.includes(ext)) {
      message.error('Định dạng file không hỗ trợ! Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      message.error('Dung lượng ảnh tối đa 10MB!');
      return;
    }

    const preview = URL.createObjectURL(file);
    setLocalPreviewUrl(preview);
    setSelectedImageFile(file);
    setThumbnailError(null);
  };

  const handleSave = async (values: any) => {
    if (!selectedImageFile && !existingThumbnailUrl) {
      setThumbnailError('Vui lòng tải lên ảnh đại diện cho bài viết!');
      message.warning('Vui lòng chọn tải lên ảnh đại diện cho bài viết!');
      return;
    }

    const strippedContent = editorContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    const hasMedia = /<(img|table|iframe|video)\b/i.test(editorContent);
    if (!strippedContent && !hasMedia) {
      setContentError('Vui lòng nhập nội dung bài viết');
      message.warning('Vui lòng nhập nội dung chi tiết bài viết!');
      return;
    }
    setContentError(null);

    setFormLoading(true);
    try {
      let finalThumbnailUrl = existingThumbnailUrl;

      if (selectedImageFile) {
        setUploadingThumb(true);
        const uploadRes = await postApi.uploadPostImage(selectedImageFile);
        const uploadedUrl = uploadRes?.data?.url;
        if (!uploadedUrl) {
          throw new Error('Không nhận được đường dẫn ảnh từ Cloudinary!');
        }
        finalThumbnailUrl = uploadedUrl;
        setUploadingThumb(false);
      }

      const payload = {
        ...values,
        content: editorContent,
        thumbnailUrl: finalThumbnailUrl,
      };

      if (editingPost) {
        const updateRes = await postApi.updatePost(editingPost.id, payload);
        if (!updateRes?.data?.id) {
          throw new Error(updateRes?.message || 'Cập nhật bài viết thất bại');
        }
        message.success('Cập nhật bài viết thành công!');
        handleCloseModal();
        triggerReload();
      } else {
        const createRes = await postApi.createPost(payload);
        if (!createRes?.data?.id) {
          throw new Error(createRes?.message || 'Tạo bài viết thất bại');
        }
        message.success('Đã tải ảnh lên Cloudinary và đăng bài viết thành công!');
        handleCloseModal();
        handleResetFilters();
      }
    } catch (err: any) {
      message.error(err.response?.data?.message || err.message || 'Lưu bài viết thất bại');
    } finally {
      setUploadingThumb(false);
      setFormLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await postApi.deletePost(id);
      message.success('Đã xóa bài viết thành công!');
      setAppliedQuery((prev) => ({
        ...prev,
        page: posts.length === 1 && prev.page > 1 ? prev.page - 1 : prev.page,
        tick: prev.tick + 1,
      }));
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
      title: 'Ảnh',
      dataIndex: 'thumbnailUrl',
      key: 'thumbnail',
      width: 90,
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
      width: 280,
      render: (_: any, r: PostSummary) => (
        <div className="w-[260px] overflow-hidden">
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
      width: 170,
      render: (cat: string) => renderCategoryBadge(cat),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 135,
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
      width: 90,
      render: (vc: number) => (
        <span className="font-bold text-gray-700 flex items-center gap-1 text-xs">
          <Eye size={13} className="text-gray-400" /> {Number(vc || 0).toLocaleString('vi-VN')}
        </span>
      ),
    },
    {
      title: 'Ngày đăng / Tác giả',
      key: 'author',
      width: 150,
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
      fixed: 'right' as const,
      width: 195,
      render: (_: any, r: PostSummary) => (
        <Space size={4} wrap={false}>
          <Tooltip title="Xem trên Trang Chủ">
            <Button
              type="text"
              size="small"
              icon={<ExternalLink size={14} />}
              onClick={() => window.open(`/posts/${r.slug}`, '_blank')}
            />
          </Tooltip>
          <Button
            type="default"
            size="small"
            icon={<Edit2 size={13} className="text-blue-600" />}
            onClick={() => handleOpenEdit(r)}
            className="text-blue-600 border-blue-200 hover:border-blue-400 font-medium text-xs px-2"
          >
            Sửa
          </Button>
          <Popconfirm
            title="Xác nhận xóa bài viết này?"
            description="Thao tác này không thể khôi phục!"
            onConfirm={() => handleDelete(r.id)}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Button
              type="default"
              size="small"
              danger
              icon={<Trash2 size={13} />}
              className="font-medium text-xs px-2"
            >
              Xóa
            </Button>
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
          <Button icon={<RefreshCw size={15} />} onClick={triggerReload} loading={loading} className="rounded-xl h-10 font-medium">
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
              onChange={e => {
                const val = e.target.value;
                setKeyword(val);
                if (!val && appliedQuery.keyword) {
                  setAppliedQuery((prev) => ({ ...prev, keyword: '', page: 1, tick: prev.tick + 1 }));
                }
              }}
              onPressEnter={handleSearch}
              allowClear
              className="w-72 rounded-xl"
            />
            <Button onClick={handleSearch} className="rounded-xl font-medium">
              Tìm kiếm
            </Button>

            <Select
              value={appliedQuery.category}
              onChange={val => setAppliedQuery((prev) => ({ ...prev, category: val, page: 1 }))}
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
              value={appliedQuery.status}
              onChange={val => setAppliedQuery((prev) => ({ ...prev, status: val, page: 1 }))}
              className="w-44"
              options={[
                { label: 'Tất cả trạng thái', value: 'ALL' },
                { label: '✅ Đã xuất bản', value: 'PUBLISHED' },
                { label: '⏳ Bản nháp', value: 'DRAFT' },
              ]}
            />

            <DatePicker.RangePicker
              value={appliedQuery.dateRange}
              onChange={val =>
                setAppliedQuery((prev) => ({
                  ...prev,
                  dateRange: (val as [Dayjs | null, Dayjs | null] | null) || null,
                  page: 1,
                }))
              }
              format="DD/MM/YYYY"
              placeholder={['Từ ngày tạo', 'Đến ngày tạo']}
              allowClear
              className="rounded-xl"
            />

            {(keyword || appliedQuery.keyword || appliedQuery.category !== 'ALL' || appliedQuery.status !== 'ALL' || appliedQuery.dateRange) && (
              <Button onClick={handleResetFilters} className="rounded-xl font-medium">
                Xóa bộ lọc
              </Button>
            )}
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
          scroll={{ x: 1110 }}
          pagination={{
            current: appliedQuery.page,
            pageSize: appliedQuery.pageSize,
            total,
            onChange: (p, ps) =>
              setAppliedQuery((prev) => ({ ...prev, page: p, pageSize: ps })),
            showSizeChanger: true,
          }}
          className="rounded-xl"
        />
      </Card>

      {/* Modal Soạn thảo Bài viết tích hợp CKEditor 5 chuẩn CVHT */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-lg font-black text-gray-900 border-b pb-3">
            <Newspaper className="text-purple-600" size={22} />
            {editingPost ? 'Chỉnh Sửa Bài Viết' : 'Soạn Thảo Bài Viết Mới Cho Trang Chủ'}
          </div>
        }
        open={isModalOpen}
        onCancel={handleCloseModal}
        footer={null}
        destroyOnHidden
        maskClosable={false}
        width={920}
        className="top-6"
      >
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
        >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
          className="mt-4 space-y-3"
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Form.Item
              name="slug"
              label={<span className="font-bold text-gray-700">Đường dẫn tĩnh (Slug URL)</span>}
              extra="Để trống hệ thống sẽ tự động tạo slug từ tiêu đề"
            >
              <Input placeholder="tu-dong-tao-slug" className="font-mono text-xs rounded-xl" />
            </Form.Item>

            <Form.Item
              required
              label={<span className="font-bold text-gray-700">Ảnh đại diện bài viết (Bắt buộc tải lên)</span>}
              validateStatus={thumbnailError ? 'error' : undefined}
              help={
                thumbnailError ||
                'Chọn ảnh từ máy tính để xem trước. Khi bấm Tạo / Lưu bài viết, ảnh sẽ được tự động tải lên Cloudinary.'
              }
            >
              <div className="space-y-2.5">
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleCoverFileChange}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    htmlType="button"
                    icon={<UploadCloud size={15} />}
                    onClick={() => coverFileInputRef.current?.click()}
                    disabled={formLoading}
                    className="rounded-xl font-semibold border-purple-300 text-purple-700 hover:border-purple-500 hover:bg-purple-50"
                  >
                    {localPreviewUrl || existingThumbnailUrl ? 'Chọn ảnh đại diện khác' : 'Chọn ảnh tải lên (Bắt buộc)'}
                  </Button>

                  {(localPreviewUrl || existingThumbnailUrl) && (
                    <Button
                      htmlType="button"
                      size="small"
                      danger
                      type="text"
                      onClick={() => clearSelectedImage(true)}
                    >
                      Xóa ảnh
                    </Button>
                  )}
                </div>

                {(localPreviewUrl || existingThumbnailUrl) ? (
                  <div className="space-y-1.5">
                    <div className="relative w-full h-40 rounded-xl overflow-hidden border border-purple-200 bg-gray-50 shadow-xs">
                      <img
                        src={localPreviewUrl || existingThumbnailUrl}
                        alt="Thumbnail preview"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 left-2">
                        {localPreviewUrl ? (
                          <Tag color="purple" className="font-semibold m-0 shadow-xs">
                            📷 Xem trước cục bộ — sẽ lưu lên Cloudinary khi bấm {editingPost ? 'Lưu' : 'Đăng bài'}
                          </Tag>
                        ) : (
                          <Tag color="green" className="font-semibold m-0 shadow-xs">
                            ☁️ Ảnh đã lưu trên Cloudinary
                          </Tag>
                        )}
                      </div>
                    </div>
                    {selectedImageFile && (
                      <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                        <ImageIcon size={12} className="text-purple-600" />
                        <span className="truncate font-medium">{selectedImageFile.name}</span>
                        <span>({(selectedImageFile.size / 1024).toFixed(1)} KB)</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full h-28 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50/70 flex flex-col items-center justify-center text-xs text-gray-400 px-4 text-center">
                    <ImageIcon size={24} className="text-gray-300 mb-1" />
                    <span>Chưa chọn ảnh đại diện (Bắt buộc JPG, PNG, WEBP, GIF ≤ 10MB)</span>
                  </div>
                )}
              </div>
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
            required
            label={
              <div className="flex items-center justify-between w-full">
                <span className="font-bold text-gray-700">Nội dung chi tiết bài viết (Trình soạn thảo CKEditor 5)</span>
                <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                  ✨ Hỗ trợ Tiêu đề, Định dạng, Bảng, Trích dẫn & Chèn ảnh
                </span>
              </div>
            }
            validateStatus={contentError ? 'error' : undefined}
            help={contentError}
          >
            <CkeditorField
              key={editingPost ? `post-editor-${editingPost.id}` : 'post-editor-create'}
              value={editorContent}
              onChange={(content) => {
                setEditorContent(content);
                if (contentError) setContentError(null);
              }}
              placeholder="Bắt đầu soạn thảo nội dung phong phú cho bài viết tại đây..."
              minHeight={300}
            />
          </Form.Item>

          <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-100">
            <Button htmlType="button" onClick={handleCloseModal} className="rounded-xl h-10 px-5">
              Hủy bỏ
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={formLoading || uploadingThumb}
              className="bg-purple-600 hover:bg-purple-700 font-bold rounded-xl h-10 px-6 shadow-sm"
            >
              {uploadingThumb
                ? 'Đang lưu ảnh lên Cloudinary...'
                : editingPost
                  ? 'Lưu Thay Đổi'
                  : 'Đăng Bài Viết'}
            </Button>
          </div>
        </Form>
        </div>
      </Modal>
    </div>
  );
};
