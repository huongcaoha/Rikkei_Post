package vn.rikkei.post.dto.order;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderRiskAssessmentResponse {
    private int riskScore;
    private String riskLevel; // LOW, MEDIUM, HIGH, CRITICAL
    private boolean threeStrikeFlagged;
    private long historicalTotalOrders;
    private long historicalReturnCount;
    private long historicalFailedAttempts;
    private List<String> recommendedActions;
    private boolean suggestRequireOtp;
    private String explanation;
}
