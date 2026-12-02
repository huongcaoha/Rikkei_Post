package vn.rikkei.post.dto.payroll;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdatePayrollRequest {

    @Min(value = 1, message = "Số ngày công chuẩn phải >= 1")
    private Integer standardWorkDays;

    @DecimalMin(value = "0.0", message = "Số ngày công thực tế không được âm")
    private Double actualWorkDays;

    @DecimalMin(value = "0.0", message = "Tổng giờ làm không được âm")
    private Double totalWorkHours;

    @DecimalMin(value = "0.0", message = "Số giờ tăng ca không được âm")
    private Double overtimeHours;

    @Min(value = 0, message = "Số đơn giao thành công không được âm")
    private Integer deliveredOrdersCount;

    @Min(value = 0, message = "Số đơn lấy thành công không được âm")
    private Integer pickedOrdersCount;

    @DecimalMin(value = "0.0", message = "Cự ly chuyến xe không được âm")
    private Double totalTripKm;

    @Min(value = 0, message = "Số kiện chia chọn không được âm")
    private Integer sortedPackagesCount;

    @DecimalMin(value = "0.0", message = "Lương vị trí P1 không được âm")
    private BigDecimal baseSalaryP1;

    @DecimalMin(value = "0.0", message = "Lương sản lượng P2 không được âm")
    private BigDecimal productionSalaryP2;

    @DecimalMin(value = "0.0", message = "Thưởng KPI P3 không được âm")
    private BigDecimal bonusKpiP3;

    @DecimalMin(value = "0.0", message = "Phụ cấp xăng xe không được âm")
    private BigDecimal fuelAllowance;

    @DecimalMin(value = "0.0", message = "Phụ cấp điện thoại không được âm")
    private BigDecimal phoneAllowance;

    @DecimalMin(value = "0.0", message = "Phụ cấp khác không được âm")
    private BigDecimal otherAllowances;

    @DecimalMin(value = "0.0", message = "Khấu trừ vi phạm không được âm")
    private BigDecimal violationDeductions;

    @DecimalMin(value = "0.0", message = "Tạm giữ COD không được âm")
    private BigDecimal codPendingHolding;

    @Valid
    private List<PayrollAdjustmentItemDto> adjustmentItems;
}
