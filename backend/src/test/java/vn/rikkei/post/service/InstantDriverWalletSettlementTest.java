package vn.rikkei.post.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.repository.Query;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.billing.*;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.InstantOrderCompletedEvent;
import vn.rikkei.post.dto.dispatch.InternalOrderDto;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;
import vn.rikkei.post.dto.order.CreateOrderRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.payroll.AccountantDashboardResponse;
import vn.rikkei.post.dto.payroll.GeneratePayrollRequest;
import vn.rikkei.post.dto.payroll.PayrollRecordResponse;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.kafka.InstantOrderSettlementConsumer;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InstantDriverWalletSettlementTest {

    @Mock private UserRepository userRepository;
    @Mock private EmployeeProfileRepository employeeProfileRepository;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private WalletTransactionRepository transactionRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private InstantPricingService instantPricingService;
    @Mock private ReconciliationSheetRepository sheetRepository;
    @Mock private ReconciliationItemRepository itemRepository;
    @Mock private EmailService emailService;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private PayrollRecordRepository payrollRecordRepository;
    @Mock private AttendanceRecordRepository attendanceRecordRepository;
    @Mock private MasterBagRepository masterBagRepository;
    @Mock private DispatchOrderRepository dispatchOrderRepository;
    @Mock private PaymentVoucherRepository voucherRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private NotificationService notificationService;
    @Mock private RedisService redisService;
    @Mock private PricingService pricingService;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;
    @Mock private DeliveryRouteService deliveryRouteService;
    @Mock private DeliveryRouteRepository routeRepository;

    private InternalDispatchServiceImpl dispatchService;
    private BillingServiceImpl billingService;
    private InstantSettlementServiceImpl settlementService;
    private InstantOrderSettlementConsumer kafkaConsumer;
    private PayrollServiceImpl payrollService;
    private OrderServiceImpl orderService;

    private User driver;
    private User adminUser;
    private User merchantUser;
    private MerchantWallet driverWallet;
    private MerchantWallet adminWallet;

    @BeforeEach
    void setUp() {
        dispatchService = new InternalDispatchServiceImpl(
                userRepository, employeeProfileRepository, walletRepository, orderRepository, trackingLogRepository);
        ReflectionTestUtils.setField(dispatchService, "instantPricingService", instantPricingService);

        billingService = new BillingServiceImpl(
                walletRepository, sheetRepository, itemRepository, transactionRepository,
                orderRepository, userRepository, emailService, webSocketNotificationService);

        settlementService = new InstantSettlementServiceImpl(
                orderRepository, userRepository, walletRepository, transactionRepository);
        kafkaConsumer = new InstantOrderSettlementConsumer(settlementService);

        payrollService = new PayrollServiceImpl(
                payrollRecordRepository, attendanceRecordRepository, orderRepository, masterBagRepository,
                trackingLogRepository, dispatchOrderRepository, voucherRepository, userRepository,
                warehouseRepository, notificationService, walletRepository, sheetRepository,
                billingService, redisService);

        orderService = new OrderServiceImpl(
                orderRepository, trackingLogRepository, pricingService, emailService, userRepository,
                warehouseRepository, assignmentRepository, merchantAddressRepository, deliveryRouteService,
                routeRepository, webSocketNotificationService, redisService);
        ReflectionTestUtils.setField(orderService, "instantPricingService", instantPricingService);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "");

        Role instantDriverRole = Role.builder().id(1L).roleName("ROLE_INSTANT_DRIVER").build();
        Role adminRole = Role.builder().id(2L).roleName("ROLE_ADMIN").build();
        Role merchantRole = Role.builder().id(3L).roleName("ROLE_MERCHANT").build();

        driver = User.builder()
                .id(12L).username("instant_driver_12").fullName("Nguyễn Văn Tài")
                .phoneNumber("0901234567").email("driver12@rikkei.vn")
                .isActive(true).approvalStatus("APPROVED").roles(Set.of(instantDriverRole)).build();
        adminUser = User.builder()
                .id(1L).username("admin_rikkei").fullName("Admin Rikkei")
                .phoneNumber("0900000000").email("admin@rikkei.vn")
                .isActive(true).approvalStatus("APPROVED").roles(Set.of(adminRole)).build();
        merchantUser = User.builder()
                .id(50L).username("merchant_demo").fullName("Shop Demo")
                .phoneNumber("0912345678").email("shop@rikkei.vn")
                .isActive(true).approvalStatus("APPROVED").roles(Set.of(merchantRole)).build();

        driverWallet = MerchantWallet.builder()
                .id(100L).merchantId(12L).availableBalance(BigDecimal.valueOf(50000))
                .holdingCodBalance(BigDecimal.ZERO).totalWithdrawn(BigDecimal.ZERO)
                .bankName("Ví nội bộ").bankAccountNumber("0901234567").bankAccountHolder("Nguyễn Văn Tài").build();
        adminWallet = MerchantWallet.builder()
                .id(1L).merchantId(1L).availableBalance(BigDecimal.ZERO)
                .holdingCodBalance(BigDecimal.ZERO).totalWithdrawn(BigDecimal.ZERO)
                .bankName("Ví Công ty").bankAccountNumber("RKP1").bankAccountHolder("Admin Rikkei").build();

        lenient().when(instantPricingService.getActiveConfig()).thenReturn(InstantPricingConfig.builder()
                .baseFare(BigDecimal.valueOf(10000)).baseDistanceKm(2.0).pricePerKm(BigDecimal.valueOf(5000))
                .minFare(BigDecimal.valueOf(10000)).driverCommissionRate(new BigDecimal("0.2000")).isActive(true).build());
    }

    @Test
    @DisplayName("Wallet Gate (< 20%): từ chối điều phối & gán đơn nếu ví tài xế nhỏ hơn 20% cước; cho phép khi >= 20%")
    void dispatchEligibilityAndAssign_EnforcesTwentyPercentWalletGate() {
        driverWallet.setAvailableBalance(BigDecimal.valueOf(9000)); // Cần >= 10,000 (20% của 50,000)

        when(userRepository.findById(12L)).thenReturn(Optional.of(driver));
        when(employeeProfileRepository.findByUserId(12L)).thenReturn(Optional.empty());
        when(walletRepository.findByMerchantId(12L)).thenReturn(Optional.of(driverWallet));

        DriverEligibilityResponse ineligible = dispatchService.checkDriverEligibility(12L, BigDecimal.valueOf(50000));
        assertFalse(ineligible.isEligible());
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(ineligible.getRequiredCommission()));

        Order searchingOrder = Order.builder()
                .id(101L).trackingCode("RKP_INST_101").serviceType("INSTANT")
                .shippingFee(BigDecimal.valueOf(50000)).driverCommissionAmount(BigDecimal.valueOf(10000))
                .instantDispatchStatus("SEARCHING").currentStatus("CREATED").build();
        when(orderRepository.findByIdForUpdate(101L)).thenReturn(Optional.of(searchingOrder));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> dispatchService.assignDriverToOrder(101L, 12L));
        assertEquals(HttpStatus.PAYMENT_REQUIRED, ex.getStatusCode());

        // Nạp đủ >= 10,000 -> gán thành công
        driverWallet.setAvailableBalance(BigDecimal.valueOf(10000));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        InternalOrderDto assigned = dispatchService.assignDriverToOrder(101L, 12L);
        assertEquals("ASSIGNED", assigned.getInstantDispatchStatus());
        assertEquals(12L, assigned.getInstantDriverId());

        // Tài xế khác thử gán vào đơn đã ASSIGNED -> 409 Conflict
        ResponseStatusException conflictEx = assertThrows(ResponseStatusException.class,
                () -> dispatchService.assignDriverToOrder(101L, 99L));
        assertEquals(HttpStatus.CONFLICT, conflictEx.getStatusCode());
    }

    @Test
    @DisplayName("State machine & Ownership guard: chỉ tài xế được gán mới đổi ASSIGNED -> PICKED_UP -> DELIVERED, chặn double complete (409)")
    void updateInstantOrderStatus_EnforcesOwnershipAndStrictTransitions() {
        Order order = Order.builder()
                .id(102L).trackingCode("RKP_INST_102").serviceType("INSTANT")
                .instantDriverId(12L).assignedShipperName("Nguyễn Văn Tài")
                .instantDispatchStatus("ASSIGNED").currentStatus("CREATED").build();
        when(orderRepository.findByIdForUpdate(102L)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        // Sai tài xế -> 403
        assertThrows(AccessDeniedException.class, () -> dispatchService.updateInstantOrderStatus(
                102L, InternalOrderStatusRequest.builder().driverId(99L).status("PICKED_UP").build()));

        // Nhảy cóc ASSIGNED -> DELIVERED -> 409 Conflict
        ResponseStatusException jumpEx = assertThrows(ResponseStatusException.class, () -> dispatchService.updateInstantOrderStatus(
                102L, InternalOrderStatusRequest.builder().driverId(12L).status("DELIVERED").build()));
        assertEquals(HttpStatus.CONFLICT, jumpEx.getStatusCode());

        // Đúng luồng ASSIGNED -> PICKED_UP -> DELIVERED
        InternalOrderDto picked = dispatchService.updateInstantOrderStatus(
                102L, InternalOrderStatusRequest.builder().driverId(12L).status("PICKED_UP").build());
        assertEquals("PICKED_UP", picked.getInstantDispatchStatus());

        InternalOrderDto delivered = dispatchService.updateInstantOrderStatus(
                102L, InternalOrderStatusRequest.builder().driverId(12L).status("DELIVERED").podReceiverName("Khách A").build());
        assertEquals("DELIVERED", delivered.getInstantDispatchStatus());
        assertEquals("Khách A", order.getPodReceiverName());

        // Duplicate DELIVERED -> 409 Conflict
        ResponseStatusException dupEx = assertThrows(ResponseStatusException.class, () -> dispatchService.updateInstantOrderStatus(
                102L, InternalOrderStatusRequest.builder().driverId(12L).status("DELIVERED").build()));
        assertEquals(HttpStatus.CONFLICT, dupEx.getStatusCode());
    }

    @Test
    @DisplayName("Nạp tiền & Rút tiền tự động cho ROLE_INSTANT_DRIVER hoàn tất ngay lập tức (COMPLETED / AUTO_SYSTEM)")
    void driverDepositAndWithdrawal_AutoCompletesWithoutManualApproval() {
        when(userRepository.findById(12L)).thenReturn(Optional.of(driver));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.save(any(WalletTransaction.class))).thenAnswer(inv -> inv.getArgument(0));

        // Deposit +100,000 -> 150,000
        DepositRequest depReq = DepositRequest.builder().amount(BigDecimal.valueOf(100000)).paymentMethod("VIETQR").build();
        WalletTransactionResponse depRes = billingService.depositForDriver(depReq, 12L);
        assertEquals("DEPOSIT", depRes.getTransactionType());
        assertEquals("COMPLETED", depRes.getStatus());
        assertEquals("AUTO_SYSTEM", depRes.getReviewedByName());
        assertEquals(0, BigDecimal.valueOf(150000).compareTo(driverWallet.getAvailableBalance()));

        // Withdraw -60,000 -> 90,000 (immediately COMPLETED with AUTO_SYSTEM)
        WithdrawalRequest wtdReq = WithdrawalRequest.builder().amount(BigDecimal.valueOf(60000)).bankName("MB").bankAccountNumber("999").build();
        WalletTransactionResponse wtdRes = billingService.requestWithdrawal(wtdReq, 12L);
        assertEquals("WITHDRAWAL", wtdRes.getTransactionType());
        assertEquals("COMPLETED", wtdRes.getStatus());
        assertEquals("AUTO_SYSTEM", wtdRes.getReviewedByName());
        assertEquals(0, BigDecimal.valueOf(90000).compareTo(driverWallet.getAvailableBalance()));
        assertEquals(0, BigDecimal.valueOf(60000).compareTo(driverWallet.getTotalWithdrawn()));
    }

    @Test
    @DisplayName("Kafka Settlement ONLINE/WALLET: cộng +80% cho ví tài xế, cộng +20% vào ví Admin công ty và chống cộng trùng (idempotent)")
    void settlement_OnlineOrder_CreditsDriver80AndCompany20_Idempotently() {
        Order order = Order.builder()
                .id(201L).trackingCode("RKP_INST_201").serviceType("INSTANT")
                .instantDriverId(12L).shippingFee(BigDecimal.valueOf(50000))
                .driverCommissionAmount(BigDecimal.valueOf(10000)).paymentMethod("ONLINE").build();

        when(orderRepository.findById(201L)).thenReturn(Optional.of(order));
        when(userRepository.findByUsername("admin_rikkei")).thenReturn(Optional.of(adminUser));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.findByMerchantIdForUpdate(1L)).thenReturn(Optional.of(adminWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_201", "INSTANT_EARNING"))
                .thenReturn(false, true);
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_201", "COMPANY_COMMISSION_INCOME"))
                .thenReturn(false, true);

        // Chú ý: payload cố tình gửi giá trị giả khác DB -> backend phải dùng giá trị authoritative từ Order DB!
        String json = """
                {
                  "eventId": "evt-201",
                  "orderId": 201,
                  "trackingCode": "RKP_INST_201",
                  "driverId": 12,
                  "shippingFee": 999999,
                  "driverCommissionAmount": 999999,
                  "paymentMethod": "ONLINE"
                }
                """;
        kafkaConsumer.onOrderCompleted(json);

        // Driver: 50,000 + 40,000 (80% of 50,000) = 90,000
        assertEquals(0, BigDecimal.valueOf(90000).compareTo(driverWallet.getAvailableBalance()));
        // Company Admin: 0 + 10,000 (20% of 50,000) = 10,000
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(adminWallet.getAvailableBalance()));

        ArgumentCaptor<WalletTransaction> txCaptor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(transactionRepository, times(2)).save(txCaptor.capture());
        List<WalletTransaction> savedTxs = txCaptor.getAllValues();
        assertNotEquals(savedTxs.get(0).getTransactionCode(), savedTxs.get(1).getTransactionCode());
        assertEquals("INSTANT_EARNING", savedTxs.get(0).getTransactionType());
        assertEquals("COMPANY_COMMISSION_INCOME", savedTxs.get(1).getTransactionType());

        // Duplicate Kafka event -> idempotent, không thay đổi số dư
        kafkaConsumer.onOrderCompleted(json);
        assertEquals(0, BigDecimal.valueOf(90000).compareTo(driverWallet.getAvailableBalance()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(adminWallet.getAvailableBalance()));
        verify(transactionRepository, times(2)).save(any());
    }

    @Test
    @DisplayName("Kafka Settlement CASH: trừ -20% ví tài xế, cộng +20% ví Admin công ty; bỏ qua JSON lỗi an toàn")
    void settlement_CashOrder_DeductsDriver20AndCreditsCompany20_AndDropsMalformedJson() {
        Order order = Order.builder()
                .id(202L).trackingCode("RKP_INST_202").serviceType("INSTANT")
                .instantDriverId(12L).shippingFee(BigDecimal.valueOf(50000))
                .driverCommissionAmount(BigDecimal.valueOf(10000)).paymentMethod("CASH").build();

        when(orderRepository.findById(202L)).thenReturn(Optional.of(order));
        when(userRepository.findByUsername("admin_rikkei")).thenReturn(Optional.of(adminUser));
        when(walletRepository.findByMerchantIdForUpdate(12L)).thenReturn(Optional.of(driverWallet));
        when(walletRepository.findByMerchantIdForUpdate(1L)).thenReturn(Optional.of(adminWallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_202", "INSTANT_COMMISSION_DEDUCT"))
                .thenReturn(false);
        when(transactionRepository.existsByReferenceCodeAndTransactionType("INSTANT-RKP_INST_202", "COMPANY_COMMISSION_INCOME"))
                .thenReturn(false);

        settlementService.settleCompletedOrder(InstantOrderCompletedEvent.builder()
                .orderId(202L).trackingCode("RKP_INST_202").driverId(12L).paymentMethod("CASH").build());

        // Driver: 50,000 - 10,000 = 40,000
        assertEquals(0, BigDecimal.valueOf(40000).compareTo(driverWallet.getAvailableBalance()));
        // Company Admin: 0 + 10,000 = 10,000
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(adminWallet.getAvailableBalance()));

        // Malformed JSON must not throw
        assertDoesNotThrow(() -> kafkaConsumer.onOrderCompleted("{bad-json"));
    }

    @Test
    @DisplayName("Loại trừ INSTANT khỏi lương 3P, bảng kê đối soát COD, và đồng bộ allTimeCompanyCash = 20% hoa hồng")
    void exclusionsAndAllTimeCompanyCashSync() {
        // 1. 3P Payroll excludes pure ROLE_INSTANT_DRIVER
        when(userRepository.findAll()).thenReturn(List.of(driver));
        List<PayrollRecordResponse> payrolls = payrollService.generateMonthlyPayroll(
                GeneratePayrollRequest.builder().month(12).year(2026).build(), null);
        assertTrue(payrolls.isEmpty());

        // 2. Reconciliation excludes INSTANT orders
        Order instantDelivered = Order.builder()
                .id(301L).trackingCode("RKP_INST_301").merchantId(50L).serviceType("INSTANT")
                .currentStatus("DELIVERED").isReconciled(false).totalFee(BigDecimal.valueOf(50000)).build();
        when(userRepository.findById(50L)).thenReturn(Optional.of(merchantUser));
        when(orderRepository.findByMerchantIdAndCurrentStatusAndIsReconciledFalse(50L, "DELIVERED"))
                .thenReturn(List.of(instantDelivered));

        CreateReconciliationRequest recReq = new CreateReconciliationRequest();
        recReq.setMerchantId(50L);
        assertThrows(IllegalStateException.class, () -> billingService.createReconciliationSheet(recReq, 50L));

        // 3. INSTANT order creation by ROLE_ADMIN allowed; validates paymentMethod and sets SEARCHING
        when(userRepository.findById(1L)).thenReturn(Optional.of(adminUser));
        when(orderRepository.existsByTrackingCode(anyString())).thenReturn(false);
        when(instantPricingService.calculateInstantQuote(any())).thenReturn(InstantQuoteResponse.builder()
                .distanceKm(4.0).baseAmount(BigDecimal.valueOf(20000)).surgeAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.valueOf(20000)).codFee(BigDecimal.ZERO).insuranceFee(BigDecimal.ZERO)
                .totalFee(BigDecimal.valueOf(20000)).driverCommissionAmount(BigDecimal.valueOf(4000)).build());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(401L);
            return o;
        });

        CreateOrderRequest instantReq = CreateOrderRequest.builder()
                .senderName("Admin").senderPhone("0900").senderAddress("Hà Nội").senderProvinceId(1)
                .receiverName("Khách").receiverPhone("0911").receiverAddress("Cầu Giấy").receiverProvinceId(1)
                .receiverWardName("Dịch Vọng").itemName("Tài liệu").actualWeightGram(200)
                .serviceType("INSTANT").distanceKm(4.0).paymentMethod("WALLET").build();
        OrderResponse created = orderService.createOrder(instantReq, 1L);
        assertEquals("SEARCHING", created.getInstantDispatchStatus());
        assertEquals("WALLET", created.getPaymentMethod());
        assertEquals(0, BigDecimal.valueOf(4000).compareTo(created.getDriverCommissionAmount()));
        assertNull(created.getAssignedShipperId());

        // 4. allTimeCompanyCash reflects instant commission revenue returned by OrderRepository
        when(orderRepository.sumCompletedCodInPeriod(any(), any())).thenReturn(BigDecimal.ZERO);
        when(orderRepository.sumCompletedOrdersRevenueInPeriod(any(), any())).thenReturn(BigDecimal.valueOf(10000));
        when(orderRepository.sumDeliveredMerchantPayableInPeriod(any(), any())).thenReturn(BigDecimal.ZERO);
        when(voucherRepository.sumApprovedOperationalPayments(any(), any())).thenReturn(BigDecimal.ZERO);
        when(voucherRepository.sumApprovedReceipts(any(), any())).thenReturn(BigDecimal.ZERO);
        when(payrollRecordRepository.sumPaidSalariesInPeriod(anyInt(), anyInt(), anyInt(), anyInt())).thenReturn(BigDecimal.ZERO);
        when(orderRepository.sumAllTimeCompletedRevenue()).thenReturn(BigDecimal.valueOf(10000));
        when(orderRepository.sumAllTimeDeliveredCod()).thenReturn(BigDecimal.ZERO);
        when(sheetRepository.sumAllTimePaidReconciliations()).thenReturn(BigDecimal.ZERO);
        when(walletRepository.sumAllHoldingCod()).thenReturn(BigDecimal.ZERO);
        when(walletRepository.sumMerchantCodAvailableBalance()).thenReturn(BigDecimal.ZERO);
        when(voucherRepository.sumAllTimeApprovedOperationalPayments()).thenReturn(BigDecimal.ZERO);
        when(voucherRepository.sumAllTimeApprovedReceipts()).thenReturn(BigDecimal.ZERO);
        when(payrollRecordRepository.sumAllTimePaidSalaries()).thenReturn(BigDecimal.ZERO);

        AccountantDashboardResponse dash = payrollService.getAccountantDashboard(LocalDate.now(), LocalDate.now(), null);
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(dash.getAllTimeCompanyCash()));
        assertEquals(0, BigDecimal.valueOf(10000).compareTo(dash.getCompanyEquityCash()));
    }

    @Test
    @DisplayName("Regression (Gate 2): OrderServiceImpl gửi đúng payload InternalOrderDto (senderLat/Lng, receiverLat/Lng, senderName, receiverName) tới go-dispatch")
    @SuppressWarnings("unchecked")
    void triggerGoDispatchAsync_SendsExactInternalOrderDtoContract() throws Exception {
        RestTemplate mockRestTemplate = mock(RestTemplate.class);
        ReflectionTestUtils.setField(orderService, "restTemplate", mockRestTemplate);
        ReflectionTestUtils.setField(orderService, "goDispatchUrl", "http://go-dispatch:8085");
        ReflectionTestUtils.setField(orderService, "internalSecret", "secret-gate-2");

        when(userRepository.findById(50L)).thenReturn(Optional.of(merchantUser));
        when(orderRepository.existsByTrackingCode(anyString())).thenReturn(false);
        when(instantPricingService.calculateInstantQuote(any())).thenReturn(InstantQuoteResponse.builder()
                .distanceKm(5.0).baseAmount(BigDecimal.valueOf(25000)).surgeAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.valueOf(25000)).codFee(BigDecimal.ZERO).insuranceFee(BigDecimal.ZERO)
                .totalFee(BigDecimal.valueOf(25000)).driverCommissionAmount(BigDecimal.valueOf(5000)).build());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(505L);
            return o;
        });
        when(mockRestTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok("{\"status\":\"ok\"}"));

        CreateOrderRequest req = CreateOrderRequest.builder()
                .senderName("Shop Hà Nội").senderPhone("0912345678").senderAddress("10 Duy Tân")
                .senderProvinceId(1).senderLat(21.031).senderLng(105.782)
                .receiverName("Anh Minh").receiverPhone("0987654321").receiverAddress("20 Nguyễn Trãi")
                .receiverProvinceId(1).receiverWardName("Thượng Đình").receiverLat(20.998).receiverLng(105.812)
                .itemName("Hộp quà").actualWeightGram(500)
                .serviceType("INSTANT").distanceKm(5.0).paymentMethod("ONLINE").build();

        orderService.createOrder(req, 50L);

        ArgumentCaptor<HttpEntity<InternalOrderDto>> entityCaptor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(mockRestTemplate, timeout(3000)).postForEntity(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/orders"),
                entityCaptor.capture(),
                eq(String.class));

        HttpEntity<InternalOrderDto> capturedEntity = entityCaptor.getValue();
        assertEquals("secret-gate-2", capturedEntity.getHeaders().getFirst("X-Internal-Secret"));

        InternalOrderDto body = capturedEntity.getBody();
        assertNotNull(body);
        assertEquals(505L, body.getOrderId());
        assertEquals("INSTANT", body.getServiceType());
        assertEquals("Shop Hà Nội", body.getSenderName());
        assertEquals("0912345678", body.getSenderPhone());
        assertEquals("10 Duy Tân", body.getSenderAddress());
        assertEquals(21.031, body.getSenderLat());
        assertEquals(105.782, body.getSenderLng());
        assertEquals("Anh Minh", body.getReceiverName());
        assertEquals("0987654321", body.getReceiverPhone());
        assertEquals("20 Nguyễn Trãi", body.getReceiverAddress());
        assertEquals(20.998, body.getReceiverLat());
        assertEquals(105.812, body.getReceiverLng());
        assertEquals("SEARCHING", body.getInstantDispatchStatus());
        assertEquals("CREATED", body.getCurrentStatus());
        assertEquals(0, BigDecimal.valueOf(25000).compareTo(body.getShippingFee()));
        assertEquals(0, BigDecimal.valueOf(5000).compareTo(body.getDriverCommissionAmount()));

        String serializedJson = new ObjectMapper().writeValueAsString(body);
        assertTrue(serializedJson.contains("\"senderLat\""));
        assertTrue(serializedJson.contains("\"receiverLng\""));
        assertFalse(serializedJson.contains("\"pickupLat\""));
        assertFalse(serializedJson.contains("\"dropoffLat\""));
    }

    @Test
    @DisplayName("Regression (Gate 2): BillingServiceImpl.requestWithdrawal chặn số tiền <= 0 (0 và -10000) ở tầng service")
    void requestWithdrawal_RejectsZeroAndNegativeAmountsAtServiceLayer() {
        WithdrawalRequest zeroReq = WithdrawalRequest.builder().amount(BigDecimal.ZERO).build();
        WithdrawalRequest negativeReq = WithdrawalRequest.builder().amount(BigDecimal.valueOf(-10000)).build();
        WithdrawalRequest nullAmountReq = WithdrawalRequest.builder().amount(null).build();

        assertThrows(IllegalArgumentException.class, () -> billingService.requestWithdrawal(zeroReq, 12L));
        assertThrows(IllegalArgumentException.class, () -> billingService.requestWithdrawal(negativeReq, 12L));
        assertThrows(IllegalArgumentException.class, () -> billingService.requestWithdrawal(nullAmountReq, 12L));
        assertThrows(IllegalArgumentException.class, () -> billingService.requestWithdrawal(null, 12L));

        verify(walletRepository, never()).findByMerchantIdForUpdate(anyLong());
        verify(walletRepository, never()).save(any());
    }

    @Test
    @DisplayName("Regression (Gate 2): OrderRepository.sumAllTimeDeliveredCod loại trừ đơn INSTANT khỏi tổng COD chưa đối soát")
    void orderRepository_SumAllTimeDeliveredCodExcludesInstantOrders() throws NoSuchMethodException {
        Query queryAnn = OrderRepository.class.getMethod("sumAllTimeDeliveredCod").getAnnotation(Query.class);
        assertNotNull(queryAnn);
        String jpql = queryAnn.value();
        assertTrue(jpql.contains("serviceType"), "JPQL must filter out INSTANT serviceType: " + jpql);
        assertTrue(jpql.contains("INSTANT"), "JPQL must explicitly exclude INSTANT orders: " + jpql);
    }
}
