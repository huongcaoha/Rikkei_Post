package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.chat.OrderChatMessageResponse;
import vn.rikkei.post.dto.chat.OrderChatSessionResponse;
import vn.rikkei.post.dto.chat.OrderChatThreadSummaryResponse;
import vn.rikkei.post.dto.chat.SendOrderChatMessageRequest;
import vn.rikkei.post.entity.InstantOrderChatMessage;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.InstantOrderChatMessageRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.OrderChatService;
import vn.rikkei.post.service.WebSocketNotificationService;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderChatServiceImpl implements OrderChatService {

    private static final String SERVICE_INSTANT = "INSTANT";
    private static final Set<String> TERMINAL_ORDER_STATUSES = Set.of(
            "DELIVERED",
            "RETURNED",
            "CANCELLED",
            "COMPLETED",
            "RETURNED_TO_SENDER"
    );

    private final OrderRepository orderRepository;
    private final InstantOrderChatMessageRepository chatMessageRepository;
    private final UserRepository userRepository;

    @Autowired(required = false)
    private WebSocketNotificationService webSocketNotificationService;

    @Autowired(required = false)
    private RestTemplate restTemplate;

    @Value("${app.go-dispatch.url:http://go-dispatch:8085}")
    private String goDispatchUrl = "http://go-dispatch:8085";

    @Value("${app.internal-secret:rkp-internal-dispatch-secret-2026}")
    private String internalSecret = "rkp-internal-dispatch-secret-2026";

    @Override
    @Transactional(readOnly = true)
    public List<OrderChatThreadSummaryResponse> getMyChatSessions(CustomUserDetails currentUser) {
        Long currentUserId = requireAuthenticatedUserId(currentUser);

        Map<Long, Order> uniqueOrders = new LinkedHashMap<>();
        List<Order> merchantOrders = orderRepository
                .findTop20ByServiceTypeAndMerchantIdAndInstantDriverIdIsNotNullOrderByUpdatedAtDesc(SERVICE_INSTANT, currentUserId);
        if (merchantOrders != null) {
            for (Order order : merchantOrders) {
                if (order != null && order.getId() != null) {
                    uniqueOrders.putIfAbsent(order.getId(), order);
                }
            }
        }
        List<Order> driverOrders = orderRepository
                .findTop20ByServiceTypeAndInstantDriverIdOrderByUpdatedAtDesc(SERVICE_INSTANT, currentUserId);
        if (driverOrders != null) {
            for (Order order : driverOrders) {
                if (order != null && order.getId() != null) {
                    uniqueOrders.putIfAbsent(order.getId(), order);
                }
            }
        }

        List<OrderChatThreadSummaryResponse> threads = new ArrayList<>();
        Map<Long, User> userCache = new HashMap<>();
        for (Order order : uniqueOrders.values()) {
            User driver = order.getInstantDriverId() != null
                    ? userCache.computeIfAbsent(order.getInstantDriverId(), id -> userRepository.findById(id).orElse(null))
                    : null;
            InstantOrderChatMessage lastMsg = chatMessageRepository
                    .findFirstByOrderIdOrderByCreatedAtDesc(order.getId())
                    .orElse(null);
            long msgCount = chatMessageRepository.countByOrderId(order.getId());

            String closedReason = resolveClosedReason(order);
            boolean chatOpen = order.getInstantDriverId() != null && closedReason == null;

            threads.add(OrderChatThreadSummaryResponse.builder()
                    .orderId(order.getId())
                    .trackingCode(order.getTrackingCode())
                    .currentStatus(order.getCurrentStatus())
                    .instantDispatchStatus(order.getInstantDispatchStatus())
                    .chatOpen(chatOpen)
                    .closedReason(chatOpen ? null : closedReason)
                    .driverId(order.getInstantDriverId())
                    .driverName(driver != null ? driver.getFullName() : null)
                    .driverPhone(driver != null ? driver.getPhoneNumber() : null)
                    .driverAvatarUrl(driver != null ? driver.getAvatarUrl() : null)
                    .shopId(order.getMerchantId())
                    .shopName(order.getSenderName())
                    .lastMessage(lastMsg != null ? lastMsg.getContent() : null)
                    .lastSenderRole(lastMsg != null ? lastMsg.getSenderRole() : null)
                    .lastSenderName(lastMsg != null ? lastMsg.getSenderName() : null)
                    .lastMessageAt(lastMsg != null ? lastMsg.getCreatedAt() : order.getUpdatedAt())
                    .messageCount(msgCount)
                    .build());
        }

        threads.sort(Comparator
                .comparing(OrderChatThreadSummaryResponse::isChatOpen).reversed()
                .thenComparing(
                        OrderChatThreadSummaryResponse::getLastMessageAt,
                        Comparator.nullsLast(Comparator.reverseOrder())
                ));
        return threads;
    }

    @Override
    @Transactional(readOnly = true)
    public OrderChatSessionResponse getChatSession(String trackingCode, CustomUserDetails currentUser) {
        Order order = resolveInstantOrder(trackingCode);
        Long currentUserId = requireAuthenticatedUserId(currentUser);

        boolean isShopOwner = Objects.equals(order.getMerchantId(), currentUserId);
        boolean isAssignedDriver = Objects.equals(order.getInstantDriverId(), currentUserId);
        boolean isAuditor = hasAuditRole(currentUser);

        if (!isShopOwner && !isAssignedDriver && !isAuditor) {
            throw new AccessDeniedException("Bạn không có quyền xem cuộc trò chuyện của đơn hàng này");
        }

        boolean chatAvailable = order.getInstantDriverId() != null;
        String closedReason = resolveClosedReason(order);
        boolean chatOpen = chatAvailable && closedReason == null && (isShopOwner || isAssignedDriver);

        User driver = order.getInstantDriverId() != null
                ? userRepository.findById(order.getInstantDriverId()).orElse(null)
                : null;

        List<OrderChatMessageResponse> messages = chatMessageRepository
                .findByOrderIdOrderByCreatedAtAsc(order.getId())
                .stream()
                .map(msg -> toMessageResponse(msg, currentUserId))
                .toList();

        return OrderChatSessionResponse.builder()
                .orderId(order.getId())
                .trackingCode(order.getTrackingCode())
                .serviceType(order.getServiceType())
                .currentStatus(order.getCurrentStatus())
                .instantDispatchStatus(order.getInstantDispatchStatus())
                .chatAvailable(chatAvailable)
                .chatOpen(chatOpen)
                .closedReason(chatOpen ? null : closedReason)
                .driverId(order.getInstantDriverId())
                .driverName(driver != null ? driver.getFullName() : null)
                .driverPhone(driver != null ? driver.getPhoneNumber() : null)
                .driverAvatarUrl(driver != null ? driver.getAvatarUrl() : null)
                .shopId(order.getMerchantId())
                .shopName(order.getSenderName())
                .messages(messages)
                .build();
    }

    @Override
    @Transactional
    public OrderChatMessageResponse sendMessage(
            String trackingCode,
            SendOrderChatMessageRequest request,
            CustomUserDetails currentUser
    ) {
        Order order = resolveInstantOrder(trackingCode);
        Long currentUserId = requireAuthenticatedUserId(currentUser);

        boolean isShopOwner = Objects.equals(order.getMerchantId(), currentUserId);
        boolean isAssignedDriver = Objects.equals(order.getInstantDriverId(), currentUserId);
        if (!isShopOwner && !isAssignedDriver) {
            throw new AccessDeniedException("Chỉ Shop chủ đơn hoặc Tài xế phụ trách đơn mới được phép nhắn tin");
        }

        if (order.getInstantDriverId() == null) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Đơn hàng chưa có tài xế nhận, chưa thể bắt đầu trò chuyện"
            );
        }

        String closedReason = resolveClosedReason(order);
        if (closedReason != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, closedReason);
        }

        String content = request != null && request.getContent() != null
                ? request.getContent().trim()
                : "";
        if (content.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nội dung tin nhắn không được để trống");
        }
        if (content.length() > 2000) {
            content = content.substring(0, 2000);
        }

        String senderRole = isAssignedDriver ? "DRIVER" : "SHOP";
        String senderName = resolveSenderDisplayName(order, currentUser, isAssignedDriver);

        InstantOrderChatMessage entity = InstantOrderChatMessage.builder()
                .orderId(order.getId())
                .trackingCode(order.getTrackingCode())
                .senderUserId(currentUserId)
                .senderRole(senderRole)
                .senderName(senderName)
                .content(content)
                .build();

        InstantOrderChatMessage saved = chatMessageRepository.save(entity);
        OrderChatMessageResponse response = toMessageResponse(saved, currentUserId);

        runAfterCommit(() -> publishChatMessage(order, saved));
        return response;
    }

    @Override
    public void notifyChatClosed(Order order, String closedReason) {
        if (order == null || !SERVICE_INSTANT.equalsIgnoreCase(order.getServiceType())) {
            return;
        }
        String finalReason = (closedReason != null && !closedReason.isBlank())
                ? closedReason
                : Optional.ofNullable(resolveClosedReason(order)).orElse("Phiên trò chuyện đã kết thúc");
        runAfterCommit(() -> publishChatClosed(order, finalReason));
    }

    private Order resolveInstantOrder(String trackingCode) {
        if (trackingCode == null || trackingCode.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã vận đơn không hợp lệ");
        }
        String cleanCode = trackingCode.trim();
        Order order = orderRepository.findByTrackingCode(cleanCode)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng #" + cleanCode));
        if (!SERVICE_INSTANT.equalsIgnoreCase(order.getServiceType())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Tính năng nhắn tin trực tiếp với tài xế chỉ áp dụng cho đơn hàng Hỏa tốc"
            );
        }
        return order;
    }

    private Long requireAuthenticatedUserId(CustomUserDetails currentUser) {
        if (currentUser == null || currentUser.getId() == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập để sử dụng tính năng nhắn tin");
        }
        return currentUser.getId();
    }

    private boolean hasAuditRole(CustomUserDetails user) {
        if (user == null || user.getAuthorities() == null) {
            return false;
        }
        return user.getAuthorities().stream().anyMatch(auth -> {
            String name = auth.getAuthority();
            return "ROLE_ADMIN".equalsIgnoreCase(name) || "ROLE_SUPPORT".equalsIgnoreCase(name);
        });
    }

    private String resolveClosedReason(Order order) {
        String current = normalizeUpper(order.getCurrentStatus());
        String dispatch = normalizeUpper(order.getInstantDispatchStatus());
        if ("DELIVERED".equals(current) || "DELIVERED".equals(dispatch) || "COMPLETED".equals(current)) {
            return "Đơn hàng đã giao thành công — phiên trò chuyện đã kết thúc";
        }
        if ("RETURNED".equals(current) || "RETURNED".equals(dispatch) || "RETURNED_TO_SENDER".equals(current)) {
            return "Đơn hàng đã hoàn trả về Shop — phiên trò chuyện đã kết thúc";
        }
        if ("CANCELLED".equals(current) || "CANCELLED".equals(dispatch)) {
            return "Đơn hàng đã bị hủy — phiên trò chuyện đã kết thúc";
        }
        if (TERMINAL_ORDER_STATUSES.contains(current) || TERMINAL_ORDER_STATUSES.contains(dispatch)) {
            return "Đơn hàng đã kết thúc — không thể gửi thêm tin nhắn";
        }
        return null;
    }

    private String resolveSenderDisplayName(Order order, CustomUserDetails currentUser, boolean isDriver) {
        if (currentUser.getFullName() != null && !currentUser.getFullName().isBlank()) {
            return currentUser.getFullName().trim();
        }
        if (isDriver) {
            return "Tài xế #" + currentUser.getId();
        }
        if (order.getSenderName() != null && !order.getSenderName().isBlank()) {
            return order.getSenderName().trim();
        }
        return "Shop #" + currentUser.getId();
    }

    private OrderChatMessageResponse toMessageResponse(InstantOrderChatMessage entity, Long viewerUserId) {
        return OrderChatMessageResponse.builder()
                .id(entity.getId())
                .orderId(entity.getOrderId())
                .trackingCode(entity.getTrackingCode())
                .senderUserId(entity.getSenderUserId())
                .senderRole(entity.getSenderRole())
                .senderName(entity.getSenderName())
                .content(entity.getContent())
                .createdAt(entity.getCreatedAt())
                .mine(viewerUserId != null && Objects.equals(entity.getSenderUserId(), viewerUserId))
                .build();
    }

    private void publishChatMessage(Order order, InstantOrderChatMessage saved) {
        Map<String, Object> msgMap = buildWireMessageMap(saved);

        if (webSocketNotificationService != null && order.getTrackingCode() != null) {
            Map<String, Object> stompPayload = new HashMap<>();
            stompPayload.put("type", "CHAT_MESSAGE");
            stompPayload.put("orderId", order.getId());
            stompPayload.put("trackingCode", order.getTrackingCode());
            stompPayload.put("chatOpen", true);
            stompPayload.put("message", msgMap);
            webSocketNotificationService.notifyGeneric("/topic/orders/" + order.getTrackingCode() + "/chat", stompPayload);
            if (order.getMerchantId() != null) {
                webSocketNotificationService.notifyGeneric("/topic/merchant/" + order.getMerchantId(), stompPayload);
            }
        }

        if (order.getInstantDriverId() != null) {
            Map<String, Object> goPayload = new HashMap<>();
            goPayload.put("driverId", order.getInstantDriverId());
            goPayload.put("trackingCode", order.getTrackingCode());
            goPayload.put("type", "ORDER_CHAT_MESSAGE");
            goPayload.put("chatOpen", true);
            goPayload.put("message", msgMap);
            postToGoDispatchSafe(order.getId(), goPayload);
        }
    }

    private void publishChatClosed(Order order, String closedReason) {
        if (webSocketNotificationService != null && order.getTrackingCode() != null) {
            Map<String, Object> stompPayload = new HashMap<>();
            stompPayload.put("type", "CHAT_CLOSED");
            stompPayload.put("orderId", order.getId());
            stompPayload.put("trackingCode", order.getTrackingCode());
            stompPayload.put("chatOpen", false);
            stompPayload.put("closedReason", closedReason);
            stompPayload.put("timestamp", LocalDateTime.now().toString());
            webSocketNotificationService.notifyGeneric("/topic/orders/" + order.getTrackingCode() + "/chat", stompPayload);
            if (order.getMerchantId() != null) {
                webSocketNotificationService.notifyGeneric("/topic/merchant/" + order.getMerchantId(), stompPayload);
            }
        }

        if (order.getInstantDriverId() != null) {
            Map<String, Object> goPayload = new HashMap<>();
            goPayload.put("driverId", order.getInstantDriverId());
            goPayload.put("trackingCode", order.getTrackingCode());
            goPayload.put("type", "ORDER_CHAT_CLOSED");
            goPayload.put("chatOpen", false);
            goPayload.put("closedReason", closedReason);
            postToGoDispatchSafe(order.getId(), goPayload);
        }
    }

    private Map<String, Object> buildWireMessageMap(InstantOrderChatMessage entity) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", entity.getId());
        map.put("orderId", entity.getOrderId());
        map.put("trackingCode", entity.getTrackingCode());
        map.put("senderUserId", entity.getSenderUserId());
        map.put("senderRole", entity.getSenderRole());
        map.put("senderName", entity.getSenderName());
        map.put("content", entity.getContent());
        map.put("createdAt", entity.getCreatedAt() != null ? entity.getCreatedAt().toString() : LocalDateTime.now().toString());
        return map;
    }

    private void postToGoDispatchSafe(Long orderId, Map<String, Object> body) {
        if (goDispatchUrl == null || goDispatchUrl.isBlank() || orderId == null) {
            return;
        }
        try {
            RestTemplate rt = restTemplate != null ? restTemplate : createFastTimeoutRestTemplate();
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            if (internalSecret != null && !internalSecret.isBlank()) {
                headers.set("X-Internal-Secret", internalSecret);
            }
            rt.postForEntity(
                    goDispatchUrl + "/api/v1/internal/dispatch/orders/" + orderId + "/chat-event",
                    new HttpEntity<>(body, headers),
                    String.class
            );
        } catch (Exception ex) {
            log.warn("Không thể đẩy sự kiện chat đơn {} tới go-dispatch: {}", orderId, ex.getMessage());
        }
    }

    private RestTemplate createFastTimeoutRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(1500);
        factory.setReadTimeout(1500);
        return new RestTemplate(factory);
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private static String normalizeUpper(String raw) {
        return raw != null ? raw.trim().toUpperCase(Locale.ROOT) : "";
    }
}
