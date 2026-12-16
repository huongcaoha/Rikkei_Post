package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.notification.DeviceTokenRequest;
import vn.rikkei.post.dto.notification.NotificationResponse;
import vn.rikkei.post.entity.Notification;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.UserDeviceToken;
import vn.rikkei.post.repository.NotificationRepository;
import vn.rikkei.post.repository.UserDeviceTokenRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.service.NotificationService;
import vn.rikkei.post.service.WebSocketNotificationService;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationServiceImpl implements NotificationService {

    private static final String EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final WebSocketNotificationService webSocketNotificationService;
    private final UserDeviceTokenRepository deviceTokenRepository;
    private final RestTemplate restTemplate;

    @Override
    @Transactional
    public NotificationResponse createNotification(Long userId, String title, String content, String type, String linkUrl) {
        Notification notif = Notification.builder()
                .userId(userId)
                .title(title)
                .content(content)
                .type(type != null ? type : "SYSTEM")
                .linkUrl(linkUrl)
                .isRead(false)
                .build();
        Notification saved = notificationRepository.save(notif);

        NotificationResponse res = mapToResponse(saved);
        try {
            webSocketNotificationService.notifyGeneric("/topic/notifications/" + userId, res);
        } catch (Exception e) {
            log.warn("Không thể gửi thông báo WebSocket tới user #{}: {}", userId, e.getMessage());
        }
        dispatchMobilePushAsyncSafely(userId, res);
        return res;
    }

    @Override
    @Transactional
    public void notifyUsersByRole(String roleName, String title, String content, String type, String linkUrl) {
        List<User> targetUsers = userRepository.findAll().stream()
                .filter(u -> u.getRoles().stream().anyMatch(r -> r.getRoleName().equalsIgnoreCase(roleName)))
                .toList();

        for (User user : targetUsers) {
            try {
                createNotification(user.getId(), title, content, type, linkUrl);
            } catch (Exception e) {
                log.warn("Lỗi gửi thông báo cho user #{}: {}", user.getId(), e.getMessage());
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<NotificationResponse> getMyNotifications(Long userId) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository.countByUserIdAndIsReadFalse(userId);
    }

    @Override
    @Transactional
    public void markAsRead(Long notificationId, Long userId) {
        notificationRepository.findById(notificationId).ifPresent(n -> {
            if (n.getUserId().equals(userId)) {
                n.setIsRead(true);
                notificationRepository.save(n);
            }
        });
    }

    @Override
    @Transactional
    public void markAllAsRead(Long userId) {
        List<Notification> unread = notificationRepository.findByUserIdAndIsReadFalseOrderByCreatedAtDesc(userId);
        for (Notification n : unread) {
            n.setIsRead(true);
        }
        notificationRepository.saveAll(unread);
    }

    @Override
    @Transactional
    public void registerDeviceToken(Long userId, DeviceTokenRequest request) {
        if (userId == null || request == null || request.getToken() == null || request.getToken().isBlank()) {
            return;
        }
        String cleanToken = request.getToken().trim();
        String platform = (request.getPlatform() != null && !request.getPlatform().isBlank())
                ? request.getPlatform().trim().toUpperCase()
                : "ANDROID";
        UserDeviceToken entity = deviceTokenRepository.findByToken(cleanToken)
                .orElseGet(() -> UserDeviceToken.builder().token(cleanToken).build());
        entity.setUserId(userId);
        entity.setPlatform(platform);
        entity.setDeviceId(request.getDeviceId());
        entity.setActive(true);
        deviceTokenRepository.save(entity);
    }

    @Override
    @Transactional
    public void unregisterDeviceToken(Long userId, String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        deviceTokenRepository.findByToken(token.trim()).ifPresent(existing -> {
            if (userId == null || userId.equals(existing.getUserId())) {
                existing.setActive(false);
                deviceTokenRepository.save(existing);
            }
        });
    }

    private void dispatchMobilePushAsyncSafely(Long userId, NotificationResponse notification) {
        if (deviceTokenRepository == null || restTemplate == null || userId == null) {
            return;
        }
        List<UserDeviceToken> tokens = deviceTokenRepository.findByUserIdAndIsActiveTrue(userId);
        if (tokens == null || tokens.isEmpty()) {
            return;
        }
        for (UserDeviceToken dt : tokens) {
            try {
                Map<String, Object> body = new HashMap<>();
                body.put("to", dt.getToken());
                body.put("sound", "default");
                body.put("title", notification.getTitle());
                body.put("body", notification.getContent());
                body.put("data", Map.of(
                        "type", notification.getType() != null ? notification.getType() : "SYSTEM",
                        "linkUrl", notification.getLinkUrl() != null ? notification.getLinkUrl() : ""
                ));
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                restTemplate.exchange(EXPO_PUSH_URL, HttpMethod.POST, new HttpEntity<>(body, headers), String.class);
            } catch (Exception e) {
                log.warn("Không thể gửi Expo Push tới thiết bị user #{}: {}", userId, e.getMessage());
            }
        }
    }

    private NotificationResponse mapToResponse(Notification n) {
        return NotificationResponse.builder()
                .id(n.getId())
                .userId(n.getUserId())
                .title(n.getTitle())
                .content(n.getContent())
                .type(n.getType())
                .isRead(n.getIsRead())
                .linkUrl(n.getLinkUrl())
                .createdAt(n.getCreatedAt())
                .build();
    }
}
