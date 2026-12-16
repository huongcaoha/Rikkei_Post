package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.pricing.CalculatePriceRequest;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.dto.pricing.PricingMatrixRequest;
import vn.rikkei.post.dto.pricing.PricingPolicyRequest;
import vn.rikkei.post.entity.PricingMatrix;
import vn.rikkei.post.entity.PricingPolicy;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.PricingMatrixRepository;
import vn.rikkei.post.repository.PricingPolicyRepository;
import vn.rikkei.post.service.PricingService;
import vn.rikkei.post.service.RedisService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class PricingServiceImpl implements PricingService {

    private static final String ZONE_INTRA_PROVINCE = "INTRA_PROVINCE";
    private static final String ZONE_INTRA_REGION = "INTRA_REGION";
    private static final String ZONE_INTER_REGION_NEAR = "INTER_REGION_NEAR"; // Liên miền Trục chính (HN - ĐN - HCM)
    private static final String ZONE_INTER_REGION_FAR = "INTER_REGION_FAR"; // Liên miền Các tỉnh khác
    private static final String SERVICE_EXPRESS = "EXPRESS";
    private static final Set<Integer> MAIN_TRUNK_PROVINCES = Set.of(1, 48, 79); // Hà Nội (1), Đà Nẵng (48), TP.HCM (79)

    private record ZonePricingSpec(
            BigDecimal priceUpTo250g,
            BigDecimal priceUpTo500g,
            BigDecimal priceUpTo1000g,
            BigDecimal priceUpTo1500g,
            BigDecimal priceUpTo2000g,
            BigDecimal step500gPrice,
            int minHours,
            int maxHours,
            String zoneLabel,
            String etaText) {
    }

    private static final Map<String, ZonePricingSpec> DEFAULT_ZONE_SPECS = Map.of(
            ZONE_INTRA_PROVINCE, new ZonePricingSpec(
                    BigDecimal.valueOf(17000), BigDecimal.valueOf(17000), BigDecimal.valueOf(21000),
                    BigDecimal.valueOf(25000), BigDecimal.valueOf(27000), BigDecimal.valueOf(2500),
                    12, 24, "Nội tỉnh", "12 – 24 giờ"),
            ZONE_INTRA_REGION, new ZonePricingSpec(
                    BigDecimal.valueOf(30000), BigDecimal.valueOf(31000), BigDecimal.valueOf(43000),
                    BigDecimal.valueOf(52000), BigDecimal.valueOf(64000), BigDecimal.valueOf(5000),
                    24, 48, "Nội miền (Cùng miền)", "24 – 48 giờ"),
            ZONE_INTER_REGION_NEAR, new ZonePricingSpec(
                    BigDecimal.valueOf(33000), BigDecimal.valueOf(37000), BigDecimal.valueOf(53000),
                    BigDecimal.valueOf(68000), BigDecimal.valueOf(83000), BigDecimal.valueOf(12000),
                    24, 48, "Liên miền (Trục chính: HN - ĐN - HCM)", "24 – 48 giờ"),
            ZONE_INTER_REGION_FAR, new ZonePricingSpec(
                    BigDecimal.valueOf(35000), BigDecimal.valueOf(38000), BigDecimal.valueOf(56000),
                    BigDecimal.valueOf(72000), BigDecimal.valueOf(87000), BigDecimal.valueOf(12500),
                    48, 72, "Liên miền (Các tỉnh khác)", "2 – 3 ngày (48 – 72 giờ)"));

    private final PricingMatrixRepository pricingMatrixRepository;
    private final PricingPolicyRepository pricingPolicyRepository;
    private final OrderRepository orderRepository;
    private final RedisService redisService;

    @Lazy
    @Autowired
    private PricingService self;

    @Override
    @Cacheable(value = RedisConfig.CACHE_PRICING_MATRIX, key = "#serviceType + ':' + #zoneType")
    public PricingMatrix getPricingMatrix(String serviceType, String zoneType) {
        return pricingMatrixRepository
                .findByServiceTypeAndZoneTypeAndIsActiveTrue(serviceType, zoneType)
                .orElseGet(() -> getDefaultPricing(serviceType, zoneType));
    }

    @Override
    public PriceEstimateResponse calculatePrice(CalculatePriceRequest request) {
        int length = request.getLengthCm() != null && request.getLengthCm() > 0 ? request.getLengthCm() : 10;
        int width = request.getWidthCm() != null && request.getWidthCm() > 0 ? request.getWidthCm() : 10;
        int height = request.getHeightCm() != null && request.getHeightCm() > 0 ? request.getHeightCm() : 10;

        // Tính trọng lượng quy đổi thể tích: (Dài x Rộng x Cao) / 6000 * 1000 ra gram
        double volWeightKg = (length * width * height) / 6000.0;
        int volumetricWeightGram = (int) Math.ceil(volWeightKg * 1000.0);

        int actualWeightGram = request.getActualWeightGram() != null ? request.getActualWeightGram() : 100;
        int billableWeightGram = Math.max(actualWeightGram, volumetricWeightGram);

        String zoneType = determineZone(request.getSenderProvinceId(), request.getReceiverProvinceId());
        String serviceType = request.getServiceType() != null && !request.getServiceType().isBlank()
                ? request.getServiceType().toUpperCase()
                : "STANDARD";

        PricingMatrix matrix = (self != null ? self.getPricingMatrix(serviceType, zoneType)
                : getPricingMatrix(serviceType, zoneType));
        ZonePricingSpec zoneSpec = DEFAULT_ZONE_SPECS.getOrDefault(zoneType,
                DEFAULT_ZONE_SPECS.get(ZONE_INTRA_PROVINCE));

        BigDecimal shippingFee = computeShippingFee(matrix, billableWeightGram);

        // Lấy chính sách phụ phí động từ Redis Cache (không query lại PostgreSQL)
        PricingPolicy policy = (self != null ? self.getPricingPolicy() : getPricingPolicy());

        // 1. Tính cước bảo hiểm khai giá động theo cấu hình Admin
        BigDecimal insuranceFee = BigDecimal.ZERO;
        if (request.getItemValue() != null
                && request.getItemValue().compareTo(policy.getInsuranceValueThreshold()) > 0) {
            insuranceFee = request.getItemValue().multiply(policy.getInsurancePercentRate()).setScale(0,
                    RoundingMode.HALF_UP);
        }

        // 2. Tính phí thu hộ COD (mặc định 1% số tiền thu hộ)
        BigDecimal codFee = computeCodFee(request.getCodAmount(), policy);

        String pickupType = request.getPickupType() != null ? request.getPickupType() : "DROP_OFF";
        PickupFeeResult pickupResult = computePickupFee(request, policy, pickupType, billableWeightGram, length, width,
                height);

        BigDecimal totalFee = shippingFee.add(insuranceFee).add(codFee).add(pickupResult.fee());

        int maxHours = matrix.getEstimatedDeliveryHours() != null ? matrix.getEstimatedDeliveryHours()
                : zoneSpec.maxHours();
        int minHours = matrix.getEstimatedDeliveryMinHours() != null
                ? matrix.getEstimatedDeliveryMinHours()
                : resolveMinHours(serviceType, zoneSpec, maxHours);
        String etaText = formatEstimatedDeliveryText(minHours, maxHours, zoneSpec);

        return PriceEstimateResponse.builder()
                .actualWeightGram(actualWeightGram)
                .volumetricWeightGram(volumetricWeightGram)
                .billableWeightGram(billableWeightGram)
                .zoneType(zoneType)
                .zoneLabel(zoneSpec.zoneLabel())
                .shippingFee(shippingFee)
                .insuranceFee(insuranceFee)
                .codFee(codFee)
                .pickupType(pickupType)
                .pickupFee(pickupResult.fee())
                .isPickupFree(pickupResult.free())
                .pickupFeeNote(pickupResult.note())
                .totalFee(totalFee)
                .estimatedDeliveryMinHours(minHours)
                .estimatedDeliveryHours(maxHours)
                .estimatedDeliveryText(etaText)
                .estimatedDeliveryAt(LocalDateTime.now().plusHours(maxHours))
                .build();
    }

    private BigDecimal computeShippingFee(PricingMatrix matrix, int billableWeightGram) {
        int stepGram = matrix.getStepWeightGram() != null && matrix.getStepWeightGram() > 0 ? matrix.getStepWeightGram()
                : 500;
        if (matrix.getPriceUpTo250g() != null) {
            if (billableWeightGram <= 250) {
                return matrix.getPriceUpTo250g();
            }
            if (billableWeightGram <= 500) {
                return matrix.getBasePrice();
            }
            if (billableWeightGram <= 1000 && matrix.getPriceUpTo1000g() != null) {
                return matrix.getPriceUpTo1000g();
            }
            if (billableWeightGram <= 1500 && matrix.getPriceUpTo1500g() != null) {
                return matrix.getPriceUpTo1500g();
            }
            BigDecimal tier2000 = matrix.getPriceUpTo2000g() != null ? matrix.getPriceUpTo2000g()
                    : matrix.getBasePrice();
            if (billableWeightGram <= 2000) {
                return tier2000;
            }
            int extraWeight = billableWeightGram - 2000;
            int extraSteps = (int) Math.ceil((double) extraWeight / stepGram);
            return tier2000.add(matrix.getStepPrice().multiply(BigDecimal.valueOf(extraSteps)));
        }

        BigDecimal shippingFee = matrix.getBasePrice();
        if (billableWeightGram > matrix.getBaseWeightGram()) {
            int extraWeight = billableWeightGram - matrix.getBaseWeightGram();
            int extraSteps = (int) Math.ceil((double) extraWeight / stepGram);
            shippingFee = shippingFee.add(matrix.getStepPrice().multiply(BigDecimal.valueOf(extraSteps)));
        }
        return shippingFee;
    }

    private BigDecimal computeCodFee(BigDecimal codAmount, PricingPolicy policy) {
        if (codAmount == null || codAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        BigDecimal codRate = policy.getCodFeePercentRate() != null
                ? policy.getCodFeePercentRate()
                : BigDecimal.valueOf(0.01);
        return codAmount.multiply(codRate).setScale(0, RoundingMode.HALF_UP);
    }

    private int resolveMinHours(String serviceType, ZonePricingSpec zoneSpec, int maxHours) {
        if (SERVICE_EXPRESS.equalsIgnoreCase(serviceType)) {
            return Math.max(6, maxHours / 2);
        }
        return Math.min(zoneSpec.minHours(), maxHours);
    }

    private String formatEstimatedDeliveryText(int minHours, int maxHours, ZonePricingSpec zoneSpec) {
        if (minHours == 48 && maxHours == 72) {
            return "2 – 3 ngày (48 – 72 giờ)";
        }
        if (minHours == zoneSpec.minHours() && maxHours == zoneSpec.maxHours()) {
            return zoneSpec.etaText();
        }
        return minHours + " – " + maxHours + " giờ";
    }

    private record PickupFeeResult(BigDecimal fee, boolean free, String note) {
    }

    private PickupFeeResult computePickupFee(
            CalculatePriceRequest request,
            PricingPolicy policy,
            String pickupType,
            int billableWeightGram,
            int length,
            int width,
            int height) {
        if (!"DOOR_PICKUP".equalsIgnoreCase(pickupType)) {
            return new PickupFeeResult(BigDecimal.ZERO, false, "Shop tự mang hàng ra bưu cục gửi (0 đ)");
        }
        long totalOrders = resolveMerchantTotalOrders(request);
        if (totalOrders > policy.getFreePickupOrderThreshold()) {
            return new PickupFeeResult(
                    BigDecimal.ZERO,
                    true,
                    String.format("🎉 Miễn phí lấy hàng tận nơi (Ưu đãi Shop thân thiết > %d đơn hàng)",
                            policy.getFreePickupOrderThreshold()));
        }
        int maxDim = Math.max(length, Math.max(width, height));
        int sumDim = length + width + height;
        boolean isBulky = billableWeightGram > policy.getBulkyWeightThresholdGram()
                || maxDim > policy.getBulkyMaxDimensionCm()
                || sumDim > policy.getBulkySumDimensionsCm();
        if (!isBulky) {
            BigDecimal fee = policy.getDoorPickupBaseFee();
            return new PickupFeeResult(fee, false,
                    String.format("Phí bưu tá đến lấy (Đơn hàng nhỏ: %,d đ/lần)", fee.intValue()));
        }
        BigDecimal basePickup = policy.getDoorPickupBaseFee();
        int extraWeightGram = Math.max(0, billableWeightGram - policy.getBulkyWeightThresholdGram());
        int extraKg = (int) Math.ceil(extraWeightGram / 1000.0);
        BigDecimal extraWeightFee = policy.getBulkyExtraPricePerKg().multiply(BigDecimal.valueOf(extraKg));
        BigDecimal dimensionFee = (maxDim > 50 || sumDim > 100) ? policy.getOversizeDimensionFee() : BigDecimal.ZERO;
        BigDecimal total = basePickup.add(extraWeightFee).add(dimensionFee);
        String note = String.format("Phí bưu tá đến lấy (Đơn to/cồng kềnh: %,d đ cơ sở + %,d đ phụ phí)",
                basePickup.intValue(), extraWeightFee.add(dimensionFee).intValue());
        return new PickupFeeResult(total, false, note);
    }

    private long resolveMerchantTotalOrders(CalculatePriceRequest request) {
        if (request.getMerchantTotalOrders() != null) {
            return request.getMerchantTotalOrders();
        }
        if (request.getMerchantId() == null) {
            return 0;
        }
        try {
            return orderRepository.countByMerchantId(request.getMerchantId());
        } catch (Exception e) {
            log.warn("Không thể đếm số lượng đơn của merchant {}: {}", request.getMerchantId(), e.getMessage());
            return 0;
        }
    }

    @Override
    public String determineZone(Integer senderProvinceId, Integer receiverProvinceId) {
        if (senderProvinceId == null || receiverProvinceId == null) {
            return ZONE_INTRA_PROVINCE;
        }
        if (senderProvinceId.equals(receiverProvinceId)) {
            return ZONE_INTRA_PROVINCE;
        }

        int senderRegion = getRegion(senderProvinceId); // 1: Bắc, 2: Trung, 3: Nam
        int receiverRegion = getRegion(receiverProvinceId);

        if (senderRegion == receiverRegion) {
            return ZONE_INTRA_REGION;
        }
        if (MAIN_TRUNK_PROVINCES.contains(senderProvinceId) && MAIN_TRUNK_PROVINCES.contains(receiverProvinceId)) {
            return ZONE_INTER_REGION_NEAR;
        }
        return ZONE_INTER_REGION_FAR;
    }

    private int getRegion(int provinceId) {
        if (provinceId <= 37) {
            return 1; // Miền Bắc
        } else if (provinceId <= 68) {
            return 2; // Miền Trung
        } else {
            return 3; // Miền Nam
        }
    }

    private PricingMatrix getDefaultPricing(String serviceType, String zoneType) {
        ZonePricingSpec spec = DEFAULT_ZONE_SPECS.getOrDefault(zoneType, DEFAULT_ZONE_SPECS.get(ZONE_INTRA_PROVINCE));
        BigDecimal multiplier = BigDecimal.ONE;
        int minHours = spec.minHours();
        int maxHours = spec.maxHours();

        if (SERVICE_EXPRESS.equalsIgnoreCase(serviceType)) {
            multiplier = BigDecimal.valueOf(1.5);
            minHours = Math.max(6, spec.minHours() / 2);
            maxHours = Math.max(12, spec.maxHours() / 2);
        } else if ("ROAD_FREIGHT".equalsIgnoreCase(serviceType)) {
            multiplier = BigDecimal.valueOf(0.8);
            minHours = spec.minHours() + 12;
            maxHours = spec.maxHours() + 24;
        }

        return PricingMatrix.builder()
                .serviceType(serviceType)
                .zoneType(zoneType)
                .baseWeightGram(500)
                .priceUpTo250g(scalePrice(spec.priceUpTo250g(), multiplier))
                .basePrice(scalePrice(spec.priceUpTo500g(), multiplier))
                .priceUpTo1000g(scalePrice(spec.priceUpTo1000g(), multiplier))
                .priceUpTo1500g(scalePrice(spec.priceUpTo1500g(), multiplier))
                .priceUpTo2000g(scalePrice(spec.priceUpTo2000g(), multiplier))
                .stepWeightGram(500)
                .stepPrice(scalePrice(spec.step500gPrice(), multiplier))
                .estimatedDeliveryMinHours(minHours)
                .estimatedDeliveryHours(maxHours)
                .isActive(true)
                .build();
    }

    private BigDecimal scalePrice(BigDecimal raw, BigDecimal multiplier) {
        return raw.multiply(multiplier).setScale(0, RoundingMode.HALF_UP);
    }

    @Override
    @Cacheable(value = "pricing:matrix", key = "'active'")
    public List<PricingMatrix> getAllActivePricing() {
        return pricingMatrixRepository.findAll().stream()
                .filter(m -> Boolean.TRUE.equals(m.getIsActive()))
                .toList();
    }

    @Override
    public List<PricingMatrix> getAllPricingMatrices() {
        return pricingMatrixRepository.findAllByOrderByServiceTypeAscZoneTypeAsc();
    }

    @Override
    @Transactional
    @CacheEvict(value = "pricing:matrix", allEntries = true)
    public PricingMatrix createPricingMatrix(PricingMatrixRequest request) {
        String service = request.getServiceType().trim().toUpperCase();
        String zone = request.getZoneType().trim().toUpperCase();

        if (pricingMatrixRepository.existsByServiceTypeAndZoneType(service, zone)) {
            throw new IllegalArgumentException(
                    String.format("Đã tồn tại cấu hình cước cho dịch vụ '%s' và vùng cước '%s'", service, zone));
        }

        PricingMatrix matrix = PricingMatrix.builder()
                .serviceType(service)
                .zoneType(zone)
                .baseWeightGram(request.getBaseWeightGram())
                .priceUpTo250g(request.getPriceUpTo250g())
                .basePrice(request.getBasePrice())
                .priceUpTo1000g(request.getPriceUpTo1000g())
                .priceUpTo1500g(request.getPriceUpTo1500g())
                .priceUpTo2000g(request.getPriceUpTo2000g())
                .stepWeightGram(request.getStepWeightGram())
                .stepPrice(request.getStepPrice())
                .estimatedDeliveryMinHours(request.getEstimatedDeliveryMinHours())
                .estimatedDeliveryHours(request.getEstimatedDeliveryHours())
                .isActive(!Boolean.FALSE.equals(request.getIsActive()))
                .build();

        PricingMatrix saved = pricingMatrixRepository.save(matrix);
        redisService.evictPricingCache();
        return saved;
    }

    @Override
    @Transactional
    public PricingMatrix updatePricingMatrix(Long id, PricingMatrixRequest request) {
        PricingMatrix matrix = pricingMatrixRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cấu hình cước ID: " + id));

        String service = request.getServiceType().trim().toUpperCase();
        String zone = request.getZoneType().trim().toUpperCase();

        if (pricingMatrixRepository.existsByServiceTypeAndZoneTypeAndIdNot(service, zone, id)) {
            throw new IllegalArgumentException(
                    String.format("Đã tồn tại cấu hình cước cho dịch vụ '%s' và vùng cước '%s'", service, zone));
        }

        matrix.setServiceType(service);
        matrix.setZoneType(zone);
        matrix.setBaseWeightGram(request.getBaseWeightGram());
        matrix.setPriceUpTo250g(request.getPriceUpTo250g());
        matrix.setBasePrice(request.getBasePrice());
        matrix.setPriceUpTo1000g(request.getPriceUpTo1000g());
        matrix.setPriceUpTo1500g(request.getPriceUpTo1500g());
        matrix.setPriceUpTo2000g(request.getPriceUpTo2000g());
        matrix.setStepWeightGram(request.getStepWeightGram());
        matrix.setStepPrice(request.getStepPrice());
        matrix.setEstimatedDeliveryMinHours(request.getEstimatedDeliveryMinHours());
        matrix.setEstimatedDeliveryHours(request.getEstimatedDeliveryHours());
        if (request.getIsActive() != null) {
            matrix.setIsActive(request.getIsActive());
        }

        PricingMatrix saved = pricingMatrixRepository.save(matrix);
        redisService.evictPricingCache();
        return saved;
    }

    @Override
    @Transactional
    public void deletePricingMatrix(Long id) {
        if (!pricingMatrixRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy cấu hình cước ID: " + id);
        }
        pricingMatrixRepository.deleteById(id);
        redisService.evictPricingCache();
    }

    @Override
    @Transactional
    public PricingMatrix togglePricingMatrixActive(Long id) {
        PricingMatrix matrix = pricingMatrixRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cấu hình cước ID: " + id));
        matrix.setIsActive(!Boolean.TRUE.equals(matrix.getIsActive()));
        PricingMatrix saved = pricingMatrixRepository.save(matrix);
        redisService.evictPricingCache();
        return saved;
    }

    @Override
    @Cacheable(value = RedisConfig.CACHE_PRICING_POLICIES, key = "'current'")
    public PricingPolicy getPricingPolicy() {
        return pricingPolicyRepository.findFirstByOrderByIdAsc()
                .orElseGet(() -> pricingPolicyRepository.save(PricingPolicy.builder().build()));
    }

    @Override
    @Transactional
    public PricingPolicy updatePricingPolicy(PricingPolicyRequest request) {
        PricingPolicy policy = getPricingPolicy();
        policy.setDoorPickupBaseFee(request.getDoorPickupBaseFee());
        policy.setFreePickupOrderThreshold(request.getFreePickupOrderThreshold());
        policy.setBulkyWeightThresholdGram(request.getBulkyWeightThresholdGram());
        policy.setBulkyMaxDimensionCm(request.getBulkyMaxDimensionCm());
        policy.setBulkySumDimensionsCm(request.getBulkySumDimensionsCm());
        policy.setBulkyExtraPricePerKg(request.getBulkyExtraPricePerKg());
        policy.setOversizeDimensionFee(request.getOversizeDimensionFee());
        policy.setInsuranceValueThreshold(request.getInsuranceValueThreshold());
        policy.setInsurancePercentRate(request.getInsurancePercentRate());
        if (request.getCodFeePercentRate() != null) {
            policy.setCodFeePercentRate(request.getCodFeePercentRate());
        }
        PricingPolicy saved = pricingPolicyRepository.save(policy);
        redisService.evictPricingCache();
        return saved;
    }
}
