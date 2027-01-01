package vn.rikkei.post.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import vn.rikkei.post.dto.dispatch.DriverActiveOrdersResponse;
import vn.rikkei.post.dto.order.BatchOrderRequest;
import vn.rikkei.post.dto.order.BatchOrderResponse;
import vn.rikkei.post.dto.order.CreateOrderRequest;
import vn.rikkei.post.dto.order.DashboardStatsResponse;
import vn.rikkei.post.dto.order.OrderResponse;
import vn.rikkei.post.dto.order.RateInstantDriverRequest;
import vn.rikkei.post.entity.MerchantAddress;
import vn.rikkei.post.entity.OrderTrackingLog;

import vn.rikkei.post.security.CustomUserDetails;

import java.time.LocalDate;
import java.util.List;

public interface OrderService {
    OrderResponse createOrder(CreateOrderRequest request, Long merchantId);
    BatchOrderResponse createBatchOrders(BatchOrderRequest request, Long merchantId);
    OrderResponse getOrderByTrackingCode(String trackingCode);
    Page<OrderResponse> getMerchantOrders(Long merchantId, String status, Pageable pageable);
    Page<OrderResponse> getMerchantOrders(Long merchantId, String status, LocalDate startDate, LocalDate endDate, Pageable pageable);
    DashboardStatsResponse getDashboardStats(Long merchantId);
    DashboardStatsResponse getDashboardStats(CustomUserDetails currentUser, LocalDate startDate, LocalDate endDate);
    List<vn.rikkei.post.entity.Order> getOverdueOrdersForScope(CustomUserDetails currentUser);
    List<OrderTrackingLog> getOrderTimeline(String trackingCode);
    java.util.Map<String, Object> getPublicTrackingData(String trackingCode);
    MerchantAddress getDefaultSenderAddress(Long merchantId);
    MerchantAddress saveDefaultSenderAddress(MerchantAddress request, Long merchantId);
    OrderResponse cancelOrder(String trackingCode, String reason, CustomUserDetails currentUser);
    OrderResponse cancelOrderForMerchant(String trackingCode, String reason, Long merchantId, boolean isAdmin);
    OrderResponse rateInstantDriver(String trackingCode, RateInstantDriverRequest request, CustomUserDetails currentUser);
    Page<OrderResponse> getInstantDriverOrderHistory(Long driverId, String status, LocalDate startDate, LocalDate endDate, Pageable pageable);

    OrderResponse getActiveInstantDriverOrder(Long driverId);

    DriverActiveOrdersResponse getActiveInstantDriverOrders(Long driverId);
}
