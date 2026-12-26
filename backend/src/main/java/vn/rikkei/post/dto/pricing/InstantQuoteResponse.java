package vn.rikkei.post.dto.pricing;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InstantQuoteResponse {
    private Double distanceKm;
    private BigDecimal baseAmount;
    private BigDecimal surgeAmount;
    private String surgeRuleSummary;
    private List<AppliedSurgeRuleDto> appliedRules;
    private BigDecimal shippingFee;
    private BigDecimal codFee;
    private BigDecimal insuranceFee;
    private BigDecimal totalFee;
    private BigDecimal driverCommissionRate;
    private BigDecimal driverCommissionAmount;
    private BigDecimal driverNetAmount;
    private BigDecimal requiredDriverWalletBalance;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AppliedSurgeRuleDto {
        private Long id;
        private String name;
        private String ruleType;
        private String adjustmentMode;
        private BigDecimal value;
    }
}
