package vn.rikkei.post.dto.dispatch;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InternalOrderDto {
    private Long orderId;
    private String trackingCode;
    private String serviceType;
    private String senderName;
    private String senderPhone;
    private String senderAddress;
    private Double senderLat;
    private Double senderLng;
    private String receiverName;
    private String receiverPhone;
    private String receiverAddress;
    private Double receiverLat;
    private Double receiverLng;
    private Double distanceKm;
    private BigDecimal shippingFee;
    private BigDecimal surgeAmount;
    private BigDecimal totalFee;
    private BigDecimal codAmount;
    private String paymentParty;
    private String paymentMethod;
    private BigDecimal driverCommissionAmount;
    private Long instantDriverId;
    private String instantDispatchStatus;
    private String currentStatus;
}
