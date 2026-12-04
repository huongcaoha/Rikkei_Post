package vn.rikkei.post.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class CloudinaryUploadService {

    private static final long MAX_IMAGE_SIZE_BYTES = 10L * 1024 * 1024; // 10MB
    private static final Set<String> ALLOWED_IMAGE_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"
    );
    private static final Set<String> ALLOWED_IMAGE_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "webp", "gif"
    );

    private final Cloudinary cloudinary;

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
