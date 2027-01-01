package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.dispatch.DriverActiveOrdersResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.DriverRatingSummary;
import vn.rikkei.post.dto.order.DashboardStatsResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.order.RateInstantDriverRequest;
import vn.rikkei.post.dto.pricing.InstantPricingConfigRequest;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.InstantPricingServiceImpl;
import vn.rikkei.post.service.impl.InternalDispatchServiceImpl;
import vn.rikkei.post.service.impl.OrderServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InstantEnhancementsTest {

    @Mock private InstantPricingConfigRepository configRepository;
    @Mock private PricingSurgeRuleRepository surgeRuleRepository;
    @Mock private UserRepository userRepository;
    @Mock private EmployeeProfileRepository employeeProfileRepository;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private PricingService pricingService;
    @Mock private EmailService emailService;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;
    @Mock private DeliveryRouteService deliveryRouteService;
    @Mock private DeliveryRouteRepository routeRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private RedisService redisService;
    @Mock private RestTemplate restTemplate;

    private InstantPricingServiceImpl instantPricingService;
    private InternalDispatchServiceImpl dispatchService;
    private OrderServiceImpl orderService;

    private User driver;
    private User merchant;
    private User supportStaff;
    private CustomUserDetails merchantDetails;
    private CustomUserDetails supportDetails;

    @BeforeEach
    void setUp() {
        instantPricingService = new InstantPricingServiceImpl(configRepository, surgeRuleRepository);
        dispatchService = new InternalDispatchServiceImpl(
                userRepository, employeeProfileRepository, walletRepository, orderRepository, trackingLogRepository
        );
        ReflectionTestUtils.setField(dispatchService, "instantPricingService", instantPricingService);

        orderService = new OrderServiceImpl(
                orderRepository, trackingLogRepository, pricingService, emailService, userRepository,
                warehouseRepository, assignmentRepository, merchantAddressRepository, deliveryRouteService,
                routeRepository, webSocketNotificationService, redisService
        );
        ReflectionTestUtils.setField(orderService, "instantPricingService", instantPricingService);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "http://go-dispatch:8085");
        ReflectionTestUtils.setField(orderService, "restTemplate", restTemplate);

        driver = User.builder()
                .id(12L).username("driver12").fullName("Tài xế Minh").phoneNumber("0901234567")
                .isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(Role.builder().roleName("ROLE_INSTANT_DRIVER").build()))
                .build();
        merchant = User.builder()
                .id(50L).username("shop50").fullName("Shop Hoa").phoneNumber("0988111222")
                .isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(Role.builder().roleName("ROLE_MERCHANT").build()))
                .build();
        supportStaff = User.builder()
                .id(88L).username("cskh01").fullName("CSKH Lan").phoneNumber("0977888999")
                .isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(Role.builder().roleName("ROLE_SUPPORT").build()))
                .build();

        merchantDetails = new CustomUserDetails(merchant);
        supportDetails = new CustomUserDetails(supportStaff);
    }

    @Test
    @DisplayName("1. Admin cập nhật maxActiveInstantOrdersPerDriver trong InstantPricingConfig và từ chối giá trị < 1")
    void instantPricingConfig_SavesMaxActiveOrdersAndValidatesRange() {
        InstantPricingConfig existing = InstantPricingConfig.builder().id(1L).build();
        when(configRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(existing));
        when(configRepository.save(any(InstantPricingConfig.class))).thenAnswer(inv -> inv.getArgument(0));

        InstantPricingConfigRequest validReq = InstantPricingConfigRequest.builder()
                .baseFare(BigDecimal.valueOf(10000))
                .baseDistanceKm(2.0)
                .pricePerKm(BigDecimal.valueOf(5000))
                .minFare(BigDecimal.valueOf(17000))
                .driverCommissionRate(new BigDecimal("0.2000"))
                .maxActiveInstantOrdersPerDriver(3)
                .isActive(true)
                .build();

        InstantPricingConfig saved = instantPricingService.updateConfig(validReq);
        assertEquals(3, saved.getMaxActiveInstantOrdersPerDriver());

        InstantPricingConfigRequest invalidReq = InstantPricingConfigRequest.builder()
                .baseFare(BigDecimal.valueOf(10000))
                .baseDistanceKm(2.0)
                .pricePerKm(BigDecimal.valueOf(5000))
                .minFare(BigDecimal.valueOf(17000))
                .driverCommissionRate(new BigDecimal("0.2000"))
                .maxActiveInstantOrdersPerDriver(0)
                .isActive(true)
                .build();
        assertThrows(IllegalArgumentException.class, () -> instantPricingService.updateConfig(invalidReq));
    }

    @Test
    @DisplayName("2. Điều kiện nhận đa đơn: cho phép ghép đơn theo giới hạn Admin và trừ dự phòng hoa hồng CASH đang giữ")
    void eligibility_AllowsMultiOrderUpToLimitWithReservedCommissionCheck() {
        InstantPricingConfig stormCfg = InstantPricingConfig.builder()
                .id(1L)
                .driverCommissionRate(new BigDecimal("0.2000"))
                .maxActiveInstantOrdersPerDriver(3)
                .isActive(true)
                .build();
        when(configRepository.findFirstByIsActiveTrueOrderByIdAsc()).thenReturn(Optional.of(stormCfg));
        when(userRepository.findById(12L)).thenReturn(Optional.of(driver));
        when(employeeProfileRepository.findByUserId(12L)).thenReturn(Optional.empty());
        when(orderRepository.getInstantDriverRatingStats(eq(List.of(12L))))
                .thenReturn(Collections.singletonList(new Object[]{12L, 4.8d, 5L}));

        Order activeCash1 = Order.builder()
                .id(101L).serviceType("INSTANT").instantDriverId(12L)
                .instantDispatchStatus("PICKED_UP").currentStatus("PICKED_UP")
                .paymentMethod("CASH").shippingFee(BigDecimal.valueOf(50000))
                .driverCommissionAmount(BigDecimal.valueOf(10000))
                .build();

        // Driver holds 1 CASH order (10k commission reserved), wallet 25k, candidate needs 10k -> total 20k <= 25k -> OK
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
                eq(12L), eq("INSTANT"), anyList())).thenReturn(List.of(activeCash1));
        when(walletRepository.findByMerchantId(12L)).thenReturn(Optional.of(
                MerchantWallet.builder().merchantId(12L).availableBalance(BigDecimal.valueOf(25000)).build()
        ));

        DriverEligibilityResponse ok = dispatchService.checkDriverEligibility(12L, BigDecimal.valueOf(50000));
        assertTrue(ok.isEligible());
        assertEquals(1, ok.getActiveOrderCount());
        assertEquals(3, ok.getMaxActiveOrders());
        assertEquals(4.8d, ok.getAverageRating());

        // Driver now holds 2 CASH orders (20k reserved), wallet 25k, 3rd candidate needs 10k -> 30k > 25k -> blocked!
        Order activeCash2 = Order.builder()
                .id(102L).serviceType("INSTANT").instantDriverId(12L)
                .instantDispatchStatus("ASSIGNED").currentStatus("CREATED")
                .paymentMethod("CASH").shippingFee(BigDecimal.valueOf(50000))
                .driverCommissionAmount(BigDecimal.valueOf(10000))
                .build();
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
                eq(12L), eq("INSTANT"), anyList())).thenReturn(List.of(activeCash1, activeCash2));

        DriverEligibilityResponse lowWallet = dispatchService.checkDriverEligibility(12L, BigDecimal.valueOf(50000));
        assertFalse(lowWallet.isEligible());

        // Driver holds 3 active ONLINE orders -> hits max 3/3 limit even with high balance
        Order online1 = Order.builder().id(201L).serviceType("INSTANT").instantDriverId(12L).instantDispatchStatus("ASSIGNED").currentStatus("CREATED").paymentMethod("ONLINE").shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000)).build();
        Order online2 = Order.builder().id(202L).serviceType("INSTANT").instantDriverId(12L).instantDispatchStatus("PICKED_UP").currentStatus("PICKED_UP").paymentMethod("ONLINE").shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000)).build();
        Order online3 = Order.builder().id(203L).serviceType("INSTANT").instantDriverId(12L).instantDispatchStatus("RETURNING").currentStatus("RETURNING").paymentMethod("ONLINE").shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000)).build();
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
                eq(12L), eq("INSTANT"), anyList())).thenReturn(List.of(online1, online2, online3));

        DriverEligibilityResponse atLimit = dispatchService.checkDriverEligibility(12L, BigDecimal.valueOf(50000));
        assertFalse(atLimit.isEligible());
        assertEquals(3, atLimit.getActiveOrderCount());
        assertEquals(3, atLimit.getMaxActiveOrders());
    }

    @Test
    @DisplayName("3. Batch ratings tính trung bình mặc định 5.0 cho tài xế mới và tổng hợp điểm đánh giá")
    void driverRatings_ReturnsAggregatedScoresAnd5StarDefaultForUnratedDrivers() {
        when(orderRepository.getInstantDriverRatingStats(List.of(12L, 99L)))
                .thenReturn(Collections.singletonList(new Object[]{12L, 4.0d, 2L}));

        Map<Long, DriverRatingSummary> map = dispatchService.getDriverRatings(List.of(12L, 99L));
        assertEquals(4.0d, map.get(12L).getAverageRating());
        assertEquals(2L, map.get(12L).getRatingCount());
        assertEquals(5.0d, map.get(99L).getAverageRating());
        assertEquals(0L, map.get(99L).getRatingCount());
    }

    @Test
    @DisplayName("4. ROLE_SUPPORT xem toàn bộ đơn hàng và hủy được đơn INSTANT ở trạng thái PICKED_UP kèm lý do gửi go-dispatch")
    void supportStaff_ViewsAndCancelsActiveInstantOrderWithReason() {
        Order instantPickedUp = Order.builder()
                .id(555L).trackingCode("RKP555").merchantId(50L).serviceType("INSTANT")
                .currentStatus("PICKED_UP").instantDispatchStatus("PICKED_UP").instantDriverId(12L)
                .senderName("Shop Hoa").receiverName("Khách").driverCancelCount(0)
                .build();
        when(userRepository.findById(88L)).thenReturn(Optional.of(supportStaff));
        when(orderRepository.findAll()).thenReturn(List.of(instantPickedUp));
        DashboardStatsResponse stats = orderService.getDashboardStats(supportDetails, null, null);
        assertEquals(1L, stats.getTotalOrders());

        // Shop cannot cancel PICKED_UP order
        when(orderRepository.findByTrackingCodeForUpdate("RKP555")).thenReturn(Optional.of(instantPickedUp));
        ResponseStatusException shopEx = assertThrows(ResponseStatusException.class,
                () -> orderService.cancelOrder("RKP555", "Shop đổi ý", merchantDetails));
        assertEquals(HttpStatus.CONFLICT, shopEx.getStatusCode());

        // Support staff CAN cancel PICKED_UP INSTANT order and notify go-dispatch with reason
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        OrderResponse cancelled = orderService.cancelOrder("RKP555", "Khách báo sai địa chỉ cần hủy", supportDetails);
        assertEquals("CANCELLED", cancelled.getCurrentStatus());
        assertEquals("CANCELLED", cancelled.getInstantDispatchStatus());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<HttpEntity<Map<String, Object>>> entityCaptor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate, timeout(1500)).postForEntity(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/orders/555/cancel"),
                entityCaptor.capture(),
                eq(String.class)
        );
        assertEquals(12L, entityCaptor.getValue().getBody().get("driverId"));
        assertTrue(String.valueOf(entityCaptor.getValue().getBody().get("reason")).contains("Khách báo sai địa chỉ cần hủy"));
    }

    @Test
    @DisplayName("5. Đánh giá tài xế Hỏa tốc (1-5 sao + ghi chú), mặc định 5 sao khi chưa đánh giá và chặn đánh giá trùng")
    void rateInstantDriver_ValidatesDefaultsAndPersistsRating() {
        Order deliveredInstant = Order.builder()
                .id(777L).trackingCode("RKP777").merchantId(50L).serviceType("INSTANT")
                .currentStatus("DELIVERED").instantDispatchStatus("DELIVERED").instantDriverId(12L)
                .createdAt(LocalDateTime.now()).deliveredAt(LocalDateTime.now())
                .build();
        when(orderRepository.findByTrackingCode("RKP777")).thenReturn(Optional.of(deliveredInstant));
        when(orderRepository.getInstantDriverRatingStats(List.of(12L)))
                .thenReturn(Collections.singletonList(new Object[]{12L, 5.0d, 1L}));

        // Before explicit rating -> defaults to 5 stars
        OrderResponse beforeRate = orderService.getOrderByTrackingCode("RKP777");
        assertEquals(5, beforeRate.getDriverRating());
        assertEquals(Boolean.TRUE, beforeRate.getDriverRatingIsDefault());

        // Submit explicit 4-star rating with comment
        when(orderRepository.findByTrackingCodeForUpdate("RKP777")).thenReturn(Optional.of(deliveredInstant));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        OrderResponse rated = orderService.rateInstantDriver("RKP777",
                RateInstantDriverRequest.builder().rating(4).comment("Tài xế thân thiện").build(),
                merchantDetails);
        assertEquals(4, rated.getDriverRating());
        assertEquals("Tài xế thân thiện", rated.getDriverRatingComment());
        assertEquals(Boolean.FALSE, rated.getDriverRatingIsDefault());
        assertNotNull(rated.getDriverRatedAt());

        // Second submission rejected with 409 CONFLICT
        ResponseStatusException dupEx = assertThrows(ResponseStatusException.class,
                () -> orderService.rateInstantDriver("RKP777",
                        RateInstantDriverRequest.builder().rating(1).comment("Spam").build(),
                        merchantDetails));
        assertEquals(HttpStatus.CONFLICT, dupEx.getStatusCode());

        // Driver multi-order sync list endpoint returns active orders + maxActiveOrders + rating stats
        InstantPricingConfig cfg = InstantPricingConfig.builder().maxActiveInstantOrdersPerDriver(3).build();
        when(configRepository.findFirstByIsActiveTrueOrderByIdAsc()).thenReturn(Optional.of(cfg));
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndInstantDispatchStatusInOrderByCreatedAtDesc(
                eq(12L), eq("INSTANT"), anyList())).thenReturn(List.of());
        DriverActiveOrdersResponse activeRes = orderService.getActiveInstantDriverOrders(12L);
        assertEquals(3, activeRes.getMaxActiveOrders());
        assertEquals(0, activeRes.getActiveCount());
    }
}
