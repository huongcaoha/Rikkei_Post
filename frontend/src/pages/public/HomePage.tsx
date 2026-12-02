import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button, Input, Card, Row, Col, Tag, Tabs, message } from 'antd';
import {
  Truck,
  Search,
  ShieldCheck,
  Zap,
  PhoneCall,
  Mail,
  MapPin,
  Clock,
  ArrowRight,
  Package,
  Boxes,
  CheckCircle2,
  Calendar,
  Eye,
  LogIn,
  UserPlus,
  Building2,
  Send,
  Sparkles,
  Newspaper,
  BookOpen,
  Award,
} from 'lucide-react';
import { postApi } from '../../api/post';
import { PostSummary } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { AiChatWidget } from '../../components/ai/AiChatWidget';
import logoRikkeiPost from '../../assets/logo_rikkei_post.png';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [trackingCode, setTrackingCode] = useState<string>('');
  const [featuredPosts, setFeaturedPosts] = useState<PostSummary[]>([]);
  const [policyPosts, setPolicyPosts] = useState<PostSummary[]>([]);
  const [allPosts, setAllPosts] = useState<PostSummary[]>([]);
  const [activeCategoryTab, setActiveCategoryTab] = useState<string>('ALL');
  const [postsLoading, setPostsLoading] = useState<boolean>(false);

  // Form liên hệ
  const [contactName, setContactName] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [contactMessage, setContactMessage] = useState<string>('');
  const [contactSent, setContactSent] = useState<boolean>(false);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);

  useEffect(() => {
    loadHomeData();
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const loadHomeData = async () => {
    setPostsLoading(true);
    try {
      const [featuredRes, policyRes, allRes] = await Promise.all([
        postApi.getFeaturedPosts(),
        postApi.getPolicyPosts(),
        postApi.getPublicPosts({ page: 0, size: 16 }),
      ]);
      setFeaturedPosts(featuredRes.data || []);
      setPolicyPosts(policyRes.data || []);
      setAllPosts(allRes.data?.items || []);
    } catch (err) {
      console.error('Lỗi tải dữ liệu trang chủ', err);
    } finally {
      setPostsLoading(false);
    }
  };

  const handleTrackOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingCode.trim()) {
      message.warning('Vui lòng nhập mã vận đơn để tra cứu!');
      return;
    }
    navigate(`/track/${trackingCode.trim().toUpperCase()}`);
  };

  const handleSendContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName || !contactPhone) {
      message.warning('Vui lòng điền họ tên và số điện thoại liên hệ!');
      return;
    }
    setContactSent(true);
    message.success('Cảm ơn bạn! Đội ngũ tư vấn Rikkei Post sẽ liên hệ lại trong vòng 15 phút.');
  };

  const filteredPosts = activeCategoryTab === 'ALL'
    ? allPosts
    : allPosts.filter(p => p.category === activeCategoryTab);

  return (
    <div className="min-h-screen bg-white font-sans text-gray-900 selection:bg-red-500 selection:text-white">
      {/* 1. Header Navigation (Fixed & Floating on Scroll) */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isScrolled
            ? 'bg-white/95 backdrop-blur-md border-b border-gray-200/90 shadow-lg shadow-gray-900/5'
            : 'bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-sm'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          {/* Brand Logo */}
          <Link to="/home" className="flex items-center group shrink-0">
            <img
              src={logoRikkeiPost}
              alt="Rikkei Post - Kết nối mọi hành trình"
              className="h-14 sm:h-16 w-auto object-contain group-hover:scale-105 transition-transform"
            />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-gray-700">
            <a href="#ve-chung-toi" className="hover:text-red-600 transition-colors">Về Chúng Tôi</a>
            <a href="#dich-vu" className="hover:text-red-600 transition-colors">Dịch Vụ</a>
            <a href="#chinh-sach" className="hover:text-red-600 transition-colors">Chính Sách</a>
            <a href="#tin-tuc" className="hover:text-red-600 transition-colors">Tin Tức & Bài Viết</a>
            <a href="#lien-he" className="hover:text-red-600 transition-colors">Mạng Lưới & Liên Hệ</a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-2.5">
            <Button
              icon={<Search size={15} />}
              onClick={() => navigate('/track')}
              className="hidden sm:inline-flex rounded-xl font-bold border-gray-200 h-10 px-4 hover:border-red-500 hover:text-red-600"
            >
              Tra Cứu Vận Đơn
            </Button>

            {user ? (
              <Button
                type="primary"
                onClick={() => navigate('/dashboard')}
                className="bg-red-600 hover:bg-red-700 font-bold rounded-xl h-10 px-5 shadow-sm"
              >
                Vào Hệ Thống
              </Button>
            ) : (
              <>
                <Button
                  icon={<LogIn size={15} />}
                  onClick={() => navigate('/login')}
                  className="rounded-xl font-bold h-10 px-4"
                >
                  Đăng Nhập
                </Button>
                <Button
                  type="primary"
                  icon={<UserPlus size={15} />}
                  onClick={() => navigate('/register')}
                  className="hidden sm:inline-flex bg-red-600 hover:bg-red-700 font-bold rounded-xl h-10 px-4 shadow-sm"
                >
                  Mở Tài Khoản
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <div className="h-20" aria-hidden="true" />

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-red-50/60 via-white to-gray-50 py-16 lg:py-24 border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Content */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 bg-red-100/80 text-red-700 text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wider">
                <Sparkles size={14} className="text-red-600 animate-pulse" />
                Tiên Phong Logistics Số Hóa & Trí Tuệ Nhân Tạo
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-gray-950 tracking-tight leading-[1.15]">
                Hệ Thống Chuyển Phát Nhanh & <span className="text-red-600 underline decoration-red-200 underline-offset-8">Logistics Thông Minh</span>
              </h1>

              <p className="text-gray-600 text-base sm:text-lg leading-relaxed max-w-2xl mx-auto lg:mx-0">
                Mạng lưới bưu cục và trung tâm chia chọn phủ sóng <b>63 tỉnh thành</b>. Tối ưu thời gian giao nhận bằng thuật toán phân tuyến AI, cam kết bồi thường 100% và tổng đài phục vụ 24/7.
              </p>

              {/* Tra cứu vận đơn nhanh ngay Hero */}
              <div className="bg-white p-3 sm:p-4 rounded-3xl border border-gray-200/90 shadow-xl shadow-red-500/5 max-w-xl mx-auto lg:mx-0">
                <form onSubmit={handleTrackOrder} className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="relative w-full flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="text"
                      placeholder="Nhập mã vận đơn (VD: RKP261126926314)..."
                      value={trackingCode}
                      onChange={e => setTrackingCode(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-2xl text-sm font-semibold focus:outline-none focus:border-red-500 focus:bg-white transition-colors"
                    />
                  </div>
                  <Button
                    type="primary"
                    htmlType="submit"
                    className="w-full sm:w-auto bg-red-600 hover:bg-red-700 font-bold rounded-2xl h-12 px-6 shadow-md shadow-red-200 shrink-0 text-sm"
                  >
                    Tra Cứu Ngay
                  </Button>
                </form>
              </div>

              {/* Trust badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-200/60 max-w-2xl mx-auto lg:mx-0">
                <div className="text-left">
                  <div className="text-xl font-black text-gray-950">63/63</div>
                  <div className="text-xs text-gray-500 font-medium">Tỉnh thành kết nối</div>
                </div>
                <div className="text-left">
                  <div className="text-xl font-black text-red-600">99.2%</div>
                  <div className="text-xs text-gray-500 font-medium">Giao đúng cam kết</div>
                </div>
                <div className="text-left">
                  <div className="text-xl font-black text-gray-950">100%</div>
                  <div className="text-xs text-gray-500 font-medium">Bảo hiểm khai giá</div>
                </div>
                <div className="text-left">
                  <div className="text-xl font-black text-gray-950">1900 6868</div>
                  <div className="text-xs text-gray-500 font-medium">Hotline CSKH 24/7</div>
                </div>
              </div>
            </div>

            {/* Right Banner Showcase */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-md lg:max-w-none">
                <div className="rounded-3xl overflow-hidden border-4 border-white shadow-2xl">
                  <img
                    src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1000&q=80"
                    alt="Rikkei Post Smart Hub"
                    className="w-full h-[400px] object-cover"
                  />
                </div>

                {/* Floating Stat Badges */}
                <div className="absolute -bottom-6 -left-6 bg-white p-4 rounded-2xl border border-gray-100 shadow-lg flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <Zap size={22} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 font-semibold uppercase">Tốc độ hỏa tốc</div>
                    <div className="font-black text-gray-900 text-sm">Nội thành 4h - 6h</div>
                  </div>
                </div>

                <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl border border-gray-100 shadow-lg flex items-center gap-3 hidden sm:flex">
                  <div className="w-12 h-12 rounded-xl bg-red-100 text-red-700 flex items-center justify-center font-bold">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 font-semibold uppercase">Đảm bảo hàng hóa</div>
                    <div className="font-black text-gray-900 text-sm">Niêm phong kẹp chì WMS</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Section: Về Chúng Tôi */}
      <section id="ve-chung-toi" className="py-20 bg-white scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
            <div className="text-xs font-bold text-red-600 uppercase tracking-widest">Về Doanh Nghiệp</div>
            <h2 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight">
              Rikkei Post - Đồng Hành Cùng Sự Bứt Phá Của Bạn
            </h2>
            <p className="text-gray-500 text-sm sm:text-base leading-relaxed">
              Thành lập với sứ mệnh cách mạng hóa chuỗi cung ứng logistics tại Việt Nam, Rikkei Post kết hợp nền tảng công nghệ cao và hệ thống vận tải đường trục hiện đại để mang lại giải pháp vận chuyển tin cậy nhất.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-3xl bg-gray-50/80 border border-gray-100 hover:shadow-lg transition-all space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-red-600 text-white flex items-center justify-center shadow-md shadow-red-200">
                <Truck size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Vận Tải Đường Trục & Đội Xe Chuyên Dụng</h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                Hơn 500 xe tải trung chuyển từ 1.5 tấn đến 15 tấn kết nối hàng ngày giữa các Mega Hub Hà Nội - Đà Nẵng - TP.HCM với giám sát hành trình GPS theo thời gian thực.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-gray-50/80 border border-gray-100 hover:shadow-lg transition-all space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-200">
                <Sparkles size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Hệ Thống Phân Loại Hàng Hóa Tự Động (AI)</h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                Ứng dụng băng chuyền chia chọn Cross-Belt và Matrix Sorter công suất 30.000 bưu gửi/giờ, loại bỏ tối đa sai sót thủ công và đẩy nhanh tốc độ đóng bao kẹp chì.
              </p>
            </div>

            <div className="p-8 rounded-3xl bg-gray-50/80 border border-gray-100 hover:shadow-lg transition-all space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-200">
                <ShieldCheck size={28} />
              </div>
              <h3 className="text-xl font-bold text-gray-900">Đối Soát COD Minh Bạch & Bồi Thường 100%</h3>
              <p className="text-gray-600 text-sm leading-relaxed">
                Chi trả tiền thu hộ COD linh hoạt hàng ngày (T+1), hoàn toàn miễn phí cước thu hộ và chính sách đền bù rõ ràng, minh bạch giúp chủ shop an tâm kinh doanh.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Section: Hệ Sinh Thái Dịch Vụ */}
      <section id="dich-vu" className="py-20 bg-gray-50/60 border-t border-b border-gray-100 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
            <div className="text-xs font-bold text-red-600 uppercase tracking-widest">Dịch Vụ Nổi Bật</div>
            <h2 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight">
              Giải Pháp Vận Chuyển Đa Dạng Theo Nhu Cầu
            </h2>
            <p className="text-gray-500 text-sm sm:text-base leading-relaxed">
              Đáp ứng trọn vẹn từ bưu gửi tài liệu hỏa tốc, bưu kiện thương mại điện tử, hàng siêu trường siêu trọng cho đến kho bãi hoàn tất đơn hàng.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs hover:border-red-500 transition-all">
              <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center font-bold mb-4">
                <Zap size={24} />
              </div>
              <h4 className="font-bold text-lg text-gray-900 mb-2">Chuyển Phát Hỏa Tốc</h4>
              <p className="text-xs text-gray-500 leading-relaxed">
                Giao hàng nội thành trong 4h, liên tỉnh qua đường hàng không trong 12h-24h. Ưu tiên xử lý bưu gửi khẩn cấp và tài liệu quan trọng.
              </p>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs hover:border-red-500 transition-all">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold mb-4">
                <Package size={24} />
              </div>
              <h4 className="font-bold text-lg text-gray-900 mb-2">Chuyển Phát Chuẩn TMĐT</h4>
              <p className="text-xs text-gray-500 leading-relaxed">
                Tối ưu chi phí cho các nhà bán hàng Shopee, TikTok Shop, Lazada với dịch vụ thu hộ COD, giao lại 3 lần miễn phí và hoàn hàng an toàn.
              </p>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs hover:border-red-500 transition-all">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold mb-4">
                <Boxes size={24} />
              </div>
              <h4 className="font-bold text-lg text-gray-900 mb-2">Vận Tải Đường Trục & FTL</h4>
              <p className="text-xs text-gray-500 leading-relaxed">
                Vận chuyển nguyên chuyến (FTL) hoặc ghép hàng (LTL) tuyến Bắc - Nam. Đảm bảo lịch trình chạy xe liên tục theo khung giờ cố định.
              </p>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs hover:border-red-500 transition-all">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold mb-4">
                <Building2 size={24} />
              </div>
              <h4 className="font-bold text-lg text-gray-900 mb-2">Kho Hoàn Tất Đơn Hàng</h4>
              <p className="text-xs text-gray-500 leading-relaxed">
                Dịch vụ lưu kho, quản lý tồn kho barcode/QR, đóng gói theo tiêu chuẩn và xuất hàng ngay trong ngày cho các doanh nghiệp bán lẻ.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Section: Chính Sách Công Ty */}
      <section id="chinh-sach" className="py-20 bg-white scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
            <div className="text-xs font-bold text-red-600 uppercase tracking-widest">Cam Kết & Quy Chuẩn</div>
            <h2 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight">
              Chính Sách & Quy Định Vận Hành Của Rikkei Post
            </h2>
            <p className="text-gray-500 text-sm sm:text-base leading-relaxed">
              Mọi quyền lợi và nghĩa vụ của khách hàng đều được cam kết rõ ràng, minh bạch theo quy định của pháp luật Việt Nam.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {policyPosts.length > 0 ? (
              policyPosts.map(p => (
                <div key={p.id} className="p-6 rounded-3xl border border-gray-200/90 hover:border-red-400 bg-gray-50/40 hover:bg-white transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Tag color="red" className="font-bold text-xs">Chính Sách</Tag>
                      <span className="text-xs text-gray-400">
                        {p.publishedAt ? new Date(p.publishedAt).toLocaleDateString('vi-VN') : ''}
                      </span>
                    </div>
                    <Link to={`/posts/${p.slug}`} className="font-bold text-lg text-gray-900 hover:text-red-600 transition-colors line-clamp-2">
                      {p.title}
                    </Link>
                    <p className="text-xs text-gray-500 mt-2 line-clamp-2 leading-relaxed">
                      {p.summary}
                    </p>
                  </div>
                  <div className="pt-4 mt-4 border-t border-gray-100 flex items-center justify-between">
                    <span className="text-xs text-gray-400 flex items-center gap-1">
                      <Eye size={12} /> {p.viewCount} lượt xem
                    </span>
                    <Link to={`/posts/${p.slug}`} className="text-xs font-bold text-red-600 hover:underline flex items-center gap-1">
                      Xem chi tiết chính sách <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 text-center py-8 text-gray-400">Đang cập nhật chính sách...</div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Section: Tin Tức & Bài Viết Đăng Tải Mới Nhất */}
      <section id="tin-tuc" className="py-20 bg-gray-50/60 border-t border-gray-100 scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
            <div>
              <div className="text-xs font-bold text-red-600 uppercase tracking-widest mb-1">Cập Nhật Mới Nhất</div>
              <h2 className="text-3xl sm:text-4xl font-black text-gray-950 tracking-tight">
                Tin Tức, Ưu Đãi & Cẩm Nang Chuyển Phát
              </h2>
              <p className="text-gray-500 text-sm mt-1">
                Các bài viết chính thức do Ban Quản Trị Rikkei Post đăng tải.
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Tất cả', value: 'ALL' },
                { label: 'Tin tức & Sự kiện', value: 'NEWS' },
                { label: 'Khuyến mãi & Ưu đãi', value: 'PROMOTION' },
                { label: 'Cẩm nang gửi hàng', value: 'GUIDE' },
              ].map(tab => (
                <button
                  key={tab.value}
                  onClick={() => setActiveCategoryTab(tab.value)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    activeCategoryTab === tab.value
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Posts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredPosts.map(post => (
              <div
                key={post.id}
                className="bg-white rounded-3xl border border-gray-200/90 overflow-hidden shadow-xs hover:shadow-lg transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="h-48 overflow-hidden bg-gray-100 relative">
                    <img
                      src={post.thumbnailUrl || 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=600&q=80'}
                      alt={post.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-3 left-3">
                      <Tag color="red" className="font-bold text-xs py-0.5 px-2.5 rounded-full shadow-xs">
                        {post.categoryName || post.category}
                      </Tag>
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="flex items-center gap-3 text-xs text-gray-400 mb-2">
                      <span className="flex items-center gap-1">
                        <Calendar size={12} />
                        {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString('vi-VN') : ''}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Eye size={12} />
                        {post.viewCount} lượt xem
                      </span>
                    </div>

                    <Link to={`/posts/${post.slug}`} className="font-bold text-base text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-snug">
                      {post.title}
                    </Link>

                    {post.summary && (
                      <p className="text-xs text-gray-500 mt-2 line-clamp-2 leading-relaxed">
                        {post.summary}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-6 pt-0 border-t border-gray-50">
                  <Link
                    to={`/posts/${post.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-700"
                  >
                    Đọc tiếp bài viết <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Section: Mạng Lưới & Thông Tin Liên Hệ */}
      <section id="lien-he" className="py-20 bg-white scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            {/* Contact Info */}
            <div className="lg:col-span-5 space-y-6">
              <div className="text-xs font-bold text-red-600 uppercase tracking-widest">Liên Hệ & Hợp Tác</div>
              <h2 className="text-3xl font-black text-gray-950 tracking-tight">
                Kết Nối Cùng Đội Ngũ Chuyên Gia Rikkei Post
              </h2>
              <p className="text-gray-600 text-sm leading-relaxed">
                Bạn là chủ shop kinh doanh online, doanh nghiệp phân phối hay đối tác vận tải cần giải pháp tối ưu chi phí vận hành? Hãy liên hệ ngay với chúng tôi!
              </p>

              <div className="space-y-4 pt-2">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0 mt-0.5">
                    <PhoneCall size={18} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 font-semibold uppercase">Hotline Tổng Đài 24/7</div>
                    <div className="text-lg font-black text-gray-900">1900 6868</div>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Mail size={18} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 font-semibold uppercase">Email Hỗ Trợ Khách Hàng</div>
                    <div className="text-sm font-bold text-gray-900">cskh@rikkeipost.vn - business@rikkeipost.vn</div>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                    <MapPin size={18} />
                  </div>
                  <div>
                    <div className="text-xs text-gray-400 font-semibold uppercase">Trụ Sở Chính Miền Bắc</div>
                    <div className="text-sm font-bold text-gray-900">Tòa nhà Rikkei Tower, Số 8 Duy Tân, Cầu Giấy, Hà Nội</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Contact Form */}
            <div className="lg:col-span-7 bg-gray-50/80 p-8 rounded-3xl border border-gray-200/90 shadow-sm">
              <h3 className="text-xl font-bold text-gray-900 mb-2">Đăng Ký Tư Vấn Bảng Giá & Hợp Tác Doanh Nghiệp</h3>
              <p className="text-xs text-gray-500 mb-6">Điền thông tin dưới đây, tư vấn viên khu vực của Rikkei Post sẽ liên hệ hỗ trợ bạn ngay lập tức.</p>

              {contactSent ? (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-6 rounded-2xl text-center space-y-2">
                  <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
                  <div className="font-bold text-base">Gửi thông tin thành công!</div>
                  <div className="text-xs">Chuyên viên tư vấn cước phí của Rikkei Post sẽ liên lạc lại qua số {contactPhone} trong thời gian sớm nhất.</div>
                </div>
              ) : (
                <form onSubmit={handleSendContact} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Họ và tên của bạn *</label>
                      <input
                        type="text"
                        required
                        placeholder="Nguyễn Văn A"
                        value={contactName}
                        onChange={e => setContactName(e.target.value)}
                        className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Số điện thoại liên hệ *</label>
                      <input
                        type="tel"
                        required
                        placeholder="0912 345 678"
                        value={contactPhone}
                        onChange={e => setContactPhone(e.target.value)}
                        className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Nhu cầu gửi hàng / Ghi chú</label>
                    <textarea
                      rows={3}
                      placeholder="Mô tả sản lượng đơn/ngày, khu vực lấy hàng hoặc yêu cầu chiết khấu..."
                      value={contactMessage}
                      onChange={e => setContactMessage(e.target.value)}
                      className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <Button
                    type="primary"
                    htmlType="submit"
                    className="w-full bg-red-600 hover:bg-red-700 font-bold rounded-xl h-11 shadow-sm text-sm"
                  >
                    Gửi Yêu Cầu Tư Vấn Ngay
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <footer className="bg-gray-950 text-gray-400 py-16 border-t border-gray-900 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
            <div className="space-y-4 md:col-span-1">
              <div className="inline-flex items-center bg-white rounded-2xl px-3.5 py-1.5 shadow-sm">
                <img src={logoRikkeiPost} alt="Rikkei Post" className="h-11 w-auto object-contain" />
              </div>
              <p className="leading-relaxed text-gray-400">
                Tổng Công ty Cổ phần Chuyển phát Thông minh Rikkei Post. Nền tảng logistics công nghệ cao phục vụ người tiêu dùng và doanh nghiệp toàn diện.
              </p>
              <div className="text-gray-500">Giấy phép bưu chính số: 268/GP-BTTTT do Bộ TTTT cấp.</div>
            </div>

            <div>
              <div className="font-bold text-white text-sm uppercase tracking-wide mb-4">Về Rikkei Post</div>
              <ul className="space-y-2">
                <li><a href="#ve-chung-toi" className="hover:text-white transition-colors">Giới thiệu công ty</a></li>
                <li><a href="#chinh-sach" className="hover:text-white transition-colors">Chính sách bồi thường</a></li>
                <li><a href="#chinh-sach" className="hover:text-white transition-colors">Quy định hàng cấm bay</a></li>
                <li><a href="#chinh-sach" className="hover:text-white transition-colors">Chính sách bảo mật</a></li>
                <li><a href="#tin-tuc" className="hover:text-white transition-colors">Tin tức & Sự kiện</a></li>
              </ul>
            </div>

            <div>
              <div className="font-bold text-white text-sm uppercase tracking-wide mb-4">Dịch Vụ Chuyển Phát</div>
              <ul className="space-y-2">
                <li><a href="#dich-vu" className="hover:text-white transition-colors">Chuyển phát Hỏa tốc</a></li>
                <li><a href="#dich-vu" className="hover:text-white transition-colors">Chuyển phát Chuẩn TMĐT</a></li>
                <li><a href="#dich-vu" className="hover:text-white transition-colors">Vận tải Đường trục FTL</a></li>
                <li><a href="#dich-vu" className="hover:text-white transition-colors">Kho hoàn tất đơn hàng WMS</a></li>
                <li><Link to="/track" className="hover:text-white transition-colors">Tra cứu vận đơn trực tuyến</Link></li>
              </ul>
            </div>

            <div>
              <div className="font-bold text-white text-sm uppercase tracking-wide mb-4">Hỗ Trợ Khách Hàng</div>
              <div className="space-y-2">
                <div>Hotline CSKH: <b className="text-red-500 font-mono text-sm">1900 6868</b></div>
                <div>Email: cskh@rikkeipost.vn</div>
                <div>Thời gian làm việc: 24/7 (Cả ngày lễ & Chủ nhật)</div>
                <div className="pt-2">
                  <Button
                    type="primary"
                    danger
                    onClick={() => navigate('/login')}
                    className="font-bold rounded-xl text-xs h-9 px-4"
                  >
                    Cổng Khách Hàng / Shop
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-gray-900 flex flex-col sm:flex-row items-center justify-between gap-4 text-gray-500">
            <div>© 2026 Rikkei Post Logistics. All rights reserved. Built with Smart Logistics Technology.</div>
            <div className="flex gap-4">
              <span>Bảo mật chuẩn ISO 27001</span>
              <span>•</span>
              <span>An toàn thông tin PCI-DSS</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Trợ lý AI CSKH Tra cứu Thông minh trên Trang chủ */}
      <AiChatWidget />
    </div>
  );
};
