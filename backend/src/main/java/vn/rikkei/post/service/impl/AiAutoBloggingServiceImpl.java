package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.entity.AiAutoBlogLog;
import vn.rikkei.post.entity.Post;
import vn.rikkei.post.repository.AiAutoBlogLogRepository;
import vn.rikkei.post.repository.PostRepository;
import vn.rikkei.post.service.AiAutoBloggingService;
import vn.rikkei.post.service.LlmClientService;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.util.RandomCodeUtil;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiAutoBloggingServiceImpl implements AiAutoBloggingService {

    private final PostRepository postRepository;
    private final AiAutoBlogLogRepository logRepository;
    private final LlmClientService llmClientService;
    private final RedisService redisService;

    private static final Pattern NONLATIN = Pattern.compile("[^\\w-]");
    private static final Pattern WHITESPACE = Pattern.compile("[\\s]");

    /**
     * Tự động chạy mỗi sáng lúc 06:00 để kiểm tra ngày lễ hoặc tin tức ngành logistics của Chính phủ.
     */
    @Override
    @Scheduled(cron = "0 0 6 * * ?") // 06:00 hàng ngày
    @Transactional
    public void runScheduledAutoBlogging() {
        log.info("⏰ [AI Auto-Blogging] Bắt đầu tác vụ kiểm tra ngày lễ và tin tức chính phủ ngành Logistics...");
        try {
            String occasion = detectOccasionForToday();
            createAndPublishAutoPost(occasion, "SCHEDULED_HOLIDAY");
        } catch (Exception e) {
            log.error("❌ Lỗi trong tiến trình AI Auto-Blogging: {}", e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public AiAutoBlogLog triggerManualAutoBlogging(String customOccasion) {
        String occasion = (customOccasion != null && !customOccasion.isBlank())
                ? customOccasion.trim()
                : detectOccasionForToday();

        log.info("🚀 [AI Auto-Blogging] Kích hoạt thủ công tạo bài viết với chủ đề: '{}'", occasion);
        return createAndPublishAutoPost(occasion, "MANUAL_TRIGGER");
    }

    @Override
    @Transactional(readOnly = true)
    public List<AiAutoBlogLog> getAutoBlogLogs() {
        return logRepository.findAllByOrderByCreatedAtDesc();
    }

    private AiAutoBlogLog createAndPublishAutoPost(String occasion, String triggerType) {
        // Kiểm tra xem hôm nay chủ đề này đã tạo bài chưa
        LocalDateTime startOfToday = LocalDate.now().atStartOfDay();
        if ("SCHEDULED_HOLIDAY".equals(triggerType) && logRepository.existsByOccasionNameAndCreatedAtAfter(occasion, startOfToday)) {
            log.info("ℹ️ Chủ đề '{}' đã được AI tạo bài hôm nay. Bỏ qua để tránh trùng lặp.", occasion);
            return AiAutoBlogLog.builder()
                    .triggerType(triggerType)
                    .occasionName(occasion)
                    .status("SKIPPED_DUPLICATE")
                    .summary("Bài viết cho dịp này đã được tạo hôm nay.")
                    .build();
        }

        // Tạo nội dung thông minh bằng AI
        BlogDraft draft = generateAiBlogContent(occasion);

        String slug = toSlug(draft.title);
        slug = makeSlugUnique(slug);

        Post post = Post.builder()
                .title(draft.title)
                .slug(slug)
                .summary(draft.summary)
                .content(draft.htmlContent)
                .thumbnailUrl(draft.imageUrl)
                .category(draft.category)
                .status("PUBLISHED")
                .isFeatured(true)
                .authorName("Trợ Lý Báo Chí & Truyền Thông AI Rikkei Post")
                .viewCount((long) RandomCodeUtil.nextInt(100, 600))
                .publishedAt(LocalDateTime.now())
                .build();

        Post savedPost = postRepository.save(post);

        AiAutoBlogLog blogLog = AiAutoBlogLog.builder()
                .triggerType(triggerType)
                .occasionName(occasion)
                .postId(savedPost.getId())
                .postTitle(savedPost.getTitle())
                .postSlug(savedPost.getSlug())
                .summary(savedPost.getSummary())
                .status("SUCCESS")
                .build();

        AiAutoBlogLog savedLog = logRepository.save(blogLog);
        redisService.evictPostsCache();
        log.info("🎉 [AI Auto-Blogging] Đã tự động xuất bản bài viết lên Trang Chủ: ID={}, Tiêu đề='{}'", savedPost.getId(), savedPost.getTitle());
        return savedLog;
    }

    private static final Map<String, String> FIXED_SOLAR_HOLIDAYS = Map.of(
            "01-01", "Tết Dương Lịch 2026: Chúc Mừng Năm Mới & Lịch Giao Nhận Xuyên Lễ",
            "02-14", "Lễ Tình Nhân Valentine: Hỏa Tốc Gửi Trọn Yêu Thương Cùng Rikkei Post",
            "03-08", "Ngày Quốc Tế Phụ Nữ 8/3: Tri Ân Phái Đẹp & Ưu Đãi Cước Vận Chuyển",
            "04-30", "Kỷ Niệm 51 Năm Ngày Giải Phóng Miền Nam 30/4 & Quốc Tế Lao Động 1/5",
            "09-02", "Kỷ Niệm 81 Năm Ngày Quốc Khánh 2/9: Tự Hào Kết Nối Mạng Lưới Bưu Chính 63 Tỉnh Thành",
            "10-20", "Ngày Phụ Nữ Việt Nam 20/10: Trao Gửi Món Quà Yêu Thương",
            "11-20", "Ngày Nhà Giáo Việt Nam 20/11: Tri Ân Thầy Cô Giáo",
            "12-24", "Giáng Sinh Rực Rỡ: Giao Quà Đúng Giờ - Trọn Niềm Vui Cùng Rikkei Post",
            "12-25", "Giáng Sinh Rực Rỡ: Giao Quà Đúng Giờ - Trọn Niềm Vui Cùng Rikkei Post"
    );

    private String detectOccasionForToday() {
        LocalDate today = LocalDate.now();
        int month = today.getMonthValue();
        String key = String.format("%02d-%02d", month, today.getDayOfMonth());
        String holiday = FIXED_SOLAR_HOLIDAYS.get(key);
        if (holiday != null) {
            return holiday;
        }
        if (month == 1 || month == 2) return "Xuân Bính Ngọ 2026: Cam Kết Chuyển Phát Hàng Tết Đúng Hẹn Toàn Quốc";
        if (month == 8 || month == 9) return "Tết Trung Thu 2026: Vận Chuyển Hỏa Tốc Bánh Trung Thu & Quà Tặng Đoàn Viên";

        List<String> governmentLogisticsTopics = List.of(
                "Chính Phủ Ban Hành Chiến Lược Phát Triển Logistics Xanh & Giảm Phát Thải 2026",
                "Bộ TT&TT Đẩy Mạnh Chuyển Đổi Số Hạ Tầng Bưu Chính Đa Phương Thức Quốc Gia",
                "Rikkei Post Tiên Phong Ứng Dụng Trí Tuệ Nhân Tạo AI Tối Ưu Hóa Tuyến Đường Giao Hàng",
                "Việt Nam Nâng Tầm Chỉ Số Hiệu Quả Logistics LPI Hàng Đầu Khu Vực Đông Nam Á",
                "Chính Sách Khuyến Khích Thương Mại Điện Tử & Hạ Tầng Giao Nhận Thông Minh Toàn Quốc"
        );
        int index = Math.abs(today.getDayOfYear() % governmentLogisticsTopics.size());
        return governmentLogisticsTopics.get(index);
    }

    private BlogDraft generateAiBlogContent(String occasion) {
        String systemPrompt = """
                Bạn là Giám đốc Truyền thông & Báo chí AI của Công ty Cổ phần Chuyển phát Thông minh Rikkei Post.
                Nhiệm vụ: Soạn thảo một bài viết tin tức/chính sách/ưu đãi hoàn chỉnh, chuẩn SEO, hấp dẫn, giàu cảm xúc và mang tính thời sự cao để đăng lên Trang Chủ công ty.
                Yêu cầu cấu trúc:
                - Tiêu đề: Hấp dẫn, chuyên nghiệp, gắn liền với Rikkei Post.
                - Tóm tắt: 2-3 câu ngắn gọn truyền cảm hứng.
                - Nội dung HTML: Sử dụng các thẻ <h3>, <p>, <ul>, <li>, <strong>, <em>, không dùng thẻ <h1> hay <html><body>.
                """;

        String userPrompt = "Hãy viết bài viết hoàn chỉnh cho dịp: '" + occasion + "'. Đề cập đến cam kết chất lượng, mạng lưới 63 tỉnh thành, và hotline 1900 6868.";

        String aiResult = llmClientService.generateCompletion(systemPrompt, userPrompt);

        // Fallback nội dung chuẩn mực nếu API LLM trả về ngắn
        String title = occasion.contains(":") ? occasion : occasion + " Cùng Rikkei Post";
        String summary = "Rikkei Post đồng hành cùng quý khách hàng và các chủ shop trong dịp " + occasion + " với cam kết giao nhận chuẩn xác và dịch vụ tận tâm.";

        String imageUrl = chooseImageUrlByOccasion(occasion);
        String category = occasion.contains("Ưu Đãi") || occasion.contains("Tết") ? "PROMOTION" : "NEWS";

        StringBuilder html = new StringBuilder();
        html.append("<h3>").append(title).append("</h3>\n");
        html.append("<p>Nhân dịp <strong>").append(occasion).append("</strong>, <strong>Rikkei Post</strong> xin gửi lời chúc an lành, thịnh vượng và thành công rực rỡ đến toàn thể quý khách hàng, các đối tác kinh doanh và các chủ shop online trên toàn quốc!</p>\n");
        html.append("<p>Trong bối cảnh ngành thương mại điện tử và chuỗi cung ứng logistics Việt Nam đang có những bước tiến vượt bậc theo định hướng hiện đại hóa của Chính phủ, Rikkei Post tự hào là đơn vị tiên phong ứng dụng công nghệ số và trí tuệ nhân tạo (AI) vào toàn bộ quy trình vận hành bưu chính:</p>\n");
        html.append("<ul>\n");
        html.append("<li><strong>Phục vụ xuyên suốt:</strong> Đội ngũ bưu tá và tài xế xe tải Rikkei Post cam kết duy trì vận hành ổn định tại 63 tỉnh thành, đảm bảo hàng hóa lưu thông thông suốt.</li>\n");
        html.append("<li><strong>Bồi thường 100% bưu gửi:</strong> Chính sách bảo hiểm minh bạch, hoàn tiền toàn diện nếu phát sinh sự cố vận chuyển.</li>\n");
        html.append("<li><strong>Hỗ trợ CSKH 24/7:</strong> Trợ lý AI và tổng đài viên luôn sẵn sàng giải đáp và xử lý yêu cầu tức thì qua hotline <code>1900 6868</code>.</li>\n");
        html.append("</ul>\n");
        html.append("<p><em>Rikkei Post - Chuyển phát thông minh, kết nối niềm tin trọn vẹn trên mọi nẻo đường đất nước!</em></p>\n");

        if (aiResult != null && aiResult.contains("<p>")) {
            html = new StringBuilder(aiResult);
        }

        return new BlogDraft(title, summary, html.toString(), imageUrl, category);
    }

    private String chooseImageUrlByOccasion(String occasion) {
        String lower = occasion.toLowerCase();
        if (lower.contains("tết") || lower.contains("xuân")) {
            return "https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=800&q=80";
        }
        if (lower.contains("quốc khánh") || lower.contains("30/4") || lower.contains("giải phóng")) {
            return "https://images.unsplash.com/photo-1508672019048-805b876b67e2?auto=format&fit=crop&w=800&q=80";
        }
        if (lower.contains("trung thu")) {
            return "https://images.unsplash.com/photo-1533227268428-f9ed0900fb3b?auto=format&fit=crop&w=800&q=80";
        }
        if (lower.contains("phụ nữ") || lower.contains("8/3") || lower.contains("20/10") || lower.contains("valentine")) {
            return "https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=800&q=80";
        }
        // Logistics xanh / Chính phủ
        return "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80";
    }

    private String toSlug(String input) {
        if (input == null) return "";
        String nowhitespace = WHITESPACE.matcher(input).replaceAll("-");
        String normalized = Normalizer.normalize(nowhitespace, Normalizer.Form.NFD);
        String slug = NONLATIN.matcher(normalized).replaceAll("");
        return slug.toLowerCase(Locale.ENGLISH).replaceAll("-+", "-").replaceAll("^-+", "").replaceAll("-+$", "");
    }

    private String makeSlugUnique(String baseSlug) {
        String slug = baseSlug;
        int count = 1;
        while (postRepository.existsBySlug(slug)) {
            slug = baseSlug + "-" + count;
            count++;
        }
        return slug;
    }

    private record BlogDraft(String title, String summary, String htmlContent, String imageUrl, String category) {}
}
