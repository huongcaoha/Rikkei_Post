package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.dispatch.DriverActiveOrdersResponse;
import vn.rikkei.post.dto.order.*;
import vn.rikkei.post.entity.MerchantAddress;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.OrderOcrService;
import vn.rikkei.post.service.OrderRiskScoringService;
import vn.rikkei.post.service.OrderService;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;
    private final OrderRiskScoringService orderRiskScoringService;
    private final OrderOcrService orderOcrService;

    @PostMapping(value = "/ocr-extract", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('MERCHANT', 'CUSTOMER', 'ADMIN')")
    public ResponseEntity<ApiResponse<OcrOrderExtractionResponse>> extractOrderFromImage(
            @RequestParam("file") MultipartFile file) {
        OcrOrderExtractionResponse response = orderOcrService.extractOrderFromImage(file);
        String message = response.isRequiresManualReview()
                ? "Đã trích xuất ảnh đơn hàng — vui lòng kiểm tra lại các trường được cảnh báo"
                : "Trích xuất thông tin đơn hàng từ ảnh thành công";
        return ResponseEntity.ok(ApiResponse.success(response, message));
    }

    @PostMapping("/assess-risk")
    @PreAuthorize("hasAnyRole('MERCHANT', 'CUSTOMER', 'ADMIN')")
    public ResponseEntity<ApiResponse<OrderRiskAssessmentResponse>> assessOrderRisk(
            @Valid @RequestBody OrderRiskAssessmentRequest request) {
        OrderRiskAssessmentResponse response = orderRiskScoringService.assessRisk(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Đánh giá rủi ro hoàn hàng / bom hàng thành công"));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<OrderResponse>> createOrder(
            @Valid @RequestBody CreateOrderRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        Long merchantId = userDetails != null ? userDetails.getId() : 1L;
        OrderResponse response = orderService.createOrder(request, merchantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(response, "Tạo đơn hàng thành công"));
    }

    @PostMapping("/batch")
    public ResponseEntity<ApiResponse<BatchOrderResponse>> createBatchOrders(
            @Valid @RequestBody BatchOrderRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        Long merchantId = userDetails != null ? userDetails.getId() : 1L;
        BatchOrderResponse response = orderService.createBatchOrders(request, merchantId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(response, "Xử lý tạo lô đơn hàng hoàn tất"));
    }

    @GetMapping("/{trackingCode}")
    public ResponseEntity<ApiResponse<OrderResponse>> getOrder(@PathVariable String trackingCode) {
        OrderResponse response = orderService.getOrderByTrackingCode(trackingCode);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/merchant/my-orders")
    public ResponseEntity<ApiResponse<Page<OrderResponse>>> getMyOrders(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate date,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate endDate,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        Long merchantId = userDetails != null ? userDetails.getId() : 1L;
        java.time.LocalDate effectiveStart = startDate != null ? startDate : date;
        java.time.LocalDate effectiveEnd = endDate != null ? endDate : date;
        PageRequest pageRequest = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<OrderResponse> orders = orderService.getMerchantOrders(merchantId, status, effectiveStart, effectiveEnd, pageRequest);
        return ResponseEntity.ok(ApiResponse.success(orders));
    }

    @GetMapping("/merchant/dashboard-stats")
    public ResponseEntity<ApiResponse<DashboardStatsResponse>> getDashboardStats(
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate startDate,
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate endDate,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        DashboardStatsResponse stats = orderService.getDashboardStats(userDetails, startDate, endDate);
        return ResponseEntity.ok(ApiResponse.success(stats));
    }

    @GetMapping("/track/{trackingCode}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> publicTrackOrder(@PathVariable String trackingCode) {
        Map<String, Object> data = orderService.getPublicTrackingData(trackingCode);
        return ResponseEntity.ok(ApiResponse.success(data, "Tra cứu hành trình thành công"));
    }

    @GetMapping("/default-sender-address")
    public ResponseEntity<ApiResponse<MerchantAddress>> getDefaultSenderAddress(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        Long merchantId = userDetails != null ? userDetails.getId() : 1L;
        MerchantAddress address = orderService.getDefaultSenderAddress(merchantId);
        return ResponseEntity.ok(ApiResponse.success(address));
    }

    @PostMapping("/default-sender-address")
    public ResponseEntity<ApiResponse<MerchantAddress>> saveDefaultSenderAddress(
            @RequestBody MerchantAddress address,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        Long merchantId = userDetails != null ? userDetails.getId() : 1L;
        MerchantAddress saved = orderService.saveDefaultSenderAddress(address, merchantId);
        return ResponseEntity.ok(ApiResponse.success(saved, "Lưu thông tin người gửi mặc định thành công"));
    }

    @PostMapping("/{trackingCode}/cancel")
    public ResponseEntity<ApiResponse<OrderResponse>> cancelOrder(
            @PathVariable String trackingCode,
            @RequestBody(required = false) Map<String, String> body,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        String reason = body != null ? body.get("reason") : null;
        OrderResponse response = orderService.cancelOrder(trackingCode, reason, userDetails);
        return ResponseEntity.ok(ApiResponse.success(response, "Hủy đơn hàng thành công"));
    }

    @PostMapping("/{trackingCode}/rate-driver")
    public ResponseEntity<ApiResponse<OrderResponse>> rateInstantDriver(
            @PathVariable String trackingCode,
            @Valid @RequestBody RateInstantDriverRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        OrderResponse response = orderService.rateInstantDriver(trackingCode, request, userDetails);
        return ResponseEntity.ok(ApiResponse.success(response, "Đánh giá tài xế thành công"));
    }

    @GetMapping("/instant-driver/history")
    @PreAuthorize("hasAnyRole('INSTANT_DRIVER', 'ADMIN')")
    public ResponseEntity<ApiResponse<Page<OrderResponse>>> getInstantDriverHistory(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) java.time.LocalDate endDate,
            @RequestParam(required = false) Long driverId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        boolean isAdmin = userDetails != null && userDetails.getAuthorities() != null
                && userDetails.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equalsIgnoreCase(a.getAuthority()));
        Long targetDriverId = (isAdmin && driverId != null)
                ? driverId
                : (userDetails != null ? userDetails.getId() : 1L);
        PageRequest pageRequest = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<OrderResponse> history = orderService.getInstantDriverOrderHistory(
                targetDriverId, status, startDate, endDate, pageRequest);
        return ResponseEntity.ok(ApiResponse.success(history, "Lấy lịch sử đơn hàng Hỏa tốc thành công"));
    }

    @GetMapping("/instant-driver/active")
    @PreAuthorize("hasAnyRole('INSTANT_DRIVER', 'ADMIN')")
    public ResponseEntity<ApiResponse<OrderResponse>> getActiveInstantDriverOrder(
            @RequestParam(required = false) Long driverId,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        boolean isAdmin = userDetails != null && userDetails.getAuthorities() != null
                && userDetails.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equalsIgnoreCase(a.getAuthority()));
        Long targetDriverId = (isAdmin && driverId != null)
                ? driverId
                : (userDetails != null ? userDetails.getId() : null);
        OrderResponse active = orderService.getActiveInstantDriverOrder(targetDriverId);
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate")
                .header("Pragma", "no-cache")
                .body(ApiResponse.success(active, "Đồng bộ đơn hàng đang thực hiện thành công"));
    }

    @GetMapping("/instant-driver/active-list")
    @PreAuthorize("hasAnyRole('INSTANT_DRIVER', 'ADMIN')")
    public ResponseEntity<ApiResponse<DriverActiveOrdersResponse>> getActiveInstantDriverOrders(
            @RequestParam(required = false) Long driverId,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        boolean isAdmin = userDetails != null && userDetails.getAuthorities() != null
                && userDetails.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equalsIgnoreCase(a.getAuthority()));
        Long targetDriverId = (isAdmin && driverId != null)
                ? driverId
                : (userDetails != null ? userDetails.getId() : null);
        DriverActiveOrdersResponse activeList = orderService.getActiveInstantDriverOrders(targetDriverId);
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate")
                .header("Pragma", "no-cache")
                .body(ApiResponse.success(activeList, "Đồng bộ danh sách đơn Hỏa tốc đang thực hiện thành công"));
    }
}
