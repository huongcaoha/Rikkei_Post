package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.chat.OrderChatMessageResponse;
import vn.rikkei.post.dto.chat.OrderChatSessionResponse;
import vn.rikkei.post.dto.chat.SendOrderChatMessageRequest;
import vn.rikkei.post.entity.InstantOrderChatMessage;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.InstantOrderChatMessageRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.impl.OrderChatServiceImpl;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InstantOrderChatTest {

    @Mock private OrderRepository orderRepository;
    @Mock private InstantOrderChatMessageRepository chatMessageRepository;
    @Mock private UserRepository userRepository;
    @Mock private WebSocketNotificationService webSocketNotificationService;
    @Mock private RestTemplate restTemplate;

    private OrderChatServiceImpl chatService;

    private Order instantOrder;
    private CustomUserDetails shopUser;
    private CustomUserDetails driverUser;
    private CustomUserDetails strangerUser;
    private CustomUserDetails supportUser;

    @BeforeEach
    void setUp() {
        chatService = new OrderChatServiceImpl(orderRepository, chatMessageRepository, userRepository);
        ReflectionTestUtils.setField(chatService, "webSocketNotificationService", webSocketNotificationService);
        ReflectionTestUtils.setField(chatService, "restTemplate", restTemplate);
        ReflectionTestUtils.setField(chatService, "goDispatchUrl", "http://go-dispatch:8085");
        ReflectionTestUtils.setField(chatService, "internalSecret", "secret-key");

        instantOrder = Order.builder()
                .id(300L)
                .trackingCode("RKPCHAT300")
                .merchantId(10L)
                .senderName("Shop Hoa Xinh")
                .instantDriverId(20L)
                .serviceType("INSTANT")
                .currentStatus("PICKED_UP")
                .instantDispatchStatus("PICKED_UP")
                .build();

        shopUser = new CustomUserDetails(User.builder()
                .id(10L).username("shop10").fullName("Shop Hoa Xinh")
                .roles(Set.of(Role.builder().id(1L).roleName("ROLE_MERCHANT").build())).build());

        driverUser = new CustomUserDetails(User.builder()
                .id(20L).username("driver20").fullName("Nguyễn Tài Xế")
                .roles(Set.of(Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build())).build());

        strangerUser = new CustomUserDetails(User.builder()
                .id(99L).username("stranger").fullName("Người lạ")
                .roles(Set.of(Role.builder().id(1L).roleName("ROLE_MERCHANT").build())).build());

        supportUser = new CustomUserDetails(User.builder()
                .id(50L).username("support").fullName("CSKH Lan")
                .roles(Set.of(Role.builder().id(3L).roleName("ROLE_SUPPORT").build())).build());
    }

    @Test
    @DisplayName("Shop và Tài xế nhắn tin được khi đơn Hỏa tốc đang thực hiện và tự đẩy STOMP + go-dispatch WS")
    void activeInstantOrderAllowsShopAndDriverChat() {
        when(orderRepository.findByTrackingCode("RKPCHAT300")).thenReturn(Optional.of(instantOrder));
        when(chatMessageRepository.save(any(InstantOrderChatMessage.class))).thenAnswer(inv -> {
            InstantOrderChatMessage m = inv.getArgument(0);
            m.setId(501L);
            m.setCreatedAt(LocalDateTime.now());
            return m;
        });

        SendOrderChatMessageRequest req = new SendOrderChatMessageRequest();
        req.setContent("  Tài xế đứng trước cổng giúp shop nhé  ");

        OrderChatMessageResponse saved = chatService.sendMessage("RKPCHAT300", req, shopUser);
        assertEquals(501L, saved.getId());
        assertEquals("SHOP", saved.getSenderRole());
        assertEquals("Tài xế đứng trước cổng giúp shop nhé", saved.getContent());
        assertTrue(saved.isMine());

        verify(webSocketNotificationService).notifyGeneric(eq("/topic/orders/RKPCHAT300/chat"), anyMap());
        verify(webSocketNotificationService).notifyGeneric(eq("/topic/merchant/10"), anyMap());
        verify(restTemplate).postForEntity(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/orders/300/chat-event"),
                any(HttpEntity.class),
                eq(String.class)
        );
    }

    @Test
    @DisplayName("Đơn hàng Hỏa tốc sau khi hoàn thành (DELIVERED/RETURNED/CANCELLED) sẽ đóng phiên chat và chặn gửi tin nhắn mới")
    void completedInstantOrderClosesChatAndBlocksNewMessages() {
        instantOrder.setCurrentStatus("DELIVERED");
        instantOrder.setInstantDispatchStatus("DELIVERED");

        when(orderRepository.findByTrackingCode("RKPCHAT300")).thenReturn(Optional.of(instantOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(User.builder()
                .id(20L).fullName("Nguyễn Tài Xế").phoneNumber("0909000999").build()));
        when(chatMessageRepository.findByOrderIdOrderByCreatedAtAsc(300L)).thenReturn(List.of(
                InstantOrderChatMessage.builder()
                        .id(1L).orderId(300L).trackingCode("RKPCHAT300")
                        .senderUserId(10L).senderRole("SHOP").senderName("Shop Hoa Xinh")
                        .content("Alo tài xế").createdAt(LocalDateTime.now().minusMinutes(5)).build()
        ));

        OrderChatSessionResponse session = chatService.getChatSession("RKPCHAT300", driverUser);
        assertTrue(session.isChatAvailable());
        assertFalse(session.isChatOpen());
        assertNotNull(session.getClosedReason());
        assertEquals(1, session.getMessages().size());
        assertFalse(session.getMessages().get(0).isMine());

        SendOrderChatMessageRequest req = new SendOrderChatMessageRequest();
        req.setContent("Nhắn lại sau khi giao xong");
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> chatService.sendMessage("RKPCHAT300", req, shopUser));
        assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
        verify(chatMessageRepository, never()).save(any());
    }

    @Test
    @DisplayName("Chặn người ngoài nhắn tin hoặc xem chat và chặn Admin/Support gửi tin giả danh vào cuộc chat")
    void rejectsUnauthorizedChatAccessAndNonParticipantSend() {
        when(orderRepository.findByTrackingCode("RKPCHAT300")).thenReturn(Optional.of(instantOrder));

        assertThrows(AccessDeniedException.class, () -> chatService.getChatSession("RKPCHAT300", strangerUser));

        SendOrderChatMessageRequest req = new SendOrderChatMessageRequest();
        req.setContent("Xin chào");
        assertThrows(AccessDeniedException.class, () -> chatService.sendMessage("RKPCHAT300", req, strangerUser));
        assertThrows(AccessDeniedException.class, () -> chatService.sendMessage("RKPCHAT300", req, supportUser));

        // CSKH/Admin vẫn xem được lịch sử chỉ đọc để đối soát
        when(chatMessageRepository.findByOrderIdOrderByCreatedAtAsc(300L)).thenReturn(List.of());
        OrderChatSessionResponse auditSession = chatService.getChatSession("RKPCHAT300", supportUser);
        assertFalse(auditSession.isChatOpen());
        verify(chatMessageRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối đơn chưa có tài xế hoặc đơn không phải Hỏa tốc và gửi CHAT_CLOSED khi kết thúc đơn")
    void rejectsUnassignedOrNonInstantAndBroadcastsChatClosed() {
        Order nonInstant = Order.builder().id(301L).trackingCode("RKPSTD").merchantId(10L).serviceType("STANDARD").currentStatus("CREATED").build();
        when(orderRepository.findByTrackingCode("RKPSTD")).thenReturn(Optional.of(nonInstant));

        SendOrderChatMessageRequest req = new SendOrderChatMessageRequest();
        req.setContent("Test");
        ResponseStatusException stdEx = assertThrows(ResponseStatusException.class,
                () -> chatService.sendMessage("RKPSTD", req, shopUser));
        assertEquals(HttpStatus.BAD_REQUEST, stdEx.getStatusCode());

        Order noDriver = Order.builder().id(302L).trackingCode("RKPNODRV").merchantId(10L).serviceType("INSTANT").currentStatus("CREATED").instantDispatchStatus("WAITING_DRIVER").build();
        when(orderRepository.findByTrackingCode("RKPNODRV")).thenReturn(Optional.of(noDriver));
        ResponseStatusException waitEx = assertThrows(ResponseStatusException.class,
                () -> chatService.sendMessage("RKPNODRV", req, shopUser));
        assertEquals(HttpStatus.CONFLICT, waitEx.getStatusCode());

        instantOrder.setCurrentStatus("DELIVERED");
        instantOrder.setInstantDispatchStatus("DELIVERED");
        chatService.notifyChatClosed(instantOrder, "Đơn hàng đã giao thành công");

        @SuppressWarnings("unchecked")
        ArgumentCaptor<java.util.Map<String, Object>> stompCaptor = ArgumentCaptor.forClass(java.util.Map.class);
        verify(webSocketNotificationService).notifyGeneric(eq("/topic/orders/RKPCHAT300/chat"), stompCaptor.capture());
        assertEquals("CHAT_CLOSED", stompCaptor.getValue().get("type"));
        assertEquals(false, stompCaptor.getValue().get("chatOpen"));
        verify(webSocketNotificationService).notifyGeneric(eq("/topic/merchant/10"), anyMap());
        verify(restTemplate).postForEntity(
                eq("http://go-dispatch:8085/api/v1/internal/dispatch/orders/300/chat-event"),
                any(HttpEntity.class),
                eq(String.class)
        );
    }

    @Test
    @DisplayName("Lấy danh sách phiên chat đơn Hỏa tốc của Shop kèm tin nhắn cuối cùng")
    void listsMerchantInstantOrderChatSessionsWithLastMessage() {
        when(orderRepository.findTop20ByServiceTypeAndMerchantIdAndInstantDriverIdIsNotNullOrderByUpdatedAtDesc("INSTANT", 10L))
                .thenReturn(List.of(instantOrder));
        when(userRepository.findById(20L)).thenReturn(Optional.of(User.builder()
                .id(20L).fullName("Nguyễn Tài Xế").phoneNumber("0909000999").build()));
        when(chatMessageRepository.findFirstByOrderIdOrderByCreatedAtDesc(300L)).thenReturn(Optional.of(
                InstantOrderChatMessage.builder()
                        .id(88L).orderId(300L).trackingCode("RKPCHAT300")
                        .senderUserId(20L).senderRole("DRIVER").senderName("Nguyễn Tài Xế")
                        .content("Mình đang tới lấy hàng").createdAt(LocalDateTime.now()).build()
        ));
        when(chatMessageRepository.countByOrderId(300L)).thenReturn(2L);

        var sessions = chatService.getMyChatSessions(shopUser);
        assertEquals(1, sessions.size());
        assertEquals("RKPCHAT300", sessions.get(0).getTrackingCode());
        assertTrue(sessions.get(0).isChatOpen());
        assertEquals("Mình đang tới lấy hàng", sessions.get(0).getLastMessage());
        assertEquals("DRIVER", sessions.get(0).getLastSenderRole());
        assertEquals(2L, sessions.get(0).getMessageCount());
    }
}
