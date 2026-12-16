package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse;
import vn.rikkei.post.dto.order.CreateOrderRequest;
import vn.rikkei.post.dto.order.DashboardStatsResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.OrderServiceImpl;
import vn.rikkei.post.service.impl.RoleOverviewServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderOverdueAndPricingTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private UserRepository userRepository;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private PricingService pricingService;
    @Mock private EmailService emailService;
    @Mock private RedisService redisService;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private DeliveryRouteService deliveryRouteService;
    @Mock private DeliveryRouteRepository routeRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;

    @InjectMocks
    private OrderServiceImpl orderService;

    @Mock private OrderService mockOrderService;
    @Mock private PayrollService payrollService;
    @Mock private SupplyService supplyService;
    @Mock private SupplyWarehouseRepository supplyWarehouseRepository;
    @Mock private PostOfficeSupplyInventoryRepository postOfficeSupplyInventoryRepository;
    @Mock private TruckRepository truckRepository;
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private CarrierPartnerRepository carrierPartnerRepository;
    @Mock private AttendanceRecordRepository attendanceRecordRepository;
    @Mock private PayrollRecordRepository payrollRecordRepository;
    @Mock private PaymentVoucherRepository paymentVoucherRepository;
    @Mock private ReconciliationSheetRepository reconciliationSheetRepository;
    @Mock private MerchantWalletRepository merchantWalletRepository;
    @Mock private WalletTransactionRepository walletTransactionRepository;
    @Mock private ShipperCashSubmissionRepository shipperCashSubmissionRepository;
    @Mock private PostRepository postRepository;
    @Mock private KnowledgeDocumentRepository knowledgeDocumentRepository;
    @Mock private SupplyTicketRepository supplyTicketRepository;
    @Mock private EquipmentRecallTicketRepository equipmentRecallTicketRepository;
    @Mock private BackupHistoryRepository backupHistoryRepository;

    @InjectMocks
    private RoleOverviewServiceImpl roleOverviewService;

    @Test
    @DisplayName("Tạo đơn hàng tự động lưu estimatedDeliveryAt và codFee 1%")
    void testCreateOrderPersistsEstimatedDeliveryAndCodFee() {
        User merchant = User.builder()
                .id(10L)
                .username("shop1")
                .roles(Set.of(Role.builder().roleName("ROLE_MERCHANT").build()))
                .build();
        Warehouse wh = Warehouse.builder().id(4L).name("Bưu cục Cầu Giấy").code("SPOKE_HN_CG").type("SPOKE_POST_OFFICE").provinceId(1).isActive(true).build();

        when(userRepository.findById(10L)).thenReturn(Optional.of(merchant));
        when(warehouseRepository.findByIsActiveTrue()).thenReturn(List.of(wh));
        when(orderRepository.existsByTrackingCode(anyString())).thenReturn(false);
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(99L);
            return o;
        });

        when(pricingService.calculatePrice(argThat(req ->
                req != null && BigDecimal.valueOf(500000).compareTo(req.getCodAmount()) == 0)))
                .thenReturn(PriceEstimateResponse.builder()
                        .actualWeightGram(500)
                        .volumetricWeightGram(500)
                        .billableWeightGram(500)
                        .zoneType("INTRA_PROVINCE")
                        .shippingFee(BigDecimal.valueOf(17000))
                        .insuranceFee(BigDecimal.ZERO)
                        .codFee(BigDecimal.valueOf(5000))
                        .pickupType("DROP_OFF")
                        .pickupFee(BigDecimal.ZERO)
                        .totalFee(BigDecimal.valueOf(22000))
                        .estimatedDeliveryMinHours(12)
                        .estimatedDeliveryHours(24)
                        .estimatedDeliveryText("12 – 24 giờ")
                        .build());

        CreateOrderRequest req = CreateOrderRequest.builder()
                .senderName("Shop A").senderPhone("0911111111").senderAddress("10 Duy Tân")
                .senderProvinceId(1).senderWardName("Dịch Vọng Hậu")
                .receiverName("Khách B").receiverPhone("0922222222").receiverAddress("20 Láng Hạ")
                .receiverProvinceId(1).receiverWardName("Láng Hạ")
                .itemName("Áo").itemValue(BigDecimal.valueOf(500000))
                .actualWeightGram(500).lengthCm(10).widthCm(10).heightCm(10)
                .codAmount(BigDecimal.valueOf(500000))
                .paymentParty("RECEIVER").serviceType("STANDARD").pickupType("DROP_OFF")
                .build();

        OrderResponse created = orderService.createOrder(req, 10L);

        assertNotNull(created.getEstimatedDeliveryAt());
        assertTrue(created.getEstimatedDeliveryAt().isAfter(LocalDateTime.now().plusHours(23)));
        assertEquals(0, BigDecimal.valueOf(5000).compareTo(created.getCodFee()));
        assertEquals(0, BigDecimal.valueOf(22000).compareTo(created.getTotalFee()));
    }

    @Test
    @DisplayName("Quản lý bưu cục nhận đúng danh sách cảnh báo đơn quá hạn dự kiến giao chưa hoàn tất")
    void testPostOfficeManagerReceivesOverdueAlerts() {
        User poManager = User.builder()
                .id(5L)
                .username("manager_cg")
                .assignedPostOfficeId(4L)
                .postOfficeName("Bưu cục Cầu Giấy")
                .roles(Set.of(Role.builder().roleName("ROLE_POST_OFFICE_MANAGER").build()))
                .build();

        Order overdueDelivering = Order.builder()
                .id(1L).trackingCode("RKP_LATE_1").assignedPostOfficeId(4L)
                .receiverName("Anh A").receiverPhone("0901").receiverAddress("Hà Nội")
                .currentStatus("DELIVERING")
                .assignedShipperName("Shipper Hùng").assignedShipperPhone("0988777666")
                .estimatedDeliveryAt(LocalDateTime.now().minusHours(5))
                .build();

        Order alreadyDelivered = Order.builder()
                .id(2L).trackingCode("RKP_DONE").assignedPostOfficeId(4L)
                .receiverName("Chị B").receiverPhone("0902").receiverAddress("Hà Nội")
                .currentStatus("DELIVERED")
                .estimatedDeliveryAt(LocalDateTime.now().minusHours(10))
                .build();

        Order notOverdueYet = Order.builder()
                .id(3L).trackingCode("RKP_ONTIME").assignedPostOfficeId(4L)
                .receiverName("Anh C").receiverPhone("0903").receiverAddress("Hà Nội")
                .currentStatus("DELIVERING")
                .estimatedDeliveryAt(LocalDateTime.now().plusHours(8))
                .build();

        when(userRepository.findById(5L)).thenReturn(Optional.of(poManager));
        when(mockOrderService.getDashboardStats(any(), any(), any())).thenReturn(DashboardStatsResponse.builder().totalCodCollected(BigDecimal.ZERO).totalShippingFee(BigDecimal.ZERO).build());
        when(mockOrderService.getOverdueOrdersForScope(any())).thenReturn(List.of(overdueDelivering));
        when(postOfficeSupplyInventoryRepository.findByPostOfficeIdOrderByItemNameAsc(4L)).thenReturn(List.of());
        when(userRepository.findByAssignedPostOfficeId(4L)).thenReturn(List.of(poManager));
        when(attendanceRecordRepository.findByWarehouseIdAndWorkDateOrderByCheckInTimeDesc(eq(4L), any())).thenReturn(List.of());
        when(truckRepository.findByCurrentWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());
        when(masterBagRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());
        when(dispatchOrderRepository.findByOriginWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());
        when(dispatchOrderRepository.findByDestWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());
        when(supplyTicketRepository.findByWarehouseIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());

        CustomUserDetails principal = new CustomUserDetails(poManager);
        RoleOverviewResponse overview = roleOverviewService.getOverview(principal, null, null);

        assertNotNull(overview.getOverdueOrders());
        assertEquals(1, overview.getOverdueOrders().size());
        assertEquals("RKP_LATE_1", overview.getOverdueOrders().get(0).getTrackingCode());
        assertTrue(overview.getOverdueOrders().get(0).getOverdueHours() >= 5);
        assertEquals("Shipper Hùng", overview.getOverdueOrders().get(0).getAssignedShipperName());
        assertTrue(overview.getCards().stream().anyMatch(c -> "po_overdue".equals(c.getKey()) && "1".equals(c.getValue())));
    }
}
