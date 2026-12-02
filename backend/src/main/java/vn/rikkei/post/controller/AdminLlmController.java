package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.service.LlmClientService;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/llm-configs")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminLlmController {

    private final LlmClientService llmClientService;

    @Value("${cloudinary.cloud-name:}")
    private String cloudinaryCloudName;

    @Value("${cloudinary.api-key:}")
    private String cloudinaryApiKey;

    @Value("${payos.client-id:}")
    private String payosClientId;

    @Value("${payos.api-key:}")
    private String payosApiKey;

    @Value("${oauth2.google.client-id:}")
    private String googleClientId;

    @Value("${oauth2.github.client-id:}")
    private String githubClientId;

    @Value("${oauth2.facebook.app-id:}")
    private String facebookAppId;

    @GetMapping("/system-keys")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getSystemIntegrationKeys() {
        List<Map<String, Object>> keys = List.of(
                buildKeyEntry("Cloudinary Media CDN", "IMAGE_HOSTING",
                        "Lưu trữ & phân phối ảnh bài viết trang chủ", cloudinaryCloudName, cloudinaryApiKey),
                buildKeyEntry("PayOS VietQR Gateway", "PAYMENT",
                        "Cổng thanh toán VietQR nạp tiền & đối soát COD", payosClientId, payosApiKey),
                buildKeyEntry("Google OAuth 2.0", "AUTH_SSO",
                        "Đăng nhập nhanh bằng tài khoản Google", googleClientId, googleClientId),
                buildKeyEntry("GitHub OAuth App", "AUTH_SSO",
                        "Đăng nhập dành cho nhà phát triển & đối tác", githubClientId, githubClientId),
                buildKeyEntry("Facebook Login SDK", "AUTH_SSO",
                        "Đăng nhập nhanh qua Facebook", facebookAppId, facebookAppId)
        );
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách API Key hệ thống thành công", keys));
    }

    private Map<String, Object> buildKeyEntry(String name, String category, String description, String identifier, String secretOrKey) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("serviceName", name);
        entry.put("category", category);
        entry.put("description", description);
        entry.put("identifier", identifier != null && !identifier.isBlank() ? identifier : "Chưa cấu hình");
        entry.put("maskedKey", maskSecret(secretOrKey));
        entry.put("configured", secretOrKey != null && !secretOrKey.isBlank() && !secretOrKey.contains("your_"));
        return entry;
    }

    private String maskSecret(String val) {
        if (val == null || val.isBlank()) return "Chưa cấu hình";
        if (val.length() <= 8) return "****";
        return val.substring(0, 4) + "******" + val.substring(val.length() - 4);
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<LlmDto.LlmConfigResponse>>> getAllConfigs() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách cấu hình LLM thành công", llmClientService.getAllConfigs()));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<LlmDto.LlmConfigResponse>> createConfig(
            @Valid @RequestBody LlmDto.CreateLlmConfigRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Thêm cấu hình LLM thành công", llmClientService.createConfig(request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<LlmDto.LlmConfigResponse>> updateConfig(
            @PathVariable Long id,
            @Valid @RequestBody LlmDto.UpdateLlmConfigRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật cấu hình LLM thành công", llmClientService.updateConfig(id, request)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteConfig(@PathVariable Long id) {
        llmClientService.deleteConfig(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa cấu hình LLM thành công", null));
    }

    @PostMapping("/{id}/set-default")
    public ResponseEntity<ApiResponse<Void>> setDefaultConfig(@PathVariable Long id) {
        llmClientService.setDefaultConfig(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã đặt cấu hình LLM làm mặc định", null));
    }

    @PostMapping("/test")
    public ResponseEntity<ApiResponse<LlmDto.TestKeyResponse>> testKey(
            @Valid @RequestBody LlmDto.TestKeyRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok("Kiểm tra kết nối API Key hoàn tất", llmClientService.testKeyConnection(request)));
    }
}
