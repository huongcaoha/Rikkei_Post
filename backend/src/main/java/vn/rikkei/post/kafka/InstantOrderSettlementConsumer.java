package vn.rikkei.post.kafka;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import vn.rikkei.post.dto.dispatch.InstantOrderCompletedEvent;
import vn.rikkei.post.service.InstantSettlementService;

@Component
@RequiredArgsConstructor
@Slf4j
public class InstantOrderSettlementConsumer {

    private final InstantSettlementService instantSettlementService;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    @KafkaListener(
            topics = "instant-order-completed",
            groupId = "${spring.kafka.consumer.group-id:rkp-logistics-group}"
    )
    public void onOrderCompleted(String payload) {
        if (payload == null || payload.isBlank()) {
            log.warn("Nhận message rỗng trên topic instant-order-completed, bỏ qua.");
            return;
        }
        try {
            ObjectMapper mapper = resolveMapper();
            InstantOrderCompletedEvent event = mapper.readValue(payload, InstantOrderCompletedEvent.class);
            instantSettlementService.settleCompletedOrder(event);
        } catch (JsonProcessingException | IllegalArgumentException ex) {
            log.error("Không thể parse JSON trên topic instant-order-completed (bỏ qua tránh retry loop): {} | payload={}",
                    ex.getMessage(), payload);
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
