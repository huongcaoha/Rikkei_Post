package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import vn.payos.PayOS;
import vn.rikkei.post.controller.MasterBagController;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.payroll.PayrollRecordResponse;
import vn.rikkei.post.dto.shipper.CompleteReturnRequest;
import vn.rikkei.post.dto.wms.AddBagItemRequest;
import vn.rikkei.post.dto.wms.CreateMasterBagRequest;
import vn.rikkei.post.dto.wms.MasterBagResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.kafka.MasterBagKafkaProducer;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.MasterBagServiceImpl;
import vn.rikkei.post.service.impl.OrderServiceImpl;
import vn.rikkei.post.service.impl.PayrollServiceImpl;
import vn.rikkei.post.service.impl.ShipperServiceImpl;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BagValidationAndRoleAuditAcceptanceTest {

    // MasterBag dependencies
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private BagItemRepository bagItemRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private UserRepository userRepository;
    @Mock private ShipmentManifestRepository manifestRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private TruckRepository truckRepository;
    @Mock private MasterBagKafkaProducer kafkaProducer;
    @Mock private RedisService redisService;
    @Mock private DispatchOrderItemRepository dispatchOrderItemRepository;

    // OrderService extra dependencies
    @Mock private PricingService pricingService;
    @Mock private EmailService emailService;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;
    @Mock private DeliveryRouteService deliveryRouteService;
    @Mock private DeliveryRouteRepository routeRepository;

    // ShipperService extra dependencies
    @Mock private ShipperCashSubmissionRepository cashSubmissionRepository;
    @Mock private PayOS payOS;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private WalletTransactionRepository transactionRepository;

    // PayrollService extra dependencies
    @Mock private PayrollRecordRepository payrollRepository;
    @Mock private AttendanceRecordRepository attendanceRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private PaymentVoucherRepository voucherRepository;
    @Mock private NotificationService notificationService;
    @Mock private ReconciliationSheetRepository reconciliationSheetRepository;
    @Mock private BillingService billingService;

    private MasterBagServiceImpl masterBagService;
    private OrderServiceImpl orderService;
    private ShipperServiceImpl shipperService;
    private PayrollServiceImpl payrollService;

    private Warehouse prideWh;
    private Warehouse haiBaTrungWh;
    private Warehouse hubHnWh;
    private User prideStaff;
    private User branchManagerHn;
    private User poManagerPride;

    @BeforeEach
    void setUp() {
        masterBagService = new MasterBagServiceImpl(
                masterBagRepository, bagItemRepository, warehouseRepository, orderRepository,
                trackingLogRepository, userRepository, manifestRepository, webSocketNotificationService,
                truckRepository, kafkaProducer, redisService, dispatchOrderItemRepository
        );
        orderService = new OrderServiceImpl(
                orderRepository, trackingLogRepository, pricingService, emailService,
                userRepository, warehouseRepository, assignmentRepository, merchantAddressRepository,
                deliveryRouteService, routeRepository, webSocketNotificationService, redisService
        );
        shipperService = new ShipperServiceImpl(
                orderRepository, trackingLogRepository, assignmentRepository, userRepository,
                warehouseRepository, webSocketNotificationService, emailService,
                cashSubmissionRepository, payOS, redisService, walletRepository, transactionRepository
        );
        payrollService = new PayrollServiceImpl(
                payrollRepository, attendanceRepository, orderRepository, masterBagRepository,
                trackingLogRepository, dispatchOrderRepository, voucherRepository, userRepository,
                warehouseRepository, notificationService, walletRepository,
                reconciliationSheetRepository, billingService, redisService
        );

        prideWh = Warehouse.builder().id(2L).name("Bưu cục The Pride").code("WH_PRIDE").provinceId(1).type("SPOKE_POST_OFFICE").build();
        haiBaTrungWh = Warehouse.builder().id(3L).name("Bưu cục Hai Bà Trưng").code("WH_HBT").provinceId(1).type("SPOKE_POST_OFFICE").build();
        hubHnWh = Warehouse.builder().id(10L).name("Kho Hub Hà Nội").code("WH_HUB_HN").provinceId(1).type("HUB").build();

        prideStaff = userWithRole(20L, "staff_pride", "Nhân viên The Pride", "ROLE_WAREHOUSE_STAFF", 2L, 1);
        poManagerPride = userWithRole(21L, "manager_pride", "Trưởng BC The Pride", "ROLE_POST_OFFICE_MANAGER", 2L, 1);
        branchManagerHn = userWithRole(22L, "branch_hn", "Giám đốc CN Hà Nội", "ROLE_BRANCH_MANAGER", null, 1);
    }

    private User userWithRole(Long id, String username, String fullName, String roleName, Long poId, Integer provinceId) {
        return User.builder()
                .id(id)
                .username(username)
                .fullName(fullName)
                .isActive(true)
                .assignedPostOfficeId(poId)
                .managedProvinceId(provinceId)
                .roles(Set.of(Role.builder().roleName(roleName).build()))
                .build();
    }

    private MasterBag openPrideBag() {
        return MasterBag.builder()
                .id(50L)
                .bagCode("BAG26121701")
                .sealNumber("SEAL-50")
                .originWarehouse(prideWh)
                .destWarehouse(hubHnWh)
                .status("OPEN")
                .totalItems(0)
                .totalWeightKg(BigDecimal.ZERO)
                .build();
    }

    private Order sampleOrder(String code, Long poId, String status) {
        return Order.builder()
                .id(100L)
                .trackingCode(code)
                .assignedPostOfficeId(poId)
                .currentStatus(status)
                .billableWeightGram(1200)
                .itemName("Hàng mẫu")
                .receiverAddress("Hà Nội")
                .routingCode("RKP-01-002")
                .build();
    }

    // ==================== R1: Strict Post-Office Validation ====================

    @Test
    @DisplayName("R1 createBag: từ chối đơn ở Hai Bà Trưng khi đóng bao tại The Pride (không tạo BagItem, không niêm phong)")
    void createBag_RejectsMismatchedPostOfficeOrder() {
        CreateMasterBagRequest req = CreateMasterBagRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .trackingCodes(List.of("RKP2612170001"))
                .build();

        Order hbtOrder = sampleOrder("RKP2612170001", 3L, "IN_WAREHOUSE");

        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(warehouseRepository.findById(3L)).thenReturn(Optional.of(haiBaTrungWh));
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> {
            MasterBag b = inv.getArgument(0);
            b.setId(50L);
            return b;
        });
        when(orderRepository.findByTrackingCode("RKP2612170001")).thenReturn(Optional.of(hbtOrder));

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> masterBagService.createBag(req, 20L));

        assertTrue(ex.getMessage().contains("Bưu cục Hai Bà Trưng"));
        assertTrue(ex.getMessage().contains("Bưu cục The Pride"));
        verify(bagItemRepository, never()).save(any());
        verify(masterBagRepository, times(1)).save(argThat(b -> "OPEN".equals(b.getStatus())));
    }

    @Test
    @DisplayName("R1 addItemToBag: từ chối đơn ở Hai Bà Trưng vào bao The Pride, giữ nguyên tổng kiện và trọng lượng")
    void addItemToBag_RejectsMismatchedPostOfficeOrderAndLeavesBagUnchanged() {
        MasterBag bag = openPrideBag();
        Order hbtOrder = sampleOrder("RKP2612170002", 3L, "AT_SORTING_HUB");
        AddBagItemRequest req = AddBagItemRequest.builder().trackingCode("RKP2612170002").build();

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170002")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170002")).thenReturn(Optional.of(hbtOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(warehouseRepository.findById(3L)).thenReturn(Optional.of(haiBaTrungWh));

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> masterBagService.addItemToBag(50L, req, 20L));

        assertTrue(ex.getMessage().contains("Bưu cục Hai Bà Trưng"));
        assertTrue(ex.getMessage().contains("Bưu cục The Pride"));
        assertEquals(0, bag.getTotalItems());
        assertEquals(0, BigDecimal.ZERO.compareTo(bag.getTotalWeightKg()));
        verify(bagItemRepository, never()).save(any());
        verify(masterBagRepository, never()).save(any());
    }

    @Test
    @DisplayName("R1 createBag & addItemToBag: từ chối đơn chưa xác định bưu cục (assignedPostOfficeId = null)")
    void bagScanning_RejectsOrderWithNullPostOffice() {
        Order undeterminedOrder = sampleOrder("RKP2612170003", null, "CREATED");

        // 1. addItemToBag
        MasterBag bag = openPrideBag();
        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170003")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170003")).thenReturn(Optional.of(undeterminedOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));

        assertThrows(IllegalStateException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170003"), 20L));
        verify(bagItemRepository, never()).save(any());

        // 2. createBag
        CreateMasterBagRequest req = CreateMasterBagRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .trackingCodes(List.of("RKP2612170003"))
                .build();
        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThrows(IllegalStateException.class, () -> masterBagService.createBag(req, 20L));
        verify(bagItemRepository, never()).save(any());
    }

    @Test
    @DisplayName("R1 addItemToBag: từ chối khi tài khoản thao tác thuộc bưu cục khác với bưu cục xuất phát của bao")
    void addItemToBag_RejectsActorFromDifferentPostOffice() {
        MasterBag prideBag = openPrideBag();
        User hbtStaff = userWithRole(25L, "staff_hbt", "Nhân viên HBT", "ROLE_WAREHOUSE_STAFF", 3L, 1);
        Order prideOrder = sampleOrder("RKP2612170004", 2L, "IN_WAREHOUSE");

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(prideBag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170004")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170004")).thenReturn(Optional.of(prideOrder));
        when(userRepository.findById(25L)).thenReturn(Optional.of(hbtStaff));

        assertThrows(AccessDeniedException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170004"), 25L));
        verify(bagItemRepository, never()).save(any());
    }

    @ParameterizedTest(name = "R1 addItemToBag: từ chối đơn ở trạng thái không hợp lệ [{0}]")
    @ValueSource(strings = {"IN_TRANSIT", "DELIVERING", "DELIVERED", "RETURNING", "RETURNED", "CANCELLED"})
    void addItemToBag_RejectsIneligibleOrderStatuses(String badStatus) {
        MasterBag bag = openPrideBag();
        Order badOrder = sampleOrder("RKP2612170005", 2L, badStatus);

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170005")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170005")).thenReturn(Optional.of(badOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));

        assertThrows(IllegalStateException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170005"), 20L));
        verify(bagItemRepository, never()).save(any());
    }

    @Test
    @DisplayName("R1 createBag: từ chối mã vận đơn trùng lặp trong cùng lô (kể cả dạng QR URL)")
    void createBag_RejectsIntraBatchDuplicateTrackingCodes() {
        CreateMasterBagRequest req = CreateMasterBagRequest.builder()
                .originWarehouseId(2L)
                .destWarehouseId(10L)
                .trackingCodes(List.of("RKP2612170006", "https://rikkeipost.vn/track/RKP2612170006?src=qr"))
                .build();
        Order okOrder = sampleOrder("RKP2612170006", 2L, "IN_WAREHOUSE");

        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> {
            MasterBag b = inv.getArgument(0);
            b.setId(50L);
            return b;
        });
        when(orderRepository.findByTrackingCode("RKP2612170006")).thenReturn(Optional.of(okOrder));

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> masterBagService.createBag(req, 20L));
        assertTrue(ex.getMessage().contains("trùng lặp"));
    }

    @Test
    @DisplayName("R1 addItemToBag: từ chối đơn đang nằm trong bao tải khác chưa cắt chì (status != UNSEALED)")
    void addItemToBag_RejectsOrderAlreadyInAnotherActiveBag() {
        MasterBag bag = openPrideBag();
        Order okOrder = sampleOrder("RKP2612170007", 2L, "IN_WAREHOUSE");
        MasterBag otherBag = MasterBag.builder().id(99L).bagCode("BAG_OTHER").status("SEALED").build();
        BagItem activeItem = BagItem.builder().id(1L).masterBag(otherBag).trackingCode("RKP2612170007").build();

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170007")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170007")).thenReturn(Optional.of(okOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(bagItemRepository.findActiveItemsByTrackingCodeInOtherBags("RKP2612170007", 50L))
                .thenReturn(List.of(activeItem));

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP2612170007"), 20L));
        assertTrue(ex.getMessage().contains("BAG_OTHER"));
        verify(bagItemRepository, never()).save(any());
    }

    @Test
    @DisplayName("R1 addItemToBag: thành công khi đơn khớp bưu cục, chuẩn hóa QR URL và cho phép đóng lại sau khi bao cũ UNSEALED")
    void addItemToBag_SucceedsWhenPostOfficeMatchesAndNoActiveOtherBag() {
        MasterBag bag = openPrideBag();
        Order matchingOrder = sampleOrder("RKP2612170008", 2L, "AT_SORTING_HUB");
        AddBagItemRequest req = new AddBagItemRequest("https://rikkeipost.vn/track/RKP2612170008?src=qr");

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP2612170008")).thenReturn(false);
        when(orderRepository.findByTrackingCode("RKP2612170008")).thenReturn(Optional.of(matchingOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(prideStaff));
        when(bagItemRepository.findActiveItemsByTrackingCodeInOtherBags("RKP2612170008", 50L))
                .thenReturn(Collections.emptyList()); // Bao cũ đã UNSEALED không còn nằm trong active items
        when(bagItemRepository.save(any(BagItem.class))).thenAnswer(inv -> inv.getArgument(0));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> inv.getArgument(0));

        MasterBagResponse res = masterBagService.addItemToBag(50L, req, 20L);

        assertEquals(1, res.getTotalItems());
        assertEquals(0, new BigDecimal("1.20").compareTo(res.getTotalWeightKg()));
        verify(bagItemRepository, times(1)).save(argThat(i -> "RKP2612170008".equals(i.getTrackingCode())));
    }

    // ==================== R2: Hub Inbound & Unseal Guards ====================

    @Test
    @DisplayName("R2 MasterBagController.hubScanInbound: từ chối khi thiếu hubWarehouseId và user không có assignedPostOfficeId (không fallback 1L)")
    void controllerHubScanInbound_RejectsNullHubWarehouseWithoutFallback() {
        MasterBagService mockBagSvc = mock(MasterBagService.class);
        MasterBagController controller = new MasterBagController(mockBagSvc);
        CustomUserDetails adminDetails = new CustomUserDetails(
                userWithRole(1L, "admin", "Admin", "ROLE_ADMIN", null, null));

        Map<String, Object> payload = new HashMap<>();
        payload.put("bagCode", "BAG26121701");

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> controller.hubScanInbound(payload, adminDetails));
        assertTrue(ex.getMessage().contains("kho Hub"));
        verifyNoInteractions(mockBagSvc);
    }

    @Test
    @DisplayName("R2 MasterBagController.hubScanInbound: tự động dùng assignedPostOfficeId của nhân viên bưu cục khi payload bỏ trống")
    void controllerHubScanInbound_UsesActorsAssignedPostOfficeWhenOmitted() {
        MasterBagService mockBagSvc = mock(MasterBagService.class);
        MasterBagController controller = new MasterBagController(mockBagSvc);
        CustomUserDetails hubStaffDetails = new CustomUserDetails(
                userWithRole(30L, "hub_staff", "NV Hub", "ROLE_WAREHOUSE_STAFF", 10L, 1));

        MasterBagResponse expected = MasterBagResponse.builder().bagCode("BAG26121701").status("ARRIVED_AT_HUB").build();
        when(mockBagSvc.hubScanInbound("BAG26121701", 10L, 30L)).thenReturn(expected);

        var resp = controller.hubScanInbound(Map.of("bagCode", "BAG26121701"), hubStaffDetails);
        assertEquals(200, resp.getStatusCode().value());
        assertEquals("ARRIVED_AT_HUB", resp.getBody().getData().getStatus());
        verify(mockBagSvc).hubScanInbound("BAG26121701", 10L, 30L);
    }

    @ParameterizedTest(name = "R2 unsealBag: từ chối trạng thái không hợp lệ [{0}]")
    @ValueSource(strings = {"OPEN", "UNSEALED", "IN_TRANSIT"})
    void unsealBag_RejectsNonSealedOrArrivedStatuses(String status) {
        MasterBag bag = openPrideBag();
        bag.setStatus(status);
        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));

        assertThrows(IllegalStateException.class, () -> masterBagService.unsealBag(50L, 20L));
        verify(masterBagRepository, never()).save(any());
    }

    @Test
    @DisplayName("R2 unsealBag: cho phép cắt chì bao SEALED tại origin hoặc ARRIVED_AT_HUB tại dest")
    void unsealBag_AllowsSealedAtOriginAndArrivedAtHubAtDest() {
        MasterBag arrivedBag = openPrideBag();
        arrivedBag.setStatus("ARRIVED_AT_HUB");
        User destHubStaff = userWithRole(31L, "hub_staff", "NV Hub", "ROLE_WAREHOUSE_STAFF", 10L, 1);

        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(arrivedBag));
        when(userRepository.findById(31L)).thenReturn(Optional.of(destHubStaff));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(50L)).thenReturn(Collections.emptyList());

        MasterBagResponse res = masterBagService.unsealBag(50L, 31L);
        assertEquals("UNSEALED", res.getStatus());
    }

    // ==================== R3: Role Audit Fixes ====================

    @Test
    @DisplayName("R3 OrderServiceImpl: ROLE_WAREHOUSE_STAFF và ROLE_DISPATCHER lọc đơn đúng phạm vi thay vì rơi về findByMerchantId")
    void orderService_ScopesWarehouseStaffAndDispatcherProperly() {
        Pageable pageable = PageRequest.of(0, 10);
        Page<Order> emptyPage = new PageImpl<>(Collections.emptyList(), pageable, 0);

        User whStaff = userWithRole(40L, "staff_pride", "NV Kho", "ROLE_WAREHOUSE_STAFF", 2L, 1);
        User dispatcherProvince = userWithRole(41L, "disp_hn", "Điều phối HN", "ROLE_DISPATCHER", null, 1);
        User dispatcherGlobal = userWithRole(42L, "disp_all", "Điều phối Tổng", "ROLE_DISPATCHER", null, null);

        when(userRepository.findById(40L)).thenReturn(Optional.of(whStaff));
        when(userRepository.findById(41L)).thenReturn(Optional.of(dispatcherProvince));
        when(userRepository.findById(42L)).thenReturn(Optional.of(dispatcherGlobal));
        when(orderRepository.findByPostOfficeScope(eq(2L), isNull(), eq(pageable))).thenReturn(emptyPage);
        when(orderRepository.findByBranchProvinceAndStatus(1, null, pageable)).thenReturn(emptyPage);
        when(orderRepository.findAll(pageable)).thenReturn(emptyPage);

        orderService.getMerchantOrders(40L, "ALL", pageable);
        orderService.getMerchantOrders(41L, null, pageable);
        orderService.getMerchantOrders(42L, null, pageable);

        verify(orderRepository).findByPostOfficeScope(eq(2L), isNull(), eq(pageable));
        verify(orderRepository).findByBranchProvinceAndStatus(1, null, pageable);
        verify(orderRepository).findAll(pageable);
        verify(orderRepository, never()).findByMerchantId(anyLong(), any());
        verify(orderRepository, never()).findByPostOfficeScope(eq(10L), any(), any());
    }

    @Test
    @DisplayName("R3 ShipperServiceImpl.completeReturn: chặn DELIVERY_FAILED < 3 lần & CREATED/DELIVERED, cho phép RETURNING & AT_SORTING_HUB >= 3")
    void shipperCompleteReturn_EnforcesReturnEligibility() {
        User shipper = userWithRole(50L, "shipper1", "Bưu tá 1", "ROLE_SHIPPER", 2L, 1);
        when(userRepository.findById(50L)).thenReturn(Optional.of(shipper));

        CompleteReturnRequest req = CompleteReturnRequest.builder()
                .trackingCode("RKP_RET_01")
                .proofPhotoUrl("https://cdn.example.com/pod.jpg")
                .build();

        Order failedTwice = sampleOrder("RKP_RET_01", 2L, "DELIVERY_FAILED");
        failedTwice.setDeliveryAttempts(2);
        when(orderRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.of(failedTwice));
        assertThrows(IllegalStateException.class, () -> shipperService.completeReturn(50L, req));

        Order createdOrder = sampleOrder("RKP_RET_01", 2L, "CREATED");
        createdOrder.setDeliveryAttempts(0);
        when(orderRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.of(createdOrder));
        assertThrows(IllegalStateException.class, () -> shipperService.completeReturn(50L, req));

        Order deliveredOrder = sampleOrder("RKP_RET_01", 2L, "DELIVERED");
        deliveredOrder.setDeliveryAttempts(1);
        when(orderRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.of(deliveredOrder));
        assertThrows(IllegalStateException.class, () -> shipperService.completeReturn(50L, req));

        // Cho phép khi RETURNING
        Order returningOrder = sampleOrder("RKP_RET_01", 2L, "RETURNING");
        returningOrder.setDeliveryAttempts(3);
        returningOrder.setIsShopReturnFeeCollected(true);
        returningOrder.setReturnFeeAmount(BigDecimal.ZERO);
        when(orderRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.of(returningOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.empty());

        OrderResponse res1 = shipperService.completeReturn(50L, req);
        assertEquals("RETURNED", res1.getCurrentStatus());

        // Cho phép khi AT_SORTING_HUB với >= 3 lần thất bại
        Order hubThreeFails = sampleOrder("RKP_RET_01", 2L, "AT_SORTING_HUB");
        hubThreeFails.setDeliveryAttempts(3);
        hubThreeFails.setIsShopReturnFeeCollected(true);
        hubThreeFails.setReturnFeeAmount(BigDecimal.ZERO);
        when(orderRepository.findByTrackingCode("RKP_RET_01")).thenReturn(Optional.of(hubThreeFails));

        OrderResponse res2 = shipperService.completeReturn(50L, req);
        assertEquals("RETURNED", res2.getCurrentStatus());
    }

    @Test
    @DisplayName("R3 PayrollServiceImpl: getPayrollList & managerApprovePayroll kiểm tra phạm vi tỉnh/bưu cục và trạng thái bảng lương")
    void payrollService_EnforcesScopeAndStatusTransitions() {
        CustomUserDetails branchMgrDetails = new CustomUserDetails(branchManagerHn);
        CustomUserDetails poMgrDetails = new CustomUserDetails(poManagerPride);
        CustomUserDetails otherProvinceMgr = new CustomUserDetails(
                userWithRole(29L, "branch_hcm", "CN HCM", "ROLE_BRANCH_MANAGER", null, 79));

        // 1. getPayrollList: từ chối nếu Branch Manager hỏi kho không thuộc tỉnh quản lý
        when(warehouseRepository.findByProvinceId(1)).thenReturn(List.of(prideWh, haiBaTrungWh));
        assertTrue(payrollService.getPayrollList(12, 2026, 999L, null, branchMgrDetails).isEmpty());
        verify(payrollRepository, never()).findAll(any(Specification.class));

        // getPayrollList: PO Manager hỏi kho khác bưu cục -> rỗng
        assertTrue(payrollService.getPayrollList(12, 2026, 3L, null, poMgrDetails).isEmpty());

        // getPayrollList: PO Manager hỏi đúng kho mình -> gọi repository
        when(payrollRepository.findAll(any(Specification.class))).thenReturn(Collections.emptyList());
        assertNotNull(payrollService.getPayrollList(12, 2026, 2L, null, poMgrDetails));
        verify(payrollRepository, times(1)).findAll(any(Specification.class));

        // 2. managerApprovePayroll: từ chối PAID và PENDING_ACCOUNTANT_APPROVAL
        PayrollRecord paidRecord = PayrollRecord.builder().id(1L).payrollCode("PR-01").status("PAID").warehouseId(2L).build();
        when(payrollRepository.findById(1L)).thenReturn(Optional.of(paidRecord));
        assertThrows(IllegalStateException.class, () -> payrollService.managerApprovePayroll(1L, poMgrDetails));

        PayrollRecord pendingAcc = PayrollRecord.builder().id(2L).payrollCode("PR-02").status("PENDING_ACCOUNTANT_APPROVAL").warehouseId(2L).build();
        when(payrollRepository.findById(2L)).thenReturn(Optional.of(pendingAcc));
        assertThrows(IllegalStateException.class, () -> payrollService.managerApprovePayroll(2L, poMgrDetails));

        // 3. managerApprovePayroll: từ chối nếu sai bưu cục / sai tỉnh
        PayrollRecord pendingPride = PayrollRecord.builder()
                .id(3L).payrollCode("PR-03").status("PENDING_MANAGER_APPROVAL")
                .warehouseId(2L).warehouseName("Bưu cục The Pride")
                .month(12).year(2026).userId(20L).employeeName("NV").netSalary(BigDecimal.TEN).build();
        when(payrollRepository.findById(3L)).thenReturn(Optional.of(pendingPride));
        when(warehouseRepository.findById(2L)).thenReturn(Optional.of(prideWh));

        assertThrows(AccessDeniedException.class, () -> payrollService.managerApprovePayroll(3L, otherProvinceMgr));

        // 4. managerApprovePayroll: thành công khi đúng bưu cục và đang PENDING_MANAGER_APPROVAL
        when(payrollRepository.save(any(PayrollRecord.class))).thenAnswer(inv -> inv.getArgument(0));
        PayrollRecordResponse approved = payrollService.managerApprovePayroll(3L, poMgrDetails);
        assertEquals("PENDING_ACCOUNTANT_APPROVAL", approved.getStatus());
        assertEquals(21L, approved.getManagerApprovedBy());
    }

    @Test
    @DisplayName("Regression (Hibernate orphanRemoval): createBag giữ nguyên tham chiếu collection items và cho phép Hub Bắc Hà Nội đóng tiếp bao chặng cuối sau hubScanInbound")
    void createBag_PreservesPersistentItemsCollectionAndAllowsNextHopAfterHubInbound() {
        Warehouse lastMileWh = Warehouse.builder().id(11L).name("Bưu cục Chặng Cuối").code("WH_LAST").provinceId(1).type("SPOKE_POST_OFFICE").build();
        User hubManager = userWithRole(35L, "hub_bhn", "Quản lý Hub Bắc Hà Nội", "ROLE_POST_OFFICE_MANAGER", 10L, 1);

        // Bao chặng 1 (The Pride -> Bắc Hà Nội) đang IN_TRANSIT chứa RKP_HOP_01
        MasterBag inboundBag = MasterBag.builder()
                .id(77L).bagCode("BAG_PRIDE_TO_HN").sealNumber("SEAL-77")
                .originWarehouse(prideWh).destWarehouse(hubHnWh).status("IN_TRANSIT")
                .totalItems(1).totalWeightKg(BigDecimal.ONE).build();
        BagItem prevItem = BagItem.builder().id(501L).masterBag(inboundBag).trackingCode("RKP_HOP_01").build();
        Order order = sampleOrder("RKP_HOP_01", 2L, "IN_TRANSIT");
        order.setAssignedShipperId(99L);

        when(masterBagRepository.findByBagCode("BAG_PRIDE_TO_HN")).thenReturn(Optional.of(inboundBag));
        when(userRepository.findById(35L)).thenReturn(Optional.of(hubManager));
        when(warehouseRepository.findById(10L)).thenReturn(Optional.of(hubHnWh));
        when(warehouseRepository.findById(11L)).thenReturn(Optional.of(lastMileWh));
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(77L)).thenReturn(List.of(prevItem));
        when(orderRepository.findByTrackingCode("RKP_HOP_01")).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(dispatchOrderItemRepository.findFirstByBagCodeOrderByScannedAtDesc("BAG_PRIDE_TO_HN")).thenReturn(Optional.empty());

        // 1. Hub Bắc Hà Nội quét nhập kho bao -> cập nhật đồng bộ đơn sang AT_SORTING_HUB tại Hub 10L
        MasterBagResponse inboundRes = masterBagService.hubScanInbound("BAG_PRIDE_TO_HN", 10L, 35L);
        assertEquals("ARRIVED_AT_HUB", inboundRes.getStatus());
        assertEquals(10L, order.getAssignedPostOfficeId());
        assertEquals("AT_SORTING_HUB", order.getCurrentStatus());
        assertNull(order.getAssignedShipperId());
        verify(redisService, atLeastOnce()).evictOrderCache("RKP_HOP_01");

        // 2. Tạo bao chặng cuối tại Bắc Hà Nội với danh sách đơn khởi tạo:
        // Phải giữ nguyên chính xác object List managed từ save() đầu tiên (giống Hibernate PersistentBag)
        List<BagItem> managedPersistentBagList = new ArrayList<>();
        when(masterBagRepository.existsByBagCode(anyString())).thenReturn(false);
        when(masterBagRepository.save(any(MasterBag.class))).thenAnswer(inv -> {
            MasterBag b = inv.getArgument(0);
            if (b.getId() == null) {
                b.setId(88L);
                b.setItems(managedPersistentBagList);
            }
            assertSame(managedPersistentBagList, b.getItems(),
                    "Không được gán List mới thay thế collection Hibernate đang quản lý (cascade=all-delete-orphan)");
            return b;
        });
        when(bagItemRepository.findActiveItemsByTrackingCodeInOtherBags("RKP_HOP_01", 88L))
                .thenReturn(List.of(prevItem)); // prevItem nằm trong bao đã ARRIVED_AT_HUB đúng tại kho 10L
        when(bagItemRepository.save(any(BagItem.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bagItemRepository.findByMasterBagIdOrderByScannedAtDesc(88L)).thenAnswer(inv -> managedPersistentBagList);

        CreateMasterBagRequest nextHopReq = CreateMasterBagRequest.builder()
                .originWarehouseId(10L)
                .destWarehouseId(11L)
                .trackingCodes(List.of("RKP_HOP_01"))
                .build();

        MasterBagResponse nextBag = masterBagService.createBag(nextHopReq, 35L);
        assertEquals("SEALED", nextBag.getStatus());
        assertEquals(1, nextBag.getTotalItems());
        assertEquals(1, managedPersistentBagList.size());
    }

    @Test
    @DisplayName("Regression: OrderRepository.findByPostOfficeScope chỉ lọc theo assignedPostOfficeId hiện tại và DispatchOrderController.scanBagInbound chặn ROLE_TRUCK_DRIVER")
    void postOfficeScopeStrictAndDispatchInboundPreAuthorizeCheck() throws NoSuchMethodException {
        var scopeMethod = OrderRepository.class.getMethod(
                "findByPostOfficeScope", Long.class, String.class, Pageable.class);
        var scopeQuery = scopeMethod.getAnnotation(org.springframework.data.jpa.repository.Query.class);
        assertNotNull(scopeQuery);
        assertTrue(scopeQuery.value().contains("o.assignedPostOfficeId = :poId"));
        assertFalse(scopeQuery.value().contains("senderAddress"));
        assertFalse(scopeQuery.value().contains("receiverAddress"));
        assertFalse(scopeQuery.value().contains("OrderTrackingLog"));

        var listScopeMethod = OrderRepository.class.getMethod("findByPostOfficeScopeList", Long.class);
        var listQuery = listScopeMethod.getAnnotation(org.springframework.data.jpa.repository.Query.class);
        assertNotNull(listQuery);
        assertEquals("SELECT o FROM Order o WHERE o.assignedPostOfficeId = :poId", listQuery.value());

        var scanInboundMethod = vn.rikkei.post.controller.DispatchOrderController.class.getMethod(
                "scanBagInbound",
                Long.class,
                vn.rikkei.post.dto.dispatch.DispatchScanInboundRequest.class,
                CustomUserDetails.class);
        var preAuth = scanInboundMethod.getAnnotation(org.springframework.security.access.prepost.PreAuthorize.class);
        assertNotNull(preAuth, "DispatchOrderController.scanBagInbound phải có @PreAuthorize loại bỏ ROLE_TRUCK_DRIVER");
        assertFalse(preAuth.value().contains("TRUCK_DRIVER"));
        assertTrue(preAuth.value().contains("POST_OFFICE_MANAGER"));
        assertTrue(preAuth.value().contains("WAREHOUSE_STAFF"));
    }

    @Test
    @DisplayName("Shipper Order History Date Filter: ALL/DELIVERING không lộ đơn AT_SORTING_HUB chưa quét đi giao, và tab PICKED_UP xem được lịch sử lấy hàng theo ngày")
    void getMerchantOrders_DateFilterReturnsShipperDailyActivityIncludingPickedUpOrdersMovedToHub() {
        User shipper = userWithRole(60L, "shipper_hbt", "Bưu tá Hai Bà Trưng", "ROLE_SHIPPER", 3L, 1);
        java.time.LocalDate dec16 = java.time.LocalDate.of(2026, 12, 16);
        java.time.LocalDate dec17 = java.time.LocalDate.of(2026, 12, 17);

        Order pickedUpDec16MovedToHub = sampleOrder("RKP_PICK_16", 10L, "AT_SORTING_HUB");
        pickedUpDec16MovedToHub.setId(101L);
        pickedUpDec16MovedToHub.setAssignedShipperId(null); // Đã xóa shipper khi bao tới Hub Bắc Hà Nội
        pickedUpDec16MovedToHub.setCreatedAt(dec16.atTime(9, 0));
        pickedUpDec16MovedToHub.setPickupCompletedAt(dec16.atTime(10, 30));
        pickedUpDec16MovedToHub.setUpdatedAt(dec17.atTime(8, 0));

        // Đơn đã được SmartDispatch gắn assignedShipperId=60 nhưng vẫn đang AT_SORTING_HUB (chưa quét đi giao!)
        Order smartDispatchedAtHub = sampleOrder("RKP_AT_HUB_17", 3L, "AT_SORTING_HUB");
        smartDispatchedAtHub.setId(103L);
        smartDispatchedAtHub.setAssignedShipperId(60L);
        smartDispatchedAtHub.setCreatedAt(dec17.atTime(7, 30));
        smartDispatchedAtHub.setUpdatedAt(dec17.atTime(9, 0));

        Order deliveredDec17 = sampleOrder("RKP_DEL_17", 3L, "DELIVERED");
        deliveredDec17.setId(102L);
        deliveredDec17.setAssignedShipperId(60L);
        deliveredDec17.setCreatedAt(dec16.atTime(11, 0));
        deliveredDec17.setDeliveredAt(dec17.atTime(14, 15));
        deliveredDec17.setUpdatedAt(dec17.atTime(14, 15));

        when(userRepository.findById(60L)).thenReturn(Optional.of(shipper));
        when(orderRepository.findByAssignedShipperId(60L)).thenReturn(List.of(deliveredDec17, smartDispatchedAtHub));

        // 1. ALL ngày 17/12: KHÔNG được hiển thị RKP_AT_HUB_17 (AT_SORTING_HUB chưa quét đi giao) hay RKP_PICK_16!
        Page<OrderResponse> dec17All = orderService.getMerchantOrders(
                60L, "ALL", dec17, dec17, PageRequest.of(0, 10));
        assertEquals(1, dec17All.getTotalElements());
        assertEquals("RKP_DEL_17", dec17All.getContent().get(0).getTrackingCode());

        // 2. DELIVERED ngày 17/12: chỉ thấy RKP_DEL_17
        Page<OrderResponse> dec17Delivered = orderService.getMerchantOrders(
                60L, "DELIVERED", dec17, dec17, PageRequest.of(0, 10));
        assertEquals(1, dec17Delivered.getTotalElements());
        assertEquals("RKP_DEL_17", dec17Delivered.getContent().get(0).getTrackingCode());

        // 3. PICKED_UP ngày 16/12: thấy đúng lịch sử đơn RKP_PICK_16 shipper 60 đã đi lấy ngày 16/12 (dù đã lên Hub)
        when(trackingLogRepository.findDistinctTrackingCodesHandledByActorAndStatusInPeriod(
                eq(60L), eq("PICKED_UP"), eq(dec16.atStartOfDay()), eq(dec16.atTime(java.time.LocalTime.MAX))))
                .thenReturn(List.of("RKP_PICK_16"));
        when(orderRepository.findByTrackingCodeIn(List.of("RKP_PICK_16")))
                .thenReturn(List.of(pickedUpDec16MovedToHub));

        Page<OrderResponse> dec16PickedUp = orderService.getMerchantOrders(
                60L, "PICKED_UP", dec16, dec16, PageRequest.of(0, 10));
        assertTrue(dec16PickedUp.getContent().stream().anyMatch(o -> "RKP_PICK_16".equals(o.getTrackingCode())));
    }
}
