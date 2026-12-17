package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.controller.MediaController;
import vn.rikkei.post.dto.auth.AuthResponse;
import vn.rikkei.post.dto.auth.RefreshTokenRequest;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.notification.DeviceTokenRequest;
import vn.rikkei.post.entity.Notification;
import vn.rikkei.post.entity.RefreshToken;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.UserDeviceToken;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.service.impl.AuthServiceImpl;
import vn.rikkei.post.service.impl.NotificationServiceImpl;
import vn.rikkei.post.util.TrackingCodeUtil;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MobileBackendSupportTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private JwtTokenProvider tokenProvider;
    @Mock private EmailService emailService;
    @Mock private RestTemplate restTemplate;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private UserDeviceTokenRepository deviceTokenRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private CloudinaryUploadService cloudinaryUploadService;

    private AuthServiceImpl authService;
    private NotificationServiceImpl notificationService;
    private MediaController mediaController;
    private User shipper;

    @BeforeEach
    void setUp() {
        authService = new AuthServiceImpl(
                userRepository, roleRepository, passwordEncoder,
                authenticationManager, tokenProvider, emailService,
                restTemplate, refreshTokenRepository
        );
        notificationService = new NotificationServiceImpl(
                notificationRepository, userRepository,
                webSocketNotificationService, deviceTokenRepository, restTemplate
        );
        mediaController = new MediaController(cloudinaryUploadService);

        Role r = Role.builder().roleName("ROLE_SHIPPER").build();
        shipper = User.builder()
                .id(77L)
                .username("shipper77")
                .fullName("Lê Văn Bưu Tá")
                .phoneNumber("0909888777")
                .email("shipper77@rikkei.vn")
                .isActive(true)
                .roles(Set.of(r))
                .build();
    }

    @Test
    @DisplayName("Refresh Token hợp lệ -> cấp Access JWT mới + quay vòng Refresh Token")
    void refreshToken_Valid_RotatesAndReturnsNewTokens() {
        RefreshToken existing = RefreshToken.builder()
                .id(1L)
                .userId(shipper.getId())
                .token("old-refresh-token-uuid")
                .expiryDate(LocalDateTime.now().plusDays(15))
                .revoked(false)
                .build();

        when(refreshTokenRepository.findByToken("old-refresh-token-uuid")).thenReturn(Optional.of(existing));
        when(userRepository.findById(shipper.getId())).thenReturn(Optional.of(shipper));
        when(tokenProvider.generateTokenForUser(shipper)).thenReturn("new-jwt-access-token");
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        RefreshTokenRequest req = new RefreshTokenRequest();
        req.setRefreshToken("old-refresh-token-uuid");

        AuthResponse res = authService.refreshToken(req);

        assertEquals("new-jwt-access-token", res.getAccessToken());
        assertNotNull(res.getRefreshToken());
        assertNotEquals("old-refresh-token-uuid", res.getRefreshToken());
        assertTrue(existing.isRevoked());
    }

    @Test
    @DisplayName("Refresh Token đã hết hạn hoặc bị thu hồi -> từ chối gia hạn")
    void refreshToken_ExpiredOrRevoked_Throws() {
        RefreshToken expired = RefreshToken.builder()
                .id(2L)
                .userId(shipper.getId())
                .token("expired-token")
                .expiryDate(LocalDateTime.now().minusMinutes(5))
                .revoked(false)
                .build();
        when(refreshTokenRepository.findByToken("expired-token")).thenReturn(Optional.of(expired));

        RefreshTokenRequest req = new RefreshTokenRequest();
        req.setRefreshToken("expired-token");

        assertThrows(IllegalArgumentException.class, () -> authService.refreshToken(req));
    }

    @Test
    @DisplayName("Đăng ký Expo Push Token và gửi Push Notification khi tạo thông báo mới")
    void registerDeviceTokenAndSendExpoPushOnCreateNotification() {
        when(deviceTokenRepository.findByToken("ExponentPushToken[abc123]")).thenReturn(Optional.empty());
        when(deviceTokenRepository.save(any(UserDeviceToken.class))).thenAnswer(inv -> inv.getArgument(0));

        DeviceTokenRequest dtReq = new DeviceTokenRequest();
        dtReq.setToken("ExponentPushToken[abc123]");
        dtReq.setPlatform("ANDROID");
        dtReq.setDeviceId("pixel-8");

        notificationService.registerDeviceToken(shipper.getId(), dtReq);
        verify(deviceTokenRepository).save(argThat(t ->
                t.getUserId().equals(shipper.getId()) && t.isActive() && "ANDROID".equals(t.getPlatform())));

        UserDeviceToken activeToken = UserDeviceToken.builder()
                .userId(shipper.getId())
                .token("ExponentPushToken[abc123]")
                .platform("ANDROID")
                .isActive(true)
                .build();
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(10L);
            return n;
        });
        when(deviceTokenRepository.findByUserIdAndIsActiveTrue(shipper.getId())).thenReturn(List.of(activeToken));

        notificationService.createNotification(shipper.getId(), "Đơn mới", "Bạn có đơn cần lấy", "ORDER", "/shipper");

        ArgumentCaptor<HttpEntity> httpCaptor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate).exchange(
                eq("https://exp.host/--/api/v2/push/send"),
                eq(HttpMethod.POST),
                httpCaptor.capture(),
                eq(String.class)
        );
    }

    @Test
    @DisplayName("Upload Multipart POD / chữ ký: sanitize thư mục theo whitelist và trả về URL ngắn")
    void mediaUpload_SanitizesCategoryAndReturnsUrl() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "pod.jpg", "image/jpeg", new byte[]{1, 2, 3});
        when(cloudinaryUploadService.uploadImage(eq(file), eq("rikkei-post/pod")))
                .thenReturn("https://cdn.example.com/rikkei-post/pod/abc.jpg");
        when(cloudinaryUploadService.uploadImage(eq(file), eq("rikkei-post/mobile")))
                .thenReturn("https://cdn.example.com/rikkei-post/mobile/abc.jpg");

        ResponseEntity<ApiResponse<Map<String, String>>> resPod = mediaController.uploadMedia(file, "pod");
        assertEquals("https://cdn.example.com/rikkei-post/pod/abc.jpg", resPod.getBody().getData().get("url"));

        ResponseEntity<ApiResponse<Map<String, String>>> resOther = mediaController.uploadMedia(file, "../../etc");
        assertEquals("https://cdn.example.com/rikkei-post/mobile/abc.jpg", resOther.getBody().getData().get("url"));
    }

    @Test
    @DisplayName("TrackingCodeUtil trích xuất chính xác mã vận đơn từ QR URL và chuỗi thô")
    void trackingCodeUtil_ExtractsCleanCodeFromQrUrl() {
        assertEquals("RKP261216372694", TrackingCodeUtil.normalize("https://rikkeipost.vn/track/RKP261216372694"));
        assertEquals("RKP261216372694", TrackingCodeUtil.normalize("HTTPS://RIKKEIPOST.VN/TRACK/RKP261216372694?src=qr"));
        assertEquals("BAG-202612-01", TrackingCodeUtil.normalize(" bag-202612-01 "));
        assertEquals("", TrackingCodeUtil.normalize(null));
    }
}
