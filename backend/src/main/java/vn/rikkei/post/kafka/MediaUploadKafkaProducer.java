package vn.rikkei.post.kafka;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import vn.rikkei.post.dto.kafka.MediaUploadTaskEvent;
import vn.rikkei.post.service.CloudinaryUploadService;
import vn.rikkei.post.service.RedisService;

import java.util.Base64;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

@Component
@Slf4j
public class MediaUploadKafkaProducer {

    public static final String TOPIC_MEDIA_UPLOAD = "rkp.media.upload";
    private static final String REDIS_MEDIA_BUFFER_PREFIX = "rkp:media:buf:";

    private final CloudinaryUploadService cloudinaryUploadService;

    @Autowired(required = false)
    private KafkaTemplate<String, String> kafkaTemplate;

    @Autowired(required = false)
    private RedisService redisService;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    public MediaUploadKafkaProducer(CloudinaryUploadService cloudinaryUploadService) {
        this.cloudinaryUploadService = cloudinaryUploadService;
    }

    public void enqueueUpload(MediaUploadTaskEvent event) {
        if (event == null) {
            return;
        }

        String rawBase64 = event.getBase64Bytes();
        MediaUploadTaskEvent kafkaPayload = MediaUploadTaskEvent.builder()
                .taskId(event.getTaskId())
                .category(event.getCategory())
                .folder(event.getFolder())
                .publicId(event.getPublicId())
                .format(event.getFormat())
                .expectedUrl(event.getExpectedUrl())
                .createdAt(event.getCreatedAt())
                .base64Bytes(rawBase64)
                .build();

        // Offload binary base64 to Redis buffer if available so Kafka records stay lightweight (< 1 KB)
        if (redisService != null && rawBase64 != null && !rawBase64.isBlank()) {
            String bufKey = REDIS_MEDIA_BUFFER_PREFIX + event.getTaskId();
            try {
                redisService.set(bufKey, rawBase64, 15, TimeUnit.MINUTES);
                Object verify = redisService.get(bufKey);
                if (verify != null) {
                    kafkaPayload.setRedisKey(bufKey);
                    kafkaPayload.setBase64Bytes(null);
                }
            } catch (Exception e) {
                log.warn("Không thể lưu buffer ảnh tạm trên Redis, gửi inline qua Kafka: {}", e.getMessage());
            }
        }

        if (kafkaTemplate == null) {
            runAsyncFallback(event);
            return;
        }

        try {
            ObjectMapper mapper = objectMapper != null ? objectMapper : new ObjectMapper().registerModule(new JavaTimeModule());
            String json = mapper.writeValueAsString(kafkaPayload);
            kafkaTemplate.send(TOPIC_MEDIA_UPLOAD, event.getTaskId(), json)
                    .whenComplete((result, ex) -> {
                        if (ex != null) {
                            log.error("Kafka Media Producer: Lỗi gửi taskId={} tới Kafka, chạy fallback async: {}",
                                    event.getTaskId(), ex.getMessage());
                            runAsyncFallback(event);
                        } else if (result != null) {
                            log.info("Kafka Media Producer: Đã đẩy task upload ảnh taskId={} tới partition={}, offset={}",
                                    event.getTaskId(),
                                    result.getRecordMetadata().partition(),
                                    result.getRecordMetadata().offset());
                        }
                    });
        } catch (Exception ex) {
            log.error("Kafka Media Producer: Ngoại lệ serialize taskId={}, chạy fallback async: {}",
                    event.getTaskId(), ex.getMessage());
            runAsyncFallback(event);
        }
    }

    private void runAsyncFallback(MediaUploadTaskEvent event) {
        String rawBase64 = event.getBase64Bytes();
        if ((rawBase64 == null || rawBase64.isBlank()) && event.getRedisKey() != null && redisService != null) {
            Object cached = redisService.get(event.getRedisKey());
            if (cached != null) {
                rawBase64 = cached.toString();
            }
        }
        final String finalBase64 = rawBase64;
        if (finalBase64 == null || finalBase64.isBlank()) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                byte[] bytes = Base64.getDecoder().decode(finalBase64);
                cloudinaryUploadService.uploadBytesWithPublicId(
                        bytes,
                        event.getFolder(),
                        event.getPublicId(),
                        event.getFormat()
                );
            } catch (Exception e) {
                log.error("Async fallback upload ảnh thất bại cho taskId={}: {}", event.getTaskId(), e.getMessage());
            }
        });
    }
}
