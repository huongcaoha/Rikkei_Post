package vn.rikkei.post.service;

import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse;
import vn.rikkei.post.entity.PricingSurgeRule;

public interface SurgeAdvisorService {

    SurgeSuggestionResponse evaluateSurgeSuggestions();

    PricingSurgeRule applySuggestedAction();

    PricingSurgeRule applySuggestedAction(SurgeSuggestionResponse.ApplyRequest request);
}
