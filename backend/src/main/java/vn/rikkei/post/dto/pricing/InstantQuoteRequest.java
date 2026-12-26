package vn.rikkei.post.dto.pricing;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantQuoteRequest {
    private Double senderLat;
    private Double senderLng;
    private Double receiverLat;
    private Double receiverLng;
    private Double distanceKm;
    private String provinceName;
    private BigDecimal codAmount;
    private BigDecimal itemValue;
}
