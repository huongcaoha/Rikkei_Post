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

    // --- AI SOCIAL DISCOVERY (Quét bài đăng thực tế trong ngày trên đa nền tảng) ---
    @GetMapping("/social-leads")
    public ResponseEntity<ApiResponse<List<AiSocialLead>>> getSocialLeads() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách bài đăng tìm kiếm hôm nay thành công", aiSocialOutreachService.getAllLeads()));
    }

    @PostMapping("/social-leads/scan")
    public ResponseEntity<ApiResponse<List<AiSocialLead>>> scanSocialLeads(
            @RequestBody(required = false) ScanLeadRequest request
    ) {
        String topic = request != null ? request.getTopic() : null;
        List<AiSocialLead> newLeads = aiSocialOutreachService.scanAndEngageSocialLeads(topic);
        return ResponseEntity.ok(ApiResponse.ok("Đã quét dữ liệu thực tế trong ngày: tìm thấy " + newLeads.size() + " bài đăng mới", newLeads));
    }

    @PatchMapping("/social-leads/{id}/mark-replied")
    public ResponseEntity<ApiResponse<AiSocialLead>> markSocialLeadAsReplied(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Đã cập nhật trạng thái đã bình luận", aiSocialOutreachService.markAsReplied(id)));
    }

    @DeleteMapping("/social-leads/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteSocialLead(@PathVariable Long id) {
        aiSocialOutreachService.deleteLead(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa bài đăng khỏi danh sách theo dõi", null));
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
    public static class ScanLeadRequest {
        private String topic;
    }
}
