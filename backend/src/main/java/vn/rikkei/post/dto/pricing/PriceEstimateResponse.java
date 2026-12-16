package vn.rikkei.post.dto.pricing;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PriceEstimateResponse {
    private Integer actualWeightGram;
    private Integer volumetricWeightGram;
    private Integer billableWeightGram;
    private String zoneType; // INTRA_PROVINCE, INTRA_REGION, INTER_REGION_NEAR (Trục chính), INTER_REGION_FAR (Các tỉnh khác)
    private String zoneLabel;
    private BigDecimal shippingFee;
    private BigDecimal insuranceFee;
    private BigDecimal codFee;
    private String pickupType;
    private BigDecimal pickupFee;
    private Boolean isPickupFree;
    private String pickupFeeNote;
    private BigDecimal totalFee;
    private Integer estimatedDeliveryMinHours;
    private Integer estimatedDeliveryHours;
    private String estimatedDeliveryText;
    private LocalDateTime estimatedDeliveryAt;
}
