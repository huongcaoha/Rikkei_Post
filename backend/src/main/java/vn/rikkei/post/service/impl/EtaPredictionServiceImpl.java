package vn.rikkei.post.service.impl;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.ai.PredictEtaRequest;
import vn.rikkei.post.dto.ai.PredictEtaResponse;
import vn.rikkei.post.entity.PricingMatrix;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.OrderRepository.EtaHistorySample;
import vn.rikkei.post.service.EtaPredictionService;
import vn.rikkei.post.service.PricingService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Service
@Slf4j
public class EtaPredictionServiceImpl implements EtaPredictionService {

    private static final int HISTORY_LOOKBACK_DAYS = 90;
    private static final int HISTORY_LIMIT = 500;
    private static final double MIN_VALID_HOURS = 0.0;
    private static final double MAX_VALID_HOURS = 336.0;
    private static final int TIER_A_MIN_SAMPLES = 5;
    private static final int TIER_B_MIN_SAMPLES = 5;
    private static final int TIER_C_MIN_SAMPLES = 3;
    private static final double HAVERSINE_ROAD_FACTOR = 1.3;
    private static final double RUSH_HOUR_MULTIPLIER = 1.15;
    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern WARD_PREFIX = Pattern.compile("^(phuong|xa|thi tran|p|x|tt)\\s+");

    private final OrderRepository orderRepository;
    private final PricingService pricingService;
    private final RestTemplate restTemplate;

    @Value("${app.go-dispatch.url:http://go-dispatch:8085}")
    private String goDispatchUrl = "http://go-dispatch:8085";

    @Autowired
    public EtaPredictionServiceImpl(
            OrderRepository orderRepository,
            PricingService pricingService) {
        this(orderRepository, pricingService, createDefaultTimeoutRestTemplate());
    }

    public EtaPredictionServiceImpl(
            OrderRepository orderRepository,
            PricingService pricingService,
            RestTemplate restTemplate) {
        this.orderRepository = orderRepository;
        this.pricingService = pricingService;
        this.restTemplate = restTemplate != null ? restTemplate : createDefaultTimeoutRestTemplate();
    }

    private static RestTemplate createDefaultTimeoutRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(2500);
        return new RestTemplate(factory);
    }

    private record DistanceResolution(Double distanceKm, String factor) {
    }

    private record CleanedSample(
            double durationHours,
            int startHour,
            Integer districtId,
            String wardNorm) {
    }

    private record TierResult(
            String tierCode,
            String confidenceLevel,
            int sampleSize,
            double baseMinHours,
            double baseMaxHours,
            boolean applyCongestionFactor,
            String basisSummary) {
    }

    private record BaselineHours(double minHours, double maxHours) {
    }

    @Override
    public PredictEtaResponse predictEta(PredictEtaRequest request) {
        PredictEtaRequest safeReq = request != null ? request : PredictEtaRequest.builder().build();
        LocalDateTime now = LocalDateTime.now();

        String serviceType = normalizeServiceType(safeReq.getServiceType());
        int departureHour = resolveDepartureHour(safeReq.getDepartureHour(), now);
        String weatherCondition = normalizeWeather(safeReq.getWeatherCondition());
        double weatherFactor = resolveWeatherFactor(weatherCondition);
        String zone = resolveZone(safeReq.getSenderProvinceId(), safeReq.getReceiverProvinceId());

        List<String> appliedFactors = new ArrayList<>();
        DistanceResolution distanceResolution = resolveDistance(safeReq, appliedFactors);
        Double resolvedDistanceKm = distanceResolution.distanceKm();

        List<CleanedSample> cleanedHistory = fetchAndCleanHistory(
                safeReq.getSenderProvinceId(),
                safeReq.getReceiverProvinceId(),
                serviceType,
                now);

        TierResult tier = evaluateHierarchy(
                safeReq,
                serviceType,
                zone,
                departureHour,
                resolvedDistanceKm,
                cleanedHistory);
        appliedFactors.add(tier.tierCode());

        boolean isRushHour = isPeakHour(departureHour);
        boolean rushEligible = "INSTANT".equals(serviceType)
                || "SAME_DAY".equals(serviceType)
                || "INTRA_PROVINCE".equals(zone);
        double congestionFactor = (tier.applyCongestionFactor() && isRushHour && rushEligible)
                ? RUSH_HOUR_MULTIPLIER
                : 1.0;
        if (congestionFactor > 1.0) {
            appliedFactors.add("RUSH_HOUR_CONGESTION");
        }
        if (weatherFactor > 1.0) {
            appliedFactors.add("WEATHER_" + weatherCondition);
        }

        double totalMultiplier = congestionFactor * weatherFactor;
        int minHours = Math.max(1, (int) Math.floor(tier.baseMinHours() * totalMultiplier));
        int maxHours = Math.max(minHours, (int) Math.ceil(tier.baseMaxHours() * totalMultiplier));

        String basisSummary = enrichBasisSummary(tier.basisSummary(), congestionFactor, weatherCondition, weatherFactor, resolvedDistanceKm);
        String transitDescription = buildTransitDescription(serviceType, zone, minHours, maxHours);

        return PredictEtaResponse.builder()
                .estimatedDeliveryAt(now.plusHours(maxHours))
                .minHours(minHours)
                .maxHours(maxHours)
                .transitDescription(transitDescription)
                .confidenceLevel(tier.confidenceLevel())
                .sampleSize(tier.sampleSize())
                .osrmDistanceKm(resolvedDistanceKm)
                .weatherFactor(weatherFactor)
                .basisSummary(basisSummary)
                .appliedFactors(appliedFactors)
                .build();
    }

    private DistanceResolution resolveDistance(PredictEtaRequest req, List<String> appliedFactors) {
        if (req.getDistanceKm() != null && Double.isFinite(req.getDistanceKm()) && req.getDistanceKm() > 0.0) {
            appliedFactors.add("REQUEST_DISTANCE");
            return new DistanceResolution(round2(req.getDistanceKm()), "REQUEST_DISTANCE");
        }

        if (!InstantPricingServiceImpl.hasValidCoordinates(
                req.getSenderLat(), req.getSenderLng(), req.getReceiverLat(), req.getReceiverLng())) {
            return new DistanceResolution(null, null);
        }

        double sLat = req.getSenderLat();
        double sLng = req.getSenderLng();
        double rLat = req.getReceiverLat();
        double rLng = req.getReceiverLng();
        if (Double.compare(sLat, rLat) == 0 && Double.compare(sLng, rLng) == 0) {
            appliedFactors.add("SAME_COORDINATES");
            return new DistanceResolution(0.0, "SAME_COORDINATES");
        }

        Double osrmKm = tryFetchOsrmDistance(sLat, sLng, rLat, rLng);
        if (osrmKm != null) {
            appliedFactors.add("OSRM_ROUTE");
            return new DistanceResolution(osrmKm, "OSRM_ROUTE");
        }

        double straightKm = InstantPricingServiceImpl.haversineKm(sLat, sLng, rLat, rLng);
        double roadKm = Double.isFinite(straightKm) ? Math.max(0.5, round2(straightKm * HAVERSINE_ROAD_FACTOR)) : 1.0;
        appliedFactors.add("HAVERSINE_FALLBACK");
        return new DistanceResolution(roadKm, "HAVERSINE_FALLBACK");
    }

    @SuppressWarnings("unchecked")
    private Double tryFetchOsrmDistance(double sLat, double sLng, double rLat, double rLng) {
        if (goDispatchUrl == null || goDispatchUrl.isBlank()) {
            return null;
        }
        String baseUrl = goDispatchUrl.endsWith("/")
                ? goDispatchUrl.substring(0, goDispatchUrl.length() - 1)
                : goDispatchUrl;
        String url = String.format(
                Locale.US,
                "%s/api/v1/dispatch/route?originLat=%s&originLng=%s&destLat=%s&destLng=%s",
                baseUrl, sLat, sLng, rLat, rLng);
        try {
            Map<String, Object> body = restTemplate.getForObject(url, Map.class);
            if (body != null && body.get("distanceKm") instanceof Number n) {
                double km = n.doubleValue();
                if (Double.isFinite(km) && km > 0.0) {
                    return round2(km);
                }
            }
        } catch (Exception ex) {
            log.warn("Không thể gọi go-dispatch OSRM route ({}), chuyển sang Haversine*1.3: {}", url, ex.getMessage());
        }
        return null;
    }

    private List<CleanedSample> fetchAndCleanHistory(
            Integer senderProvinceId,
            Integer receiverProvinceId,
            String serviceType,
            LocalDateTime now) {
        if (senderProvinceId == null || receiverProvinceId == null) {
            return List.of();
        }
        List<EtaHistorySample> rawSamples = orderRepository.findDeliveredOrderHistoryForEta(
                senderProvinceId,
                receiverProvinceId,
                serviceType,
                now.minusDays(HISTORY_LOOKBACK_DAYS),
                PageRequest.of(0, HISTORY_LIMIT));
        if (rawSamples == null || rawSamples.isEmpty()) {
            return List.of();
        }

        List<CleanedSample> cleaned = new ArrayList<>(rawSamples.size());
        for (EtaHistorySample sample : rawSamples) {
            if (sample == null || sample.getStartTime() == null || sample.getDeliveredAt() == null) {
                continue;
            }
            double hours = Duration.between(sample.getStartTime(), sample.getDeliveredAt()).toMinutes() / 60.0;
            if (!Double.isFinite(hours) || hours <= MIN_VALID_HOURS || hours > MAX_VALID_HOURS) {
                continue;
            }
            cleaned.add(new CleanedSample(
                    hours,
                    sample.getStartTime().getHour(),
                    sample.getReceiverDistrictId(),
                    normalizeWardName(sample.getReceiverWardName())));
        }
        return cleaned;
    }

    private TierResult evaluateHierarchy(
            PredictEtaRequest req,
            String serviceType,
            String zone,
            int departureHour,
            Double distanceKm,
            List<CleanedSample> allSamples) {
        Integer reqDistrictId = req.getReceiverDistrictId();
        String reqWardNorm = normalizeWardName(req.getReceiverWardName());

        // Tier A: Ward or valid (> 0) District match + 4-hour departure window (|diff| <= 2h)
        List<CleanedSample> tierACandidates = allSamples.stream()
                .filter(s -> matchesWardOrValidDistrict(s, reqDistrictId, reqWardNorm))
                .filter(s -> circularHourDiff(s.startHour(), departureHour) <= 2)
                .toList();
        List<Double> tierADurations = rejectOutliers(extractSortedDurations(tierACandidates));
        if (tierADurations.size() >= TIER_A_MIN_SAMPLES) {
            double p25 = percentile(tierADurations, 0.25);
            double p75 = percentile(tierADurations, 0.75);
            return new TierResult(
                    "TIER_A_WARD_HOUR",
                    "HIGH",
                    tierADurations.size(),
                    p25,
                    p75,
                    false,
                    String.format("Dự báo dựa trên %d đơn giao thành công cùng khu vực & khung giờ (%dh±2h, 90 ngày qua)",
                            tierADurations.size(), departureHour));
        }

        // Tier B: Province pair + peak vs off-peak period
        boolean targetPeak = isPeakHour(departureHour);
        List<CleanedSample> tierBCandidates = allSamples.stream()
                .filter(s -> isPeakHour(s.startHour()) == targetPeak)
                .toList();
        List<Double> tierBDurations = rejectOutliers(extractSortedDurations(tierBCandidates));
        if (tierBDurations.size() >= TIER_B_MIN_SAMPLES) {
            double p25 = percentile(tierBDurations, 0.25);
            double p75 = percentile(tierBDurations, 0.75);
            String confidence = tierBDurations.size() >= 10 ? "HIGH" : "MEDIUM";
            String periodLabel = targetPeak ? "giờ cao điểm" : "giờ bình thường";
            return new TierResult(
                    "TIER_B_PROVINCE_PERIOD",
                    confidence,
                    tierBDurations.size(),
                    p25,
                    p75,
                    false,
                    String.format("Dự báo dựa trên %d đơn cùng tuyến tỉnh trong %s (90 ngày qua)",
                            tierBDurations.size(), periodLabel));
        }

        // Tier C: Province pair across all hours (>= 3 samples)
        List<Double> tierCDurations = rejectOutliers(extractSortedDurations(allSamples));
        if (tierCDurations.size() >= TIER_C_MIN_SAMPLES) {
            double p25 = percentile(tierCDurations, 0.25);
            double p75 = percentile(tierCDurations, 0.75);
            return new TierResult(
                    "TIER_C_PROVINCE_ALL",
                    "MEDIUM",
                    tierCDurations.size(),
                    p25,
                    p75,
                    true,
                    String.format("Dự báo dựa trên %d đơn cùng tuyến tỉnh trong 90 ngày qua",
                            tierCDurations.size()));
        }

        // Tier D: Cold-start fallback (< 3 samples) using PricingService zone SLA + distance adjustment
        BaselineHours baseline = computeColdStartBaseline(serviceType, zone, distanceKm);
        int observedCount = tierCDurations.size();
        String coldStartMsg = observedCount == 0
                ? String.format("Ước tính chuẩn tuyến %s theo SLA dịch vụ %s (chưa có dữ liệu lịch sử)", zone, serviceType)
                : String.format("Ước tính chuẩn tuyến %s theo SLA dịch vụ %s (mẫu lịch sử còn ít: %d/3 đơn)",
                zone, serviceType, observedCount);

        return new TierResult(
                "TIER_D_COLD_START_SLA",
                "LOW_COLD_START",
                observedCount,
                baseline.minHours(),
                baseline.maxHours(),
                true,
                coldStartMsg);
    }

    private BaselineHours computeColdStartBaseline(String serviceType, String zone, Double distanceKm) {
        if ("INSTANT".equals(serviceType)) {
            if (distanceKm != null && distanceKm > 0.0) {
                int estMax = Math.max(1, (int) Math.ceil(distanceKm / 18.0 + 0.5));
                int estMin = Math.max(1, estMax - 1);
                return new BaselineHours(estMin, estMax);
            }
            return new BaselineHours(1.0, 2.0);
        }

        BaselineHours zoneSla = resolveZoneBaseline(serviceType, zone);
        if (distanceKm == null || distanceKm <= 0.0) {
            return zoneSla;
        }

        double avgSpeed = switch (serviceType) {
            case "EXPRESS" -> "INTRA_PROVINCE".equals(zone) ? 28.0 : 65.0;
            case "ROAD_FREIGHT" -> "INTRA_PROVINCE".equals(zone) ? 22.0 : 32.0;
            default -> "INTRA_PROVINCE".equals(zone) ? 25.0 : 42.0;
        };
        double hubHandlingHours = switch (serviceType) {
            case "EXPRESS" -> "INTRA_PROVINCE".equals(zone) ? 2.0 : 10.0;
            case "ROAD_FREIGHT" -> "INTRA_PROVINCE".equals(zone) ? 8.0 : 24.0;
            default -> "INTRA_PROVINCE".equals(zone) ? 4.0 : 18.0;
        };

        double distanceDrivenMax = (distanceKm / avgSpeed) + hubHandlingHours;
        double blendedMax = (0.65 * zoneSla.maxHours()) + (0.35 * distanceDrivenMax);
        double blendedMin = Math.max(1.0, Math.min(blendedMax, (0.65 * zoneSla.minHours()) + (0.35 * distanceDrivenMax * 0.75)));
        return new BaselineHours(blendedMin, blendedMax);
    }

    private BaselineHours resolveZoneBaseline(String serviceType, String zone) {
        if (pricingService != null) {
            try {
                PricingMatrix matrix = pricingService.getPricingMatrix(serviceType, zone);
                if (matrix != null && matrix.getEstimatedDeliveryHours() != null && matrix.getEstimatedDeliveryHours() > 0) {
                    int maxH = matrix.getEstimatedDeliveryHours();
                    int minH = matrix.getEstimatedDeliveryMinHours() != null && matrix.getEstimatedDeliveryMinHours() > 0
                            ? Math.min(matrix.getEstimatedDeliveryMinHours(), maxH)
                            : Math.max(1, maxH / 2);
                    return new BaselineHours(minH, maxH);
                }
            } catch (Exception ex) {
                log.debug("Fallback to default SLA table for {}/{}: {}", serviceType, zone, ex.getMessage());
            }
        }

        int stdMin;
        int stdMax;
        switch (zone) {
            case "INTRA_REGION", "INTER_REGION_NEAR" -> {
                stdMin = 24;
                stdMax = 48;
            }
            case "INTER_REGION_FAR" -> {
                stdMin = 48;
                stdMax = 72;
            }
            case "INTRA_PROVINCE" -> {
                stdMin = 12;
                stdMax = 24;
            }
            default -> {
                stdMin = 24;
                stdMax = 48;
            }
        }

        if ("EXPRESS".equals(serviceType)) {
            return new BaselineHours(Math.max(6, stdMin / 2), Math.max(12, stdMax / 2));
        }
        if ("ROAD_FREIGHT".equals(serviceType)) {
            return new BaselineHours(stdMin + 12, stdMax + 24);
        }
        return new BaselineHours(stdMin, stdMax);
    }

    private boolean matchesWardOrValidDistrict(CleanedSample sample, Integer reqDistrictId, String reqWardNorm) {
        if (reqDistrictId != null && reqDistrictId > 0
                && sample.districtId() != null && sample.districtId() > 0
                && !reqDistrictId.equals(sample.districtId())) {
            return false;
        }
        if (!reqWardNorm.isEmpty() && !sample.wardNorm().isEmpty()) {
            return wardsMatch(reqWardNorm, sample.wardNorm());
        }
        return reqDistrictId != null && reqDistrictId > 0
                && sample.districtId() != null && sample.districtId() > 0
                && reqDistrictId.equals(sample.districtId());
    }

    private boolean wardsMatch(String reqNorm, String sampleNorm) {
        if (reqNorm.equals(sampleNorm)) {
            return true;
        }
        String reqStripped = stripWardPrefix(reqNorm);
        String sampleStripped = stripWardPrefix(sampleNorm);
        return !reqStripped.isEmpty() && reqStripped.equals(sampleStripped);
    }

    private String stripWardPrefix(String normalized) {
        String stripped = WARD_PREFIX.matcher(normalized).replaceFirst("").trim();
        return stripped.isEmpty() ? normalized : stripped;
    }

    private String normalizeWardName(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String temp = Normalizer.normalize(input, Normalizer.Form.NFD);
        String noMarks = COMBINING_MARKS.matcher(temp).replaceAll("").toLowerCase(Locale.ROOT);
        return noMarks.replace('đ', 'd')
                .replaceAll("[^a-z0-9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private List<Double> extractSortedDurations(List<CleanedSample> samples) {
        if (samples == null || samples.isEmpty()) {
            return List.of();
        }
        List<Double> durations = new ArrayList<>(samples.size());
        for (CleanedSample s : samples) {
            durations.add(s.durationHours());
        }
        Collections.sort(durations);
        return durations;
    }

    private List<Double> rejectOutliers(List<Double> sortedDurations) {
        if (sortedDurations.size() < 5) {
            return sortedDurations;
        }
        double q1 = percentile(sortedDurations, 0.25);
        double q3 = percentile(sortedDurations, 0.75);
        double iqr = q3 - q1;
        double lowerFence;
        double upperFence;
        if (iqr > 0.0) {
            lowerFence = Math.max(0.0, q1 - 3.0 * iqr);
            upperFence = q3 + 3.0 * iqr;
        } else {
            double median = percentile(sortedDurations, 0.5);
            lowerFence = Math.max(0.0, median * 0.25);
            upperFence = Math.max(median * 3.0, median + 12.0);
        }

        List<Double> filtered = new ArrayList<>(sortedDurations.size());
        for (Double val : sortedDurations) {
            if (val >= lowerFence && val <= upperFence) {
                filtered.add(val);
            }
        }
        return filtered.isEmpty() ? sortedDurations : filtered;
    }

    private double percentile(List<Double> sortedValues, double p) {
        if (sortedValues.isEmpty()) {
            return 0.0;
        }
        if (sortedValues.size() == 1) {
            return sortedValues.get(0);
        }
        double index = p * (sortedValues.size() - 1);
        int lower = (int) Math.floor(index);
        int upper = (int) Math.ceil(index);
        double fraction = index - lower;
        return sortedValues.get(lower) + fraction * (sortedValues.get(upper) - sortedValues.get(lower));
    }

    private int circularHourDiff(int h1, int h2) {
        int diff = Math.abs(h1 - h2);
        return Math.min(diff, 24 - diff);
    }

    private boolean isPeakHour(int hour) {
        return (hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19);
    }

    private String resolveZone(Integer senderProvinceId, Integer receiverProvinceId) {
        if (pricingService != null) {
            String z = pricingService.determineZone(senderProvinceId, receiverProvinceId);
            if (z != null && !z.isBlank()) {
                return z;
            }
        }
        if (senderProvinceId != null && senderProvinceId.equals(receiverProvinceId)) {
            return "INTRA_PROVINCE";
        }
        return "INTER_REGION_FAR";
    }

    private int resolveDepartureHour(Integer requestedHour, LocalDateTime now) {
        if (requestedHour != null && requestedHour >= 0 && requestedHour <= 23) {
            return requestedHour;
        }
        return now.getHour();
    }

    private String normalizeServiceType(String raw) {
        if (raw == null || raw.isBlank()) {
            return "STANDARD";
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeWeather(String raw) {
        if (raw == null || raw.isBlank()) {
            return "CLEAR";
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        return switch (norm) {
            case "RAIN", "HEAVY_RAIN", "STORM", "CLEAR" -> norm;
            default -> "CLEAR";
        };
    }

    private double resolveWeatherFactor(String weather) {
        return switch (weather) {
            case "RAIN" -> 1.18;
            case "HEAVY_RAIN" -> 1.35;
            case "STORM" -> 1.60;
            default -> 1.0;
        };
    }

    private String enrichBasisSummary(
            String baseSummary,
            double congestionFactor,
            String weatherCondition,
            double weatherFactor,
            Double distanceKm) {
        StringBuilder sb = new StringBuilder(baseSummary);
        if (distanceKm != null && distanceKm > 0.0) {
            sb.append(String.format(Locale.US, " • Quãng đường: %.1f km", distanceKm));
        }
        if (congestionFactor > 1.0) {
            sb.append(" • Giờ cao điểm (x1.15)");
        }
        if (weatherFactor > 1.0) {
            sb.append(String.format(Locale.US, " • Thời tiết %s (x%.2f)", weatherCondition, weatherFactor));
        }
        return sb.toString();
    }

    private String buildTransitDescription(String serviceType, String zone, int minHours, int maxHours) {
        String range = minHours == maxHours ? (maxHours + " giờ") : (minHours + " – " + maxHours + " giờ");
        if ("INSTANT".equals(serviceType)) {
            return "Giao hàng hỏa tốc nội đô (" + range + ")";
        }
        String scope = "INTRA_PROVINCE".equals(zone) ? "nội tỉnh" : "liên tỉnh";
        return switch (serviceType) {
            case "EXPRESS" -> "Chuyển phát nhanh hỏa tốc " + scope + " (" + range + ")";
            case "ROAD_FREIGHT" -> "Vận tải đường bộ " + scope + " (" + range + ")";
            default -> "Chuyển phát tiêu chuẩn " + scope + " (" + range + ")";
        };
    }

    private double round2(double value) {
        if (!Double.isFinite(value)) {
            return 0.0;
        }
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }
}
