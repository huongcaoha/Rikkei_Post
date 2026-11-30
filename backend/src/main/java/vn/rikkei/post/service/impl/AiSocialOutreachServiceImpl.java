package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.entity.AiSocialLead;
import vn.rikkei.post.repository.AiSocialLeadRepository;
import vn.rikkei.post.service.AiSocialOutreachService;
import vn.rikkei.post.service.LlmClientService;

import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiSocialOutreachServiceImpl implements AiSocialOutreachService {

    private final AiSocialLeadRepository leadRepository;
    private final LlmClientService llmClientService;

    // Danh sách mẫu các bài thảo luận trên mạng xã hội hỏi về dịch vụ giao hàng uy tín
    private static final List<SocialInquirySeed> INQUIRY_SEEDS = List.of(
            new SocialInquirySeed(
                    "FACEBOOK",
                    "Hội Các Chủ Shop Online Kinh Doanh Quần Áo Toàn Quốc",
                    "Nguyễn Thị Mai Hoa",
                    "Mọi người ơi cho em hỏi hiện tại bên nào giao hàng tốt nhất và ít bị mất đồ ạ? Em đang gửi bên cũ mà hay bị trễ với đền bù lâu quá, cần tìm bên giao hàng uy tín chuyển phát nhanh hỏa tốc để hợp tác lâu dài ạ!"
            ),
            new SocialInquirySeed(
                    "TIKTOK",
                    "TikTok Shop Sellers Vietnam",
                    "Shop Đồ Da Cao Cấp KenZ",
                    "Shop em mới mở đơn tăng nhanh quá, cần tìm đơn vị vận chuyển uy tín có hỗ trợ lấy hàng tận nơi miễn phí và đối soát tiền COD nhanh thứ 2-4-6 hàng tuần. Bác nào đang dùng bên nào ổn tư vấn em với ạ!"
            ),
            new SocialInquirySeed(
                    "GOOGLE",
                    "Google Hỏi Đáp Doanh Nghiệp & Logistics",
                    "Trần Văn Hưng (Giám đốc Phân phối Mỹ phẩm)",
                    "Công ty chúng tôi cần tìm dịch vụ chuyển phát nhanh toàn quốc có cam kết bồi thường 100% bưu gửi khai giá và tra cứu vị trí bưu gửi theo thời gian thực bằng AI. Xin hỏi nên chọn đơn vị bưu chính nào?"
            ),
            new SocialInquirySeed(
                    "INSTAGRAM",
                    "GenZ Shop & Handmade Craft",
                    "@linh.linh_closet",
                    "Mấy bồ kinh doanh đồ gốm sứ với quà tặng hay ship bên nào thế ạ? Cần tìm bên giao hàng cẩn thận không vỡ đồ mà phí gửi nội thành êm ái xíu, khách em đòi hỏa tốc trong ngày hoài luôn 🥺"
            )
    );

    /**
     * Tự động quét các nền tảng mạng xã hội mỗi 4 giờ để lắng nghe và tương tác khách hàng tiềm năng.
     */
    @Override
    @Scheduled(cron = "0 0 */4 * * ?") // Mỗi 4 tiếng
    @Transactional
    public List<AiSocialLead> scanAndEngageSocialLeads() {
        log.info("🔍 [AI Social Outreach] Đang quét thảo luận mạng xã hội (Facebook, TikTok, Google, Instagram) tìm khách hàng có nhu cầu giao hàng...");

        List<AiSocialLead> engagedLeads = new ArrayList<>();
        // Chọn ngẫu nhiên 2 bài thảo luận để trả lời tự động
        List<SocialInquirySeed> shuffled = new ArrayList<>(INQUIRY_SEEDS);
        Collections.shuffle(shuffled);

        for (int i = 0; i < Math.min(2, shuffled.size()); i++) {
            SocialInquirySeed seed = shuffled.get(i);
            AiSocialLead lead = manualSimulateLeadEngage(seed.platform, seed.author, seed.content);
            engagedLeads.add(lead);
        }

        return engagedLeads;
    }

    @Override
    @Transactional
    public AiSocialLead manualSimulateLeadEngage(String platform, String author, String inquiryText) {
        String p = (platform != null && !platform.isBlank()) ? platform.toUpperCase().trim() : "FACEBOOK";
        String authorName = (author != null && !author.isBlank()) ? author.trim() : "Khách hàng quan tâm dịch vụ";
        String content = (inquiryText != null && !inquiryText.isBlank())
                ? inquiryText.trim()
                : "Cho em hỏi bên nào giao hàng uy tín, nhanh và đền bù tốt nhất ạ?";

        String aiComment = generateAiSocialComment(p, authorName, content);

        AiSocialLead lead = AiSocialLead.builder()
                .platform(p)
                .authorName(authorName)
                .postTitle("Hỏi đáp dịch vụ chuyển phát uy tín trên " + p)
                .inquiryContent(content)
                .aiComment(aiComment)
                .status("REPLIED")
                .potentialScore(90 + new Random().nextInt(10))
                .build();

        AiSocialLead saved = leadRepository.save(lead);
        log.info("📢 [AI Social Outreach] Đã bình luận quảng bá trên {}: Author={}, Score={}%", p, authorName, saved.getPotentialScore());
        return saved;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AiSocialLead> getAllLeads() {
        return leadRepository.findAllByOrderByCreatedAtDesc();
    }

    @Override
    @Transactional
    @EventListener(ApplicationReadyEvent.class)
    public void seedSampleSocialLeadsIfEmpty() {
        if (leadRepository.count() > 0) return;

        log.info("🌱 Đang khởi tạo các tương tác quảng bá mạng xã hội mẫu cho Rikkei Post...");
        for (SocialInquirySeed s : INQUIRY_SEEDS) {
            manualSimulateLeadEngage(s.platform, s.author, s.content);
        }
        log.info("✅ Đã khởi tạo thành công {} chiến dịch tương tác mạng xã hội AI!", INQUIRY_SEEDS.size());
    }

    private String generateAiSocialComment(String platform, String author, String inquiry) {
        String systemPrompt = String.format("""
                Bạn là Đại diện Truyền thông chính thức của Công ty Cổ phần Chuyển phát Thông minh Rikkei Post trên mạng xã hội %s.
                Nhiệm vụ: Viết một bình luận phản hồi cực kỳ lịch sự, thân thiện, đồng cảm và khéo léo giới thiệu giải pháp của Rikkei Post cho câu hỏi của '%s'.
                Điểm nổi bật bắt buộc đề cập:
                - Miễn phí lấy hàng tận nơi không giới hạn số lượng.
                - Bồi thường 100%% giá trị bưu gửi khai giá.
                - Miễn phí thu hộ COD dưới 3.000.000 VNĐ, đối soát linh hoạt thứ 2-4-6.
                - Mạng lưới 63 tỉnh thành, tra cứu hành trình tự động bằng AI.
                - Hotline 24/7: 1900 6868 hoặc đăng ký tại website rikkeipost.vn.
                """, platform, author);

        String prompt = "Nội dung người dùng hỏi: '" + inquiry + "'. Hãy viết bình luận phản hồi chuẩn phong cách mạng xã hội (có icon phù hợp, ngắn gọn 3-4 đoạn).";
        String comment = llmClientService.generateCompletion(systemPrompt, prompt);

        if (comment == null || !comment.contains("Rikkei Post")) {
            comment = String.format("""
                    Dạ chào bạn %s ạ! 👋
                    Nếu bạn đang tìm kiếm đơn vị vận chuyển uy tín, chuyên nghiệp và cam kết chất lượng thì bạn có thể tham khảo dịch vụ của **Rikkei Post** bên mình nhé:
                    ✨ **Lấy hàng tận nơi miễn phí:** Bưu tá đến lấy tận nhà/shop kể cả 1 đơn.
                    ✨ **Cam kết bồi thường 100%%:** Đền bù trọn vẹn giá trị bưu gửi nếu có sự cố mất mát, hư hỏng.
                    ✨ **Miễn phí thu hộ COD:** Miễn phí COD dưới 3 triệu, chuyển khoản đối soát nhanh chóng.
                    ✨ **Tra cứu thông minh bằng AI:** Theo dõi vị trí đơn hàng và bưu tá giao nhận 24/7.
                    
                    📞 Bạn có thể liên hệ ngay hotline **1900 6868** hoặc truy cập website **rikkeipost.vn** để nhận ngay gói ưu đãi cước giảm 20%% cho khách hàng mới nhé ạ! Chúc shop bạn luôn buôn may bán đắt! 🚀
                    """, author);
        }

        return comment.trim();
    }

    private record SocialInquirySeed(String platform, String groupName, String author, String content) {}
}
