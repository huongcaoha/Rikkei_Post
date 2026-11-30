package vn.rikkei.post.dto.payroll;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AccountantDashboardResponse {
    // 1. Tổng tiền COD thu hộ từ khách hàng
    private BigDecimal totalCodCollected;

    // 2. Tổng số tiền phải chi trả cho khách hàng (sau khi khấu trừ cước)
    private BigDecimal totalMerchantPayable;

    // 3. Tổng lợi nhuận / doanh thu tiền ship của toàn bộ đơn hàng
    private BigDecimal totalShippingRevenue;

    // 4. Tổng số tiền đã chi (Phiếu chi duyệt + Lương nhân viên đã giải ngân)
    private BigDecimal totalExpenses;

    // 5. Lợi nhuận ròng = Doanh thu ship - Tổng chi phí
    private BigDecimal netProfit;

    // 6. Số lượng chờ duyệt
    private long pendingVouchersCount;
    private long pendingPayrollCount;

    // 7. Tổng số phiếu thu & chi đã duyệt trong kỳ
    private BigDecimal approvedReceiptsAmount;
    private BigDecimal approvedPaymentsAmount;
    private BigDecimal paidSalariesAmount;

    // 8. Tóm tắt theo danh mục chi
    private Map<String, BigDecimal> expenseBreakdownByCategory;

    // --- THỐNG KÊ TOÀN THỜI GIAN (ALL-TIME COMPANY TREASURY & ORDERS) ---
    // 9. Tổng tiền mặt & số dư công ty đang nắm giữ từ trước đến giờ
    private BigDecimal allTimeCompanyCash;

    // 10. Tổng doanh thu cước vận chuyển tích lũy toàn thời gian (các đơn hoàn tất)
    private BigDecimal allTimeShippingRevenue;

    // 11. Tổng tiền COD đã thu hộ toàn thời gian
    private BigDecimal allTimeCodCollected;

    // 12. Tổng tiền COD đã chi trả cho các Shop toàn thời gian
    private BigDecimal allTimeCodPaidToMerchants;

    // 13. Tổng tiền COD thực tế đang tạm giữ hộ các Shop (chưa chi trả đối soát)
    private BigDecimal allTimeCodHoldingForMerchants;

    // 14. Tổng chi phí hoạt động & lương đã chi toàn thời gian
    private BigDecimal allTimeExpenses;

    // 15. Tổng số đơn giao thành công & hoàn hàng thành công toàn thời gian
    private long allTimeDeliveredOrdersCount;
    private long allTimeReturnedOrdersCount;

    // 16. Số đơn giao & hoàn trong kỳ thống kê
    private long periodDeliveredOrdersCount;
    private long periodReturnedOrdersCount;
}
