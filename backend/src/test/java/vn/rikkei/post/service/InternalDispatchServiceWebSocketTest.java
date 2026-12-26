package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.entity.*;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.service.impl.InternalDispatchServiceImpl;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InternalDispatchServiceWebSocketTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private EmployeeProfileRepository employeeProfileRepository;
    @Mock
    private MerchantWalletRepository walletRepository;
    @Mock
    private OrderRepository orderRepository;
    @Mock
    private OrderTrackingLogRepository trackingLogRepository;
    @Mock
    private WebSocketNotificationService webSocketNotificationService;

    @InjectMocks
    private InternalDispatchServiceImpl internalDispatchService;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(internalDispatchService, "webSocketNotificationService", webSocketNotificationService);
    }

    @Test
    @DisplayName("Gán tài xế Hỏa tốc phát thông báo WebSocket realtime cho Web/TrackOrderPage")
    void assignDriverToOrder_BroadcastsWebSocketStatusUpdate() {
        User driver = User.builder()
                .id(77L)
                .fullName("Nguyễn Tài Xế")
                .phoneNumber("0901112233")
                .isActive(true)
                .approvalStatus("APPROVED")
                .roles(Set.of(Role.builder().roleName("ROLE_INSTANT_DRIVER").build()))
                .build();
        EmployeeProfile profile = EmployeeProfile.builder()
                .userId(77L)
                .vehiclePlate("29A1-88888")
                .build();
        MerchantWallet wallet = MerchantWallet.builder()
                .merchantId(77L)
                .availableBalance(new BigDecimal("200000"))
                .build();
        Order order = Order.builder()
                .id(901L)
                .trackingCode("RKPINS901")
                .merchantId(12L)
                .serviceType("INSTANT")
                .currentStatus("CREATED")
                .instantDispatchStatus("SEARCHING")
                .shippingFee(new BigDecimal("50000"))
                .build();

        when(orderRepository.findByIdForUpdate(901L)).thenReturn(Optional.of(order));
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(77L), anyList()))
                .thenReturn(false);
        when(userRepository.findById(77L)).thenReturn(Optional.of(driver));
        when(employeeProfileRepository.findByUserId(77L)).thenReturn(Optional.of(profile));
        when(walletRepository.findByMerchantId(77L)).thenReturn(Optional.of(wallet));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trackingLogRepository.save(any(OrderTrackingLog.class))).thenAnswer(inv -> inv.getArgument(0));

        internalDispatchService.assignDriverToOrder(901L, 77L);

        verify(webSocketNotificationService, times(1)).notifyOrderStatusUpdated(
                argThat((OrderResponse res) -> "RKPINS901".equals(res.getTrackingCode())
                        && "ASSIGNED".equals(res.getInstantDispatchStatus())
                        && Long.valueOf(77L).equals(res.getInstantDriverId())),
                eq("SEARCHING"),
                eq("Nguyễn Tài Xế"),
                contains("đã nhận đơn")
        );
    }

    @Test
    @DisplayName("Cập nhật trạng thái PICKED_UP / DELIVERED cho đơn Hỏa tốc phát WebSocket realtime")
    void updateInstantOrderStatus_BroadcastsWebSocketStatusUpdate() {
        Order order = Order.builder()
                .id(902L)
                .trackingCode("RKPINS902")
                .merchantId(12L)
                .serviceType("INSTANT")
                .currentStatus("CREATED")
                .instantDispatchStatus("ASSIGNED")
                .instantDriverId(77L)
                .assignedShipperName("Nguyễn Tài Xế")
                .build();

        when(orderRepository.findByIdForUpdate(902L)).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trackingLogRepository.save(any(OrderTrackingLog.class))).thenAnswer(inv -> inv.getArgument(0));

        InternalOrderStatusRequest req = new InternalOrderStatusRequest();
        req.setDriverId(77L);
        req.setStatus("PICKED_UP");

        internalDispatchService.updateInstantOrderStatus(902L, req);

        verify(webSocketNotificationService, times(1)).notifyOrderStatusUpdated(
                argThat((OrderResponse res) -> "RKPINS902".equals(res.getTrackingCode())
                        && "PICKED_UP".equals(res.getCurrentStatus())
                        && "PICKED_UP".equals(res.getInstantDispatchStatus())),
                eq("ASSIGNED"),
                eq("Nguyễn Tài Xế"),
                anyString()
        );
    }
}
