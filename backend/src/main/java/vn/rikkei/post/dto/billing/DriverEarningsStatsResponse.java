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
public class DriverEarningsStatsResponse {
    private String period; // DAY, WEEK, MONTH, YEAR
    private LocalDate anchorDate;

    private BigDecimal todayEarnings;
    private BigDecimal weekEarnings;
    private BigDecimal monthEarnings;
    private BigDecimal yearEarnings;

    private BigDecimal periodGrossShippingFee;
    private BigDecimal periodCommissionAmount;
    private BigDecimal periodNetEarnings;
    private BigDecimal periodOnlineEarnings;
    private BigDecimal periodCashNetEarnings;
    private long periodCompletedCount;
    private long periodReturnedCount;

    private BigDecimal periodTotalDeposited;
    private BigDecimal periodTotalWithdrawn;
    private BigDecimal periodWalletEarningTxSum;
    private BigDecimal periodWalletCommissionTxSum;

    private List<EarningsBucketDto> buckets;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EarningsBucketDto {
        private String key;
        private String label;
        private BigDecimal grossShippingFee;
        private BigDecimal commissionAmount;
        private BigDecimal netEarnings;
        private long completedCount;
        private long returnedCount;
    }
}
