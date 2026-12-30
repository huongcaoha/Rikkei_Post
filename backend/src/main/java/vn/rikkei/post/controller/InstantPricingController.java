package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.pricing.InstantPricingConfigRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.dto.pricing.PricingSurgeRuleRequest;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse;
import vn.rikkei.post.entity.InstantPricingConfig;
import vn.rikkei.post.entity.PricingSurgeRule;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.service.SurgeAdvisorService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/pricing/instant")
@RequiredArgsConstructor
public class InstantPricingController {

    private final InstantPricingService instantPricingService;
    private final SurgeAdvisorService surgeAdvisorService;

    @GetMapping("/config")
    public ResponseEntity<ApiResponse<InstantPricingConfig>> getConfig() {
        return ResponseEntity.ok(ApiResponse.success(instantPricingService.getActiveConfig()));
    }

    @PutMapping("/config")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<InstantPricingConfig>> updateConfig(
            @Valid @RequestBody InstantPricingConfigRequest request
    ) {
        InstantPricingConfig updated = instantPricingService.updateConfig(request);
        return ResponseEntity.ok(ApiResponse.success(updated, "Cập nhật cấu hình giá Hỏa tốc thành công"));
    }

    @GetMapping("/surge-rules")
    public ResponseEntity<ApiResponse<List<PricingSurgeRule>>> listSurgeRules(
            @RequestParam(required = false) Boolean activeOnly
    ) {
        return ResponseEntity.ok(ApiResponse.success(instantPricingService.listSurgeRules(activeOnly)));
    }

    @PostMapping("/surge-rules")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PricingSurgeRule>> createSurgeRule(
            @Valid @RequestBody PricingSurgeRuleRequest request
    ) {
        PricingSurgeRule created = instantPricingService.createSurgeRule(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(created, "Tạo quy tắc phụ thu thành công"));
    }

    @PutMapping("/surge-rules/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PricingSurgeRule>> updateSurgeRule(
            @PathVariable Long id,
            @Valid @RequestBody PricingSurgeRuleRequest request
    ) {
        PricingSurgeRule updated = instantPricingService.updateSurgeRule(id, request);
        return ResponseEntity.ok(ApiResponse.success(updated, "Cập nhật quy tắc phụ thu thành công"));
    }

    @PatchMapping("/surge-rules/{id}/toggle")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PricingSurgeRule>> toggleSurgeRule(@PathVariable Long id) {
        PricingSurgeRule updated = instantPricingService.toggleSurgeRule(id);
        return ResponseEntity.ok(ApiResponse.success(updated, "Đã thay đổi trạng thái quy tắc phụ thu"));
    }

    @DeleteMapping("/surge-rules/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteSurgeRule(@PathVariable Long id) {
        instantPricingService.deleteSurgeRule(id);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã xóa quy tắc phụ thu thành công"));
    }

    @PostMapping("/quote")
    public ResponseEntity<ApiResponse<InstantQuoteResponse>> calculateQuote(
            @RequestBody InstantQuoteRequest request
    ) {
        InstantQuoteResponse quote = instantPricingService.calculateInstantQuote(request);
        return ResponseEntity.ok(ApiResponse.success(quote, "Báo giá giao hàng Hỏa tốc thành công"));
    }

    @GetMapping("/surge-suggestions")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<SurgeSuggestionResponse>> getSurgeSuggestions() {
        SurgeSuggestionResponse suggestion = surgeAdvisorService.evaluateSurgeSuggestions();
        return ResponseEntity.ok(ApiResponse.success(suggestion, "Đánh giá đề xuất phụ thu giờ cao điểm thành công"));
    }

    @PostMapping("/surge-suggestions/apply")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PricingSurgeRule>> applySurgeSuggestion(
            @RequestBody(required = false) SurgeSuggestionResponse.ApplyRequest request
    ) {
        PricingSurgeRule rule = surgeAdvisorService.applySuggestedAction(request);
        return ResponseEntity.ok(ApiResponse.success(rule, "Đã áp dụng đề xuất phụ thu giờ cao điểm"));
    }
}
