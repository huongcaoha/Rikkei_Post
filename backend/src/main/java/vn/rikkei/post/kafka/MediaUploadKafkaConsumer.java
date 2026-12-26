package vn.rikkei.post.kafka;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.rikkei.post.dto.kafka.MediaUploadTaskEvent;
import vn.rikkei.post.service.CloudinaryUploadService;
import vn.rikkei.post.service.RedisService;

import java.util.Base64;

@Component
@Slf4j
public class MediaUploadKafkaConsumer {

    private final CloudinaryUploadService cloudinaryUploadService;

    @Autowired(required = false)
    private RedisService redisService;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    public MediaUploadKafkaConsumer(CloudinaryUploadService cloudinaryUploadService) {
        this.cloudinaryUploadService = cloudinaryUploadService;
    }

    @KafkaListener(
            topics = MediaUploadKafkaProducer.TOPIC_MEDIA_UPLOAD,
            groupId = "${spring.kafka.consumer.group-id:rkp-logistics-group}"
    )
    public void onMediaUploadTask(String payload) {
        if (payload == null || payload.isBlank()) {
            log.warn("Kafka Media Consumer: Nhận payload rỗng, bỏ qua.");
            return;
        }
        try {
            ObjectMapper mapper = resolveMapper();
            MediaUploadTaskEvent event = mapper.readValue(payload, MediaUploadTaskEvent.class);
            processEvent(event);
        } catch (Exception ex) {
            log.error("Kafka Media Consumer: Không thể xử lý task upload ngầm: {}", ex.getMessage(), ex);
        }
    }

    public void processEvent(MediaUploadTaskEvent event) {
        if (event == null) {
            return;
        }
        String base64 = event.getBase64Bytes();
        if ((base64 == null || base64.isBlank()) && event.getRedisKey() != null && redisService != null) {
            Object cached = redisService.get(event.getRedisKey());
            if (cached != null) {
                base64 = cached.toString();
            }
        }

        if (base64 == null || base64.isBlank()) {
            log.warn("Kafka Media Consumer: Thiếu dữ liệu ảnh cho taskId={} (expectedUrl={})",
                    event.getTaskId(), event.getExpectedUrl());
            return;
        }

        try {
            byte[] bytes = Base64.getDecoder().decode(base64);
            String uploadedUrl = cloudinaryUploadService.uploadBytesWithPublicId(
                    bytes,
                    event.getFolder(),
                    event.getPublicId(),
                    event.getFormat()
            );
            log.info("Kafka Media Consumer: Upload Cloudinary hoàn tất taskId={} -> {}", event.getTaskId(), uploadedUrl);
            if (event.getRedisKey() != null && redisService != null) {
                redisService.delete(event.getRedisKey());
            }
        } catch (Exception ex) {
            log.error("Kafka Media Consumer: Lỗi upload Cloudinary cho taskId={}: {}", event.getTaskId(), ex.getMessage(), ex);
        }
    }

    private ObjectMapper resolveMapper() {
        if (objectMapper != null) {
            return objectMapper;
        }
        ObjectMapper fallback = new ObjectMapper();
        fallback.registerModule(new JavaTimeModule());
        fallback.configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        return fallback;
    }
}
