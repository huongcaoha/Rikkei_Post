package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.service.LlmClientService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/llm-configs")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminLlmController {

    private final LlmClientService llmClientService;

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
