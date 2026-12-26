package vn.rikkei.post.dto.dispatch;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InternalOrderStatusRequest {
    private Long driverId;

    @NotBlank(message = "Trạng thái không được để trống")
    private String status; // "PICKED_UP", "DELIVERED", "RETURNING", "RETURNED", "WAITING_DRIVER", "NO_DRIVER"

    private String podPhotoUrl;
    private String podSignatureUrl;
    private Double podLatitude;
    private Double podLongitude;
    private String podReceiverName;
    private BigDecimal returnFeeAmount;
    private String returnReason;
}
