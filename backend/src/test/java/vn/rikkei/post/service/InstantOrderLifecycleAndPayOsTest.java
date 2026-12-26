package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Answers;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.payos.PayOS;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse;
import vn.payos.model.v2.paymentRequests.PaymentLink;
import vn.payos.model.v2.paymentRequests.PaymentLinkStatus;
import vn.payos.model.webhooks.Webhook;
import vn.payos.model.webhooks.WebhookData;
import vn.rikkei.post.controller.AuthController;
import vn.rikkei.post.controller.BillingController;
import vn.rikkei.post.controller.WmsSortingController;
import vn.rikkei.post.dto.auth.AuthResponse;
import vn.rikkei.post.dto.auth.InstantDriverStatusResponse;
import vn.rikkei.post.dto.billing.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.InstantOrderCompletedEvent;
import vn.rikkei.post.dto.dispatch.InternalOrderDto;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.shipper.CompleteDeliveryRequest;
import vn.rikkei.post.dto.shipper.CompleteReturnRequest;
import vn.rikkei.post.dto.shipper.DeliveryFailureRequest;
import vn.rikkei.post.dto.wms.AddBagItemRequest;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.exception.ServiceOperationException;
import vn.rikkei.post.kafka.MasterBagKafkaProducer;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InstantOrderLifecycleAndPayOsTest {

    @Mock private UserRepository userRepository;
    @Mock private EmployeeProfileRepository employeeProfileRepository;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private WalletTransactionRepository transactionRepository;
    @Mock private DriverWalletTopupRepository topupRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private InstantPricingService instantPricingService;
    @Mock private ReconciliationSheetRepository sheetRepository;
    @Mock private ReconciliationItemRepository itemRepository;
    @Mock private EmailService emailService;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private RedisService redisService;
    @Mock private PricingService pricingService;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;
    @Mock private DeliveryRouteService deliveryRouteService;
    @Mock private DeliveryRouteRepository routeRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private ShipperCashSubmissionRepository cashSubmissionRepository;
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private BagItemRepository bagItemRepository;
    @Mock private ShipmentManifestRepository manifestRepository;
    @Mock private TruckRepository truckRepository;
    @Mock private MasterBagKafkaProducer kafkaProducer;
    @Mock private DispatchOrderItemRepository dispatchOrderItemRepository;
    @Mock private ProvinceRepository provinceRepository;
    @Mock private EcommerceChannelRepository ecommerceChannelRepository;
    @Mock private AuthService authService;

    @Mock(answer = Answers.RETURNS_DEEP_STUBS)
    private PayOS payOS;

    private BillingServiceImpl billingService;
    private BillingController billingController;
    private InternalDispatchServiceImpl dispatchService;
    private InstantSettlementServiceImpl settlementService;
    private OrderServiceImpl orderService;
    private ShipperServiceImpl shipperService;
    private MasterBagServiceImpl masterBagService;
    private WmsSortingController wmsSortingController;
    private EcommerceIntegrationServiceImpl ecommerceService;
    private AuthController authController;

    private User driver;
    private User merchant;
    private User admin;
    private User shipper;
    private CustomUserDetails driverDetails;
    private CustomUserDetails merchantDetails;
    private MerchantWallet driverWallet;
    private MerchantWallet adminWallet;

    @BeforeEach
    void setUp() {
        billingService = new BillingServiceImpl(
                walletRepository, sheetRepository, itemRepository, transactionRepository,
                orderRepository, userRepository, emailService, webSocketNotificationService);
        ReflectionTestUtils.setField(billingService, "payOS", payOS);
        ReflectionTestUtils.setField(billingService, "driverWalletTopupRepository", topupRepository);
        ReflectionTestUtils.setField(billingService, "cashSubmissionRepository", cashSubmissionRepository);
        ReflectionTestUtils.setField(billingService, "publicBaseUrl", "https://api.rikkei.test");

        billingController = new BillingController(billingService);

        dispatchService = new InternalDispatchServiceImpl(
                userRepository, employeeProfileRepository, walletRepository, orderRepository, trackingLogRepository);
        ReflectionTestUtils.setField(dispatchService, "instantPricingService", instantPricingService);

        settlementService = new InstantSettlementServiceImpl(
                orderRepository, userRepository, walletRepository, transactionRepository);

        orderService = new OrderServiceImpl(
                orderRepository, trackingLogRepository, pricingService, emailService, userRepository,
                warehouseRepository, assignmentRepository, merchantAddressRepository, deliveryRouteService,
                routeRepository, webSocketNotificationService, redisService);
        ReflectionTestUtils.setField(orderService, "instantPricingService", instantPricingService);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "");

        shipperService = new ShipperServiceImpl(
                orderRepository, trackingLogRepository, assignmentRepository, userRepository,
                warehouseRepository, webSocketNotificationService, emailService,
                cashSubmissionRepository, payOS, redisService, walletRepository, transactionRepository);
        ReflectionTestUtils.setField(shipperService, "billingService", billingService);

        masterBagService = new MasterBagServiceImpl(
                masterBagRepository, bagItemRepository, warehouseRepository, orderRepository,
                trackingLogRepository, userRepository, manifestRepository, webSocketNotificationService,
                truckRepository, kafkaProducer, redisService, dispatchOrderItemRepository);

        wmsSortingController = new WmsSortingController(orderRepository, warehouseRepository, provinceRepository);
        ecommerceService = new EcommerceIntegrationServiceImpl(
                ecommerceChannelRepository, orderService, orderRepository, trackingLogRepository, pricingService);
        authController = new AuthController(authService);

        Role driverRole = Role.builder().id(1L).roleName("ROLE_INSTANT_DRIVER").build();
        Role merchantRole = Role.builder().id(2L).roleName("ROLE_MERCHANT").build();
        Role adminRole = Role.builder().id(3L).roleName("ROLE_ADMIN").build();
        Role shipperRole = Role.builder().id(4L).roleName("ROLE_SHIPPER").build();

        driver = User.builder()
                .id(12L).username("driver12").fullName("Tài xế Hỏa tốc").phoneNumber("0901234567")
                .email("driver12@rikkei.vn").isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(driverRole)).build();
        merchant = User.builder()
                .id(50L).username("shop50").fullName("Shop 50").phoneNumber("0988111222")
                .email("shop50@rikkei.vn").isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(merchantRole)).build();
        admin = User.builder()
                .id(1L).username("admin_rikkei").fullName("Admin").phoneNumber("0900000000")
                .email("admin@rikkei.vn").isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(adminRole)).build();
        shipper = User.builder()
                .id(77L).username("shipper77").fullName("Bưu tá 77").phoneNumber("0977777777")
                .isActive(true).approvalStatus("APPROVED").assignedPostOfficeId(2L)
                .roles(Set.of(shipperRole)).build();

        driverDetails = new CustomUserDetails(driver);
        merchantDetails = new CustomUserDetails(merchant);

        driverWallet = MerchantWallet.builder()
                .id(100L).merchantId(12L).availableBalance(BigDecimal.valueOf(100000))
                .holdingCodBalance(BigDecimal.ZERO).totalWithdrawn(BigDecimal.ZERO)
                .bankName("Ví nội bộ").bankAccountNumber("0901234567").bankAccountHolder("Tài xế Hỏa tốc").build();
        adminWallet = MerchantWallet.builder()
                .id(1L).merchantId(1L).availableBalance(BigDecimal.ZERO)
                .holdingCodBalance(BigDecimal.ZERO).totalWithdrawn(BigDecimal.ZERO).build();
    }

    @Test
    @DisplayName("R2: AuthController gắn Cache-Control: no-store, no-cache, must-revalidate cho /instant-driver/status và /me")
    void authController_SetsNoStoreCacheHeaders() {
        when(authService.getInstantDriverStatus("driver12"))
                .thenReturn(InstantDriverStatusResponse.builder().approvalStatus("APPROVED").build());
        when(authService.getCurrentUser("driver12"))
                .thenReturn(AuthResponse.builder().username("driver12").approvalStatus("APPROVED").build());

        ResponseEntity<ApiResponse<InstantDriverStatusResponse>> statusRes =
                authController.getInstantDriverStatus("driver12");
        assertEquals("no-store, no-cache, must-revalidate", statusRes.getHeaders().getCacheControl());
        assertEquals("no-cache", statusRes.getHeaders().getFirst("Pragma"));

        ResponseEntity<ApiResponse<AuthResponse>> meRes = authController.getCurrentUser(driverDetails);
        assertEquals("no-store, no-cache, must-revalidate", meRes.getHeaders().getCacheControl());
        assertEquals("no-cache", meRes.getHeaders().getFirst("Pragma"));
    }

    @Test
    @DisplayName("R3: /wallet/deposit trả về 410 GONE; callback redirect về deep-link; webhook test-ping trả 200 và chữ ký sai trả 400")
    void payOsController_DepositGoneAndCallbackAndWebhookResponses() throws Exception {
        ResponseStatusException goneEx = assertThrows(ResponseStatusException.class, () ->
                billingController.deposit(DepositRequest.builder().amount(BigDecimal.valueOf(50000)).build(), driverDetails));
        assertEquals(HttpStatus.GONE, goneEx.getStatusCode());

        ResponseEntity<Void> callbackRes = billingController.handlePayOsCallback("TOP-20261224-ABC123", "success");
        assertEquals(HttpStatus.FOUND, callbackRes.getStatusCode());
        assertEquals("rikkeipostdriver://wallet?status=success&topupCode=TOP-20261224-ABC123",
                callbackRes.getHeaders().getFirst(HttpHeaders.LOCATION));

        // Valid webhook test ping / unknown orderCode -> 200 OK {"success": true}
        Webhook pingWebhook = mock(Webhook.class);
        WebhookData pingData = mock(WebhookData.class);
        when(pingData.getCode()).thenReturn("00");
        when(pingData.getOrderCode()).thenReturn(123L);
        when(payOS.webhooks().verify(pingWebhook)).thenReturn(pingData);
        when(topupRepository.findByPayosOrderCode(123L)).thenReturn(Optional.empty());
        when(cashSubmissionRepository.findByPayosOrderCode(123L)).thenReturn(Optional.empty());

        ResponseEntity<Map<String, Object>> okRes = billingController.handlePayOsWebhook(pingWebhook);
        assertEquals(HttpStatus.OK, okRes.getStatusCode());
        assertEquals(Boolean.TRUE, okRes.getBody().get("success"));

        // Invalid signature -> 400 Bad Request
        Webhook badWebhook = mock(Webhook.class);
        when(payOS.webhooks().verify(badWebhook)).thenThrow(new RuntimeException("Invalid signature"));
        ResponseEntity<Map<String, Object>> badRes = billingController.handlePayOsWebhook(badWebhook);
        assertEquals(HttpStatus.BAD_REQUEST, badRes.getStatusCode());
        assertEquals(Boolean.FALSE, badRes.getBody().get("success"));
    }

    @Test
    @DisplayName("R3: Tạo PayOS top-up dùng HTTP(S) callback (không dùng custom scheme), lỗi PayOS không bịa link, webhook/status cộng ví idempotent")
    void payOsTopupLifecycle_CreatesRealLinkAndCreditsIdempotently() throws Exception {
        when(userRepository.findById(12L)).thenReturn(Optional.of(driver));

        CreatePaymentLinkResponse payOsLinkRes = mock(CreatePaymentLinkResponse.class);
        when(payOsLinkRes.getPaymentLinkId()).thenReturn("pl_123");
        when(payOsLinkRes.getCheckoutUrl()).thenReturn("https://pay.payos.vn/web/pl_123");
        when(payOsLinkRes.getQrCode()).thenReturn("000201010212...");
        when(payOsLinkRes.getAccountName()).thenReturn("RIKKEI POST");
        when(payOsLinkRes.getAccountNumber()).thenReturn("1900123456");
        when(payOsLinkRes.getBin()).thenReturn("970422");

        when(payOS.paymentRequests().create(any(CreatePaymentLinkRequest.class))).thenReturn(payOsLinkRes);
        when(topupRepository.save(any(DriverWalletTopup.class))).thenAnswer(inv -> inv.getArgument(0));

        // Caller sends custom deep-link scheme -> backend must replace with HTTPS callback URL
        PayOsTopupRequest req = PayOsTopupRequest.builder()
                .amount(BigDecimal.valueOf(200000))
                .returnUrl("rikkeipostdriver://wallet?status=success")
                .cancelUrl("rikkeipostdriver://wallet?status=cancelled")
                .build();

        PayOsTopupResponse created = billingService.createPayOsTopup(req, 12L, "https://huongcaoha.site");
        assertEquals("PENDING", created.getStatus());
        assertEquals("https://pay.payos.vn/web/pl_123", created.getCheckoutUrl());
        assertEquals("000201010212...", created.getQrCode());

        ArgumentCaptor<CreatePaymentLinkRequest> payOsReqCaptor = ArgumentCaptor.forClass(CreatePaymentLinkRequest.class);
        verify(payOS.paymentRequests()).create(payOsReqCaptor.capture());
        assertTrue(payOsReqCaptor.getValue().getReturnUrl().startsWith("https://huongcaoha.site/api/v1/billing/wallet/payos/callback"));
        assertTrue(payOsReqCaptor.getValue().getCancelUrl().startsWith("https://huongcaoha.site/api/v1/billing/wallet/payos/callback"));
        assertFalse(payOsReqCaptor.getValue().getReturnUrl().contains("rikkeipostdriver://"));

        // PayOS status check PAID -> credits wallet once; duplicate webhook -> idempotent
        DriverWalletTopup savedTopup = DriverWalletTopup.builder()
                .id(1L).topupCode(created.getTopupCode()).driverId(12L)
                .amount(BigDecimal.valueOf(200000)).status("PENDING")
                .payosOrderCode(created.getOrderCode()).checkoutUrl(created.getCheckoutUrl()).build();

        PaymentLink paidLink = mock(PaymentLink.class);
        when(paidLink.getStatus()).thenReturn(PaymentLinkStatus.PAID);
        when(payOS.paymentRequests().get(created.getOrderCode())).thenReturn(paidLink);
        when(topupRepository.findByTopupCode(created.getTopupCode())).thenReturn(Optional.of(savedTopup));
        when(topupRepository.findByTopupCodeForUpdate(created.getTopupCode())).thenReturn(Optional.of(savedTopup));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType(created.getTopupCode(), "DEPOSIT")).thenReturn(false);
        when(transactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        PayOsTopupResponse statusChecked = billingService.getPayOsTopupStatus(created.getTopupCode(), 12L, false);
        assertEquals("COMPLETED", statusChecked.getStatus());
        assertEquals(0, BigDecimal.valueOf(300000).compareTo(driverWallet.getAvailableBalance()));

        // Duplicate webhook via ShipperServiceImpl -> no double credit
        Webhook dupWebhook = mock(Webhook.class);
        WebhookData dupData = mock(WebhookData.class);
        when(dupData.getCode()).thenReturn("00");
        when(dupData.getOrderCode()).thenReturn(created.getOrderCode());
        when(payOS.webhooks().verify(dupWebhook)).thenReturn(dupData);
        when(cashSubmissionRepository.findByPayosOrderCode(created.getOrderCode())).thenReturn(Optional.empty());
        when(topupRepository.findByPayosOrderCode(created.getOrderCode())).thenReturn(Optional.of(savedTopup));

        shipperService.handlePayOsWebhook(dupWebhook);
        assertEquals(0, BigDecimal.valueOf(300000).compareTo(driverWallet.getAvailableBalance()));
        verify(transactionRepository, times(1)).save(any(WalletTransaction.class));

        // When PayOS API fails -> throws ServiceOperationException without fabricating link
        when(payOS.paymentRequests().create(any(CreatePaymentLinkRequest.class))).thenThrow(new RuntimeException("PayOS timeout"));
        assertThrows(ServiceOperationException.class, () ->
                billingService.createPayOsTopup(PayOsTopupRequest.builder().amount(BigDecimal.valueOf(50000)).build(), 12L, null));
    }

    @Test
    @DisplayName("R5 Isolation: đơn INSTANT tuyệt đối bị chặn khỏi Shipper bưu cục, MasterBag, WMS sorting và không gán assignedShipperId/PostOffice")
    void instantOrder_StrictlyIsolatedFromPostOfficeAndShipper() {
        Order instantOrder = Order.builder()
                .id(700L).trackingCode("RKP_INST_700").serviceType("INSTANT")
                .merchantId(50L).currentStatus("CREATED").instantDispatchStatus("WAITING_DRIVER")
                .shippingFee(BigDecimal.valueOf(40000)).totalFee(BigDecimal.valueOf(40000))
                .driverCommissionAmount(BigDecimal.valueOf(8000))
                .senderName("Shop").senderAddress("10 Duy Tân").senderLat(21.03).senderLng(105.78)
                .receiverName("Khách").receiverAddress("20 Cầu Giấy").receiverLat(21.04).receiverLng(105.79)
                .build();

        // 1. Assign from WAITING_DRIVER keeps assignedShipperId = null and assignedPostOfficeId = null
        when(orderRepository.findByIdForUpdate(700L)).thenReturn(Optional.of(instantOrder));
        when(userRepository.findById(12L)).thenReturn(Optional.of(driver));
        when(employeeProfileRepository.findByUserId(12L)).thenReturn(Optional.empty());
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(12L), anyList())).thenReturn(false);
        when(walletRepository.findByMerchantId(12L)).thenReturn(Optional.of(driverWallet));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalOrderDto assigned = dispatchService.assignDriverToOrder(700L, 12L);
        assertEquals("ASSIGNED", assigned.getInstantDispatchStatus());
        assertEquals(12L, instantOrder.getInstantDriverId());
        assertNull(instantOrder.getAssignedShipperId());
        assertNull(instantOrder.getAssignedPostOfficeId());
        assertNull(instantOrder.getAssignedRouteId());

        // 2. Driver with active INSTANT order is ineligible for a second order
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(12L), anyList())).thenReturn(true);
        DriverEligibilityResponse busyElig = dispatchService.checkDriverEligibility(12L, BigDecimal.valueOf(30000));
        assertFalse(busyElig.isEligible());
        assertTrue(busyElig.getReason().contains("đơn Hỏa tốc khác"));

        // 3. ShipperServiceImpl rejects INSTANT across all 11 operations
        when(orderRepository.findByTrackingCode("RKP_INST_700")).thenReturn(Optional.of(instantOrder));
        assertThrows(IllegalStateException.class, () -> shipperService.smartDispatchOrder("RKP_INST_700", 77L, 1L));
        assertThrows(IllegalStateException.class, () -> shipperService.scanPickupOrder(77L, "RKP_INST_700", true));
        assertThrows(IllegalStateException.class, () -> shipperService.scanInboundToPostOffice(77L, "RKP_INST_700", 2L));
        assertThrows(IllegalStateException.class, () -> shipperService.scanOutForDelivery(77L, "RKP_INST_700"));
        assertThrows(IllegalStateException.class, () -> shipperService.scanReturnToWarehouse(1L, "RKP_INST_700", "reject", null));
        assertThrows(IllegalStateException.class, () -> shipperService.scanOutboundForReturn(77L, "RKP_INST_700"));
        assertThrows(IllegalStateException.class, () -> shipperService.completeDelivery(77L, CompleteDeliveryRequest.builder().trackingCode("RKP_INST_700").build()));
        assertThrows(IllegalStateException.class, () -> shipperService.completeReturn(77L, CompleteReturnRequest.builder().trackingCode("RKP_INST_700").proofPhotoUrl("url").build()));
        assertThrows(IllegalStateException.class, () -> shipperService.updateDeliveryStatus(77L, "RKP_INST_700", "PICKED_UP", null, true));
        assertThrows(IllegalStateException.class, () -> shipperService.reportDeliveryFailure(77L, DeliveryFailureRequest.builder().trackingCode("RKP_INST_700").build()));
        assertThrows(IllegalStateException.class, () -> shipperService.sendDeliveryOtp("RKP_INST_700", 77L));

        // 4. MasterBag & WMS sorting reject INSTANT
        Warehouse originWh = Warehouse.builder().id(2L).name("BC Pride").type("SPOKE_POST_OFFICE").build();
        Warehouse destWh = Warehouse.builder().id(10L).name("Hub HN").type("HUB").build();
        MasterBag bag = MasterBag.builder().id(50L).bagCode("BAG50").originWarehouse(originWh).destWarehouse(destWh).status("OPEN").build();
        when(masterBagRepository.findById(50L)).thenReturn(Optional.of(bag));
        when(bagItemRepository.existsByMasterBagIdAndTrackingCode(50L, "RKP_INST_700")).thenReturn(false);

        assertThrows(IllegalStateException.class, () -> masterBagService.addItemToBag(50L, new AddBagItemRequest("RKP_INST_700"), null));
        assertThrows(IllegalStateException.class, () -> wmsSortingController.classifyOrder("RKP_INST_700"));

        // 5. Public tracking waypoints skip warehouses for INSTANT
        OrderTrackingLog whLog = OrderTrackingLog.builder().trackingCode("RKP_INST_700").locationId(2L).createdAt(LocalDateTime.now()).build();
        when(trackingLogRepository.findByTrackingCodeOrderByCreatedAtDesc("RKP_INST_700")).thenReturn(List.of(whLog));
        Map<String, Object> tracking = orderService.getPublicTrackingData("RKP_INST_700");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> waypoints = (List<Map<String, Object>>) tracking.get("routeWaypoints");
        assertEquals(2, waypoints.size());
        verify(warehouseRepository, never()).findById(2L);
    }

    @Test
    @DisplayName("R5 Cancel: Shop hủy đơn CREATED (kể cả ASSIGNED) thành công và gọi go-dispatch /cancel; chặn hủy từ PICKED_UP trở đi (409)")
    void cancelOrder_AllowedBeforePickupAndBlockedFromPickedUpOnward() {
        RestTemplate mockRt = mock(RestTemplate.class);
        ReflectionTestUtils.setField(orderService, "restTemplate", mockRt);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "http://go-dispatch:8085");
        ReflectionTestUtils.setField(orderService, "internalSecret", "sec-cancel");
        when(mockRt.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok("{\"status\":\"ok\"}"));

        Order assignedOrder = Order.builder()
                .id(801L).trackingCode("RKP_INST_801").serviceType("INSTANT")
                .merchantId(50L).senderName("Shop 50").instantDriverId(12L)
                .currentStatus("CREATED").instantDispatchStatus("ASSIGNED").build();

        when(orderRepository.findByTrackingCodeForUpdate("RKP_INST_801")).thenReturn(Optional.of(assignedOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        // Wrong merchant -> 403
        User otherShop = User.builder().id(999L).roles(Set.of(Role.builder().roleName("ROLE_MERCHANT").build())).build();
        assertThrows(AccessDeniedException.class, () ->
                orderService.cancelOrder("RKP_INST_801", "Đổi ý", new CustomUserDetails(otherShop)));

        // Owner merchant cancels while ASSIGNED (before PICKED_UP) -> succeeds
        OrderResponse cancelled = orderService.cancelOrder("RKP_INST_801", "Khách hủy đơn", merchantDetails);
        assertEquals("CANCELLED", cancelled.getCurrentStatus());
        assertEquals("CANCELLED", cancelled.getInstantDispatchStatus());
        verify(mockRt, timeout(3000)).postForEntity(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/orders/801/cancel"),
                any(HttpEntity.class), eq(String.class));

        // PICKED_UP order -> 409 Conflict (both via OrderService & EcommerceIntegrationService)
        Order pickedUpOrder = Order.builder()
                .id(802L).trackingCode("RKP_INST_802").serviceType("INSTANT")
                .merchantId(50L).instantDriverId(12L)
                .currentStatus("PICKED_UP").instantDispatchStatus("PICKED_UP").build();
        when(orderRepository.findByTrackingCodeForUpdate("RKP_INST_802")).thenReturn(Optional.of(pickedUpOrder));

        ResponseStatusException pickedEx = assertThrows(ResponseStatusException.class, () ->
                orderService.cancelOrder("RKP_INST_802", "Muốn hủy muộn", merchantDetails));
        assertEquals(HttpStatus.CONFLICT, pickedEx.getStatusCode());

        EcommerceChannel channel = EcommerceChannel.builder().id(1L).userId(50L).platform("SHOPEE").status("ACTIVE").build();
        when(ecommerceChannelRepository.findByApiKey("api-key-50")).thenReturn(Optional.of(channel));
        ResponseStatusException ecomEx = assertThrows(ResponseStatusException.class, () ->
                ecommerceService.cancelOrderForPlatform("api-key-50", "RKP_INST_802", "Hủy sàn"));
        assertEquals(HttpStatus.CONFLICT, ecomEx.getStatusCode());
    }

    @Test
    @DisplayName("R5 Bom hàng / Hoàn hàng: PICKED_UP -> RETURNING -> RETURNED lưu phí hoàn thỏa thuận, giữ nguyên shippingFee & quyết toán 20% hoa hồng")
    void instantReturnFlow_PreservesOriginalShippingFeeAndSettlesCommission() {
        Order order = Order.builder()
                .id(901L).trackingCode("RKP_INST_901").serviceType("INSTANT")
                .instantDriverId(12L).assignedShipperName("Tài xế Hỏa tốc")
                .currentStatus("PICKED_UP").instantDispatchStatus("PICKED_UP")
                .shippingFee(BigDecimal.valueOf(50000)).totalFee(BigDecimal.valueOf(50000))
                .driverCommissionAmount(BigDecimal.valueOf(10000)).paymentMethod("CASH").build();

        when(orderRepository.findByIdForUpdate(901L)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        // 1. PICKED_UP -> RETURNING with negotiated returnFeeAmount = 20,000
        InternalOrderDto returningDto = dispatchService.updateInstantOrderStatus(
                901L,
                InternalOrderStatusRequest.builder()
                        .driverId(12L).status("RETURNING")
                        .returnFeeAmount(BigDecimal.valueOf(20000))
                        .returnReason("Khách bom hàng không nghe máy")
                        .build()
        );
        assertEquals("RETURNING", returningDto.getCurrentStatus());
        assertEquals("RETURNING", returningDto.getInstantDispatchStatus());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(order.getReturnFeeAmount()));
        assertEquals(0, BigDecimal.valueOf(50000).compareTo(order.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(order.getDriverCommissionAmount()));

        // 2. RETURNING -> RETURNED with POD at shop
        InternalOrderDto returnedDto = dispatchService.updateInstantOrderStatus(
                901L,
                InternalOrderStatusRequest.builder()
                        .driverId(12L).status("RETURNED")
                        .podReceiverName("Chủ Shop 50")
                        .podPhotoUrl("https://cdn.rikkei.vn/pod/ret901.jpg")
                        .build()
        );
        assertEquals("RETURNED", returnedDto.getCurrentStatus());
        assertEquals("RETURNED", returnedDto.getInstantDispatchStatus());
        assertTrue(Boolean.TRUE.equals(order.getIsShopReturnFeeCollected()));
        assertEquals("DIRECT_NEGOTIATED", order.getReturnFeePaidMethod());
        assertEquals(0, BigDecimal.valueOf(50000).compareTo(order.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(order.getDriverCommissionAmount()));

        // 3. Settlement still deducts 20% (10,000) from driver CASH and credits Company Admin +10,000
        when(orderRepository.findById(901L)).thenReturn(Optional.of(order));
        when(userRepository.findByUsername("admin_rikkei")).thenReturn(Optional.of(admin));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.findByMerchantIdForUpdate(1L)).thenReturn(Optional.of(adminWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_901", "INSTANT_COMMISSION_DEDUCT"))
                .thenReturn(false);
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_901", "COMPANY_COMMISSION_INCOME"))
                .thenReturn(false);

        settlementService.settleCompletedOrder(InstantOrderCompletedEvent.builder()
                .orderId(901L).trackingCode("RKP_INST_901").driverId(12L).paymentMethod("CASH").build());
        assertEquals(0, BigDecimal.valueOf(90000).compareTo(driverWallet.getAvailableBalance()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(adminWallet.getAvailableBalance()));
    }

    @Test
    @DisplayName("R6: Lịch sử đơn hàng tài xế & Thống kê thu nhập theo DAY/WEEK/MONTH/YEAR khớp dữ liệu Order và WalletTransaction")
    @SuppressWarnings("unchecked")
    void driverOrderHistoryAndEarningsStats_MatchAuthoritativeData() {
        Order deliveredToday = Order.builder()
                .id(1001L).trackingCode("RKP_H1").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("DELIVERED").paymentMethod("ONLINE")
                .shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000))
                .deliveredAt(LocalDateTime.of(2026, 12, 24, 10, 15)).build();
        Order returnedSameWeek = Order.builder()
                .id(1002L).trackingCode("RKP_H2").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("RETURNED").paymentMethod("CASH")
                .shippingFee(BigDecimal.valueOf(30000)).driverCommissionAmount(BigDecimal.valueOf(6000))
                .returnFeeAmount(BigDecimal.valueOf(15000))
                .deliveredAt(LocalDateTime.of(2026, 12, 22, 14, 0)).build();
        Order deliveredSameYear = Order.builder()
                .id(1003L).trackingCode("RKP_H3").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("DELIVERED").paymentMethod("ONLINE")
                .shippingFee(BigDecimal.valueOf(100000)).driverCommissionAmount(BigDecimal.valueOf(20000))
                .deliveredAt(LocalDateTime.of(2026, 5, 10, 9, 0)).build();

        // History specification query
        when(orderRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(deliveredToday, returnedSameWeek)));

        Page<OrderResponse> historyPage = orderService.getInstantDriverOrderHistory(
                12L, "ALL", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), PageRequest.of(0, 20));
        assertEquals(2, historyPage.getTotalElements());
        assertEquals("RKP_H1", historyPage.getContent().get(0).getTrackingCode());

        // Earnings stats query
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(
                eq(12L), eq("INSTANT"), anyList()))
                .thenReturn(List.of(deliveredToday, returnedSameWeek, deliveredSameYear));

        WalletTransaction depTx = WalletTransaction.builder()
                .merchantId(12L).transactionType("DEPOSIT").amount(BigDecimal.valueOf(200000))
                .status("COMPLETED").createdAt(LocalDateTime.of(2026, 12, 24, 8, 0)).build();
        WalletTransaction wtdTx = WalletTransaction.builder()
                .merchantId(12L).transactionType("WITHDRAWAL").amount(BigDecimal.valueOf(50000))
                .status("COMPLETED").createdAt(LocalDateTime.of(2026, 12, 23, 18, 0)).build();
        WalletTransaction earnTx = WalletTransaction.builder()
                .merchantId(12L).transactionType("INSTANT_EARNING").amount(BigDecimal.valueOf(40000))
                .status("COMPLETED").createdAt(LocalDateTime.of(2026, 12, 24, 10, 16)).build();
        WalletTransaction commTx = WalletTransaction.builder()
                .merchantId(12L).transactionType("INSTANT_COMMISSION_DEDUCT").amount(BigDecimal.valueOf(6000))
                .status("COMPLETED").createdAt(LocalDateTime.of(2026, 12, 22, 14, 1)).build();
        when(transactionRepository.findByMerchantIdOrderByCreatedAtDesc(12L))
                .thenReturn(List.of(depTx, wtdTx, earnTx, commTx));

        LocalDate anchor = LocalDate.of(2026, 12, 24);
        DriverEarningsStatsResponse monthStats = billingService.getDriverEarningsStats(12L, "MONTH", anchor);
        // Today net: 40,000; Week net: 40,000 + 24,000 = 64,000; Month net: 64,000; Year net: 64,000 + 80,000 = 144,000
        assertEquals(0, BigDecimal.valueOf(40000).compareTo(monthStats.getTodayEarnings()));
        assertEquals(0, BigDecimal.valueOf(64000).compareTo(monthStats.getWeekEarnings()));
        assertEquals(0, BigDecimal.valueOf(64000).compareTo(monthStats.getMonthEarnings()));
        assertEquals(0, BigDecimal.valueOf(144000).compareTo(monthStats.getYearEarnings()));
        assertEquals(0, BigDecimal.valueOf(80000).compareTo(monthStats.getPeriodGrossShippingFee()));
        assertEquals(0, BigDecimal.valueOf(16000).compareTo(monthStats.getPeriodCommissionAmount()));
        assertEquals(0, BigDecimal.valueOf(64000).compareTo(monthStats.getPeriodNetEarnings()));
        assertEquals(1, monthStats.getPeriodCompletedCount());
        assertEquals(1, monthStats.getPeriodReturnedCount());
        assertEquals(0, BigDecimal.valueOf(200000).compareTo(monthStats.getPeriodTotalDeposited()));
        assertEquals(0, BigDecimal.valueOf(50000).compareTo(monthStats.getPeriodTotalWithdrawn()));
        assertEquals(31, monthStats.getBuckets().size());

        DriverEarningsStatsResponse dayStats = billingService.getDriverEarningsStats(12L, "DAY", anchor);
        assertEquals(24, dayStats.getBuckets().size());
        assertEquals(0, BigDecimal.valueOf(40000).compareTo(dayStats.getBuckets().get(10).getNetEarnings()));

        DriverEarningsStatsResponse weekStats = billingService.getDriverEarningsStats(12L, "WEEK", anchor);
        assertEquals(7, weekStats.getBuckets().size());
        assertEquals(0, BigDecimal.valueOf(64000).compareTo(weekStats.getPeriodNetEarnings()));

        DriverEarningsStatsResponse yearStats = billingService.getDriverEarningsStats(12L, "YEAR", anchor);
        assertEquals(12, yearStats.getBuckets().size());
        assertEquals(0, BigDecimal.valueOf(144000).compareTo(yearStats.getPeriodNetEarnings()));
        assertEquals(0, BigDecimal.valueOf(80000).compareTo(yearStats.getBuckets().get(4).getNetEarnings())); // May (index 4)
        assertEquals(0, BigDecimal.valueOf(64000).compareTo(yearStats.getBuckets().get(11).getNetEarnings())); // Dec (index 11)
    }

    @Test
    @DisplayName("R3 Boundary: PayOS webhook replay trực tiếp qua /billing/wallet/payos/webhook chỉ cộng 1 lần; chặn IDOR và số tiền < 10k")
    void payOsBoundary_DuplicateBillingWebhookIdempotentAndValidationAndIdor() throws Exception {
        // 1. Zero, negative, below-10k amounts rejected
        assertThrows(IllegalArgumentException.class, () ->
                billingService.createPayOsTopup(PayOsTopupRequest.builder().amount(BigDecimal.ZERO).build(), 12L, null));
        assertThrows(IllegalArgumentException.class, () ->
                billingService.createPayOsTopup(PayOsTopupRequest.builder().amount(BigDecimal.valueOf(-5000)).build(), 12L, null));
        assertThrows(IllegalArgumentException.class, () ->
                billingService.createPayOsTopup(PayOsTopupRequest.builder().amount(BigDecimal.valueOf(9999)).build(), 12L, null));

        // 2. Duplicate webhook delivered twice directly to BillingController.handlePayOsWebhook
        DriverWalletTopup pendingTopup = DriverWalletTopup.builder()
                .id(7L).topupCode("TOP-20261224-DUP777").driverId(12L)
                .amount(BigDecimal.valueOf(150000)).status("PENDING")
                .payosOrderCode(777888999L).checkoutUrl("https://pay.payos.vn/web/777").build();

        Webhook wh = mock(Webhook.class);
        WebhookData data = mock(WebhookData.class);
        when(data.getCode()).thenReturn("00");
        when(data.getOrderCode()).thenReturn(777888999L);
        when(payOS.webhooks().verify(wh)).thenReturn(data);
        when(topupRepository.findByPayosOrderCode(777888999L)).thenReturn(Optional.of(pendingTopup));
        when(topupRepository.findByTopupCodeForUpdate("TOP-20261224-DUP777")).thenReturn(Optional.of(pendingTopup));
        when(topupRepository.save(any(DriverWalletTopup.class))).thenAnswer(inv -> inv.getArgument(0));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("TOP-20261224-DUP777", "DEPOSIT")).thenReturn(false);
        when(transactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        ResponseEntity<Map<String, Object>> firstRes = billingController.handlePayOsWebhook(wh);
        ResponseEntity<Map<String, Object>> secondRes = billingController.handlePayOsWebhook(wh);
        assertEquals(HttpStatus.OK, firstRes.getStatusCode());
        assertEquals(HttpStatus.OK, secondRes.getStatusCode());
        assertEquals(0, BigDecimal.valueOf(250000).compareTo(driverWallet.getAvailableBalance()));
        verify(transactionRepository, times(1)).save(any(WalletTransaction.class));

        // 3. IDOR: another driver cannot inspect someone else's topup status
        when(topupRepository.findByTopupCode("TOP-20261224-DUP777")).thenReturn(Optional.of(pendingTopup));
        assertThrows(AccessDeniedException.class, () ->
                billingService.getPayOsTopupStatus("TOP-20261224-DUP777", 99L, false));
    }

    @Test
    @DisplayName("R5 Boundary: RETURNING -> RETURNED với returnFeeAmount=0 vẫn giữ nguyên shippingFee; chặn cancel khi RETURNING/RETURNED/DELIVERED và chặn pickup sau CANCELLED")
    void instantLifecycleBoundary_ZeroReturnFeeAndTerminalCancelAndCancelledPickupGuards() {
        Order order = Order.builder()
                .id(950L).trackingCode("RKP_INST_950").serviceType("INSTANT")
                .merchantId(50L).instantDriverId(12L).assignedShipperName("Tài xế Hỏa tốc")
                .currentStatus("PICKED_UP").instantDispatchStatus("PICKED_UP")
                .shippingFee(BigDecimal.valueOf(45000)).totalFee(BigDecimal.valueOf(45000))
                .driverCommissionAmount(BigDecimal.valueOf(9000)).paymentMethod("ONLINE").build();

        when(orderRepository.findByIdForUpdate(950L)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        // RETURNING with returnFeeAmount = 0
        dispatchService.updateInstantOrderStatus(950L, InternalOrderStatusRequest.builder()
                .driverId(12L).status("RETURNING").returnFeeAmount(BigDecimal.ZERO).returnReason("Hỗ trợ miễn phí hoàn").build());
        assertEquals(0, BigDecimal.ZERO.compareTo(order.getReturnFeeAmount()));
        assertEquals(0, BigDecimal.valueOf(45000).compareTo(order.getShippingFee()));

        // Cancel while RETURNING -> 409 Conflict
        when(orderRepository.findByTrackingCodeForUpdate("RKP_INST_950")).thenReturn(Optional.of(order));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class, () ->
                orderService.cancelOrder("RKP_INST_950", "Hủy khi đang hoàn", merchantDetails)).getStatusCode());

        // RETURNED preserves original shippingFee & 20% commission
        dispatchService.updateInstantOrderStatus(950L, InternalOrderStatusRequest.builder()
                .driverId(12L).status("RETURNED").podReceiverName("Shop 50").build());
        assertEquals(0, BigDecimal.ZERO.compareTo(order.getReturnFeeAmount()));
        assertEquals(0, BigDecimal.valueOf(45000).compareTo(order.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(9000).compareTo(order.getDriverCommissionAmount()));

        // Cancel while RETURNED or DELIVERED -> 409 Conflict
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class, () ->
                orderService.cancelOrder("RKP_INST_950", "Hủy sau hoàn", merchantDetails)).getStatusCode());

        order.setCurrentStatus("DELIVERED");
        order.setInstantDispatchStatus("DELIVERED");
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class, () ->
                orderService.cancelOrder("RKP_INST_950", "Hủy sau giao", merchantDetails)).getStatusCode());

        // Cancelled order cannot transition to PICKED_UP
        order.setCurrentStatus("CANCELLED");
        order.setInstantDispatchStatus("CANCELLED");
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class, () ->
                dispatchService.updateInstantOrderStatus(950L, InternalOrderStatusRequest.builder()
                        .driverId(12L).status("PICKED_UP").build())).getStatusCode());
    }

    @Test
    @DisplayName("R6 Boundary: Năm nhuận 2024-02-29, ranh giới tuần ISO Thứ Hai - Chủ Nhật, và date=null mặc định hôm nay")
    void driverEarningsStatsBoundary_LeapYearIsoWeekAndNullDate() {
        Order leapDayOrder = Order.builder()
                .id(1101L).trackingCode("RKP_LEAP").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("DELIVERED").paymentMethod("ONLINE")
                .shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000))
                .deliveredAt(LocalDateTime.of(2024, 2, 29, 15, 30)).build();
        Order mondayOrder = Order.builder()
                .id(1102L).trackingCode("RKP_MON").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("DELIVERED").paymentMethod("CASH")
                .shippingFee(BigDecimal.valueOf(25000)).driverCommissionAmount(BigDecimal.valueOf(5000))
                .deliveredAt(LocalDateTime.of(2026, 12, 21, 9, 0)).build();
        Order sundayOrder = Order.builder()
                .id(1103L).trackingCode("RKP_SUN").serviceType("INSTANT").instantDriverId(12L)
                .currentStatus("RETURNED").paymentMethod("ONLINE")
                .shippingFee(BigDecimal.valueOf(35000)).driverCommissionAmount(BigDecimal.valueOf(7000))
                .deliveredAt(LocalDateTime.of(2026, 12, 27, 21, 0)).build();

        when(orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(
                eq(12L), eq("INSTANT"), eq(List.of("DELIVERED", "RETURNED"))))
                .thenReturn(List.of(leapDayOrder, mondayOrder, sundayOrder));
        when(transactionRepository.findByMerchantIdOrderByCreatedAtDesc(12L))
                .thenReturn(Collections.emptyList());

        // Leap year Feb 2024 -> 29 buckets, order lands in bucket index 28 (29/02)
        DriverEarningsStatsResponse leapMonth = billingService.getDriverEarningsStats(
                12L, "MONTH", LocalDate.of(2024, 2, 29));
        assertEquals(29, leapMonth.getBuckets().size());
        assertEquals("2024-02-29", leapMonth.getBuckets().get(28).getKey());
        assertEquals(0, BigDecimal.valueOf(40000).compareTo(leapMonth.getBuckets().get(28).getNetEarnings()));

        // ISO week boundary: Sunday 2026-12-27 belongs to Mon 2026-12-21..Sun 2026-12-27
        DriverEarningsStatsResponse sundayWeek = billingService.getDriverEarningsStats(
                12L, "WEEK", LocalDate.of(2026, 12, 27));
        assertEquals(7, sundayWeek.getBuckets().size());
        assertEquals("2026-12-21", sundayWeek.getBuckets().get(0).getKey());
        assertEquals("2026-12-27", sundayWeek.getBuckets().get(6).getKey());
        assertEquals(0, BigDecimal.valueOf(20000).compareTo(sundayWeek.getBuckets().get(0).getNetEarnings()));
        assertEquals(0, BigDecimal.valueOf(28000).compareTo(sundayWeek.getBuckets().get(6).getNetEarnings()));
        assertEquals(0, BigDecimal.valueOf(48000).compareTo(sundayWeek.getPeriodNetEarnings()));

        // Null date defaults to LocalDate.now() without throwing
        DriverEarningsStatsResponse defaultDateStats = billingService.getDriverEarningsStats(12L, "DAY", null);
        assertEquals(LocalDate.now(), defaultDateStats.getAnchorDate());
        assertEquals(24, defaultDateStats.getBuckets().size());
    }
}
