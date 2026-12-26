package vn.rikkei.post.dto.dispatch;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantOrderCompletedEvent {
    private String eventId;
    private Long orderId;
    private String trackingCode;
    private Long driverId;
    private BigDecimal shippingFee;
    private BigDecimal driverCommissionAmount;
    private BigDecimal driverNetAmount;
    private String paymentMethod;
    private String completedAt;
}
