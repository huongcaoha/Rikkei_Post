package vn.rikkei.post.dto.pricing;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantPricingConfigRequest {

    @NotNull(message = "Giá mở cửa không được để trống")
    @DecimalMin(value = "0", message = "Giá mở cửa phải >= 0")
    private BigDecimal baseFare;

    @NotNull(message = "Quãng đường cơ sở không được để trống")
    @Min(value = 0, message = "Quãng đường cơ sở phải >= 0")
    private Double baseDistanceKm;

    @NotNull(message = "Đơn giá mỗi km không được để trống")
    @DecimalMin(value = "0", message = "Đơn giá mỗi km phải >= 0")
    private BigDecimal pricePerKm;

    @NotNull(message = "Cước tối thiểu không được để trống")
    @DecimalMin(value = "0", message = "Cước tối thiểu phải >= 0")
    private BigDecimal minFare;

    @NotNull(message = "Tỷ lệ chiết khấu tài xế không được để trống")
    @DecimalMin(value = "0", message = "Tỷ lệ chiết khấu phải >= 0")
    private BigDecimal driverCommissionRate;

    @Min(value = 1, message = "Số đơn tối đa tài xế nhận cùng lúc phải từ 1 trở lên")
    @Max(value = 20, message = "Số đơn tối đa tài xế nhận cùng lúc không vượt quá 20")
    private Integer maxActiveInstantOrdersPerDriver;

    private Boolean isActive;
}
