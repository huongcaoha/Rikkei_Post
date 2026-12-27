package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.complaint.CreateOrderComplaintRequest;
import vn.rikkei.post.dto.complaint.OrderComplaintResponse;
import vn.rikkei.post.dto.complaint.ResolveOrderComplaintRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.entity.EmployeeProfile;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.OrderComplaint;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.EmployeeProfileRepository;
import vn.rikkei.post.repository.MerchantWalletRepository;
import vn.rikkei.post.repository.OrderComplaintRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.OrderTrackingLogRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.security.CustomUserDetails;
import com.cloudinary.Cloudinary;
import vn.rikkei.post.service.CloudinaryUploadService;
import vn.rikkei.post.service.impl.InternalDispatchServiceImpl;
import vn.rikkei.post.service.impl.OrderComplaintServiceImpl;
import vn.rikkei.post.util.DriverCancelLimitUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DriverCancelLimitAndComplaintTest {

    @Mock private UserRepository userRepository;
    @Mock private EmployeeProfileRepository employeeProfileRepository;
    @Mock private MerchantWalletRepository walletRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderTrackingLogRepository trackingLogRepository;
    @Mock private OrderComplaintRepository complaintRepository;

    private InternalDispatchServiceImpl dispatchService;
    private OrderComplaintServiceImpl complaintService;
    private User driver;
    private Order instantOrder;

    @BeforeEach
    void setUp() {
        dispatchService = new InternalDispatchServiceImpl(
                userRepository, employeeProfileRepository, walletRepository, orderRepository, trackingLogRepository);
        complaintService = new OrderComplaintServiceImpl(
                complaintRepository, orderRepository, userRepository, trackingLogRepository);
        ReflectionTestUtils.setField(complaintService, "employeeProfileRepository", employeeProfileRepository);

        Role driverRole = Role.builder().id(8L).roleName("ROLE_INSTANT_DRIVER").build();
        driver = User.builder()
                .id(101L)
                .username("0988777666")
                .fullName("Nguyễn Văn Xế")
                .phoneNumber("0988777666")
                .isActive(true)
                .approvalStatus("APPROVED")
                .driverDailyCancelCount(0)
                .roles(Set.of(driverRole))
                .build();

        instantOrder = Order.builder()
                .id(500L)
                .trackingCode("RKPINSTANT500")
                .merchantId(10L)
                .serviceType("INSTANT")
                .senderName("Shop Hoa")
                .receiverName("Khách A")
                .shippingFee(BigDecimal.valueOf(30000))
                .totalFee(BigDecimal.valueOf(30000))
                .codAmount(BigDecimal.ZERO)
                .paymentParty("SENDER")
                .routingCode("HN-01")
                .currentStatus("CREATED")
                .instantDriverId(101L)
                .instantDispatchStatus("ASSIGNED")
                .driverCancelCount(0)
                .build();
    }

    @Test
    @DisplayName("Hủy đơn lần <= 5: đơn quay về CREATED/SEARCHING, tăng bộ đếm ngày của tài xế")
    void driverCancelRequeuesOrderAndTracksReason() {
        when(orderRepository.findByIdForUpdate(500L)).thenReturn(Optional.of(instantOrder));
        when(userRepository.findById(101L)).thenReturn(Optional.of(driver));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        DriverCancelOrderResponse resp = dispatchService.driverCancelOrder(
                500L, DriverCancelOrderRequest.builder().driverId(101L).reason("Xe hỏng").build());

        assertFalse(resp.isOrderAutoCancelled());
        assertFalse(resp.isDriverLocked());
        assertEquals(1, resp.getDriverDailyCancelCount());
        assertEquals(1, resp.getOrderDriverCancelCount());
        assertEquals("CREATED", instantOrder.getCurrentStatus());
        assertEquals("SEARCHING", instantOrder.getInstantDispatchStatus());
        assertNull(instantOrder.getInstantDriverId());
        assertTrue(instantOrder.getDriverCancelReasons().contains("Xe hỏng"));
    }

    @Test
    @DisplayName("Đơn hàng bị tài xế hủy quá 5 lần (>5, lần thứ 6) -> Tự động hủy đơn và lưu toàn bộ lý do")
    void orderAutoCancelsAfterMoreThanFiveDriverCancellations() {
        instantOrder.setDriverCancelCount(5);
        instantOrder.setDriverCancelReasons("[{\"attempt\":1,\"reason\":\"Xe hỏng\"}]");

        when(orderRepository.findByIdForUpdate(500L)).thenReturn(Optional.of(instantOrder));
        when(userRepository.findById(101L)).thenReturn(Optional.of(driver));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        DriverCancelOrderResponse resp = dispatchService.driverCancelOrder(
                500L, DriverCancelOrderRequest.builder().driverId(101L).reason("Hàng quá nặng 50kg").build());

        assertTrue(resp.isOrderAutoCancelled());
        assertEquals(6, resp.getOrderDriverCancelCount());
        assertEquals("CANCELLED", instantOrder.getCurrentStatus());
        assertEquals("CANCELLED", instantOrder.getInstantDispatchStatus());
        assertTrue(instantOrder.getDriverCancelReasons().contains("Hàng quá nặng 50kg"));
        assertTrue(instantOrder.getDriverCancelReasons().contains("Xe hỏng"));
    }

    @Test
    @DisplayName("Tài xế hủy đơn lần thứ 6 trong ngày -> Khóa đến 00:00 ngày mai và tự mở lại sang ngày mới")
    void sixthDailyDriverCancelLocksUntilMidnightAndAutoUnlocksNextDay() {
        driver.setDriverDailyCancelCount(5);
        driver.setDriverCancelDate(LocalDate.now());

        when(orderRepository.findByIdForUpdate(500L)).thenReturn(Optional.of(instantOrder));
        when(userRepository.findById(101L)).thenReturn(Optional.of(driver));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(employeeProfileRepository.findByUserId(101L)).thenReturn(Optional.empty());

        DriverCancelOrderResponse resp = dispatchService.driverCancelOrder(
                500L, DriverCancelOrderRequest.builder().driverId(101L).reason("Không liên hệ được shop").build());

        assertTrue(resp.isDriverLocked());
        assertEquals(6, resp.getDriverDailyCancelCount());
        assertEquals(LocalDate.now().plusDays(1).atStartOfDay(), driver.getDriverCancelLockedUntil());

        DriverEligibilityResponse blocked = dispatchService.checkDriverEligibility(101L, BigDecimal.valueOf(30000));
        assertFalse(blocked.isEligible());
        assertNotNull(blocked.getDriverCancelLockedUntil());

        // Sang ngày hôm sau (qua 00:00): tự mở khóa và reset đếm hủy về 0
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        LocalDateTime tomorrowMorning = tomorrow.atTime(8, 0);
        boolean unlocked = DriverCancelLimitUtils.syncDailyWindowIfExpired(driver, tomorrow, tomorrowMorning);
        assertTrue(unlocked);
        assertNull(driver.getDriverCancelLockedUntil());
        assertEquals(0, driver.getDriverDailyCancelCount());
        assertFalse(DriverCancelLimitUtils.isDriverLocked(driver, tomorrowMorning));
    }

    @Test
    @DisplayName("Chủ Shop gửi khiếu nại đơn đã hoàn thành và Admin xử lý RESOLVED")
    void merchantCanComplainCompletedOrderAndAdminCanResolve() {
        Order delivered = Order.builder()
                .id(777L)
                .trackingCode("RKPDEL777")
                .merchantId(10L)
                .senderName("Shop A")
                .serviceType("INSTANT")
                .currentStatus("DELIVERED")
                .instantDriverId(101L)
                .assignedShipperName("Tài xế X")
                .assignedShipperPhone("0901234567")
                .build();

        User merchantUserEntity = User.builder()
                .id(10L)
                .username("shop_a")
                .password("pass")
                .fullName("Shop A")
                .phoneNumber("0911")
                .email("shop@a.vn")
                .isActive(true)
                .roles(Set.of(Role.builder().id(2L).roleName("ROLE_MERCHANT").build()))
                .build();
        User adminUserEntity = User.builder()
                .id(1L)
                .username("admin")
                .password("pass")
                .fullName("Admin")
                .phoneNumber("0900")
                .email("admin@rkp.vn")
                .isActive(true)
                .roles(Set.of(Role.builder().id(1L).roleName("ROLE_ADMIN").build()))
                .build();
        CustomUserDetails merchantUser = new CustomUserDetails(merchantUserEntity);
        CustomUserDetails adminUser = new CustomUserDetails(adminUserEntity);

        when(orderRepository.findByTrackingCode("RKPDEL777")).thenReturn(Optional.of(delivered));
        when(complaintRepository.existsByOrderIdAndCategoryAndStatusIn(777L, "OVERCHARGED", List.of("OPEN", "INVESTIGATING")))
                .thenReturn(false);
        when(complaintRepository.save(any(OrderComplaint.class))).thenAnswer(inv -> {
            OrderComplaint c = inv.getArgument(0);
            if (c.getId() == null) c.setId(9001L);
            return c;
        });

        OrderComplaintResponse created = complaintService.createComplaint(
                CreateOrderComplaintRequest.builder()
                        .trackingCode("RKPDEL777")
                        .category("OVERCHARGED")
                        .description("Tài xế thu dư 25.000đ của khách hàng so với tổng cước")
                        .build(),
                merchantUser);

        assertEquals("OPEN", created.getStatus());
        assertEquals("OVERCHARGED", created.getCategory());
        assertEquals(9001L, created.getId());

        OrderComplaint stored = OrderComplaint.builder()
                .id(9001L)
                .orderId(777L)
                .trackingCode("RKPDEL777")
                .merchantId(10L)
                .category("OVERCHARGED")
                .description("Tài xế thu dư 25.000đ")
                .status("OPEN")
                .build();
        when(complaintRepository.findById(9001L)).thenReturn(Optional.of(stored));
        when(orderRepository.findById(777L)).thenReturn(Optional.of(delivered));

        OrderComplaintResponse resolved = complaintService.resolveComplaint(
                9001L,
                ResolveOrderComplaintRequest.builder()
                        .status("RESOLVED")
                        .resolutionNote("Đã xác minh và hoàn tiền 25.000đ cho khách")
                        .build(),
                adminUser);

        assertEquals("RESOLVED", resolved.getStatus());
        assertTrue(resolved.getResolutionNote().contains("25.000đ"));

        // Không cho phép khiếu nại đơn chưa hoàn thành
        delivered.setCurrentStatus("PICKED_UP");
        assertThrows(ResponseStatusException.class, () -> complaintService.createComplaint(
                CreateOrderComplaintRequest.builder()
                        .trackingCode("RKPDEL777")
                        .category("NOT_DELIVERED")
                        .description("Đơn chưa giao xong")
                        .build(),
                merchantUser));
    }

    @Test
    @DisplayName("ROLE_SUPPORT xem được đủ thông tin Khách hàng, Tài xế và cập nhật Đã xử lý (RESOLVED) cho khách hàng xem")
    void roleSupportViewsFullCustomerDriverInfoAndResolvesComplaint() {
        Order delivered = Order.builder()
                .id(888L)
                .trackingCode("RKP888")
                .merchantId(10L)
                .senderName("Shop Minh Anh")
                .senderPhone("0912345001")
                .senderAddress("18 Trần Duy Hưng, Hà Nội")
                .receiverName("Chị Lan")
                .receiverPhone("0988111222")
                .receiverAddress("99 Cầu Giấy, Hà Nội")
                .itemName("Mỹ phẩm cao cấp")
                .codAmount(BigDecimal.valueOf(350000))
                .totalFee(BigDecimal.valueOf(25000))
                .serviceType("INSTANT")
                .currentStatus("DELIVERED")
                .instantDriverId(101L)
                .assignedShipperName("Nguyễn Văn Xế")
                .assignedShipperPhone("0988777666")
                .build();

        OrderComplaint complaint = OrderComplaint.builder()
                .id(9500L)
                .orderId(888L)
                .trackingCode("RKP888")
                .merchantId(10L)
                .merchantName("Shop Minh Anh")
                .driverId(101L)
                .driverName("Nguyễn Văn Xế")
                .driverPhone("0988777666")
                .category("RUDE_BEHAVIOR")
                .description("Tài xế nói chuyện cộc lốc qua điện thoại")
                .status("OPEN")
                .build();

        User supportUserEntity = User.builder()
                .id(77L)
                .username("support_cskh")
                .password("pass")
                .fullName("Nhân viên CSKH Hà My")
                .phoneNumber("19006868")
                .isActive(true)
                .roles(Set.of(Role.builder().id(12L).roleName("ROLE_SUPPORT").build()))
                .build();
        CustomUserDetails supportUser = new CustomUserDetails(supportUserEntity);

        EmployeeProfile driverProfile = EmployeeProfile.builder()
                .userId(101L)
                .vehiclePlate("29H1-88999")
                .vehicleBrand("Honda Wave")
                .build();

        when(complaintRepository.findByStatusOrderByCreatedAtDesc("OPEN", PageRequest.of(0, 20)))
                .thenReturn(new PageImpl<>(List.of(complaint)));
        when(orderRepository.findById(888L)).thenReturn(Optional.of(delivered));
        when(orderRepository.findByTrackingCode("RKP888")).thenReturn(Optional.of(delivered));
        when(complaintRepository.findByTrackingCodeOrderByCreatedAtDesc("RKP888")).thenReturn(List.of(complaint));
        when(complaintRepository.findById(9500L)).thenReturn(Optional.of(complaint));
        when(complaintRepository.save(any(OrderComplaint.class))).thenAnswer(inv -> inv.getArgument(0));
        when(employeeProfileRepository.findByUserId(101L)).thenReturn(Optional.of(driverProfile));

        Page<OrderComplaintResponse> list = complaintService.getAllComplaints("OPEN", PageRequest.of(0, 20));
        assertEquals(1, list.getTotalElements());
        OrderComplaintResponse row = list.getContent().get(0);
        assertEquals("0912345001", row.getSenderPhone());
        assertEquals("Chị Lan", row.getReceiverName());
        assertEquals("0988111222", row.getReceiverPhone());
        assertEquals("29H1-88999", row.getDriverVehiclePlate());
        assertEquals("Tài xế Hỏa tốc", row.getDriverTypeLabel());

        // ROLE_SUPPORT xử lý xong -> RESOLVED
        OrderComplaintResponse updated = complaintService.resolveComplaint(
                9500L,
                ResolveOrderComplaintRequest.builder()
                        .status("RESOLVED")
                        .resolutionNote("CSKH đã gọi xin lỗi Chủ Shop và nhắc nhở kỷ luật tài xế")
                        .build(),
                supportUser);

        assertEquals("RESOLVED", updated.getStatus());
        assertEquals("Nhân viên CSKH Hà My", updated.getResolvedByName());
        assertNotNull(updated.getResolvedAt());

        // Khách hàng xem lại theo mã vận đơn thấy đúng kết quả Đã xử lý
        User merchantEntity = User.builder()
                .id(10L)
                .username("shop_a")
                .password("pass")
                .fullName("Shop Minh Anh")
                .isActive(true)
                .roles(Set.of(Role.builder().id(2L).roleName("ROLE_MERCHANT").build()))
                .build();
        List<OrderComplaintResponse> merchantView = complaintService.getComplaintsByTrackingCode(
                "RKP888", new CustomUserDetails(merchantEntity));
        assertEquals(1, merchantView.size());
        assertEquals("RESOLVED", merchantView.get(0).getStatus());
        assertTrue(merchantView.get(0).getResolutionNote().contains("CSKH đã gọi xin lỗi"));
    }

    @Test
    @DisplayName("CloudinaryUploadService chuẩn bị upload Base64 POD chạy ngầm hợp lệ")
    void cloudinaryPreparesAsyncBase64PodUpload() {
        CloudinaryUploadService uploadService = new CloudinaryUploadService(
                new Cloudinary(java.util.Map.of("cloud_name", "demo-cloud", "api_key", "k", "api_secret", "s")));
        // 1x1 PNG bytes encoded as base64
        String onePxPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

        CloudinaryUploadService.PreparedAsyncUpload prepared =
                uploadService.prepareAsyncBase64Upload(onePxPng, "rikkei-post/pod");

        assertNotNull(prepared.taskId());
        assertEquals("png", prepared.format());
        assertTrue(prepared.expectedUrl().startsWith("https://res.cloudinary.com/demo-cloud/image/upload/rikkei-post/pod/"));
        assertTrue(prepared.expectedUrl().endsWith(".png"));
    }
}
