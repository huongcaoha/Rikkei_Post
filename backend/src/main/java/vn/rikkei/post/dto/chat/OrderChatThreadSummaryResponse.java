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
public class OrderChatThreadSummaryResponse {
    private Long orderId;
    private String trackingCode;
    private String currentStatus;
    private String instantDispatchStatus;
    private boolean chatOpen;
    private String closedReason;
    private Long driverId;
    private String driverName;
    private String driverPhone;
    private String driverAvatarUrl;
    private Long shopId;
    private String shopName;
    private String lastMessage;
    private String lastSenderRole;
    private String lastSenderName;
    private LocalDateTime lastMessageAt;
    private long messageCount;
}
