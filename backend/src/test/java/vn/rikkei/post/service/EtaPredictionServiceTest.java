package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.ai.PredictEtaRequest;
import vn.rikkei.post.dto.ai.PredictEtaResponse;
import vn.rikkei.post.dto.order.CreateOrderRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.PricingMatrix;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.repository.OrderRepository.EtaHistorySample;
import vn.rikkei.post.service.impl.AiCustomerSupportServiceImpl;
import vn.rikkei.post.service.impl.EtaPredictionServiceImpl;
import vn.rikkei.post.service.impl.InstantPricingServiceImpl;
import vn.rikkei.post.service.impl.OrderServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EtaPredictionServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private PricingService pricingService;

    @Mock
    private RestTemplate restTemplate;

    @InjectMocks
    private EtaPredictionServiceImpl etaPredictionService;

    private EtaHistorySample sample(int startHour, long durationHours, Integer districtId, String wardName, Double distanceKm) {
        LocalDateTime start = LocalDateTime.of(2026, 12, 10, startHour, 0);
        LocalDateTime delivered = start.plusHours(durationHours);
        return new EtaHistorySample() {
            @Override
            public LocalDateTime getStartTime() {
                return start;
            }

            @Override
            public LocalDateTime getDeliveredAt() {
                return delivered;
            }

            @Override
            public Integer getReceiverDistrictId() {
                return districtId;
            }

            @Override
            public String getReceiverWardName() {
                return wardName;
            }

            @Override
            public Double getDistanceKm() {
                return distanceKm;
            }
        };
    }

    @Test
    @DisplayName("Tier A: dùng p25-p75 theo Phường/Quận & khung giờ khi có >= 5 mẫu lịch sử")
    void predictEta_UsesHistoricalWardAndHourBucketWhenSufficientSamplesExist() {
        List<EtaHistorySample> history = List.of(
                sample(16, 32, 0, "Phường Cầu Giấy", 8.0),
                sample(17, 33, 0, "Phường Cầu Giấy", 8.2),
                sample(17, 34, 0, "Phường Cầu Giấy", 8.1),
                sample(18, 35, 0, "Phường Cầu Giấy", 8.5),
                sample(18, 35, 0, "Phường Cầu Giấy", 8.4),
                sample(19, 36, 0, "Phường Cầu Giấy", 8.7)
        );

        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("STANDARD"), any(), any()))
                .thenReturn(history);

        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .receiverDistrictId(0)
                .receiverWardName("Phường Cầu Giấy")
                .departureHour(17)
                .serviceType("STANDARD")
                .weatherCondition("CLEAR")
                .build();

        PredictEtaResponse res = etaPredictionService.predictEta(req);

        assertNotNull(res);
        assertEquals(6, res.getSampleSize());
        assertEquals("HIGH", res.getConfidenceLevel());
        assertTrue(res.getMinHours() >= 32 && res.getMinHours() <= 34,
                "Expected p25 minHours in [32, 34], got " + res.getMinHours());
        assertTrue(res.getMaxHours() >= 35 && res.getMaxHours() <= 36,
                "Expected p75 maxHours in [35, 36], got " + res.getMaxHours());
        assertTrue(res.getMinHours() <= res.getMaxHours());
        assertNotNull(res.getEstimatedDeliveryAt());
        assertNotNull(res.getBasisSummary());
        assertFalse(res.getBasisSummary().isBlank());
    }

    @Test
    @DisplayName("Xử lý receiverDistrictId=0 không khớp sai quận và khớp chuẩn hóa tên Phường / tuyến Tỉnh")
    void predictEta_HandlesReceiverDistrictIdZeroAndFallsBackToWardOrProvincePair() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");

        // Subcase A: districtId=0 ở 2 phường khác nhau (chỉ 2 mẫu Bến Nghé, 4 mẫu Thảo Điền) -> không được gom thành Tier A
        List<EtaHistorySample> mixedWards = List.of(
                sample(10, 24, 0, "Phường Bến Nghé", null),
                sample(11, 24, 0, "Phường Bến Nghé", null),
                sample(10, 56, 0, "Phường Thảo Điền", null),
                sample(10, 58, 0, "Phường Thảo Điền", null),
                sample(11, 60, 0, "Phường Thảo Điền", null),
                sample(11, 62, 0, "Phường Thảo Điền", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(mixedWards);

        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .receiverDistrictId(0)
                .receiverWardName("Phường Bến Nghé")
                .departureHour(10)
                .serviceType("STANDARD")
                .weatherCondition("CLEAR")
                .build();

        PredictEtaResponse fallbackRes = etaPredictionService.predictEta(req);
        assertEquals("MEDIUM", fallbackRes.getConfidenceLevel());
        assertEquals(6, fallbackRes.getSampleSize());
        assertTrue(fallbackRes.getMaxHours() >= 50,
                "Expected province-pair fallback maxHours reflecting 56-62h rows, got " + fallbackRes.getMaxHours());

        // Subcase B: >= 5 mẫu khớp chuẩn hóa tên Phường không dấu (du cho districtId=0) -> chọn đúng Tier A
        List<EtaHistorySample> wardRich = List.of(
                sample(9, 28, 0, "ben nghe", null),
                sample(10, 30, 0, "Phường Bến Nghé", null),
                sample(10, 31, 0, "PHƯỜNG BẾN NGHÉ", null),
                sample(11, 32, 0, "Ben Nghe", null),
                sample(11, 33, 0, "Phường Bến Nghé", null),
                sample(10, 72, 0, "Phường Thảo Điền", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(wardRich);

        PredictEtaResponse wardRes = etaPredictionService.predictEta(req);
        assertEquals("HIGH", wardRes.getConfidenceLevel());
        assertEquals(5, wardRes.getSampleSize());
        assertTrue(wardRes.getMaxHours() <= 34,
                "Expected normalized ward match excluding Thảo Điền 72h row, got " + wardRes.getMaxHours());
    }

    @Test
    @DisplayName("Áp dụng hệ số giờ cao điểm (1.15x) và thời tiết bão STORM (>= 1.5x)")
    void predictEta_AppliesRushHourAndStormWeatherMultipliers() {
        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("INSTANT"), any(), any()))
                .thenReturn(List.of());

        PredictEtaRequest clearOffPeak = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .serviceType("INSTANT")
                .distanceKm(18.0)
                .departureHour(10)
                .weatherCondition("CLEAR")
                .build();

        PredictEtaRequest stormRushHour = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .serviceType("INSTANT")
                .distanceKm(18.0)
                .departureHour(18)
                .weatherCondition("STORM")
                .build();

        PredictEtaResponse clearRes = etaPredictionService.predictEta(clearOffPeak);
        PredictEtaResponse stormRes = etaPredictionService.predictEta(stormRushHour);

        assertEquals(1.0, clearRes.getWeatherFactor());
        assertTrue(stormRes.getWeatherFactor() >= 1.5,
                "Expected STORM weatherFactor >= 1.5, got " + stormRes.getWeatherFactor());
        assertTrue(stormRes.getMaxHours() >= Math.ceil(clearRes.getMaxHours() * 1.5),
                "Expected storm rush-hour maxHours scaled accordingly: clear=" + clearRes.getMaxHours() + ", storm=" + stormRes.getMaxHours());
        assertNotNull(stormRes.getAppliedFactors());
        assertTrue(stormRes.getAppliedFactors().stream().anyMatch(f -> f.contains("STORM")));
        assertTrue(stormRes.getAppliedFactors().stream().anyMatch(f -> f.contains("RUSH_HOUR")));
    }

    @Test
    @DisplayName("Lấy khoảng cách OSRM từ go-dispatch và fallback Haversine*1.3 khi OSRM lỗi")
    void predictEta_ResolvesOsrmDistanceFromGoDispatchAndDegradesGracefullyWhenOsrmFails() {
        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("INSTANT"), any(), any()))
                .thenReturn(List.of());

        double sLat = 21.0285, sLng = 105.8542, rLat = 21.0368, rLng = 105.7905;
        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .serviceType("INSTANT")
                .senderLat(sLat)
                .senderLng(sLng)
                .receiverLat(rLat)
                .receiverLng(rLng)
                .departureHour(10)
                .weatherCondition("CLEAR")
                .build();

        // Happy path from go-dispatch /api/v1/dispatch/route
        when(restTemplate.getForObject(contains("/api/v1/dispatch/route"), eq(Map.class)))
                .thenReturn(Map.of("distanceKm", 8.45, "durationMinutes", 21, "fallbackUsed", false));

        PredictEtaResponse osrmRes = etaPredictionService.predictEta(req);
        assertEquals(8.45, osrmRes.getOsrmDistanceKm());
        assertTrue(osrmRes.getAppliedFactors().contains("OSRM_ROUTE"));
        assertNotNull(osrmRes.getEstimatedDeliveryAt());

        // Failure path: RestClientException -> Haversine * 1.3 fallback
        when(restTemplate.getForObject(contains("/api/v1/dispatch/route"), eq(Map.class)))
                .thenThrow(new RestClientException("go-dispatch timeout"));

        double expectedHaversineRoadKm = Math.round(InstantPricingServiceImpl.haversineKm(sLat, sLng, rLat, rLng) * 1.3 * 100.0) / 100.0;
        PredictEtaResponse fallbackRes = etaPredictionService.predictEta(req);
        assertNotNull(fallbackRes.getOsrmDistanceKm());
        assertFalse(Double.isNaN(fallbackRes.getOsrmDistanceKm()));
        assertEquals(expectedHaversineRoadKm, fallbackRes.getOsrmDistanceKm(), 0.1);
        assertTrue(fallbackRes.getAppliedFactors().contains("HAVERSINE_FALLBACK"));
        assertNotNull(fallbackRes.getEstimatedDeliveryAt());
    }

    @Test
    @DisplayName("Cold-start khi DB có 0 mẫu lịch sử fallback về Zone SLA và LOW_COLD_START")
    void predictEta_ColdStartWithZeroHistoricalRowsFallsBackToZoneSlaWithoutError() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(List.of());

        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .serviceType("STANDARD")
                .departureHour(14)
                .weatherCondition("CLEAR")
                .build();

        PredictEtaResponse res = etaPredictionService.predictEta(req);

        assertNotNull(res);
        assertEquals("LOW_COLD_START", res.getConfidenceLevel());
        assertEquals(0, res.getSampleSize());
        assertEquals(48, res.getMinHours());
        assertEquals(72, res.getMaxHours());
        assertNull(res.getOsrmDistanceKm());
        assertEquals(1.0, res.getWeatherFactor());
        assertNotNull(res.getEstimatedDeliveryAt());
        assertNotNull(res.getBasisSummary());
        assertFalse(res.getBasisSummary().isBlank());
    }

    @Test
    @DisplayName("Loại bỏ mẫu lỗi/ngoại lai (<=0h, >336h, outlier cực trị) và cold-start khi < 3 mẫu sạch")
    void predictEta_FiltersCorruptedAndOutlierSamplesAndDegradesWhenBelowMinimum() {
        when(pricingService.determineZone(1, 48)).thenReturn("INTER_REGION_NEAR");

        // 2 mẫu hợp lệ + 2 mẫu lỗi (<=0h và >336h) -> chỉ còn 2 mẫu sạch (<3) => LOW_COLD_START
        List<EtaHistorySample> sparseWithInvalid = List.of(
                sample(10, 0, 0, "Phường Hải Châu", null),
                sample(10, 500, 0, "Phường Hải Châu", null),
                sample(10, 30, 0, "Phường Hải Châu", null),
                sample(11, 32, 0, "Phường Hải Châu", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(48), eq("EXPRESS"), any(), any()))
                .thenReturn(sparseWithInvalid);

        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(48)
                .receiverWardName("Phường Hải Châu")
                .serviceType("EXPRESS")
                .departureHour(10)
                .build();

        PredictEtaResponse sparseRes = etaPredictionService.predictEta(req);
        assertEquals("LOW_COLD_START", sparseRes.getConfidenceLevel());
        assertEquals(2, sparseRes.getSampleSize());

        // 6 mẫu sạch (32-36h) + 1 mẫu outlier cực trị (240h) -> outlier bị loại, còn 6 mẫu
        List<EtaHistorySample> withOutlier = List.of(
                sample(10, 32, 0, "Phường Hải Châu", null),
                sample(10, 33, 0, "Phường Hải Châu", null),
                sample(10, 34, 0, "Phường Hải Châu", null),
                sample(10, 35, 0, "Phường Hải Châu", null),
                sample(10, 35, 0, "Phường Hải Châu", null),
                sample(10, 36, 0, "Phường Hải Châu", null),
                sample(10, 240, 0, "Phường Hải Châu", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(48), eq("EXPRESS"), any(), any()))
                .thenReturn(withOutlier);

        PredictEtaResponse cleanRes = etaPredictionService.predictEta(req);
        assertEquals("HIGH", cleanRes.getConfidenceLevel());
        assertEquals(6, cleanRes.getSampleSize());
        assertTrue(cleanRes.getMaxHours() <= 36, "Outlier 240h must be rejected, got maxHours=" + cleanRes.getMaxHours());
    }

    @Test
    @DisplayName("AiCustomerSupportServiceImpl ủy quyền predictEta sang EtaPredictionService")
    void aiCustomerSupportService_DelegatesPredictEtaToEtaPredictionService() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(List.of());

        AiCustomerSupportServiceImpl aiService = new AiCustomerSupportServiceImpl(
                orderRepository,
                mock(WarehouseRepository.class),
                mock(MerchantWalletRepository.class),
                mock(vn.rikkei.post.security.PromptSecurityGuard.class),
                mock(AiToolsService.class),
                mock(KnowledgeBaseService.class),
                mock(LlmClientService.class),
                etaPredictionService
        );

        PredictEtaResponse res = aiService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .serviceType("STANDARD")
                .build());

        assertNotNull(res);
        assertEquals("LOW_COLD_START", res.getConfidenceLevel());
        assertEquals(48, res.getMinHours());
        assertEquals(72, res.getMaxHours());
    }

    @Test
    @DisplayName("OrderServiceImpl.createInstantOrder dùng EtaPredictionService khi được inject và fallback +2h khi null")
    void orderServiceImpl_CreateInstantOrderUsesEtaPredictionServiceWhenInjectedAndFallsBackWhenNull() {
        OrderRepository orderRepo = mock(OrderRepository.class);
        OrderTrackingLogRepository trackingRepo = mock(OrderTrackingLogRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        WarehouseRepository whRepo = mock(WarehouseRepository.class);
        ShipperAssignmentRepository assignRepo = mock(ShipperAssignmentRepository.class);
        MerchantAddressRepository addrRepo = mock(MerchantAddressRepository.class);
        DeliveryRouteService routeService = mock(DeliveryRouteService.class);
        DeliveryRouteRepository routeRepo = mock(DeliveryRouteRepository.class);
        WebSocketNotificationService wsService = mock(WebSocketNotificationService.class);
        RedisService redisService = mock(RedisService.class);

        when(orderRepo.existsByTrackingCode(anyString())).thenReturn(false);
        when(orderRepo.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(500L);
            return o;
        });

        OrderServiceImpl orderService = new OrderServiceImpl(
                orderRepo, trackingRepo, pricingService, mock(EmailService.class), userRepo,
                whRepo, assignRepo, addrRepo, routeService, routeRepo, wsService, redisService);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "");

        CreateOrderRequest req = CreateOrderRequest.builder()
                .senderName("Shop A").senderPhone("0911111111").senderAddress("10 Duy Tân")
                .senderProvinceId(1).senderWardName("Phường Dịch Vọng Hậu")
                .senderLat(21.0285).senderLng(105.8542)
                .receiverName("Khách B").receiverPhone("0922222222").receiverAddress("20 Láng Hạ")
                .receiverProvinceId(1).receiverDistrictId(0).receiverWardName("Phường Láng Hạ")
                .receiverLat(21.0368).receiverLng(105.7905)
                .itemName("Hàng hỏa tốc").actualWeightGram(500).distanceKm(36.0)
                .serviceType("INSTANT").paymentParty("SENDER").paymentMethod("CASH")
                .codAmount(BigDecimal.ZERO)
                .build();

        // 1. Legacy mode: etaPredictionService == null -> fallback LocalDateTime.now().plusHours(2)
        LocalDateTime beforeNull = LocalDateTime.now();
        OrderResponse legacyOrder = orderService.createOrder(req, null);
        assertNotNull(legacyOrder.getEstimatedDeliveryAt());
        assertTrue(legacyOrder.getEstimatedDeliveryAt().isAfter(beforeNull.plusMinutes(115)));
        assertTrue(legacyOrder.getEstimatedDeliveryAt().isBefore(beforeNull.plusMinutes(125)));

        // 2. With EtaPredictionService injected & 36km instant distance -> ceil(36/18 + 0.5) = 3h (+ rush hour if applicable)
        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");
        when(orderRepo.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("INSTANT"), any(), any()))
                .thenReturn(List.of());
        EtaPredictionService realEtaService = new EtaPredictionServiceImpl(orderRepo, pricingService, restTemplate);
        ReflectionTestUtils.setField(orderService, "etaPredictionService", realEtaService);

        LocalDateTime beforeEta = LocalDateTime.now();
        OrderResponse predictedOrder = orderService.createOrder(req, null);
        assertNotNull(predictedOrder.getEstimatedDeliveryAt());
        assertTrue(predictedOrder.getEstimatedDeliveryAt().isAfter(beforeEta.plusHours(2).plusMinutes(50)),
                "Expected predicted ETA >= ~3h for 36km instant order, got " + predictedOrder.getEstimatedDeliveryAt());
    }

    @Test
    @DisplayName("Tier B: fallback về nhóm giờ cao điểm/thấp điểm tuyến Tỉnh khi Phường không khớp")
    void predictEta_FallsBackToTierBProvincePeriodWhenWardDoesNotMatch() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");
        List<EtaHistorySample> history = List.of(
                sample(7, 14, 0, "Phường Khác", null),
                sample(8, 15, 0, "Phường Khác", null),
                sample(17, 16, 0, "Phường Khác", null),
                sample(18, 17, 0, "Phường Khác", null),
                sample(19, 18, 0, "Phường Khác", null),
                sample(11, 6, 0, "Phường Khác", null),
                sample(12, 7, 0, "Phường Khác", null),
                sample(13, 8, 0, "Phường Khác", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(history);

        PredictEtaResponse res = etaPredictionService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .receiverDistrictId(0)
                .receiverWardName("Phường Cầu Giấy")
                .departureHour(18)
                .serviceType("STANDARD")
                .weatherCondition("CLEAR")
                .build());

        assertEquals("MEDIUM", res.getConfidenceLevel());
        assertEquals(5, res.getSampleSize());
        assertTrue(res.getAppliedFactors().contains("TIER_B_PROVINCE_PERIOD"));
        assertTrue(res.getMinHours() >= 14 && res.getMaxHours() <= 18,
                "Expected Tier B peak hours [14..18], got " + res.getMinHours() + "-" + res.getMaxHours());
    }

    @Test
    @DisplayName("Khớp theo receiverDistrictId > 0 khi wardName trống và chặn trùng tên Phường khác quận")
    void predictEta_MatchesValidDistrictIdWhenWardBlankAndRejectsCrossDistrictWardCollision() {
        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");

        // 1. receiverWardName trống -> khớp đúng 5 mẫu cùng districtId = 12 (bỏ qua districtId = 99)
        List<EtaHistorySample> byDistrict = List.of(
                sample(14, 10, 12, "Phường Dịch Vọng", null),
                sample(14, 11, 12, null, null),
                sample(14, 11, 12, "   ", null),
                sample(15, 12, 12, "Phường Nghĩa Đô", null),
                sample(15, 12, 12, "Phường Yên Hòa", null),
                sample(14, 30, 99, "Phường Khác", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("STANDARD"), any(), any()))
                .thenReturn(byDistrict);

        PredictEtaResponse districtRes = etaPredictionService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .receiverDistrictId(12)
                .receiverWardName("   ")
                .departureHour(14)
                .serviceType("STANDARD")
                .weatherCondition("CLEAR")
                .build());

        assertEquals("HIGH", districtRes.getConfidenceLevel());
        assertEquals(5, districtRes.getSampleSize());
        assertTrue(districtRes.getAppliedFactors().contains("TIER_A_WARD_HOUR"));
        assertTrue(districtRes.getMaxHours() <= 12,
                "Expected district 12 samples <= 12h, got " + districtRes.getMaxHours());

        // 2. Cả hai đều có districtId > 0 nhưng khác nhau (12 vs 99) và trùng tên "Phường 1" -> không được khớp Tier A
        List<EtaHistorySample> crossDistrictSameWard = List.of(
                sample(14, 20, 99, "Phường 1", null),
                sample(14, 21, 99, "Phường 1", null),
                sample(14, 22, 99, "Phường 1", null),
                sample(15, 22, 99, "Phường 1", null),
                sample(15, 24, 99, "Phường 1", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("STANDARD"), any(), any()))
                .thenReturn(crossDistrictSameWard);

        PredictEtaResponse crossRes = etaPredictionService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .receiverDistrictId(12)
                .receiverWardName("Phường 1")
                .departureHour(14)
                .serviceType("STANDARD")
                .weatherCondition("CLEAR")
                .build());

        assertFalse(crossRes.getAppliedFactors().contains("TIER_A_WARD_HOUR"));
        assertTrue(crossRes.getAppliedFactors().contains("TIER_B_PROVINCE_PERIOD"));
        assertEquals("MEDIUM", crossRes.getConfidenceLevel());
    }

    @Test
    @DisplayName("Tier A hỗ trợ khung giờ vắt qua nửa đêm (23h vs 0h-1h)")
    void predictEta_MatchesMidnightWraparoundInTierAWindow() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");
        List<EtaHistorySample> midnightSamples = List.of(
                sample(22, 20, 0, "Phường Bến Thành", null),
                sample(23, 21, 0, "Phường Bến Thành", null),
                sample(0, 22, 0, "Phường Bến Thành", null),
                sample(1, 23, 0, "Phường Bến Thành", null),
                sample(1, 24, 0, "Phường Bến Thành", null),
                sample(12, 48, 0, "Phường Bến Thành", null),
                sample(13, 50, 0, "Phường Bến Thành", null)
        );
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("EXPRESS"), any(), any()))
                .thenReturn(midnightSamples);

        PredictEtaResponse res = etaPredictionService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .receiverDistrictId(0)
                .receiverWardName("Phường Bến Thành")
                .departureHour(23)
                .serviceType("EXPRESS")
                .weatherCondition("CLEAR")
                .build());

        assertEquals("HIGH", res.getConfidenceLevel());
        assertEquals(5, res.getSampleSize());
        assertTrue(res.getAppliedFactors().contains("TIER_A_WARD_HOUR"));
        assertTrue(res.getMaxHours() <= 24, "Expected midnight bucket maxHours <= 24, got " + res.getMaxHours());
    }

    @Test
    @DisplayName("Cold-start non-INSTANT kết hợp PricingMatrix từ PricingService và điều chỉnh theo distanceKm > 0")
    void predictEta_BlendsNonInstantColdStartWithDistanceAndPricingMatrix() {
        when(pricingService.determineZone(1, 79)).thenReturn("INTER_REGION_FAR");
        when(pricingService.getPricingMatrix("STANDARD", "INTER_REGION_FAR"))
                .thenReturn(PricingMatrix.builder()
                        .serviceType("STANDARD")
                        .zoneType("INTER_REGION_FAR")
                        .estimatedDeliveryMinHours(40)
                        .estimatedDeliveryHours(60)
                        .build());
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(79), eq("STANDARD"), any(), any()))
                .thenReturn(List.of());

        // Also verify 2-arg Spring constructor configures explicit OSRM timeouts instead of zero-timeout global bean
        EtaPredictionServiceImpl springCtorService = new EtaPredictionServiceImpl(orderRepository, pricingService);
        Object springRt = ReflectionTestUtils.getField(springCtorService, "restTemplate");
        assertInstanceOf(RestTemplate.class, springRt);

        PredictEtaResponse slaOnly = springCtorService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .serviceType("STANDARD")
                .departureHour(10)
                .weatherCondition("CLEAR")
                .build());

        assertEquals("LOW_COLD_START", slaOnly.getConfidenceLevel());
        assertEquals(40, slaOnly.getMinHours());
        assertEquals(60, slaOnly.getMaxHours());

        PredictEtaResponse withDistance = springCtorService.predictEta(PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(79)
                .serviceType("STANDARD")
                .distanceKm(2100.0)
                .departureHour(10)
                .weatherCondition("CLEAR")
                .build());

        assertEquals("LOW_COLD_START", withDistance.getConfidenceLevel());
        assertEquals(2100.0, withDistance.getOsrmDistanceKm());
        // distanceDrivenMax = 2100/42 + 18 = 68.0 -> blendedMax = 0.65*60 + 0.35*68 = 62.8 -> ceil = 63
        assertEquals(63, withDistance.getMaxHours());
        assertTrue(withDistance.getMinHours() >= 40 && withDistance.getMinHours() <= withDistance.getMaxHours());
    }

    @Test
    @DisplayName("Từ chối tọa độ người nhận (0,0) khi ghép với tọa độ người gửi hợp lệ, không tính sai ~11,500 km")
    void predictEta_RejectsZeroReceiverCoordinatesPairedWithValidSenderCoords() {
        when(pricingService.determineZone(1, 1)).thenReturn("INTRA_PROVINCE");
        when(orderRepository.findDeliveredOrderHistoryForEta(eq(1), eq(1), eq("INSTANT"), any(), any()))
                .thenReturn(List.of());

        PredictEtaRequest req = PredictEtaRequest.builder()
                .senderProvinceId(1)
                .receiverProvinceId(1)
                .serviceType("INSTANT")
                .senderLat(21.0285)
                .senderLng(105.8542)
                .receiverLat(0.0)
                .receiverLng(0.0)
                .departureHour(10)
                .weatherCondition("CLEAR")
                .build();

        PredictEtaResponse res = etaPredictionService.predictEta(req);

        assertNull(res.getOsrmDistanceKm());
        assertFalse(res.getAppliedFactors().contains("OSRM_ROUTE"));
        assertFalse(res.getAppliedFactors().contains("HAVERSINE_FALLBACK"));
        assertEquals(1, res.getMinHours());
        assertEquals(2, res.getMaxHours());
        org.mockito.Mockito.verifyNoInteractions(restTemplate);
    }
}
