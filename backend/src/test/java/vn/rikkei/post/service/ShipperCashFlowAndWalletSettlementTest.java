package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.payos.PayOS;
import vn.rikkei.post.dto.billing.CreateReconciliationRequest;
import vn.rikkei.post.dto.billing.ReconciliationSheetResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.shipper.CashReconciliationResponse;
import vn.rikkei.post.dto.shipper.CompleteDeliveryRequest;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.ReconciliationSheet;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.WalletTransaction;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.BillingServiceImpl;
import vn.rikkei.post.service.impl.ShipperServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ShipperCashFlowAndWalletSettlementTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private ShipperAssignmentRepository assignmentRepository;
    @Mock private UserRepository userRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private EmailService emailService;
    @Mock private ShipperCashSubmissionRepository cashSubmissionRepository;
    @Mock private PayOS payOS;
    @Mock private RedisService redisService;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private WalletTransactionRepository transactionRepository;
    @Mock private ReconciliationSheetRepository sheetRepository;
    @Mock private ReconciliationItemRepository itemRepository;

    private ShipperServiceImpl shipperService;
    private BillingServiceImpl billingService;

    private User shipper;
    private User merchant;

    @BeforeEach
    void setUp() {
        shipperService = new ShipperServiceImpl(
                orderRepository, trackingLogRepository, assignmentRepository,
                userRepository, warehouseRepository, webSocketNotificationService,
                emailService, cashSubmissionRepository, payOS, redisService,
                walletRepository, transactionRepository
        );
        billingService = new BillingServiceImpl(
                walletRepository, sheetRepository, itemRepository, transactionRepository,
                orderRepository, userRepository, emailService, webSocketNotificationService
        );

        Role shipperRole = Role.builder().roleName("ROLE_SHIPPER").build();
        shipper = User.builder()
                .id(10L)
                .username("shipper10")
                .fullName("Nguyễn Văn Bưu Tá")
                .phoneNumber("0901234567")
                .roles(Set.of(shipperRole))
                .build();

        merchant = User.builder()
                .id(50L)
                .username("shop50")
                .fullName("Shop Thời Trang 50")
                .phoneNumber("0988111222")
                .build();
    }

    @Test
    @DisplayName("Đơn 0 COD + Shop trả ship: chưa xác nhận thu tiền ship của Shop thì chặn quét lấy hàng")
    void scanPickup_ZeroCodSenderPays_WithoutConfirm_ThrowsAlert() {
        Order order = Order.builder()
                .id(1L)
                .trackingCode("RKP001")
                .merchantId(merchant.getId())
                .currentStatus("CREATED")
                .codAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.valueOf(35000))
                .totalFee(BigDecimal.valueOf(35000))
                .paymentParty("SENDER")
                .pickupType("DOOR_PICKUP")
                .build();

        when(orderRepository.findByTrackingCode("RKP001")).thenReturn(Optional.of(order));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));

        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> shipperService.scanPickupOrder(shipper.getId(), "RKP001", false));
        assertTrue(ex.getMessage().contains("thu"), "Phải cảnh báo yêu cầu thu tiền ship của Shop");
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Đơn 0 COD + Shop trả ship: xác nhận thu tiền ship lúc quét lấy hàng -> cộng vào tiền thu trong ngày của shipper ngay cả sau khi nhập kho")
    void scanPickup_ZeroCodSenderPays_Confirmed_AddsToShipperDailyCashEvenAfterInbound() {
        Order order = Order.builder()
                .id(2L)
                .trackingCode("RKP002")
                .merchantId(merchant.getId())
                .currentStatus("CREATED")
                .codAmount(BigDecimal.ZERO)
                .shippingFee(BigDecimal.valueOf(35000))
                .totalFee(BigDecimal.valueOf(35000))
                .paymentParty("SENDER")
                .pickupType("DOOR_PICKUP")
                .build();

        when(orderRepository.findByTrackingCode("RKP002")).thenReturn(Optional.of(order));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.findByTrackingCode("RKP002")).thenReturn(Optional.empty());

        OrderResponse res = shipperService.scanPickupOrder(shipper.getId(), "RKP002", true);
        assertEquals("PICKED_UP", res.getCurrentStatus());
        assertTrue(Boolean.TRUE.equals(order.getIsPickupFeeCollected()));
        assertEquals(shipper.getId(), order.getPickupFeeCollectedByShipperId());
        assertNotNull(order.getPickupFeeCollectedAt());

        // Mô phỏng đơn đã được nhập kho -> assignedShipperId bị reset về null và giao bởi shipper khác
        order.setCurrentStatus("AT_SORTING_HUB");
        order.setAssignedShipperId(null);

        when(orderRepository.findByAssignedShipperId(shipper.getId())).thenReturn(List.of());
        when(orderRepository.findByPickupFeeCollectedByShipperId(shipper.getId())).thenReturn(List.of(order));

        LocalDate today = LocalDate.now();
        Map<String, Object> summary = shipperService.getShipperSummary(shipper.getId(), shipper.getId(), today, today);
        assertEquals(0, new BigDecimal("35000").compareTo((BigDecimal) summary.get("totalFeeFromShopPickup")));
        assertEquals(0, new BigDecimal("35000").compareTo((BigDecimal) summary.get("totalCollected")));

        CashReconciliationResponse cashRec = shipperService.getCashReconciliation(shipper.getId(), shipper.getId(), today, today);
        assertEquals(0, new BigDecimal("35000").compareTo(cashRec.getTotalCashToSubmit()));
    }

    @Test
    @DisplayName("Hoàn thành đơn có thu tiền khách: bắt buộc xác nhận shipper đã thu tiền hàng/ship trước khi DELIVERED")
    void completeDelivery_WithCollectibleCash_NotConfirmed_Throws() {
        Order order = Order.builder()
                .id(3L)
                .trackingCode("RKP003")
                .merchantId(merchant.getId())
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(500000))
                .shippingFee(BigDecimal.valueOf(30000))
                .totalFee(BigDecimal.valueOf(30000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipper.getId())
                .build();

        when(orderRepository.findByTrackingCode("RKP003")).thenReturn(Optional.of(order));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));

        CompleteDeliveryRequest req = CompleteDeliveryRequest.builder()
                .trackingCode("RKP003")
                .paymentMethod("CASH")
                .cashCollectedConfirmed(false)
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipper.getId(), req));
        assertTrue(ex.getMessage().contains("xác nhận"));
        verify(orderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Đơn có COD + Shop trả ship (SENDER): khi giao thành công cộng (COD - tiền ship) vào ví Shop, shipper thu đúng COD")
    void completeDelivery_WithCod_SenderPays_DeductsShippingFeeFromShopCredit() {
        Order order = Order.builder()
                .id(4L)
                .trackingCode("RKP004")
                .merchantId(merchant.getId())
                .receiverName("Anh Tuấn")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(500000))
                .shippingFee(BigDecimal.valueOf(30000))
                .codFee(BigDecimal.valueOf(5000))
                .totalFee(BigDecimal.valueOf(35000))
                .paymentParty("SENDER")
                .assignedShipperId(shipper.getId())
                .build();

        MerchantWallet wallet = MerchantWallet.builder()
                .id(9L)
                .merchantId(merchant.getId())
                .availableBalance(BigDecimal.valueOf(100000))
                .holdingCodBalance(BigDecimal.ZERO)
                .totalWithdrawn(BigDecimal.ZERO)
                .bankName("MB")
                .bankAccountNumber("1234")
                .bankAccountHolder("Shop 50")
                .build();

        when(orderRepository.findByTrackingCode("RKP004")).thenReturn(Optional.of(order));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));
        when(userRepository.findById(merchant.getId())).thenReturn(Optional.of(merchant));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.findByTrackingCode("RKP004")).thenReturn(Optional.empty());
        when(walletRepository.findByMerchantId(merchant.getId())).thenReturn(Optional.of(wallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("RKP004", "COD_DELIVERY_SETTLEMENT"))
                .thenReturn(false);

        CompleteDeliveryRequest req = CompleteDeliveryRequest.builder()
                .trackingCode("RKP004")
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .build();

        OrderResponse res = shipperService.completeDelivery(shipper.getId(), req);
        assertEquals("DELIVERED", res.getCurrentStatus());
        assertTrue(Boolean.TRUE.equals(order.getIsReconciled()));

        // Shop nhận: 100.000 + (500.000 - 35.000) = 565.000 đ
        assertEquals(0, new BigDecimal("565000").compareTo(wallet.getAvailableBalance()));

        ArgumentCaptor<WalletTransaction> txCaptor = ArgumentCaptor.forClass(WalletTransaction.class);
        verify(transactionRepository).save(txCaptor.capture());
        assertEquals(0, new BigDecimal("465000").compareTo(txCaptor.getValue().getAmount()));

        // Shipper thu từ khách = đúng 500.000 đ COD
        when(orderRepository.findByAssignedShipperId(shipper.getId())).thenReturn(List.of(order));
        when(orderRepository.findByPickupFeeCollectedByShipperId(shipper.getId())).thenReturn(List.of());
        LocalDate today = LocalDate.now();
        Map<String, Object> summary = shipperService.getShipperSummary(shipper.getId(), shipper.getId(), today, today);
        assertEquals(0, new BigDecimal("500000").compareTo((BigDecimal) summary.get("totalCollected")));
    }

    @Test
    @DisplayName("Đơn có COD + Khách nhận trả ship (RECEIVER): shipper thu (COD + tiền ship), ví Shop nhận nguyên COD không bị trừ")
    void completeDelivery_WithCod_ReceiverPays_KeepsFullCodForShopAndAddsShippingToShipperCash() {
        Order order = Order.builder()
                .id(5L)
                .trackingCode("RKP005")
                .merchantId(merchant.getId())
                .receiverName("Chị Lan")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(500000))
                .shippingFee(BigDecimal.valueOf(30000))
                .codFee(BigDecimal.valueOf(5000))
                .totalFee(BigDecimal.valueOf(35000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipper.getId())
                .build();

        MerchantWallet wallet = MerchantWallet.builder()
                .id(9L)
                .merchantId(merchant.getId())
                .availableBalance(BigDecimal.ZERO)
                .holdingCodBalance(BigDecimal.ZERO)
                .totalWithdrawn(BigDecimal.ZERO)
                .bankName("MB")
                .bankAccountNumber("1234")
                .bankAccountHolder("Shop 50")
                .build();

        when(orderRepository.findByTrackingCode("RKP005")).thenReturn(Optional.of(order));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));
        when(userRepository.findById(merchant.getId())).thenReturn(Optional.of(merchant));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.findByTrackingCode("RKP005")).thenReturn(Optional.empty());
        when(walletRepository.findByMerchantId(merchant.getId())).thenReturn(Optional.of(wallet));
        when(walletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType("RKP005", "COD_DELIVERY_SETTLEMENT"))
                .thenReturn(false);

        CompleteDeliveryRequest req = CompleteDeliveryRequest.builder()
                .trackingCode("RKP005")
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .build();

        shipperService.completeDelivery(shipper.getId(), req);

        // Ví Shop giữ nguyên 500.000 đ COD, KHÔNG bị trừ 35.000 đ ship
        assertEquals(0, new BigDecimal("500000").compareTo(wallet.getAvailableBalance()));

        // Shipper thu từ khách = 500.000 + 35.000 = 535.000 đ
        when(orderRepository.findByAssignedShipperId(shipper.getId())).thenReturn(List.of(order));
        when(orderRepository.findByPickupFeeCollectedByShipperId(shipper.getId())).thenReturn(List.of());
        LocalDate today = LocalDate.now();
        Map<String, Object> summary = shipperService.getShipperSummary(shipper.getId(), shipper.getId(), today, today);
        assertEquals(0, new BigDecimal("500000").compareTo((BigDecimal) summary.get("totalCodCollected")));
        assertEquals(0, new BigDecimal("35000").compareTo((BigDecimal) summary.get("totalFeeFromReceiver")));
        assertEquals(0, new BigDecimal("535000").compareTo((BigDecimal) summary.get("totalCollected")));
    }

    @Test
    @DisplayName("Bảng kê đối soát thủ công: không trừ cước với đơn RECEIVER, trừ totalFee với đơn SENDER chưa trả lúc lấy")
    void reconciliationSheet_RespectsPaymentPartyAndPickupFeeCollected() {
        Order senderCodOrder = Order.builder()
                .id(6L).trackingCode("RKP006").merchantId(merchant.getId()).currentStatus("DELIVERED")
                .codAmount(BigDecimal.valueOf(300000)).shippingFee(BigDecimal.valueOf(25000))
                .insuranceFee(BigDecimal.ZERO).totalFee(BigDecimal.valueOf(28000))
                .paymentParty("SENDER").isPickupFeeCollected(false).isReconciled(false)
                .deliveredAt(LocalDateTime.now()).build();
        Order receiverCodOrder = Order.builder()
                .id(7L).trackingCode("RKP007").merchantId(merchant.getId()).currentStatus("DELIVERED")
                .codAmount(BigDecimal.valueOf(300000)).shippingFee(BigDecimal.valueOf(25000))
                .insuranceFee(BigDecimal.ZERO).totalFee(BigDecimal.valueOf(28000))
                .paymentParty("RECEIVER").isPickupFeeCollected(false).isReconciled(false)
                .deliveredAt(LocalDateTime.now()).build();

        MerchantWallet wallet = MerchantWallet.builder()
                .id(9L).merchantId(merchant.getId()).availableBalance(BigDecimal.ZERO)
                .holdingCodBalance(BigDecimal.ZERO).totalWithdrawn(BigDecimal.ZERO)
                .bankName("MB").bankAccountNumber("1234").bankAccountHolder("Shop 50").build();

        when(userRepository.findById(merchant.getId())).thenReturn(Optional.of(merchant));
        when(orderRepository.findByMerchantIdAndCurrentStatusAndIsReconciledFalse(merchant.getId(), "DELIVERED"))
                .thenReturn(List.of(senderCodOrder, receiverCodOrder));
        when(sheetRepository.save(any(ReconciliationSheet.class))).thenAnswer(inv -> {
            ReconciliationSheet s = inv.getArgument(0);
            s.setId(100L);
            return s;
        });
        when(walletRepository.findByMerchantId(merchant.getId())).thenReturn(Optional.of(wallet));

        CreateReconciliationRequest req = new CreateReconciliationRequest();
        req.setMerchantId(merchant.getId());
        ReconciliationSheetResponse sheetRes = billingService.createReconciliationSheet(req, merchant.getId());

        // Tổng COD = 600.000; chỉ trừ 28.000 của RKP006 (SENDER) => netPayout = 572.000
        assertEquals(0, new BigDecimal("572000").compareTo(sheetRes.getNetPayout()));
    }
}
