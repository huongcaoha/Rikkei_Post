package vn.rikkei.post.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class CloudinaryUploadService {

    public record PreparedAsyncUpload(
            String taskId,
            String folder,
            String publicId,
            String format,
            String expectedUrl,
            String base64Bytes
    ) {}

    private static final long MAX_IMAGE_SIZE_BYTES = 10L * 1024 * 1024; // 10MB
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"
    );
    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "gif"
    );

    private final Cloudinary cloudinary;

    @Value("${cloudinary.cloud-name:dowtvwrtk}")
    private String configuredCloudName;

    /**
     * Tải ảnh lên Cloudinary và trả về đường dẫn HTTPS secure_url.
     */
    @SuppressWarnings("unchecked")
    public String uploadImage(MultipartFile file, String folder) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp hình ảnh hợp lệ để tải lên!");
        }
        if (file.getSize() > MAX_IMAGE_SIZE_BYTES) {
            throw new IllegalArgumentException("Dung lượng ảnh vượt quá giới hạn tối đa 10MB!");
        }

        String rawName = file.getOriginalFilename();
        String originalName = (rawName != null && !rawName.isBlank()) ? rawName : "image";
        String ext = validateAllowedImage(file, originalName);
        String publicId = buildSafePublicId(originalName, ext);
        String targetFolder = (folder != null && !folder.isBlank()) ? folder.trim() : "rikkei-post/posts";

        Map<String, Object> uploadParams = ObjectUtils.asMap(
                "folder", targetFolder,
                "public_id", publicId,
                "resource_type", "image",
                "overwrite", true
        );

        Map<String, Object> result = cloudinary.uploader().upload(file.getBytes(), uploadParams);
        Object secureUrl = result.get("secure_url");
        String url = secureUrl != null ? secureUrl.toString() : result.get("url").toString();
        log.info("☁️ Đã tải ảnh lên Cloudinary thành công: {} -> {}", originalName, url);
        return url;
    }

    /**
     * Tải ảnh Base64 (Data URL hoặc chuỗi Base64 thuần) lên Cloudinary và trả về HTTPS secure_url.
     */
    @SuppressWarnings("unchecked")
    public String uploadBase64Image(String base64Data, String folder, String prefix) throws IOException {
        if (base64Data == null || base64Data.isBlank()) {
            throw new IllegalArgumentException("Dữ liệu ảnh Base64 không được để trống!");
        }
        String payload = base64Data.trim();
        if (!payload.startsWith("data:")) {
            payload = "data:image/jpeg;base64," + payload;
        }
        String targetFolder = (folder != null && !folder.isBlank()) ? folder.trim() : "rikkei-post/avatars";
        String safePrefix = (prefix != null && !prefix.isBlank())
                ? prefix.replaceAll("[^a-zA-Z0-9_-]", "_").toLowerCase()
                : "face";
        String publicId = safePrefix + "_" + UUID.randomUUID().toString().substring(0, 8);

        Map<String, Object> uploadParams = ObjectUtils.asMap(
                "folder", targetFolder,
                "public_id", publicId,
                "resource_type", "image",
                "overwrite", true
        );
        Map<String, Object> result = cloudinary.uploader().upload(payload, uploadParams);
        Object secureUrl = result.get("secure_url");
        return secureUrl != null ? secureUrl.toString() : result.get("url").toString();
    }

    private String validateAllowedImage(MultipartFile file, String originalName) {
        int dotIdx = originalName.lastIndexOf('.');
        String ext = (dotIdx > 0 && dotIdx < originalName.length() - 1)
                ? originalName.substring(dotIdx + 1).toLowerCase()
                : "";
        String rawContentType = file.getContentType();
        String contentType = rawContentType != null ? rawContentType.toLowerCase() : "";
        boolean mimeAllowed = ALLOWED_IMAGE_TYPES.contains(contentType);
        boolean fallbackExtAllowed = ("application/octet-stream".equals(contentType) || contentType.isBlank())
                && ALLOWED_IMAGE_EXTENSIONS.contains(ext);
        if (!mimeAllowed && !fallbackExtAllowed) {
            throw new IllegalArgumentException("Định dạng file không hỗ trợ! Chỉ chấp nhận ảnh JPG, PNG, WEBP hoặc GIF.");
        }
        return ext;
    }

    /**
     * Chuẩn bị upload ảnh chạy ngầm qua Kafka: validate file ngay lập tức, sinh public_id + URL Cloudinary dự kiến
     * để trả về client trong < 20ms trước khi Kafka Consumer thực thi upload thật ở chế độ background.
     */
    public PreparedAsyncUpload prepareAsyncUpload(MultipartFile file, String folder) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp hình ảnh hợp lệ để tải lên!");
        }
        if (file.getSize() > MAX_IMAGE_SIZE_BYTES) {
            throw new IllegalArgumentException("Dung lượng ảnh vượt quá giới hạn tối đa 10MB!");
        }

        String rawName = file.getOriginalFilename();
        String originalName = (rawName != null && !rawName.isBlank()) ? rawName : "image";
        String ext = validateAllowedImage(file, originalName);
        byte[] bytes = file.getBytes();
        String format = detectFormat(bytes, file.getContentType(), ext);
        String publicId = buildSafePublicId(originalName, format);
        String targetFolder = (folder != null && !folder.isBlank()) ? folder.trim() : "rikkei-post/posts";
        String cloudName = resolveCloudName();
        String expectedUrl = String.format(
                "https://res.cloudinary.com/%s/image/upload/%s/%s.%s",
                cloudName, targetFolder, publicId, format
        );
        String taskId = UUID.randomUUID().toString();
        String base64Bytes = Base64.getEncoder().encodeToString(bytes);

        return new PreparedAsyncUpload(taskId, targetFolder, publicId, format, expectedUrl, base64Bytes);
    }

    public PreparedAsyncUpload prepareAsyncBase64Upload(String base64Data, String folder) {
        if (base64Data == null || base64Data.isBlank()) {
            throw new IllegalArgumentException("Dữ liệu ảnh Base64 không được để trống!");
        }
        String raw = base64Data.trim();
        String contentType = "image/jpeg";
        int commaIdx = raw.indexOf(',');
        if (raw.startsWith("data:") && commaIdx > 0) {
            String header = raw.substring(5, commaIdx).toLowerCase();
            int semiIdx = header.indexOf(';');
            contentType = semiIdx > 0 ? header.substring(0, semiIdx) : header;
            raw = raw.substring(commaIdx + 1);
        }
        raw = raw.replaceAll("\\s+", "");
        byte[] bytes = Base64.getDecoder().decode(raw);
        if (bytes.length == 0) {
            throw new IllegalArgumentException("Dữ liệu ảnh trống!");
        }
        if (bytes.length > MAX_IMAGE_SIZE_BYTES) {
            throw new IllegalArgumentException("Dung lượng ảnh vượt quá giới hạn tối đa 10MB!");
        }
        String format = detectFormat(bytes, contentType, "jpg");
        String publicId = buildSafePublicId("pod", format);
        String targetFolder = (folder != null && !folder.isBlank()) ? folder.trim() : "rikkei-post/pod";
        String cloudName = resolveCloudName();
        String expectedUrl = String.format(
                "https://res.cloudinary.com/%s/image/upload/%s/%s.%s",
                cloudName, targetFolder, publicId, format
        );
        String taskId = UUID.randomUUID().toString();
        String normalizedBase64 = Base64.getEncoder().encodeToString(bytes);
        return new PreparedAsyncUpload(taskId, targetFolder, publicId, format, expectedUrl, normalizedBase64);
    }

    /**
     * Upload bytes lên Cloudinary với public_id và format cố định (được gọi bởi Kafka Consumer).
     */
    @SuppressWarnings("unchecked")
    public String uploadBytesWithPublicId(byte[] bytes, String folder, String publicId, String format) throws IOException {
        if (bytes == null || bytes.length == 0) {
            throw new IllegalArgumentException("Dữ liệu ảnh trống, không thể upload lên Cloudinary!");
        }
        String targetFolder = (folder != null && !folder.isBlank()) ? folder.trim() : "rikkei-post/posts";
        Map<String, Object> uploadParams = ObjectUtils.asMap(
                "folder", targetFolder,
                "public_id", publicId,
                "resource_type", "image",
                "overwrite", true
        );
        if (format != null && !format.isBlank()) {
            uploadParams.put("format", format);
        }
        Map<String, Object> result = cloudinary.uploader().upload(bytes, uploadParams);
        Object secureUrl = result.get("secure_url");
        return secureUrl != null ? secureUrl.toString() : result.get("url").toString();
    }

    private String resolveCloudName() {
        if (cloudinary != null && cloudinary.config != null
                && cloudinary.config.cloudName != null && !cloudinary.config.cloudName.isBlank()) {
            return cloudinary.config.cloudName;
        }
        return (configuredCloudName != null && !configuredCloudName.isBlank())
                ? configuredCloudName.trim()
                : "dowtvwrtk";
    }

    private String detectFormat(byte[] bytes, String contentType, String ext) {
        if (bytes != null && bytes.length >= 4) {
            if ((bytes[0] & 0xFF) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
                return "png";
            }
            if ((bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
                return "jpg";
            }
            if (bytes[0] == 'G' && bytes[1] == 'I' && bytes[2] == 'F') {
                return "gif";
            }
            if (bytes.length >= 12 && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                    && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
                return "webp";
            }
        }
        if (contentType != null) {
            String lower = contentType.toLowerCase();
            if (lower.contains("png")) return "png";
            if (lower.contains("webp")) return "webp";
            if (lower.contains("gif")) return "gif";
        }
        if (ext != null && !ext.isBlank()) {
            return "jpeg".equalsIgnoreCase(ext) ? "jpg" : ext.toLowerCase();
        }
        return "jpg";
    }

    private String buildSafePublicId(String originalName, String ext) {
        int dotIdx = originalName.lastIndexOf('.');
        String stem = dotIdx > 0 ? originalName.substring(0, dotIdx) : originalName;
        String baseName = stem.replaceAll("[^a-zA-Z0-9_-]", "_").toLowerCase();
        if (baseName.isBlank()) {
            baseName = ext.isBlank() ? "img" : "img_" + ext;
        }
        return baseName + "_" + UUID.randomUUID().toString().substring(0, 8);
    }
}
