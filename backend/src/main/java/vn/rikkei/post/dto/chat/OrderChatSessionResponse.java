package vn.rikkei.post.dto.chat;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderChatSessionResponse {
    private Long orderId;
    private String trackingCode;
    private String serviceType;
    private String currentStatus;
    private String instantDispatchStatus;
    private boolean chatAvailable;
    private boolean chatOpen;
    private String closedReason;
    private Long driverId;
    private String driverName;
    private String driverPhone;
    private String driverAvatarUrl;
    private Long shopId;
    private String shopName;
    private List<OrderChatMessageResponse> messages;
}
