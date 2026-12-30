package vn.rikkei.post.service;

import vn.rikkei.post.dto.order.OrderRiskAssessmentRequest;
import vn.rikkei.post.dto.order.OrderRiskAssessmentResponse;

public interface OrderRiskScoringService {
    OrderRiskAssessmentResponse assessRisk(OrderRiskAssessmentRequest request);
}
