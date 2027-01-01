package vn.rikkei.post.dto.chat;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderChatMessageResponse {
    private Long id;
    private Long orderId;
    private String trackingCode;
    private Long senderUserId;
    private String senderRole;
    private String senderName;
    private String content;
    private LocalDateTime createdAt;
    private boolean mine;
}
