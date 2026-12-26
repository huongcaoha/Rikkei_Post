package vn.rikkei.post.dto.kafka;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/**
 * Sự kiện Kafka chạy ngầm upload hình ảnh lên Cloudinary để giải phóng luồng HTTP cho Mobile/Web.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MediaUploadTaskEvent {
    private String taskId;
    private String category;
    private String folder;
    private String publicId;
    private String format;
    private String expectedUrl;
    private String redisKey;
    private String base64Bytes;
    private Instant createdAt;
}
