package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.dispatch.AssignDriverRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderRequest;
import vn.rikkei.post.dto.dispatch.DriverCancelOrderResponse;
import vn.rikkei.post.dto.dispatch.DriverEligibilityResponse;
import vn.rikkei.post.dto.dispatch.DriverRatingSummary;
import vn.rikkei.post.dto.dispatch.InternalOrderDto;
import vn.rikkei.post.dto.dispatch.InternalOrderStatusRequest;
import vn.rikkei.post.service.InternalDispatchService;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/internal/dispatch")
@RequiredArgsConstructor
public class InternalDispatchController {

    private final InternalDispatchService internalDispatchService;

    @Value("${app.internal-secret:rkp-internal-dispatch-secret-2026}")
    private String internalSecret;

    @GetMapping("/drivers/{driverId}/eligibility")
    public ResponseEntity<ApiResponse<DriverEligibilityResponse>> checkDriverEligibility(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @PathVariable Long driverId,
            @RequestParam(required = false, defaultValue = "0") BigDecimal shippingFee
    ) {
        verifySecret(secretHeader);
        return ResponseEntity.ok(ApiResponse.success(internalDispatchService.checkDriverEligibility(driverId, shippingFee)));
    }

    @GetMapping("/drivers/ratings")
    public ResponseEntity<ApiResponse<Map<Long, DriverRatingSummary>>> getDriverRatings(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @RequestParam(required = false) List<Long> driverIds
    ) {
        verifySecret(secretHeader);
        return ResponseEntity.ok(ApiResponse.success(internalDispatchService.getDriverRatings(driverIds)));
    }

    @PostMapping("/orders/{orderId}/assign")
    public ResponseEntity<ApiResponse<InternalOrderDto>> assignDriver(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @PathVariable Long orderId,
            @Valid @RequestBody AssignDriverRequest request
    ) {
        verifySecret(secretHeader);
        InternalOrderDto dto = internalDispatchService.assignDriverToOrder(orderId, request.getDriverId());
        return ResponseEntity.ok(ApiResponse.success(dto, "Gán tài xế Hỏa tốc thành công"));
    }

    @PostMapping("/orders/{orderId}/status")
    public ResponseEntity<ApiResponse<InternalOrderDto>> updateOrderStatus(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @PathVariable Long orderId,
            @Valid @RequestBody InternalOrderStatusRequest request
    ) {
        verifySecret(secretHeader);
        InternalOrderDto dto = internalDispatchService.updateInstantOrderStatus(orderId, request);
        return ResponseEntity.ok(ApiResponse.success(dto, "Cập nhật trạng thái đơn Hỏa tốc thành công"));
    }

    @PostMapping("/orders/{orderId}/driver-cancel")
    public ResponseEntity<ApiResponse<DriverCancelOrderResponse>> driverCancelOrder(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @PathVariable Long orderId,
            @Valid @RequestBody DriverCancelOrderRequest request
    ) {
        verifySecret(secretHeader);
        DriverCancelOrderResponse res = internalDispatchService.driverCancelOrder(orderId, request);
        return ResponseEntity.ok(ApiResponse.success(res, res.getMessage()));
    }

    @GetMapping("/orders/{orderId}")
    public ResponseEntity<ApiResponse<InternalOrderDto>> getOrder(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader,
            @PathVariable Long orderId
    ) {
        verifySecret(secretHeader);
        return ResponseEntity.ok(ApiResponse.success(internalDispatchService.getOrder(orderId)));
    }

    @GetMapping("/orders/searching")
    public ResponseEntity<ApiResponse<List<InternalOrderDto>>> getSearchingOrders(
            @RequestHeader(value = "X-Internal-Secret", required = false) String secretHeader
    ) {
        verifySecret(secretHeader);
        return ResponseEntity.ok(ApiResponse.success(internalDispatchService.getSearchingOrders()));
    }

    private void verifySecret(String secretHeader) {
        if (secretHeader == null || internalSecret == null
                || !MessageDigest.isEqual(
                        secretHeader.getBytes(StandardCharsets.UTF_8),
                        internalSecret.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "X-Internal-Secret không hợp lệ hoặc bị thiếu");
        }
    }
}
