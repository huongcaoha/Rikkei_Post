package vn.rikkei.post.dto.complaint;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderComplaintResponse {
    private Long id;
    private Long orderId;
    private String trackingCode;
    private String orderStatus;
    private String serviceType;
    private String itemName;
    private BigDecimal codAmount;
    private BigDecimal totalFee;
    private String paymentParty;
    private String paymentMethod;
    private LocalDateTime deliveredAt;
    private Long merchantId;
    private String merchantName;
    private String merchantPhone;
    private String senderName;
    private String senderPhone;
    private String senderAddress;
    private String receiverName;
    private String receiverPhone;
    private String receiverAddress;
    private Long driverId;
    private String driverName;
    private String driverPhone;
    private String driverAvatarUrl;
    private String driverVehiclePlate;
    private String driverVehicleBrand;
    private String driverTypeLabel;
    private String category;
    private String categoryLabel;
    private String title;
    private String description;
    private String evidenceUrls;
    private String status;
    private String resolutionNote;
    private Long resolvedBy;
    private String resolvedByName;
    private LocalDateTime resolvedAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
