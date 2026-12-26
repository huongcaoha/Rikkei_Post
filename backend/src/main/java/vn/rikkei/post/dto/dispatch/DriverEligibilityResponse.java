package vn.rikkei.post.dto.dispatch;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverEligibilityResponse {
    private boolean eligible;
    private Long driverId;
    private String fullName;
    private String phoneNumber;
    private String vehiclePlate;
    private BigDecimal availableBalance;
    private BigDecimal requiredCommission;
    private String reason;
}
