package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.kafka.MediaUploadTaskEvent;
import vn.rikkei.post.kafka.MediaUploadKafkaProducer;
import vn.rikkei.post.service.CloudinaryUploadService;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;

/**
 * Endpoint upload ảnh Multipart dành cho Mobile App & các luồng hiện trường (POD, chữ ký, hoàn hàng, chấm công).
 */
@RestController
@RequestMapping("/api/v1/media")
@RequiredArgsConstructor
public class MediaController {

    private static final Set<String> ALLOWED_CATEGORIES = Set.of("pod", "signature", "return", "attendance", "mobile", "driver-docs");

    private final CloudinaryUploadService cloudinaryUploadService;

    @Autowired(required = false)
    private MediaUploadKafkaProducer mediaUploadKafkaProducer;

    @PostMapping("/upload-driver-doc")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadDriverDoc(
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        String url = cloudinaryUploadService.uploadImage(file, "rikkei-post/driver-docs");
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url, "category", "driver-docs"), "Tải ảnh hồ sơ lên Cloudinary thành công"));
    }

    @PostMapping("/upload-driver-doc-async")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadDriverDocAsync(
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        if (mediaUploadKafkaProducer != null) {
            return enqueueAsyncUpload(file, "driver-docs", "rikkei-post/driver-docs");
        }
        String url = cloudinaryUploadService.uploadImage(file, "rikkei-post/driver-docs");
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url, "category", "driver-docs", "queued", "false"), "Tải ảnh hồ sơ lên Cloudinary thành công"));
    }

    @PostMapping("/upload")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadMedia(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "category", defaultValue = "mobile") String category
    ) throws IOException {
        String safeCategory = resolveSafeCategory(category);
        String folder = "rikkei-post/" + safeCategory;
        String url = cloudinaryUploadService.uploadImage(file, folder);
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url, "category", safeCategory), "Tải ảnh thành công"));
    }

    @PostMapping("/upload-async")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadMediaAsync(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "category", defaultValue = "mobile") String category
    ) throws IOException {
        String safeCategory = resolveSafeCategory(category);
        String folder = "rikkei-post/" + safeCategory;
        if (mediaUploadKafkaProducer != null) {
            return enqueueAsyncUpload(file, safeCategory, folder);
        }
        String url = cloudinaryUploadService.uploadImage(file, folder);
        return ResponseEntity.ok(ApiResponse.success(Map.of("url", url, "category", safeCategory, "queued", "false"), "Tải ảnh thành công"));
    }

    @PostMapping("/upload-base64-async")
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadBase64Async(
            @RequestBody Map<String, String> body
    ) throws IOException {
        String base64Data = body != null ? body.get("base64Data") : null;
        String safeCategory = resolveSafeCategory(body != null ? body.get("category") : "mobile");
        String folder = "rikkei-post/" + safeCategory;
        if (mediaUploadKafkaProducer != null) {
            CloudinaryUploadService.PreparedAsyncUpload prepared =
                    cloudinaryUploadService.prepareAsyncBase64Upload(base64Data, folder);
            mediaUploadKafkaProducer.enqueueUpload(MediaUploadTaskEvent.builder()
                    .taskId(prepared.taskId())
                    .category(safeCategory)
                    .folder(prepared.folder())
                    .publicId(prepared.publicId())
                    .format(prepared.format())
                    .expectedUrl(prepared.expectedUrl())
                    .base64Bytes(prepared.base64Bytes())
                    .createdAt(Instant.now())
                    .build());
            return ResponseEntity.ok(ApiResponse.success(
                    Map.of(
                            "url", prepared.expectedUrl(),
                            "category", safeCategory,
                            "taskId", prepared.taskId(),
                            "queued", "true"
                    ),
                    "Đã tiếp nhận ảnh Base64 và đưa vào hàng đợi Kafka xử lý ngầm"
            ));
        }
        String url = cloudinaryUploadService.uploadBase64Image(base64Data, folder, safeCategory);
        return ResponseEntity.ok(ApiResponse.success(
                Map.of("url", url, "category", safeCategory, "queued", "false"),
                "Tải ảnh thành công"
        ));
    }

    private ResponseEntity<ApiResponse<Map<String, String>>> enqueueAsyncUpload(
            MultipartFile file, String safeCategory, String folder
    ) throws IOException {
        CloudinaryUploadService.PreparedAsyncUpload prepared = cloudinaryUploadService.prepareAsyncUpload(file, folder);
        mediaUploadKafkaProducer.enqueueUpload(MediaUploadTaskEvent.builder()
                .taskId(prepared.taskId())
                .category(safeCategory)
                .folder(prepared.folder())
                .publicId(prepared.publicId())
                .format(prepared.format())
                .expectedUrl(prepared.expectedUrl())
                .base64Bytes(prepared.base64Bytes())
                .createdAt(Instant.now())
                .build());
        return ResponseEntity.ok(ApiResponse.success(
                Map.of(
                        "url", prepared.expectedUrl(),
                        "category", safeCategory,
                        "taskId", prepared.taskId(),
                        "queued", "true"
                ),
                "Đã tiếp nhận ảnh và đưa vào hàng đợi Kafka xử lý ngầm"
        ));
    }

    private String resolveSafeCategory(String category) {
        String normalized = category != null ? category.trim().toLowerCase() : "mobile";
        return ALLOWED_CATEGORIES.contains(normalized) ? normalized : "mobile";
    }
}
