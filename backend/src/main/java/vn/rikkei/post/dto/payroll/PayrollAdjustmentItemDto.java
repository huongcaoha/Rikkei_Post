package vn.rikkei.post.dto.payroll;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PayrollAdjustmentItemDto {
    private Long id;

    @NotBlank(message = "Loại khoản lương không được để trống")
    private String itemType;

    @NotBlank(message = "Tính chất khoản lương (ADDITION/DEDUCTION) không được để trống")
    private String direction; // ADDITION | DEDUCTION

    @NotBlank(message = "Tên khoản lương/thưởng/phạt không được để trống")
    private String title;

    @NotNull(message = "Số tiền không được để trống")
    @DecimalMin(value = "0.0", message = "Số tiền không được âm")
    private BigDecimal amount;

    private String notes;
}
