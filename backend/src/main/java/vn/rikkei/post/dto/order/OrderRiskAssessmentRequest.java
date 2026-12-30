package vn.rikkei.post.dto.order;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderRiskAssessmentRequest {
    private String receiverPhone;
    private BigDecimal codAmount;
    private BigDecimal itemValue;
    private String itemName;
    private String serviceType;
    private Integer receiverProvinceId;
    private String receiverWardName;
}
