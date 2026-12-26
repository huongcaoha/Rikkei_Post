package vn.rikkei.post.service;

import vn.rikkei.post.dto.pricing.InstantPricingConfigRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.dto.pricing.PricingSurgeRuleRequest;
import vn.rikkei.post.entity.InstantPricingConfig;
import vn.rikkei.post.entity.PricingSurgeRule;

import java.time.LocalDateTime;
import java.util.List;

public interface InstantPricingService {

    InstantPricingConfig getActiveConfig();

    InstantPricingConfig updateConfig(InstantPricingConfigRequest request);

    List<PricingSurgeRule> listSurgeRules(Boolean activeOnly);

    PricingSurgeRule createSurgeRule(PricingSurgeRuleRequest request);

    PricingSurgeRule updateSurgeRule(Long id, PricingSurgeRuleRequest request);

    PricingSurgeRule toggleSurgeRule(Long id);

    void deleteSurgeRule(Long id);

    InstantQuoteResponse calculateInstantQuote(InstantQuoteRequest request);

    InstantQuoteResponse calculateInstantQuote(InstantQuoteRequest request, LocalDateTime evaluationTime);
}
