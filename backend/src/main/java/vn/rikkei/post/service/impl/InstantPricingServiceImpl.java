package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.pricing.InstantPricingConfigRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.dto.pricing.PricingSurgeRuleRequest;
import vn.rikkei.post.entity.InstantPricingConfig;
import vn.rikkei.post.entity.PricingPolicy;
import vn.rikkei.post.entity.PricingSurgeRule;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.InstantPricingConfigRepository;
import vn.rikkei.post.repository.PricingPolicyRepository;
import vn.rikkei.post.repository.PricingSurgeRuleRepository;
import vn.rikkei.post.service.InstantPricingService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class InstantPricingServiceImpl implements InstantPricingService {

    private static final double EARTH_RADIUS_KM = 6371.0;
    private static final double HAVERSINE_ROAD_FACTOR = 1.3;
    private static final double ZERO_COORD_EPSILON = 1e-4;
    private static final BigDecimal INSTANT_MIN_FARE_FLOOR = BigDecimal.valueOf(20000);
    private static final Set<String> ALLOWED_RULE_TYPES = Set.of("WEATHER", "HOLIDAY", "PEAK_HOUR", "CUSTOM");
    private static final Set<String> ALLOWED_ADJUSTMENT_MODES = Set.of("MULTIPLIER", "FIXED_ADD");

    private final InstantPricingConfigRepository configRepository;
    private final PricingSurgeRuleRepository surgeRuleRepository;

    @Autowired(required = false)
    private PricingPolicyRepository pricingPolicyRepository;

    @Override
    @Transactional(readOnly = true)
    public InstantPricingConfig getActiveConfig() {
        InstantPricingConfig cfg = configRepository.findFirstByIsActiveTrueOrderByIdAsc()
                .or(() -> configRepository.findFirstByOrderByIdAsc())
                .orElseGet(() -> InstantPricingConfig.builder().minFare(INSTANT_MIN_FARE_FLOOR).build());
        if (cfg.getMinFare() == null || cfg.getMinFare().compareTo(INSTANT_MIN_FARE_FLOOR) < 0) {
            cfg.setMinFare(INSTANT_MIN_FARE_FLOOR);
        }
        if (cfg.getMaxActiveInstantOrdersPerDriver() == null || cfg.getMaxActiveInstantOrdersPerDriver() < 1) {
            cfg.setMaxActiveInstantOrdersPerDriver(1);
        }
        return cfg;
    }

    @Override
    @Transactional
    public InstantPricingConfig updateConfig(InstantPricingConfigRequest request) {
        if (request.getMinFare() != null && request.getMinFare().compareTo(INSTANT_MIN_FARE_FLOOR) < 0) {
            throw new IllegalArgumentException("Phí tối thiểu giao hàng Hỏa tốc phải từ 20,000 VNĐ trở lên!");
        }
        InstantPricingConfig cfg = configRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> InstantPricingConfig.builder().build());

        cfg.setBaseFare(request.getBaseFare());
        cfg.setBaseDistanceKm(request.getBaseDistanceKm());
        cfg.setPricePerKm(request.getPricePerKm());
        cfg.setMinFare(request.getMinFare() != null
                ? request.getMinFare().max(INSTANT_MIN_FARE_FLOOR)
                : INSTANT_MIN_FARE_FLOOR);
        cfg.setDriverCommissionRate(request.getDriverCommissionRate());
        if (request.getMaxActiveInstantOrdersPerDriver() != null) {
            int maxOrders = request.getMaxActiveInstantOrdersPerDriver();
            if (maxOrders < 1 || maxOrders > 20) {
                throw new IllegalArgumentException("Số đơn Hỏa tốc tối đa mỗi tài xế nhận cùng lúc phải từ 1 đến 20 đơn!");
            }
            cfg.setMaxActiveInstantOrdersPerDriver(maxOrders);
        } else if (cfg.getMaxActiveInstantOrdersPerDriver() == null || cfg.getMaxActiveInstantOrdersPerDriver() < 1) {
            cfg.setMaxActiveInstantOrdersPerDriver(1);
        }
        if (request.getIsActive() != null) {
            cfg.setIsActive(request.getIsActive());
        }
        return configRepository.save(cfg);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PricingSurgeRule> listSurgeRules(Boolean activeOnly) {
        if (Boolean.TRUE.equals(activeOnly)) {
            return surgeRuleRepository.findByIsActiveTrueOrderByIdAsc();
        }
        return surgeRuleRepository.findAllByOrderByIdAsc();
    }

    @Override
    @Transactional
    public PricingSurgeRule createSurgeRule(PricingSurgeRuleRequest request) {
        validateSurgeRuleRequest(request);
        PricingSurgeRule rule = PricingSurgeRule.builder()
                .name(request.getName().trim())
                .ruleType(request.getRuleType().trim().toUpperCase())
                .adjustmentMode(request.getAdjustmentMode().trim().toUpperCase())
                .value(request.getValue())
                .provinceName(normalizeBlankToNull(request.getProvinceName()))
                .startAt(request.getStartAt())
                .endAt(request.getEndAt())
                .isActive(request.getIsActive() == null || Boolean.TRUE.equals(request.getIsActive()))
                .build();
        return surgeRuleRepository.save(rule);
    }

    @Override
    @Transactional
    public PricingSurgeRule updateSurgeRule(Long id, PricingSurgeRuleRequest request) {
        validateSurgeRuleRequest(request);
        PricingSurgeRule rule = surgeRuleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quy tắc phụ thu ID: " + id));
        rule.setName(request.getName().trim());
        rule.setRuleType(request.getRuleType().trim().toUpperCase());
        rule.setAdjustmentMode(request.getAdjustmentMode().trim().toUpperCase());
        rule.setValue(request.getValue());
        rule.setProvinceName(normalizeBlankToNull(request.getProvinceName()));
        rule.setStartAt(request.getStartAt());
        rule.setEndAt(request.getEndAt());
        if (request.getIsActive() != null) {
            rule.setIsActive(request.getIsActive());
        }
        return surgeRuleRepository.save(rule);
    }

    @Override
    @Transactional
    public PricingSurgeRule toggleSurgeRule(Long id) {
        PricingSurgeRule rule = surgeRuleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy quy tắc phụ thu ID: " + id));
        rule.setIsActive(!Boolean.TRUE.equals(rule.getIsActive()));
        return surgeRuleRepository.save(rule);
    }

    @Override
    @Transactional
    public void deleteSurgeRule(Long id) {
        if (!surgeRuleRepository.existsById(id)) {
            throw new ResourceNotFoundException("Không tìm thấy quy tắc phụ thu ID: " + id);
        }
        surgeRuleRepository.deleteById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public InstantQuoteResponse calculateInstantQuote(InstantQuoteRequest request) {
        return calculateInstantQuote(request, LocalDateTime.now());
    }

    @Override
    @Transactional(readOnly = true)
    public InstantQuoteResponse calculateInstantQuote(InstantQuoteRequest request, LocalDateTime evaluationTime) {
        InstantPricingConfig cfg = getActiveConfig();
        LocalDateTime now = evaluationTime != null ? evaluationTime : LocalDateTime.now();

        double distanceKm = resolveDistanceKm(request);
        double baseDistanceKm = cfg.getBaseDistanceKm() != null ? cfg.getBaseDistanceKm() : 2.0;

        BigDecimal rawBase;
        if (distanceKm <= baseDistanceKm) {
            rawBase = cfg.getBaseFare();
        } else {
            BigDecimal extraKm = BigDecimal.valueOf(distanceKm - baseDistanceKm);
            rawBase = cfg.getBaseFare().add(extraKm.multiply(cfg.getPricePerKm()));
        }

        BigDecimal minFare = cfg.getMinFare() != null
                ? cfg.getMinFare().max(INSTANT_MIN_FARE_FLOOR)
                : INSTANT_MIN_FARE_FLOOR;
        BigDecimal baseAmount = rawBase.setScale(0, RoundingMode.HALF_UP).max(minFare);

        List<PricingSurgeRule> allActive = surgeRuleRepository.findByIsActiveTrueOrderByIdAsc();
        List<PricingSurgeRule> matchingRules = allActive.stream()
                .filter(rule -> isRuleApplicable(rule, now, request != null ? request.getProvinceName() : null))
                .sorted(Comparator.comparing(PricingSurgeRule::getId, Comparator.nullsLast(Long::compareTo)))
                .toList();

        List<PricingSurgeRule> multipliers = matchingRules.stream()
                .filter(r -> "MULTIPLIER".equalsIgnoreCase(r.getAdjustmentMode()))
                .toList();
        List<PricingSurgeRule> fixedAdds = matchingRules.stream()
                .filter(r -> "FIXED_ADD".equalsIgnoreCase(r.getAdjustmentMode()))
                .toList();

        BigDecimal running = baseAmount;
        List<InstantQuoteResponse.AppliedSurgeRuleDto> appliedDtos = new ArrayList<>();
        List<String> summaryParts = new ArrayList<>();

        for (PricingSurgeRule r : multipliers) {
            BigDecimal val = r.getValue() != null ? r.getValue() : BigDecimal.ONE;
            running = running.multiply(val).setScale(0, RoundingMode.HALF_UP);
            appliedDtos.add(toAppliedDto(r));
            summaryParts.add(r.getName() + " (x" + val.stripTrailingZeros().toPlainString() + ")");
        }
        for (PricingSurgeRule r : fixedAdds) {
            BigDecimal val = r.getValue() != null ? r.getValue() : BigDecimal.ZERO;
            running = running.add(val).setScale(0, RoundingMode.HALF_UP);
            appliedDtos.add(toAppliedDto(r));
            summaryParts.add(r.getName() + " (+" + val.setScale(0, RoundingMode.HALF_UP).toPlainString() + "đ)");
        }

        BigDecimal totalShippingFee = running.max(minFare);
        BigDecimal surgeAmount = totalShippingFee.subtract(baseAmount).max(BigDecimal.ZERO);

        BigDecimal commissionRate = cfg.getDriverCommissionRate() != null
                ? cfg.getDriverCommissionRate()
                : new BigDecimal("0.2000");
        BigDecimal driverCommissionAmount = totalShippingFee.multiply(commissionRate).setScale(0, RoundingMode.HALF_UP);
        BigDecimal driverNetAmount = totalShippingFee.subtract(driverCommissionAmount);

        BigDecimal codFee = computeCodFee(request != null ? request.getCodAmount() : null);
        BigDecimal insuranceFee = computeInsuranceFee(request != null ? request.getItemValue() : null);
        BigDecimal totalFee = totalShippingFee.add(codFee).add(insuranceFee);

        return InstantQuoteResponse.builder()
                .distanceKm(distanceKm)
                .baseAmount(baseAmount)
                .surgeAmount(surgeAmount)
                .surgeRuleSummary(summaryParts.isEmpty() ? null : String.join(", ", summaryParts))
                .appliedRules(appliedDtos)
                .shippingFee(totalShippingFee)
                .codFee(codFee)
                .insuranceFee(insuranceFee)
                .totalFee(totalFee)
                .driverCommissionRate(commissionRate)
                .driverCommissionAmount(driverCommissionAmount)
                .driverNetAmount(driverNetAmount)
                .requiredDriverWalletBalance(driverCommissionAmount)
                .build();
    }

    private double resolveDistanceKm(InstantQuoteRequest request) {
        if (request == null) {
            return 0.0;
        }
        if (request.getDistanceKm() != null && request.getDistanceKm() > 0) {
            return BigDecimal.valueOf(request.getDistanceKm()).setScale(2, RoundingMode.HALF_UP).doubleValue();
        }
        if (hasValidCoordinates(request.getSenderLat(), request.getSenderLng(), request.getReceiverLat(), request.getReceiverLng())) {
            if (Double.compare(request.getSenderLat(), request.getReceiverLat()) == 0
                    && Double.compare(request.getSenderLng(), request.getReceiverLng()) == 0) {
                return 0.0;
            }
            double straightKm = haversineKm(
                    request.getSenderLat(), request.getSenderLng(),
                    request.getReceiverLat(), request.getReceiverLng());
            double roadKm = BigDecimal.valueOf(straightKm * HAVERSINE_ROAD_FACTOR)
                    .setScale(2, RoundingMode.HALF_UP)
                    .doubleValue();
            return Math.max(0.5, roadKm);
        }
        return 0.0;
    }

    public static boolean hasValidCoordinates(Double sLat, Double sLng, Double rLat, Double rLng) {
        if (sLat == null || sLng == null || rLat == null || rLng == null) {
            return false;
        }
        if (!Double.isFinite(sLat) || !Double.isFinite(sLng)
                || !Double.isFinite(rLat) || !Double.isFinite(rLng)) {
            return false;
        }
        if (sLat < -90.0 || sLat > 90.0 || rLat < -90.0 || rLat > 90.0
                || sLng < -180.0 || sLng > 180.0 || rLng < -180.0 || rLng > 180.0) {
            return false;
        }
        boolean senderNearZero = Math.abs(sLat) < ZERO_COORD_EPSILON && Math.abs(sLng) < ZERO_COORD_EPSILON;
        boolean receiverNearZero = Math.abs(rLat) < ZERO_COORD_EPSILON && Math.abs(rLng) < ZERO_COORD_EPSILON;
        return !senderNearZero && !receiverNearZero;
    }

    public static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return EARTH_RADIUS_KM * c;
    }

    private boolean isRuleApplicable(PricingSurgeRule rule, LocalDateTime now, String provinceName) {
        if (!Boolean.TRUE.equals(rule.getIsActive())) {
            return false;
        }
        if (rule.getStartAt() != null && now.isBefore(rule.getStartAt())) {
            return false;
        }
        if (rule.getEndAt() != null && now.isAfter(rule.getEndAt())) {
            return false;
        }
        if (rule.getProvinceName() != null && !rule.getProvinceName().isBlank()) {
            if (provinceName == null || !rule.getProvinceName().trim().equalsIgnoreCase(provinceName.trim())) {
                return false;
            }
        }
        return true;
    }

    private BigDecimal computeCodFee(BigDecimal codAmount) {
        if (codAmount == null || codAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal rate = BigDecimal.valueOf(0.01);
        if (pricingPolicyRepository != null) {
            PricingPolicy p = pricingPolicyRepository.findFirstByOrderByIdAsc().orElse(null);
            if (p != null && p.getCodFeePercentRate() != null) {
                rate = p.getCodFeePercentRate();
            }
        }
        return codAmount.multiply(rate).setScale(0, RoundingMode.HALF_UP);
    }

    private BigDecimal computeInsuranceFee(BigDecimal itemValue) {
        if (itemValue == null || itemValue.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal threshold = BigDecimal.valueOf(1000000);
        BigDecimal rate = new BigDecimal("0.005");
        if (pricingPolicyRepository != null) {
            PricingPolicy p = pricingPolicyRepository.findFirstByOrderByIdAsc().orElse(null);
            if (p != null) {
                if (p.getInsuranceValueThreshold() != null) threshold = p.getInsuranceValueThreshold();
                if (p.getInsurancePercentRate() != null) rate = p.getInsurancePercentRate();
            }
        }
        if (itemValue.compareTo(threshold) > 0) {
            return itemValue.multiply(rate).setScale(0, RoundingMode.HALF_UP);
        }
        return BigDecimal.ZERO;
    }

    private void validateSurgeRuleRequest(PricingSurgeRuleRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Dữ liệu quy tắc phụ thu không hợp lệ!");
        }
        String type = request.getRuleType() != null ? request.getRuleType().trim().toUpperCase() : "";
        if (!ALLOWED_RULE_TYPES.contains(type)) {
            throw new IllegalArgumentException("Loại quy tắc phụ thu không hợp lệ: " + request.getRuleType());
        }
        String mode = request.getAdjustmentMode() != null ? request.getAdjustmentMode().trim().toUpperCase() : "";
        if (!ALLOWED_ADJUSTMENT_MODES.contains(mode)) {
            throw new IllegalArgumentException("Chế độ điều chỉnh không hợp lệ: " + request.getAdjustmentMode());
        }
        if ("MULTIPLIER".equals(mode) && request.getValue().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Hệ số nhân (MULTIPLIER) phải lớn hơn 0!");
        }
        if (request.getStartAt() != null && request.getEndAt() != null && request.getEndAt().isBefore(request.getStartAt())) {
            throw new IllegalArgumentException("Thời gian kết thúc không được nhỏ hơn thời gian bắt đầu!");
        }
    }

    private String normalizeBlankToNull(String val) {
        return (val == null || val.isBlank()) ? null : val.trim();
    }

    private InstantQuoteResponse.AppliedSurgeRuleDto toAppliedDto(PricingSurgeRule r) {
        return InstantQuoteResponse.AppliedSurgeRuleDto.builder()
                .id(r.getId())
                .name(r.getName())
                .ruleType(r.getRuleType())
                .adjustmentMode(r.getAdjustmentMode())
                .value(r.getValue())
                .build();
    }
}
