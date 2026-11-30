package vn.rikkei.post.controller;

import lombok.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.entity.AiAutoBlogLog;
import vn.rikkei.post.entity.AiSocialLead;
import vn.rikkei.post.service.AiAutoBloggingService;
import vn.rikkei.post.service.AiSocialOutreachService;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/v1/admin/ai-marketing")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminAiMarketingController {

    private final AiAutoBloggingService aiAutoBloggingService;
    private final AiSocialOutreachService aiSocialOutreachService;

    // --- AI AUTO-BLOGGING (Ngày lễ & Tin chính phủ) ---
    @GetMapping("/auto-blog-logs")
    public ResponseEntity<ApiResponse<List<AiAutoBlogLog>>> getAutoBlogLogs() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy lịch sử AI Auto-Blogging thành công", aiAutoBloggingService.getAutoBlogLogs()));
    }

    @PostMapping("/auto-blog/trigger")
    public ResponseEntity<ApiResponse<AiAutoBlogLog>> triggerAutoBlog(
            @RequestBody(required = false) TriggerBlogRequest request
    ) {
        String occasion = request != null ? request.getCustomOccasion() : null;
        AiAutoBlogLog logEntry = aiAutoBloggingService.triggerManualAutoBlogging(occasion);
        return ResponseEntity.ok(ApiResponse.ok("Kích hoạt AI tạo bài viết tự động thành công", logEntry));
    }

    // --- AI SOCIAL OUTREACH (Quét & Bình luận tìm khách hàng) ---
    @GetMapping("/social-leads")
    public ResponseEntity<ApiResponse<List<AiSocialLead>>> getSocialLeads() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách tương tác mạng xã hội thành công", aiSocialOutreachService.getAllLeads()));
    }

    @PostMapping("/social-leads/scan")
    public ResponseEntity<ApiResponse<List<AiSocialLead>>> scanSocialLeads() {
        List<AiSocialLead> newLeads = aiSocialOutreachService.scanAndEngageSocialLeads();
        return ResponseEntity.ok(ApiResponse.ok("AI đã quét và bình luận tư vấn khách hàng mới", newLeads));
    }

    @PostMapping("/social-leads/simulate")
    public ResponseEntity<ApiResponse<AiSocialLead>> simulateLead(
            @RequestBody SimulateLeadRequest request
    ) {
        AiSocialLead lead = aiSocialOutreachService.manualSimulateLeadEngage(
                request.getPlatform(),
                request.getAuthor(),
                request.getInquiryText()
        );
        return ResponseEntity.ok(ApiResponse.ok("Mô phỏng tương tác khách hàng tiềm năng thành công", lead));
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TriggerBlogRequest {
        private String customOccasion;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SimulateLeadRequest {
        private String platform;
        private String author;
        private String inquiryText;
    }
}
