package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.service.CloudinaryUploadService;

import java.io.IOException;
import java.util.Map;
import java.util.Set;

/**
 * Endpoint upload ảnh Multipart dành cho Mobile App & các luồng hiện trường (POD, chữ ký, hoàn hàng, chấm công).
 */
@RestController
@RequestMapping("/api/v1/media")
@RequiredArgsConstructor
public class MediaController {

    private static final Set<String> ALLOWED_CATEGORIES = Set.of("pod", "signature", "return", "attendance", "mobile");

    private final CloudinaryUploadService cloudinaryUploadService;

    @PostMapping("/upload")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadMedia(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "category", defaultValue = "mobile") String category
    ) throws IOException {
        String normalized = category != null ? category.trim().toLowerCase() : "mobile";
        String safeCategory = ALLOWED_CATEGORIES.contains(normalized) ? normalized : "mobile";
        String folder = "rikkei-post/" + safeCategory;
        String url = cloudinaryUploadService.uploadImage(file, folder);
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url, "category", safeCategory), "Tải ảnh thành công"));
    }
}
