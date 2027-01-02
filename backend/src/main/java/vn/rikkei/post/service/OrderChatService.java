package vn.rikkei.post.service;

import vn.rikkei.post.dto.chat.OrderChatMessageResponse;
import vn.rikkei.post.dto.chat.OrderChatSessionResponse;
import vn.rikkei.post.dto.chat.OrderChatThreadSummaryResponse;
import vn.rikkei.post.dto.chat.SendOrderChatMessageRequest;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.security.CustomUserDetails;

import java.util.List;

public interface OrderChatService {
    List<OrderChatThreadSummaryResponse> getMyChatSessions(CustomUserDetails currentUser);
    OrderChatSessionResponse getChatSession(String trackingCode, CustomUserDetails currentUser);
    OrderChatMessageResponse sendMessage(String trackingCode, SendOrderChatMessageRequest request, CustomUserDetails currentUser);
    void notifyChatClosed(Order order, String closedReason);
}
