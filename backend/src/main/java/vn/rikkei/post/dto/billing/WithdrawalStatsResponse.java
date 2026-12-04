package vn.rikkei.post.dto.billing;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WithdrawalStatsResponse {
    private LocalDate selectedDate;
    private BigDecimal dayTotalAmount;
    private long dayCount;

    private int selectedMonth;
    private int selectedYear;
    private BigDecimal monthTotalAmount;
    private long monthCount;

    private BigDecimal yearTotalAmount;
    private long yearCount;

    private BigDecimal allTimeTotalAmount;
    private long allTimeCount;
    private BigDecimal avgWithdrawalAmount;
    private BigDecimal maxWithdrawalAmount;
    private long uniqueUsersCount;

    private long completedCount;
    private long pendingCount;
    private long rejectedCount;

    private List<PeriodBucket> dailyBreakdownInMonth;
    private List<PeriodBucket> monthlyBreakdownInYear;
    private List<PeriodBucket> yearlyBreakdown;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PeriodBucket {
        private String key;
        private String label;
        private long count;
        private BigDecimal totalAmount;
    }
}
