package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.notification.DeviceTokenRequest;
import vn.rikkei.post.dto.notification.NotificationResponse;
import jakarta.validation.Valid;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.NotificationService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<NotificationResponse>>> getMyNotifications(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        List<NotificationResponse> list = notificationService.getMyNotifications(currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getUnreadCount(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        long count = notificationService.getUnreadCount(currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(Map.of("unreadCount", count)));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        notificationService.markAsRead(id, currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(null, "Đã đánh dấu thông báo là đã đọc"));
    }

    @PutMapping("/read-all")
    public ResponseEntity<ApiResponse<Void>> markAllAsRead(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        notificationService.markAllAsRead(currentUser.getId());
        return ResponseEntity.ok(ApiResponse.success(null, "Đã đánh dấu tất cả thông báo là đã đọc"));
    }

    @PostMapping("/device-token")
    public ResponseEntity<ApiResponse<Void>> registerDeviceToken(
            @Valid @RequestBody DeviceTokenRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        notificationService.registerDeviceToken(currentUser.getId(), request);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã đăng ký thiết bị nhận thông báo thành công"));
    }

    @DeleteMapping("/device-token")
    public ResponseEntity<ApiResponse<Void>> unregisterDeviceToken(
            @RequestParam String token,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        notificationService.unregisterDeviceToken(currentUser.getId(), token);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã hủy đăng ký thiết bị nhận thông báo"));
    }
}
