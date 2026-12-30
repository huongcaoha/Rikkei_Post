package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;
import vn.rikkei.post.controller.OrderController;
import vn.rikkei.post.dto.order.CreateOrderRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.order.OrderRiskAssessmentRequest;
import vn.rikkei.post.dto.order.OrderRiskAssessmentResponse;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.OrderRiskScoringServiceImpl;
import vn.rikkei.post.service.impl.OrderServiceImpl;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderRiskScoringServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @InjectMocks
    private OrderRiskScoringServiceImpl orderRiskScoringService;

    @Test
    @DisplayName("1. Cảnh báo CRITICAL + 3-Strike khi SĐT (+84 / 0) có >= 2 đơn hoàn hoặc >= 3 lần giao thất bại")
    void assessRisk_TriggersCriticalThreeStrikeWhenPhoneHasTwoOrMoreReturnsOrThreeFailedAttempts() {
        List<Object[]> stats = Collections.singletonList(new Object[]{4L, 1L, 3L, 6L, 0L});
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(stats);

        OrderRiskAssessmentRequest request = OrderRiskAssessmentRequest.builder()
                .receiverPhone("+84 987-654.321")
                .codAmount(BigDecimal.valueOf(2_000_000))
                .itemValue(BigDecimal.valueOf(2_000_000))
                .itemName("Giày sneaker nam")
                .serviceType("STANDARD")
                .build();

        OrderRiskAssessmentResponse response = orderRiskScoringService.assessRisk(request);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<String>> phoneCaptor = ArgumentCaptor.forClass(Collection.class);
        verify(orderRepository).findReceiverRiskStatsByNormalizedPhones(phoneCaptor.capture());
        Collection<String> queriedPhones = phoneCaptor.getValue();
        assertTrue(queriedPhones.contains("0987654321"), "Phải chuẩn hóa sang đầu 0xxxxxxxxx");
        assertTrue(queriedPhones.contains("+84987654321"), "Phải bao gồm biến thể +84");
        assertTrue(queriedPhones.contains("84987654321"), "Phải bao gồm biến thể 84");

        assertEquals("CRITICAL", response.getRiskLevel());
        assertTrue(response.getRiskScore() >= 75 && response.getRiskScore() <= 100);
        assertTrue(response.isThreeStrikeFlagged());
        assertTrue(response.isSuggestRequireOtp());
        assertEquals(4L, response.getHistoricalTotalOrders());
        assertEquals(3L, response.getHistoricalReturnCount());
        assertEquals(6L, response.getHistoricalFailedAttempts());

        String joinedActions = String.join(" | ", response.getRecommendedActions()).toLowerCase(Locale.ROOT);
        assertTrue(joinedActions.contains("xác nhận"), "Phải gợi ý gọi xác nhận trước với người nhận");
        assertTrue(joinedActions.contains("otp"), "Phải gợi ý bật xác thực OTP");
    }

    @Test
    @DisplayName("1b. Cắm cờ 3-Strike khi SĐT có >= 3 lần giao thất bại dù chưa phát sinh đơn hoàn")
    void assessRisk_FlagsThreeStrikeWhenFailedAttemptsReachThree() {
        List<Object[]> stats = Collections.singletonList(new Object[]{2L, 1L, 0L, 3L, 1L});
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(stats);

        OrderRiskAssessmentRequest request = OrderRiskAssessmentRequest.builder()
                .receiverPhone("84912345678")
                .codAmount(BigDecimal.valueOf(1_500_000))
                .itemName("Áo khoác")
                .build();

        OrderRiskAssessmentResponse response = orderRiskScoringService.assessRisk(request);

        assertTrue(response.isThreeStrikeFlagged());
        assertTrue(response.getRiskScore() >= 55);
        assertTrue(response.isSuggestRequireOtp());
    }

    @Test
    @DisplayName("2. Đơn COD lớn + ngành hàng dễ tranh chấp (không lịch sử xấu) tính đúng điểm MEDIUM và HIGH khi vượt ngưỡng OTP")
    void assessRisk_ScoresHighForLargeCodPlusHighDisputeCategory() {
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(Collections.emptyList());

        OrderRiskAssessmentRequest cleanHistoryRequest = OrderRiskAssessmentRequest.builder()
                .receiverPhone("0912345678")
                .codAmount(BigDecimal.valueOf(3_500_000))
                .itemValue(BigDecimal.valueOf(3_500_000))
                .itemName("Giày sneaker")
                .build();

        OrderRiskAssessmentResponse cleanRes = orderRiskScoringService.assessRisk(cleanHistoryRequest);
        assertEquals(40, cleanRes.getRiskScore());
        assertEquals("MEDIUM", cleanRes.getRiskLevel());
        assertFalse(cleanRes.isSuggestRequireOtp());

        // Khi có thêm 1 đơn hoàn trên 2 đơn -> 23 + 28 + 12 = 63 (HIGH, suggestRequireOtp = true)
        List<Object[]> oneReturnStats = Collections.singletonList(new Object[]{2L, 1L, 1L, 1L, 0L});
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(oneReturnStats);

        OrderRiskAssessmentResponse highRes = orderRiskScoringService.assessRisk(cleanHistoryRequest);
        assertEquals("HIGH", highRes.getRiskLevel());
        assertTrue(highRes.getRiskScore() >= 55 && highRes.getRiskScore() < 75);
        assertTrue(highRes.isSuggestRequireOtp());
    }

    @Test
    @DisplayName("3. Đơn trả trước giá trị cao (itemValue = 5M, codAmount = 0) với SĐT sạch không bị thổi phồng rủi ro COD")
    void assessRisk_DoesNotInflateScoreForPrepaidZeroCodOrder() {
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(Collections.emptyList());

        OrderRiskAssessmentRequest request = OrderRiskAssessmentRequest.builder()
                .receiverPhone("0909888777")
                .itemValue(BigDecimal.valueOf(5_000_000))
                .codAmount(BigDecimal.ZERO)
                .itemName("Điện thoại thông minh")
                .build();

        OrderRiskAssessmentResponse response = orderRiskScoringService.assessRisk(request);

        assertEquals("LOW", response.getRiskLevel());
        assertTrue(response.getRiskScore() <= 29, "Đơn COD = 0 phải giữ mức rủi ro LOW");
        assertFalse(response.isThreeStrikeFlagged());
        assertFalse(response.isSuggestRequireOtp());
    }

    @Test
    @DisplayName("4. Ranh giới bảo mật: DTO chỉ tổng hợp thống kê ẩn danh, tuyệt đối không rò rỉ mã vận đơn hay tên Shop khác")
    void assessRisk_NeverLeaksOtherMerchantsTrackingCodesOrNames() {
        Set<String> forbiddenFieldFragments = Set.of(
                "merchant", "shop", "tracking", "orderid", "sender", "address", "receiverphone", "receivername"
        );
        for (Field field : OrderRiskAssessmentResponse.class.getDeclaredFields()) {
            String lowerName = field.getName().toLowerCase(Locale.ROOT);
            for (String forbidden : forbiddenFieldFragments) {
                assertFalse(lowerName.contains(forbidden),
                        "DTO không được chứa trường nhạy cảm: " + field.getName());
            }
        }

        List<Object[]> stats = Collections.singletonList(new Object[]{5L, 2L, 3L, 5L, 0L});
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(stats);

        OrderRiskAssessmentResponse response = orderRiskScoringService.assessRisk(
                OrderRiskAssessmentRequest.builder()
                        .receiverPhone("0987654321")
                        .codAmount(BigDecimal.valueOf(1_800_000))
                        .itemName("Nước hoa")
                        .build()
        );

        assertNotNull(response.getExplanation());
        assertFalse(response.getExplanation().contains("RKP"));
        assertFalse(response.getExplanation().contains("0987654321"));
    }

    @Test
    @DisplayName("5. SĐT rỗng, sai định dạng hoặc kết quả rỗng từ DB đều degrade mượt mà không văng lỗi")
    void assessRisk_DegradesGracefullyForBlankMalformedPhoneAndNullStats() {
        OrderRiskAssessmentResponse blankPhoneRes = orderRiskScoringService.assessRisk(
                OrderRiskAssessmentRequest.builder()
                        .receiverPhone("   ")
                        .codAmount(BigDecimal.ZERO)
                        .itemName("Tài liệu")
                        .build()
        );
        assertEquals("LOW", blankPhoneRes.getRiskLevel());
        assertEquals(0, blankPhoneRes.getRiskScore());
        verifyNoInteractions(orderRepository);

        OrderRiskAssessmentResponse malformedPhoneRes = orderRiskScoringService.assessRisk(
                OrderRiskAssessmentRequest.builder()
                        .receiverPhone("abc-123")
                        .codAmount(BigDecimal.valueOf(600_000))
                        .itemName("Sách giáo khoa")
                        .build()
        );
        assertEquals("LOW", malformedPhoneRes.getRiskLevel());
        assertEquals(8, malformedPhoneRes.getRiskScore());
        verifyNoInteractions(orderRepository);

        // Trường hợp khách uy tín >= 3 đơn thành công, 0 đơn hoàn -> trừ 10 điểm trust bonus
        List<Object[]> trustedStats = Collections.singletonList(new Object[]{3L, 3L, 0L, 0L, 0L});
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection())).thenReturn(trustedStats);
        OrderRiskAssessmentResponse trustedRes = orderRiskScoringService.assessRisk(
                OrderRiskAssessmentRequest.builder()
                        .receiverPhone("0933444555")
                        .codAmount(BigDecimal.valueOf(1_500_000))
                        .itemName("Phụ kiện")
                        .build()
        );
        assertEquals(8, trustedRes.getRiskScore()); // +18 COD - 10 trust bonus = 8
        assertEquals("LOW", trustedRes.getRiskLevel());
    }

    @Test
    @DisplayName("6. Endpoint /assess-risk có @PreAuthorize đúng vai trò và Query DB chỉ trả về tổng hợp ẩn danh")
    void assessRiskEndpointAndRepositoryRespectSecurityAndPrivacyBoundaries() throws NoSuchMethodException {
        var assessMethod = OrderController.class.getMethod("assessOrderRisk", OrderRiskAssessmentRequest.class);
        PreAuthorize preAuth = assessMethod.getAnnotation(PreAuthorize.class);
        assertNotNull(preAuth);
        assertTrue(preAuth.value().contains("MERCHANT"));
        assertTrue(preAuth.value().contains("CUSTOMER"));
        assertTrue(preAuth.value().contains("ADMIN"));

        var repoMethod = OrderRepository.class.getMethod("findReceiverRiskStatsByNormalizedPhones", Collection.class);
        var query = repoMethod.getAnnotation(org.springframework.data.jpa.repository.Query.class);
        assertNotNull(query);
        assertFalse(query.value().contains("trackingCode"));
        assertFalse(query.value().contains("merchantId"));
        assertFalse(query.value().contains("senderName"));
        assertFalse(query.value().contains("receiverAddress"));
    }

    @Test
    @DisplayName("7. OrderServiceImpl.createOrder đánh giá rủi ro và lưu requireOtp, riskScore, riskLevel")
    void createOrderPersistsRiskMetadataAndRequireOtp() {
        OrderTrackingLogRepository trackingLogRepository = mock(OrderTrackingLogRepository.class);
        PricingService pricingService = mock(PricingService.class);
        EmailService emailService = mock(EmailService.class);
        UserRepository userRepository = mock(UserRepository.class);
        WarehouseRepository warehouseRepository = mock(WarehouseRepository.class);
        ShipperAssignmentRepository assignmentRepository = mock(ShipperAssignmentRepository.class);
        MerchantAddressRepository merchantAddressRepository = mock(MerchantAddressRepository.class);
        DeliveryRouteService deliveryRouteService = mock(DeliveryRouteService.class);
        DeliveryRouteRepository routeRepository = mock(DeliveryRouteRepository.class);
        WebSocketNotificationService wsService = mock(WebSocketNotificationService.class);
        RedisService redisService = mock(RedisService.class);

        OrderServiceImpl orderService = new OrderServiceImpl(
                orderRepository, trackingLogRepository, pricingService, emailService,
                userRepository, warehouseRepository, assignmentRepository,
                merchantAddressRepository, deliveryRouteService, routeRepository,
                wsService, redisService
        );
        ReflectionTestUtils.setField(orderService, "orderRiskScoringService", orderRiskScoringService);

        User merchant = User.builder()
                .id(10L)
                .username("shop10")
                .roles(Set.of(Role.builder().roleName("ROLE_MERCHANT").build()))
                .build();
        Warehouse wh = Warehouse.builder()
                .id(4L).name("Bưu cục Cầu Giấy").code("SPOKE_HN_CG")
                .type("SPOKE_POST_OFFICE").provinceId(1).isActive(true)
                .build();

        when(userRepository.findById(10L)).thenReturn(Optional.of(merchant));
        when(warehouseRepository.findByIsActiveTrue()).thenReturn(List.of(wh));
        when(orderRepository.existsByTrackingCode(anyString())).thenReturn(false);
        when(orderRepository.findReceiverRiskStatsByNormalizedPhones(anyCollection()))
                .thenReturn(Collections.singletonList(new Object[]{4L, 1L, 3L, 6L, 0L}));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(77L);
            return o;
        });
        when(pricingService.calculatePrice(any())).thenReturn(PriceEstimateResponse.builder()
                .actualWeightGram(500).volumetricWeightGram(500).billableWeightGram(500)
                .shippingFee(BigDecimal.valueOf(20000)).insuranceFee(BigDecimal.ZERO)
                .codFee(BigDecimal.valueOf(20000)).pickupType("DROP_OFF").pickupFee(BigDecimal.ZERO)
                .totalFee(BigDecimal.valueOf(40000)).estimatedDeliveryHours(24)
                .build());

        CreateOrderRequest req = CreateOrderRequest.builder()
                .senderName("Shop X").senderPhone("0911111111").senderAddress("10 Duy Tân")
                .senderProvinceId(1).senderWardName("Dịch Vọng Hậu")
                .receiverName("Khách Bom").receiverPhone("+84987654321").receiverAddress("20 Láng Hạ")
                .receiverProvinceId(1).receiverWardName("Láng Hạ")
                .itemName("Giày sneaker").itemValue(BigDecimal.valueOf(2_000_000))
                .actualWeightGram(500).lengthCm(20).widthCm(15).heightCm(10)
                .codAmount(BigDecimal.valueOf(2_000_000))
                .paymentParty("RECEIVER").serviceType("STANDARD").pickupType("DROP_OFF")
                .requireOtp(true)
                .build();

        OrderResponse res = orderService.createOrder(req, 10L);
        assertTrue(Boolean.TRUE.equals(res.getRequireOtp()));
        assertEquals("CRITICAL", res.getRiskLevel());
        assertNotNull(res.getRiskScore());
        assertTrue(res.getRiskScore() >= 75);
    }
}
