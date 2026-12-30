package vn.rikkei.post.service.impl;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.pricing.PricingSurgeRuleRequest;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse.DemandZoneDto;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse.GoDemandZonesPayload;
import vn.rikkei.post.entity.PricingSurgeRule;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.service.SurgeAdvisorService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@Slf4j
public class SurgeAdvisorServiceImpl implements SurgeAdvisorService {

    public static final String AI_SURGE_RULE_NAME = "Phụ thu Cao điểm (AI Dispatch)";
    private static final String RULE_TYPE_PEAK_HOUR = "PEAK_HOUR";
    private static final String MODE_MULTIPLIER = "MULTIPLIER";
    private static final BigDecimal MIN_MULTIPLIER = new BigDecimal("1.20");
    private static final BigDecimal MAX_MULTIPLIER = new BigDecimal("1.50");
    private static final BigDecimal DEFAULT_MULTIPLIER = new BigDecimal("1.30");

    private final InstantPricingService instantPricingService;
    private final RestTemplate restTemplate;
    private final Object applyLock = new Object();

    @Value("${app.go-dispatch.url:http://go-dispatch:8085}")
    private String goDispatchUrl = "http://go-dispatch:8085";

    @Value("${app.internal-secret:rkp-internal-dispatch-secret-2026}")
    private String internalSecret = "rkp-internal-dispatch-secret-2026";

    @Autowired
    public SurgeAdvisorServiceImpl(InstantPricingService instantPricingService) {
        this(instantPricingService, createDefaultTimeoutRestTemplate());
    }

    public SurgeAdvisorServiceImpl(InstantPricingService instantPricingService, RestTemplate restTemplate) {
        this.instantPricingService = instantPricingService;
        this.restTemplate = restTemplate != null ? restTemplate : createDefaultTimeoutRestTemplate();
    }

    private static RestTemplate createDefaultTimeoutRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(2500);
        return new RestTemplate(factory);
    }

    private record GoDemandZonesFetchResult(boolean online, GoDemandZonesPayload payload) {
        static GoDemandZonesFetchResult offline() {
            return new GoDemandZonesFetchResult(false, null);
        }

        static GoDemandZonesFetchResult online(GoDemandZonesPayload payload) {
            return new GoDemandZonesFetchResult(true, payload);
        }
    }

    private record EvaluationSnapshot(SurgeSuggestionResponse response, List<PricingSurgeRule> allRules) {
    }

    @Override
    public SurgeSuggestionResponse evaluateSurgeSuggestions() {
        return evaluateInternal().response();
    }

    @Override
    public PricingSurgeRule applySuggestedAction() {
        return applySuggestedAction(null);
    }

    @Override
    public PricingSurgeRule applySuggestedAction(SurgeSuggestionResponse.ApplyRequest request) {
        synchronized (applyLock) {
            EvaluationSnapshot snapshot = evaluateInternal();
            SurgeSuggestionResponse suggestion = snapshot.response();
            List<PricingSurgeRule> allRules = snapshot.allRules();

            String action = request != null && request.getAction() != null
                    ? request.getAction().trim().toUpperCase(Locale.ROOT)
                    : "";

            if (action.isEmpty()) {
                if (suggestion.isShouldEnableSurge()) {
                    action = "ENABLE";
                } else if (suggestion.isShouldDisableSurge()) {
                    action = "DISABLE";
                } else {
                    return allRules.stream()
                            .filter(this::isAiPeakRule)
                            .findFirst()
                            .orElse(null);
                }
            }

            if ("ENABLE".equals(action)) {
                BigDecimal targetMultiplier = resolveTargetApplyMultiplier(request, suggestion);
                List<PricingSurgeRule> aiRules = allRules.stream()
                        .filter(this::isAiPeakRule)
                        .sorted(Comparator
                                .comparing((PricingSurgeRule r) -> !Boolean.TRUE.equals(r.getIsActive()))
                                .thenComparing(PricingSurgeRule::getId, Comparator.nullsLast(Long::compareTo)))
                        .toList();

                if (!aiRules.isEmpty()) {
                    PricingSurgeRule primary = aiRules.get(0);
                    for (int i = 1; i < aiRules.size(); i++) {
                        Long duplicateId = aiRules.get(i).getId();
                        if (duplicateId != null) {
                            instantPricingService.deleteSurgeRule(duplicateId);
                        }
                    }

                    boolean alreadyActive = Boolean.TRUE.equals(primary.getIsActive());
                    boolean sameMode = MODE_MULTIPLIER.equalsIgnoreCase(primary.getAdjustmentMode());
                    boolean sameValue = primary.getValue() != null
                            && primary.getValue().compareTo(targetMultiplier) == 0;
                    boolean sameName = AI_SURGE_RULE_NAME.equals(primary.getName());
                    boolean unboundedWindow = primary.getStartAt() == null && primary.getEndAt() == null;
                    if (alreadyActive && sameMode && sameValue && sameName && unboundedWindow) {
                        return primary;
                    }
                    PricingSurgeRuleRequest updateReq = PricingSurgeRuleRequest.builder()
                            .name(AI_SURGE_RULE_NAME)
                            .ruleType(RULE_TYPE_PEAK_HOUR)
                            .adjustmentMode(MODE_MULTIPLIER)
                            .value(targetMultiplier)
                            .provinceName(primary.getProvinceName())
                            .startAt(null)
                            .endAt(null)
                            .isActive(true)
                            .build();
                    return instantPricingService.updateSurgeRule(primary.getId(), updateReq);
                }

                PricingSurgeRuleRequest createReq = PricingSurgeRuleRequest.builder()
                        .name(AI_SURGE_RULE_NAME)
                        .ruleType(RULE_TYPE_PEAK_HOUR)
                        .adjustmentMode(MODE_MULTIPLIER)
                        .value(targetMultiplier)
                        .isActive(true)
                        .build();
                return instantPricingService.createSurgeRule(createReq);
            }

            if ("DISABLE".equals(action)) {
                List<PricingSurgeRule> activeAiRules = allRules.stream()
                        .filter(r -> this.isAiPeakRule(r) && Boolean.TRUE.equals(r.getIsActive()))
                        .toList();

                if (activeAiRules.isEmpty()) {
                    return allRules.stream()
                            .filter(this::isAiPeakRule)
                            .findFirst()
                            .orElse(null);
                }

                PricingSurgeRule lastToggled = null;
                for (PricingSurgeRule target : activeAiRules) {
                    lastToggled = instantPricingService.toggleSurgeRule(target.getId());
                }
                return lastToggled;
            }

            throw new IllegalArgumentException("Hành động áp dụng đề xuất phụ thu không hợp lệ: " + action);
        }
    }

    private EvaluationSnapshot evaluateInternal() {
        GoDemandZonesFetchResult fetch = fetchDemandZonesSafe();
        List<PricingSurgeRule> rawRules = instantPricingService.listSurgeRules(false);
        List<PricingSurgeRule> allRules = rawRules != null ? rawRules : List.of();
        LocalDateTime now = LocalDateTime.now();
        List<PricingSurgeRule> activePeakRules = allRules.stream()
                .filter(r -> isPeakHourRule(r) && isRuleCurrentlyApplicable(r, now))
                .toList();

        if (!fetch.online() || fetch.payload() == null) {
            SurgeSuggestionResponse offlineRes = SurgeSuggestionResponse.builder()
                    .shouldEnableSurge(false)
                    .shouldDisableSurge(false)
                    .recommendedRuleType(RULE_TYPE_PEAK_HOUR)
                    .recommendedMultiplier(BigDecimal.ONE)
                    .summary("Hệ thống điều phối (go-dispatch) hiện không phản hồi. Tạm thời giữ nguyên quy tắc phụ thu hiện tại.")
                    .hotZones(List.of())
                    .activePeakRules(activePeakRules)
                    .goDispatchAvailable(false)
                    .totalWaitingOrders(0)
                    .totalOnlineDrivers(0)
                    .build();
            return new EvaluationSnapshot(offlineRes, allRules);
        }

        GoDemandZonesPayload payload = fetch.payload();
        List<DemandZoneDto> rawZones = payload.getZones() != null ? payload.getZones() : List.of();
        List<DemandZoneDto> hotZones = rawZones.stream()
                .filter(Objects::nonNull)
                .map(this::sanitizeZone)
                .filter(this::isHotZone)
                .sorted(Comparator
                        .comparingDouble(DemandZoneDto::getDemandRatio).reversed()
                        .thenComparing(Comparator.comparingInt(DemandZoneDto::getWaitingOrders).reversed()))
                .toList();

        if (!hotZones.isEmpty()) {
            BigDecimal peakMultiplier = hotZones.stream()
                    .map(this::resolveZoneMultiplier)
                    .max(Comparator.naturalOrder())
                    .orElse(DEFAULT_MULTIPLIER);

            BigDecimal maxActiveMultiplier = activePeakRules.stream()
                    .filter(r -> MODE_MULTIPLIER.equalsIgnoreCase(r.getAdjustmentMode()) && r.getValue() != null)
                    .map(PricingSurgeRule::getValue)
                    .max(Comparator.naturalOrder())
                    .orElse(BigDecimal.ZERO);

            boolean shouldEnable = activePeakRules.isEmpty() || maxActiveMultiplier.compareTo(peakMultiplier) < 0;
            DemandZoneDto topZone = hotZones.get(0);
            String multStr = peakMultiplier.stripTrailingZeros().toPlainString();
            String summary = shouldEnable
                    ? String.format(Locale.ROOT,
                            "Phát hiện %d vùng nóng nhu cầu cao (cao nhất: %d đơn chờ / %d tài xế, tỷ lệ %.1fx). Đề xuất bật phụ thu giờ cao điểm ×%s.",
                            hotZones.size(), topZone.getWaitingOrders(), topZone.getOnlineDrivers(), topZone.getDemandRatio(), multStr)
                    : String.format(Locale.ROOT,
                            "Phát hiện %d vùng nóng (%d đơn chờ / %d tài xế). Phụ thu giờ cao điểm hiện tại đã đáp ứng hệ số đề xuất ×%s.",
                            hotZones.size(), topZone.getWaitingOrders(), topZone.getOnlineDrivers(), multStr);

            SurgeSuggestionResponse res = SurgeSuggestionResponse.builder()
                    .shouldEnableSurge(shouldEnable)
                    .shouldDisableSurge(false)
                    .recommendedRuleType(RULE_TYPE_PEAK_HOUR)
                    .recommendedMultiplier(peakMultiplier)
                    .summary(summary)
                    .hotZones(hotZones)
                    .activePeakRules(activePeakRules)
                    .goDispatchAvailable(true)
                    .totalWaitingOrders(payload.getTotalWaitingOrders())
                    .totalOnlineDrivers(payload.getTotalOnlineDrivers())
                    .generatedAt(payload.getGeneratedAt())
                    .build();
            return new EvaluationSnapshot(res, allRules);
        }

        List<PricingSurgeRule> activeAiRules = activePeakRules.stream()
                .filter(this::isAiPeakRule)
                .toList();
        boolean shouldDisable = !activeAiRules.isEmpty();
        String summary = shouldDisable
                ? String.format(Locale.ROOT,
                        "Nhu cầu tại các khu vực đã hạ nhiệt (%d đơn chờ / %d tài xế trực tuyến), nhưng vẫn còn %d quy tắc phụ thu AI đang bật. Đề xuất tắt phụ thu.",
                        payload.getTotalWaitingOrders(), payload.getTotalOnlineDrivers(), activeAiRules.size())
                : String.format(Locale.ROOT,
                        "Cung - cầu điều phối đang cân bằng (%d đơn chờ / %d tài xế trực tuyến). Chưa cần bật phụ thu cao điểm.",
                        payload.getTotalWaitingOrders(), payload.getTotalOnlineDrivers());

        SurgeSuggestionResponse coolRes = SurgeSuggestionResponse.builder()
                .shouldEnableSurge(false)
                .shouldDisableSurge(shouldDisable)
                .recommendedRuleType(RULE_TYPE_PEAK_HOUR)
                .recommendedMultiplier(BigDecimal.ONE)
                .summary(summary)
                .hotZones(List.of())
                .activePeakRules(activePeakRules)
                .goDispatchAvailable(true)
                .totalWaitingOrders(payload.getTotalWaitingOrders())
                .totalOnlineDrivers(payload.getTotalOnlineDrivers())
                .generatedAt(payload.getGeneratedAt())
                .build();
        return new EvaluationSnapshot(coolRes, allRules);
    }

    private GoDemandZonesFetchResult fetchDemandZonesSafe() {
        if (goDispatchUrl == null || goDispatchUrl.isBlank()) {
            return GoDemandZonesFetchResult.offline();
        }
        try {
            String base = goDispatchUrl.trim().replaceAll("/+$", "");
            String url = base + "/api/v1/internal/dispatch/demand-zones";
            HttpHeaders headers = new HttpHeaders();
            if (internalSecret != null && !internalSecret.isBlank()) {
                headers.set("X-Internal-Secret", internalSecret);
            }
            ResponseEntity<GoDemandZonesPayload> response = restTemplate.exchange(
                    url,
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    GoDemandZonesPayload.class
            );
            GoDemandZonesPayload body = response != null ? response.getBody() : null;
            if (body == null) {
                return GoDemandZonesFetchResult.offline();
            }
            return GoDemandZonesFetchResult.online(body);
        } catch (Exception ex) {
            log.warn("Không thể truy vấn demand-zones từ go-dispatch ({}): {}", goDispatchUrl, ex.getMessage());
            return GoDemandZonesFetchResult.offline();
        }
    }

    private DemandZoneDto sanitizeZone(DemandZoneDto zone) {
        double ratio = Double.isFinite(zone.getDemandRatio()) ? Math.max(0.0, zone.getDemandRatio()) : 0.0;
        double mult = Double.isFinite(zone.getRecommendedMultiplier()) ? Math.max(1.0, zone.getRecommendedMultiplier()) : 1.0;
        return DemandZoneDto.builder()
                .zoneId(zone.getZoneId())
                .centerLat(Double.isFinite(zone.getCenterLat()) ? zone.getCenterLat() : 0.0)
                .centerLng(Double.isFinite(zone.getCenterLng()) ? zone.getCenterLng() : 0.0)
                .radiusMeters(Double.isFinite(zone.getRadiusMeters()) && zone.getRadiusMeters() > 0 ? zone.getRadiusMeters() : 1000.0)
                .waitingOrders(Math.max(0, zone.getWaitingOrders()))
                .onlineDrivers(Math.max(0, zone.getOnlineDrivers()))
                .demandRatio(ratio)
                .recommendedMultiplier(mult)
                .intensity(zone.getIntensity() != null ? zone.getIntensity().trim().toUpperCase(Locale.ROOT) : "NORMAL")
                .build();
    }

    private boolean isHotZone(DemandZoneDto zone) {
        if (zone == null) {
            return false;
        }
        String intensity = zone.getIntensity() != null ? zone.getIntensity().trim().toUpperCase(Locale.ROOT) : "";
        return "SURGE".equals(intensity)
                || "HIGH".equals(intensity)
                || zone.getDemandRatio() >= 2.0
                || zone.getWaitingOrders() >= 2;
    }

    private BigDecimal resolveZoneMultiplier(DemandZoneDto zone) {
        double raw = zone.getRecommendedMultiplier();
        if (Double.isFinite(raw) && raw >= 1.1) {
            return clampMultiplier(BigDecimal.valueOf(raw));
        }
        double ratio = Double.isFinite(zone.getDemandRatio()) ? zone.getDemandRatio() : 0.0;
        int waiting = Math.max(0, zone.getWaitingOrders());
        if (waiting >= 8 || ratio >= 5.0) {
            return new BigDecimal("1.50");
        }
        if (waiting >= 6 || ratio >= 4.0) {
            return new BigDecimal("1.40");
        }
        if (waiting >= 4 || ratio >= 3.0) {
            return new BigDecimal("1.30");
        }
        return new BigDecimal("1.20");
    }

    private BigDecimal resolveTargetApplyMultiplier(
            SurgeSuggestionResponse.ApplyRequest request,
            SurgeSuggestionResponse suggestion
    ) {
        if (request != null && request.getMultiplier() != null && request.getMultiplier().compareTo(BigDecimal.ONE) > 0) {
            return clampMultiplier(request.getMultiplier());
        }
        if (suggestion.getRecommendedMultiplier() != null && suggestion.getRecommendedMultiplier().compareTo(BigDecimal.ONE) > 0) {
            return clampMultiplier(suggestion.getRecommendedMultiplier());
        }
        return DEFAULT_MULTIPLIER;
    }

    private BigDecimal clampMultiplier(BigDecimal val) {
        if (val == null) {
            return DEFAULT_MULTIPLIER;
        }
        BigDecimal scaled = val.setScale(2, RoundingMode.HALF_UP);
        if (scaled.compareTo(MIN_MULTIPLIER) < 0) {
            return MIN_MULTIPLIER;
        }
        if (scaled.compareTo(MAX_MULTIPLIER) > 0) {
            return MAX_MULTIPLIER;
        }
        return scaled;
    }

    private boolean isPeakHourRule(PricingSurgeRule rule) {
        return rule != null && RULE_TYPE_PEAK_HOUR.equalsIgnoreCase(rule.getRuleType());
    }

    private boolean isRuleCurrentlyApplicable(PricingSurgeRule rule, LocalDateTime now) {
        if (rule == null || !Boolean.TRUE.equals(rule.getIsActive())) {
            return false;
        }
        if (rule.getStartAt() != null && now.isBefore(rule.getStartAt())) {
            return false;
        }
        if (rule.getEndAt() != null && now.isAfter(rule.getEndAt())) {
            return false;
        }
        return true;
    }

    private boolean isAiPeakRule(PricingSurgeRule rule) {
        if (!isPeakHourRule(rule) || rule.getName() == null) {
            return false;
        }
        String norm = rule.getName().trim().toLowerCase(Locale.ROOT);
        return norm.contains("ai dispatch") || norm.startsWith("[ai]") || norm.contains("(ai)");
    }
}
