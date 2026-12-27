package vn.rikkei.post.dto.dispatch;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DriverCancelOrderRequest {

    @NotNull(message = "driverId không được để trống")
    private Long driverId;

    @NotBlank(message = "Vui lòng chọn hoặc nhập lý do hủy đơn")
    private String reason;
}
