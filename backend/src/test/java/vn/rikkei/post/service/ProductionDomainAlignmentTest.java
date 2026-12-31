package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Answers;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import vn.payos.PayOS;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkRequest;
import vn.payos.model.v2.paymentRequests.CreatePaymentLinkResponse;
import vn.rikkei.post.controller.BillingController;
import vn.rikkei.post.dto.billing.PayOsTopupRequest;
import vn.rikkei.post.dto.ecommerce.EcommerceOrderSyncRequest;
import vn.rikkei.post.dto.ecommerce.EcommerceOrderSyncResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.shipper.CashSubmitRequest;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.BillingServiceImpl;
import vn.rikkei.post.service.impl.EcommerceIntegrationServiceImpl;
import vn.rikkei.post.service.impl.ShipperServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductionDomainAlignmentTest {

    @Mock private MerchantWalletRepository walletRepository;
    @Mock private ReconciliationSheetRepository sheetRepository;
    @Mock private ReconciliationItemRepository itemRepository;
    @Mock private WalletTransactionRepository transactionRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private UserRepository userRepository;
    @Mock private EmailService emailService;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private DriverWalletTopupRepository topupRepository;
    @Mock private ShipperCashSubmissionRepository cashSubmissionRepository;

    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private RedisService redisService;

    @Mock private EcommerceChannelRepository ecommerceChannelRepository;
    @Mock private OrderService orderService;
    @Mock private PricingService pricingService;

    @Mock(answer = Answers.RETURNS_DEEP_STUBS)
    private PayOS payOS;

    private BillingServiceImpl billingService;
    private BillingController billingController;
    private ShipperServiceImpl shipperService;
    private EcommerceIntegrationServiceImpl ecommerceService;

    @BeforeEach
    void setUp() {
        billingService = new BillingServiceImpl(
                walletRepository, sheetRepository, itemRepository, transactionRepository,
                orderRepository, userRepository, emailService, webSocketNotificationService
        );
        ReflectionTestUtils.setField(billingService, "payOS", payOS);
        ReflectionTestUtils.setField(billingService, "driverWalletTopupRepository", topupRepository);

        billingController = new BillingController(billingService);

        shipperService = new ShipperServiceImpl(
                orderRepository, trackingLogRepository, assignmentRepository,
                userRepository, warehouseRepository, webSocketNotificationService,
                emailService, cashSubmissionRepository, payOS, redisService,
                walletRepository, transactionRepository
        );

        ecommerceService = new EcommerceIntegrationServiceImpl(
                ecommerceChannelRepository, orderService, orderRepository, trackingLogRepository, pricingService
        );
    }

    @Test
    @DisplayName("BillingServiceImpl fallback domain uses https://rikkei-avatar.online instead of legacy huongcaoha.site")
    void billingFallbackBaseUrl_UsesProductionDomain() throws Exception {
        Role driverRole = Role.builder().roleName("ROLE_INSTANT_DRIVER").build();
        User driver = User.builder()
                .id(77L)
                .username("driver77")
                .fullName("Tai Xe Test")
                .roles(Set.of(driverRole))
                .isActive(true)
                .approvalStatus("APPROVED")
                .build();
        when(userRepository.findById(77L)).thenReturn(Optional.of(driver));

        CreatePaymentLinkResponse payOsRes = mock(CreatePaymentLinkResponse.class);
        when(payOsRes.getPaymentLinkId()).thenReturn("pl_prod");
        when(payOsRes.getCheckoutUrl()).thenReturn("https://pay.payos.vn/web/pl_prod");
        when(payOsRes.getQrCode()).thenReturn("qr");
        when(payOS.paymentRequests().create(any(CreatePaymentLinkRequest.class))).thenReturn(payOsRes);
        when(topupRepository.save(any(DriverWalletTopup.class))).thenAnswer(inv -> inv.getArgument(0));

        PayOsTopupRequest req = PayOsTopupRequest.builder()
                .amount(BigDecimal.valueOf(100000))
                .returnUrl("rikkeipostdriver://wallet?status=success")
                .cancelUrl("rikkeipostdriver://wallet?status=cancelled")
                .build();

        billingService.createPayOsTopup(req, 77L, null);

        ArgumentCaptor<CreatePaymentLinkRequest> captor = ArgumentCaptor.forClass(CreatePaymentLinkRequest.class);
        verify(payOS.paymentRequests()).create(captor.capture());
        assertTrue(captor.getValue().getReturnUrl().startsWith("https://rikkei-avatar.online/api/v1/billing/wallet/payos/callback"),
                "Expected production rikkei-avatar.online callback URL, got: " + captor.getValue().getReturnUrl());
    }

    @Test
    @DisplayName("EcommerceIntegrationServiceImpl builds labelUrl using production rikkei-avatar.online domain")
    void ecommerceSyncOrder_UsesProductionLabelUrl() {
        EcommerceChannel channel = EcommerceChannel.builder()
                .id(1L)
                .userId(10L)
                .platform("SHOPEE")
                .status("ACTIVE")
                .totalOrdersSynced(0)
                .build();
        when(ecommerceChannelRepository.findByApiKey("rkp_shopee_key")).thenReturn(Optional.of(channel));
        when(ecommerceChannelRepository.save(any(EcommerceChannel.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderService.createOrder(any(), eq(10L))).thenReturn(OrderResponse.builder()
                .trackingCode("RKP2612310001")
                .currentStatus("CREATED")
                .shippingFee(BigDecimal.valueOf(25000))
                .codAmount(BigDecimal.valueOf(150000))
                .build());

        EcommerceOrderSyncRequest req = new EcommerceOrderSyncRequest();
        req.setEcommerceOrderId("ORD-1");
        req.setSenderName("Shop Demo");
        req.setSenderPhone("0901234567");
        req.setSenderAddress("Hà Nội");
        req.setSenderProvinceId(1);
        req.setReceiverName("Khách");
        req.setReceiverPhone("0912345678");
        req.setReceiverAddress("TP.HCM");
        req.setReceiverProvinceId(79);
        req.setItemName("Áo");
        req.setActualWeightGram(500);

        EcommerceOrderSyncResponse res = ecommerceService.syncOrderFromPlatform("rkp_shopee_key", req);
        assertEquals("https://rikkei-avatar.online/orders/print/RKP2612310001", res.getLabelUrl());
    }

    @Test
    @DisplayName("ShipperServiceImpl converts non-HTTP mobile returnUrl & blank fallback to HTTPS rikkei-avatar.online PayOS URLs")
    void shipperPayOsCashSubmit_NormalizesMobileCustomSchemeAndUsesProductionFallback() throws Exception {
        User shipper = User.builder()
                .id(20L)
                .fullName("Bưu tá A")
                .phoneNumber("0902223344")
                .assignedPostOfficeId(1L)
                .build();
        Order codOrder = Order.builder()
                .id(100L)
                .trackingCode("RKP2612310099")
                .currentStatus("DELIVERED")
                .deliveredAt(LocalDateTime.now())
                .paymentMethod("CASH")
                .paymentParty("RECEIVER")
                .assignedShipperId(20L)
                .codAmount(BigDecimal.valueOf(250000))
                .totalFee(BigDecimal.valueOf(20000))
                .settledCashAmount(BigDecimal.ZERO)
                .isCashSettled(false)
                .build();

        when(userRepository.findById(20L)).thenReturn(Optional.of(shipper));
        when(orderRepository.findByAssignedShipperId(20L)).thenReturn(List.of(codOrder));
        when(orderRepository.findByPickupFeeCollectedByShipperId(20L)).thenReturn(List.of());
        when(cashSubmissionRepository.save(any(ShipperCashSubmission.class))).thenAnswer(inv -> inv.getArgument(0));

        CreatePaymentLinkResponse payOsRes = mock(CreatePaymentLinkResponse.class);
        when(payOsRes.getPaymentLinkId()).thenReturn("pl_cash");
        when(payOsRes.getCheckoutUrl()).thenReturn("https://pay.payos.vn/web/pl_cash");
        when(payOsRes.getQrCode()).thenReturn("qr_cash");
        when(payOS.paymentRequests().create(any(CreatePaymentLinkRequest.class))).thenReturn(payOsRes);

        // Mobile app sends custom deep link -> PayOS must receive HTTPS callback URL instead of rikkeipost://
        CashSubmitRequest mobileReq = new CashSubmitRequest();
        mobileReq.setShiftDate(LocalDate.now());
        mobileReq.setPaymentMethod("PAYOS");
        mobileReq.setReturnUrl("rikkeipost://shipper/cash-submit?status=success");
        mobileReq.setCancelUrl("rikkeipost://shipper/cash-submit?status=cancelled");

        shipperService.submitCashReconciliation(20L, mobileReq);

        // Web call omits returnUrl/cancelUrl -> must fallback to https://rikkei-avatar.online/shipper-portal...
        CashSubmitRequest webReq = new CashSubmitRequest();
        webReq.setShiftDate(LocalDate.now());
        webReq.setPaymentMethod("PAYOS");
        shipperService.submitCashReconciliation(20L, webReq);

        ArgumentCaptor<CreatePaymentLinkRequest> captor = ArgumentCaptor.forClass(CreatePaymentLinkRequest.class);
        verify(payOS.paymentRequests(), times(2)).create(captor.capture());

        List<CreatePaymentLinkRequest> calls = captor.getAllValues();
        assertTrue(calls.get(0).getReturnUrl().startsWith("https://rikkei-avatar.online/api/v1/billing/wallet/payos/callback?csubCode="),
                "Mobile custom scheme should map to HTTPS callback, got: " + calls.get(0).getReturnUrl());
        assertTrue(calls.get(1).getReturnUrl().startsWith("https://rikkei-avatar.online/shipper-portal?csubCode="),
                "Web default fallback should use production domain, got: " + calls.get(1).getReturnUrl());

        // BillingController callback redirects csubCode back to rikkeipost://shipper/cash-submit
        ResponseEntity<Void> mobileCb = billingController.handlePayOsCallback(null, "success", "CSUB-123");
        assertEquals(HttpStatus.FOUND, mobileCb.getStatusCode());
        assertEquals("rikkeipost://shipper/cash-submit?status=success&csubCode=CSUB-123",
                mobileCb.getHeaders().getFirst(HttpHeaders.LOCATION));
    }
}
