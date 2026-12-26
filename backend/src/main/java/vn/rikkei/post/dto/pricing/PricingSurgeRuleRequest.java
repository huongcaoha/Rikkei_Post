package vn.rikkei.post.dto.pricing;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PricingSurgeRuleRequest {

    @NotBlank(message = "Tên quy tắc phụ thu không được để trống")
    private String name;

    @NotBlank(message = "Loại quy tắc không được để trống")
    private String ruleType; // "WEATHER", "HOLIDAY", "PEAK_HOUR", "CUSTOM"

    @NotBlank(message = "Chế độ điều chỉnh không được để trống")
    private String adjustmentMode; // "MULTIPLIER", "FIXED_ADD"

    @NotNull(message = "Giá trị phụ thu không được để trống")
    @DecimalMin(value = "0", message = "Giá trị phụ thu phải >= 0")
    private BigDecimal value;

    private String provinceName;
    private LocalDateTime startAt;
    private LocalDateTime endAt;
    private Boolean isActive;
}
