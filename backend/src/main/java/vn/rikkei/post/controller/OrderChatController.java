package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.chat.OrderChatMessageResponse;
import vn.rikkei.post.dto.chat.OrderChatSessionResponse;
import vn.rikkei.post.dto.chat.OrderChatThreadSummaryResponse;
import vn.rikkei.post.dto.chat.SendOrderChatMessageRequest;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.OrderChatService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderChatController {

    private final OrderChatService orderChatService;

    @GetMapping("/chat/sessions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<OrderChatThreadSummaryResponse>>> getMyOrderChatSessions(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        List<OrderChatThreadSummaryResponse> sessions = orderChatService.getMyChatSessions(currentUser);
        return ResponseEntity.ok(ApiResponse.success(sessions, "Tải danh sách phiên trò chuyện thành công"));
    }

    @GetMapping("/{trackingCode}/chat")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<OrderChatSessionResponse>> getOrderChat(
            @PathVariable String trackingCode,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        OrderChatSessionResponse session = orderChatService.getChatSession(trackingCode, currentUser);
        return ResponseEntity.ok(ApiResponse.success(session, "Tải phiên trò chuyện đơn Hỏa tốc thành công"));
    }

    @PostMapping("/{trackingCode}/chat/messages")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<OrderChatMessageResponse>> sendOrderChatMessage(
            @PathVariable String trackingCode,
            @Valid @RequestBody SendOrderChatMessageRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        OrderChatMessageResponse sent = orderChatService.sendMessage(trackingCode, request, currentUser);
        return ResponseEntity.ok(ApiResponse.success(sent, "Gửi tin nhắn thành công"));
    }
}
