package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.shipper.CompleteDeliveryRequest;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.ShipperServiceImpl;
import vn.payos.PayOS;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ShipperServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderTrackingLogRepository trackingLogRepository;

    @Mock
    private ShipperAssignmentRepository assignmentRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private WarehouseRepository warehouseRepository;

    @Mock
    private WebSocketNotificationService webSocketNotificationService;

    @Mock
    private EmailService emailService;

    @Mock
    private ShipperCashSubmissionRepository cashSubmissionRepository;

    @Mock
    private PayOS payOS;

    @Mock
    private RedisService redisService;

    @Mock
    private MerchantWalletRepository walletRepository;

    @Mock
    private WalletTransactionRepository transactionRepository;

    private ShipperService shipperService;

    @BeforeEach
    void setUp() {
        shipperService = new ShipperServiceImpl(
                orderRepository,
                trackingLogRepository,
                assignmentRepository,
                userRepository,
                warehouseRepository,
                webSocketNotificationService,
                emailService,
                cashSubmissionRepository,
                payOS,
                redisService,
                walletRepository,
                transactionRepository
        );
    }

    @Test
    @DisplayName("Quét lấy hàng thành công không bị StackOverflowError và có evict cache")
    void testScanPickupOrder_Success_NoStackOverflow() {
        String trackingCode = "RKP123456789";
        Long shipperId = 5L;

        Role shipperRole = Role.builder().roleName("ROLE_SHIPPER").build();
        User shipper = User.builder()
                .id(shipperId)
                .username("shipper1")
                .fullName("Trần Bưu Tá")
                .phoneNumber("0988777666")
                .roles(Set.of(shipperRole))
                .build();

        Order order = Order.builder()
                .id(100L)
                .trackingCode(trackingCode)
                .currentStatus("CREATED")
                .codAmount(BigDecimal.valueOf(250000))
                .senderName("Shop Thời Trang")
                .senderPhone("0912345678")
                .senderAddress("123 Cầu Giấy")
                .build();

        when(orderRepository.findByTrackingCode(trackingCode)).thenReturn(Optional.of(order));
        when(userRepository.findById(shipperId)).thenReturn(Optional.of(shipper));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(assignmentRepository.findByTrackingCode(trackingCode)).thenReturn(Optional.empty());

        OrderResponse response = shipperService.scanPickupOrder(shipperId, trackingCode);

        assertNotNull(response);
        assertEquals(trackingCode, response.getTrackingCode());
        assertEquals("PICKED_UP", response.getCurrentStatus());
        assertEquals("Trần Bưu Tá", response.getAssignedShipperName());

        // Kiểm tra orderRepository.save được gọi đúng 1 lần
        verify(orderRepository, times(1)).save(any(Order.class));

        // Kiểm tra redisService.evictOrderCache được gọi
        verify(redisService, times(1)).evictOrderCache(trackingCode);
    }

    @Test
    @DisplayName("Đơn bật requireOtp = true (dù COD < 2.000.000 đ) bắt buộc phải nhập đúng OTP 6 số khi giao thành công")
    void testCompleteDelivery_RequireOtpTrue_RejectsEmptyOrInvalidOtpEvenForLowCod() {
        String trackingCode = "RKP999888777";
        Long shipperId = 5L;

        Role shipperRole = Role.builder().roleName("ROLE_SHIPPER").build();
        User shipper = User.builder()
                .id(shipperId)
                .username("shipper1")
                .fullName("Trần Bưu Tá")
                .phoneNumber("0988777666")
                .roles(Set.of(shipperRole))
                .build();

        Order order = Order.builder()
                .id(200L)
                .trackingCode(trackingCode)
                .merchantId(99L)
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(150_000))
                .itemValue(BigDecimal.valueOf(150_000))
                .totalFee(BigDecimal.valueOf(22_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(true)
                .deliveryOtp("482910")
                .receiverName("Nguyễn Văn Bom")
                .receiverAddress("10 Láng Hạ")
                .build();

        when(orderRepository.findByTrackingCode(trackingCode)).thenReturn(Optional.of(order));
        when(userRepository.findById(shipperId)).thenReturn(Optional.of(shipper));

        CompleteDeliveryRequest emptyOtpReq = CompleteDeliveryRequest.builder()
                .trackingCode(trackingCode)
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("")
                .build();

        IllegalArgumentException emptyEx = assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipperId, emptyOtpReq));
        assertTrue(emptyEx.getMessage().contains("OTP"));
        assertFalse(emptyEx.getMessage().contains("2.000.000"),
                "Thông báo lỗi khi bật requireOtp cho đơn COD thấp không được ghi nhầm là đơn > 2.000.000 đ");

        CompleteDeliveryRequest shortOtpReq = CompleteDeliveryRequest.builder()
                .trackingCode(trackingCode)
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("123")
                .build();
        assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipperId, shortOtpReq));

        CompleteDeliveryRequest mismatchOtpReq = CompleteDeliveryRequest.builder()
                .trackingCode(trackingCode)
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("999999")
                .build();
        assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipperId, mismatchOtpReq));

        verify(orderRepository, never()).save(any(Order.class));

        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(assignmentRepository.findByTrackingCode(trackingCode)).thenReturn(Optional.empty());
        when(walletRepository.findByMerchantId(99L)).thenReturn(Optional.empty());
        when(walletRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.existsByReferenceCodeAndTransactionType(trackingCode, "COD_DELIVERY_SETTLEMENT"))
                .thenReturn(false);

        CompleteDeliveryRequest validOtpReq = CompleteDeliveryRequest.builder()
                .trackingCode(trackingCode)
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("482910")
                .build();

        OrderResponse res = shipperService.completeDelivery(shipperId, validOtpReq);
        assertEquals("DELIVERED", res.getCurrentStatus());
        assertTrue(Boolean.TRUE.equals(res.getRequireOtp()));
    }

    @Test
    @DisplayName("Chặn hoàn tất giao hàng nếu deliveryOtp chưa được kích hoạt (null) dù nhập chuỗi 6 số bất kỳ")
    void testCompleteDelivery_RejectsWhenDeliveryOtpIsNullEvenWithSixDigitInput() {
        String trackingCode = "RKP777666555";
        Long shipperId = 5L;

        User shipper = User.builder()
                .id(shipperId)
                .username("shipper1")
                .fullName("Trần Bưu Tá")
                .roles(Set.of(Role.builder().roleName("ROLE_SHIPPER").build()))
                .build();

        Order requireOtpNoCodeOrder = Order.builder()
                .id(201L)
                .trackingCode(trackingCode)
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(150_000))
                .itemValue(BigDecimal.valueOf(150_000))
                .totalFee(BigDecimal.valueOf(22_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(true)
                .deliveryOtp(null)
                .build();

        when(orderRepository.findByTrackingCode(trackingCode)).thenReturn(Optional.of(requireOtpNoCodeOrder));
        when(userRepository.findById(shipperId)).thenReturn(Optional.of(shipper));

        CompleteDeliveryRequest bypassAttemptReq = CompleteDeliveryRequest.builder()
                .trackingCode(trackingCode)
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("000000")
                .build();

        IllegalArgumentException ex1 = assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipperId, bypassAttemptReq));
        assertTrue(ex1.getMessage().contains("Gửi mã OTP"));

        Order highValueNoCodeOrder = Order.builder()
                .id(202L)
                .trackingCode("RKP888777666")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(2_500_000))
                .itemValue(BigDecimal.valueOf(2_500_000))
                .totalFee(BigDecimal.valueOf(30_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(false)
                .deliveryOtp(null)
                .build();
        when(orderRepository.findByTrackingCode("RKP888777666")).thenReturn(Optional.of(highValueNoCodeOrder));

        CompleteDeliveryRequest highValBypassReq = CompleteDeliveryRequest.builder()
                .trackingCode("RKP888777666")
                .paymentMethod("CASH")
                .cashCollectedConfirmed(true)
                .otpCode("000000")
                .build();
        IllegalArgumentException ex2 = assertThrows(IllegalArgumentException.class,
                () -> shipperService.completeDelivery(shipperId, highValBypassReq));
        assertTrue(ex2.getMessage().contains("Gửi mã OTP"));

        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    @DisplayName("Chặn updateDeliveryStatus chuyển thẳng sang DELIVERED khi đơn bật requireOtp hoặc giá trị cao")
    void testUpdateDeliveryStatus_RejectsDirectDeliveredWhenRequireOtpOrHighValue() {
        Long shipperId = 5L;
        User shipper = User.builder()
                .id(shipperId)
                .username("shipper1")
                .fullName("Trần Bưu Tá")
                .roles(Set.of(Role.builder().roleName("ROLE_SHIPPER").build()))
                .build();
        when(userRepository.findById(shipperId)).thenReturn(Optional.of(shipper));

        Order requireOtpOrder = Order.builder()
                .id(203L)
                .trackingCode("RKP111222333")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(150_000))
                .itemValue(BigDecimal.valueOf(150_000))
                .totalFee(BigDecimal.valueOf(22_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(true)
                .build();
        when(orderRepository.findByTrackingCode("RKP111222333")).thenReturn(Optional.of(requireOtpOrder));

        IllegalArgumentException ex1 = assertThrows(IllegalArgumentException.class,
                () -> shipperService.updateDeliveryStatus(shipperId, "RKP111222333", "DELIVERED", null, true));
        assertTrue(ex1.getMessage().contains("OTP"));

        Order highValueOrder = Order.builder()
                .id(204L)
                .trackingCode("RKP444555666")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(2_500_000))
                .itemValue(BigDecimal.valueOf(2_500_000))
                .totalFee(BigDecimal.valueOf(30_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(false)
                .build();
        when(orderRepository.findByTrackingCode("RKP444555666")).thenReturn(Optional.of(highValueOrder));

        IllegalArgumentException ex2 = assertThrows(IllegalArgumentException.class,
                () -> shipperService.updateDeliveryStatus(shipperId, "RKP444555666", "DELIVERED", null, true));
        assertTrue(ex2.getMessage().contains("OTP"));

        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    @DisplayName("Chặn bypass OTP/xác nhận thu tiền khi status có khoảng trắng bao quanh hoặc chữ thường như ' DELIVERED '")
    void testUpdateDeliveryStatus_RejectsWhitespacePaddedDeliveredBypassAttempt() {
        Long shipperId = 5L;
        User shipper = User.builder()
                .id(shipperId)
                .username("shipper1")
                .fullName("Trần Bưu Tá")
                .roles(Set.of(Role.builder().roleName("ROLE_SHIPPER").build()))
                .build();
        when(userRepository.findById(shipperId)).thenReturn(Optional.of(shipper));

        Order requireOtpOrder = Order.builder()
                .id(205L)
                .trackingCode("RKP555666777")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(150_000))
                .itemValue(BigDecimal.valueOf(150_000))
                .totalFee(BigDecimal.valueOf(22_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(true)
                .build();
        when(orderRepository.findByTrackingCode("RKP555666777")).thenReturn(Optional.of(requireOtpOrder));

        IllegalArgumentException otpEx = assertThrows(IllegalArgumentException.class,
                () -> shipperService.updateDeliveryStatus(shipperId, "RKP555666777", " DELIVERED ", null, true));
        assertTrue(otpEx.getMessage().contains("OTP"));

        Order highValueOrder = Order.builder()
                .id(206L)
                .trackingCode("RKP555666778")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(2_500_000))
                .itemValue(BigDecimal.valueOf(2_500_000))
                .totalFee(BigDecimal.valueOf(30_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(false)
                .build();
        when(orderRepository.findByTrackingCode("RKP555666778")).thenReturn(Optional.of(highValueOrder));

        IllegalArgumentException highValEx = assertThrows(IllegalArgumentException.class,
                () -> shipperService.updateDeliveryStatus(shipperId, "RKP555666778", " delivered ", null, true));
        assertTrue(highValEx.getMessage().contains("OTP"));

        Order codUnconfirmedOrder = Order.builder()
                .id(207L)
                .trackingCode("RKP555666779")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.valueOf(150_000))
                .itemValue(BigDecimal.valueOf(150_000))
                .totalFee(BigDecimal.valueOf(22_000))
                .paymentParty("RECEIVER")
                .assignedShipperId(shipperId)
                .requireOtp(false)
                .build();
        when(orderRepository.findByTrackingCode("RKP555666779")).thenReturn(Optional.of(codUnconfirmedOrder));

        IllegalArgumentException cashEx = assertThrows(IllegalArgumentException.class,
                () -> shipperService.updateDeliveryStatus(shipperId, "RKP555666779", " DELIVERED ", null, false));
        assertTrue(cashEx.getMessage().contains("XÁC NHẬN THU TIỀN"));

        verify(orderRepository, never()).save(any(Order.class));

        Order regularPrepaidOrder = Order.builder()
                .id(208L)
                .trackingCode("RKP555666780")
                .currentStatus("DELIVERING")
                .codAmount(BigDecimal.ZERO)
                .itemValue(BigDecimal.valueOf(100_000))
                .totalFee(BigDecimal.valueOf(20_000))
                .paymentParty("SENDER")
                .assignedShipperId(shipperId)
                .requireOtp(false)
                .build();
        when(orderRepository.findByTrackingCode("RKP555666780")).thenReturn(Optional.of(regularPrepaidOrder));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderResponse normalizedRes = shipperService.updateDeliveryStatus(
                shipperId, "RKP555666780", " delivered ", "Đã giao tận tay", false);
        assertEquals("DELIVERED", normalizedRes.getCurrentStatus());
        assertNotNull(regularPrepaidOrder.getDeliveredAt());
        verify(trackingLogRepository).save(argThat(log ->
                "DELIVERED".equals(log.getStatus())
                        && log.getDescription() != null
                        && log.getDescription().contains("Đã giao tận tay")));
    }
}
