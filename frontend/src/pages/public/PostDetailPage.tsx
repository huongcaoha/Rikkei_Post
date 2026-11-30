import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Button, Tag, Spin, Breadcrumb, Row, Col, Card } from 'antd';
import {
  Calendar,
  Eye,
  User,
  ArrowLeft,
  Share2,
  PhoneCall,
  ShieldCheck,
  Truck,
  Newspaper,
  BookOpen,
} from 'lucide-react';
import { postApi } from '../../api/post';
import { Post, PostSummary } from '../../types';
import { AiChatWidget } from '../../components/ai/AiChatWidget';

export const PostDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState<boolean>(true);
  const [post, setPost] = useState<Post | null>(null);
  const [relatedPosts, setRelatedPosts] = useState<PostSummary[]>([]);

  useEffect(() => {
    if (!slug) return;
    const fetchPost = async () => {
      setLoading(true);
      try {
        const res = await postApi.getPublicPostBySlug(slug);
        setPost(res.data);

        // Lấy thêm bài viết liên quan
        const latestRes = await postApi.getLatestNews();
        setRelatedPosts((latestRes.data || []).filter(p => p.slug !== slug).slice(0, 5));
      } catch (err) {
        console.error('Không tìm thấy bài viết', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPost();
    window.scrollTo(0, 0);
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
        <Spin size="large" />
        <span className="text-gray-500 font-medium text-sm">Đang tải nội dung bài viết...</span>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
          <Newspaper size={32} />
        </div>
        <h2 className="text-2xl font-black text-gray-800">Bài viết không tồn tại</h2>
        <p className="text-gray-500 mt-2 mb-6">Bài viết có thể đã bị gỡ hoặc đường dẫn không chính xác.</p>
        <Button type="primary" onClick={() => navigate('/home')} className="bg-red-600 font-bold rounded-xl h-10 px-6">
          Trở về Trang Chủ
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-gray-50/50 min-h-screen py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Breadcrumb & Navigation */}
        <div className="flex items-center justify-between">
          <Breadcrumb
            items={[
              { title: <Link to="/home" className="text-gray-500 hover:text-red-600">Trang chủ</Link> },
              { title: <Link to="/home#tin-tuc" className="text-gray-500 hover:text-red-600">Tin tức & Chính sách</Link> },
              { title: <span className="text-gray-800 font-medium truncate max-w-xs">{post.title}</span> },
            ]}
          />
          <Button
            type="text"
            icon={<ArrowLeft size={16} />}
            onClick={() => navigate(-1)}
            className="text-gray-600 hover:text-red-600 font-medium"
          >
            Quay lại
          </Button>
        </div>

        <Row gutter={[24, 24]}>
          {/* Main Article Body */}
          <Col xs={24} lg={16}>
            <article className="bg-white p-6 sm:p-10 rounded-3xl border border-gray-200/80 shadow-xs space-y-6">
              {/* Category & Metadata */}
              <div className="flex flex-wrap items-center gap-3">
                <Tag color="red" className="font-bold text-xs py-0.5 px-3 rounded-full">
                  {post.categoryName || post.category}
                </Tag>
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <Calendar size={13} />
                  {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  }) : new Date(post.createdAt).toLocaleDateString('vi-VN')}
                </span>
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <Eye size={13} />
                  {Number(post.viewCount || 0).toLocaleString('vi-VN')} lượt xem
                </span>
                <span className="text-xs text-gray-500 flex items-center gap-1 font-medium ml-auto">
                  <User size={13} />
                  {post.authorName || 'Rikkei Post'}
                </span>
              </div>

              {/* Title */}
              <h1 className="text-2xl sm:text-3xl font-black text-gray-950 leading-tight">
                {post.title}
              </h1>

              {/* Summary Lead */}
              {post.summary && (
                <div className="p-4 rounded-2xl bg-gray-50 border-l-4 border-red-600 text-gray-700 font-medium text-sm sm:text-base leading-relaxed italic">
                  {post.summary}
                </div>
              )}

              {/* Thumbnail Image */}
              {post.thumbnailUrl && (
                <div className="rounded-2xl overflow-hidden border border-gray-100 shadow-xs max-h-96">
                  <img src={post.thumbnailUrl} alt={post.title} className="w-full h-full object-cover" />
                </div>
              )}

              {/* Rich Content Rendered from CKEditor 5 */}
              <div
                className="prose prose-red max-w-none text-gray-800 leading-relaxed text-sm sm:text-base space-y-4 pt-2"
                dangerouslySetInnerHTML={{ __html: post.content }}
              />

              {/* Share & Tags Footer */}
              <div className="pt-6 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gray-700">Chuyên mục:</span>
                  <Tag className="rounded-md">{post.categoryName || post.category}</Tag>
                </div>
                <Button
                  icon={<Share2 size={14} />}
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    alert('Đã sao chép link bài viết vào clipboard!');
                  }}
                  className="rounded-xl font-medium"
                >
                  Chia sẻ bài viết
                </Button>
              </div>
            </article>
          </Col>

          {/* Sidebar */}
          <Col xs={24} lg={8}>
            <div className="space-y-6 sticky top-6">
              {/* Hotlines Card */}
              <div className="bg-gradient-to-br from-red-600 to-red-700 text-white p-6 rounded-3xl shadow-md">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-200">
                  <PhoneCall size={16} />
                  <span>Tổng Đài Chăm Sóc Khách Hàng</span>
                </div>
                <div className="text-3xl font-black mt-2">1900 6868</div>
                <p className="text-xs text-red-100 mt-2 leading-relaxed">
                  Đội ngũ CSKH Rikkei Post sẵn sàng tư vấn cước phí, hỗ trợ xử lý khiếu nại và tra cứu đơn hàng 24/7.
                </p>
                <div className="mt-4 pt-4 border-t border-red-500/50 flex items-center justify-between text-xs">
                  <span>Email: cskh@rikkeipost.vn</span>
                  <Link to="/home#lien-he" className="text-white underline font-bold">
                    Liên hệ
                  </Link>
                </div>
              </div>

              {/* Related Articles Card */}
              <Card className="rounded-3xl border-gray-200/80 shadow-xs p-2">
                <div className="font-bold text-gray-900 text-base mb-4 flex items-center gap-2">
                  <BookOpen size={18} className="text-red-600" />
                  <span>Bài Viết & Tin Tức Mới</span>
                </div>

                <div className="space-y-3">
                  {relatedPosts.map(item => (
                    <Link
                      key={item.id}
                      to={`/posts/${item.slug}`}
                      className="group block p-2 rounded-xl hover:bg-gray-50 transition-colors"
                    >
                      <div className="font-bold text-gray-900 text-xs sm:text-sm group-hover:text-red-600 transition-colors line-clamp-2">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-gray-400 mt-1 flex items-center gap-2">
                        <span>{item.categoryName}</span>
                        <span>•</span>
                        <span>{item.publishedAt ? new Date(item.publishedAt).toLocaleDateString('vi-VN') : ''}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>

              {/* Quick Actions */}
              <div className="bg-white p-5 rounded-3xl border border-gray-200/80 shadow-xs space-y-3">
                <div className="font-bold text-gray-900 text-sm flex items-center gap-2">
                  <Truck size={17} className="text-purple-600" />
                  <span>Dịch Vụ Bưu Chính Rikkei Post</span>
                </div>
                <Button
                  block
                  type="primary"
                  onClick={() => navigate('/login')}
                  className="bg-red-600 hover:bg-red-700 font-bold rounded-xl h-10 shadow-xs"
                >
                  Đăng Nhập Gửi Hàng
                </Button>
                <Button
                  block
                  onClick={() => navigate('/track')}
                  className="rounded-xl h-10 font-bold"
                >
                  Tra Cứu Vận Đơn
                </Button>
              </div>
            </div>
          </Col>
        </Row>
      </div>

      {/* Trợ lý AI CSKH trên trang chi tiết bài viết */}
      <AiChatWidget />
    </div>
  );
};
