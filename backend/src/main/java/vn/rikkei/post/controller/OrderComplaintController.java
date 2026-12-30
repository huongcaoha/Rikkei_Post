package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.complaint.ComplaintCopilotSuggestionResponse;
import vn.rikkei.post.dto.complaint.CreateOrderComplaintRequest;
import vn.rikkei.post.dto.complaint.OrderComplaintResponse;
import vn.rikkei.post.dto.complaint.ResolveOrderComplaintRequest;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.ComplaintCopilotService;
import vn.rikkei.post.service.OrderComplaintService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/complaints")
@RequiredArgsConstructor
public class OrderComplaintController {

    private final OrderComplaintService complaintService;
    private final ComplaintCopilotService complaintCopilotService;

    @PostMapping
    @PreAuthorize("hasAnyRole('MERCHANT', 'ADMIN')")
    public ResponseEntity<ApiResponse<OrderComplaintResponse>> createComplaint(
            @Valid @RequestBody CreateOrderComplaintRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        OrderComplaintResponse response = complaintService.createComplaint(request, currentUser);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(response, "Đã gửi khiếu nại đơn hàng thành công"));
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('MERCHANT', 'ADMIN', 'SUPPORT')")
    public ResponseEntity<ApiResponse<Page<OrderComplaintResponse>>> getMyComplaints(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        Page<OrderComplaintResponse> result = complaintService.getMyComplaints(
                currentUser, PageRequest.of(page, size));
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @GetMapping("/order/{trackingCode}")
    @PreAuthorize("hasAnyRole('MERCHANT', 'ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'DISPATCHER', 'SUPPORT')")
    public ResponseEntity<ApiResponse<List<OrderComplaintResponse>>> getComplaintsByOrder(
            @PathVariable String trackingCode,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        List<OrderComplaintResponse> result = complaintService.getComplaintsByTrackingCode(trackingCode, currentUser);
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'SUPPORT')")
    public ResponseEntity<ApiResponse<Page<OrderComplaintResponse>>> getAllComplaints(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Page<OrderComplaintResponse> result = complaintService.getAllComplaints(
                status, PageRequest.of(page, size));
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @PatchMapping("/{complaintId}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'SUPPORT')")
    public ResponseEntity<ApiResponse<OrderComplaintResponse>> resolveComplaint(
            @PathVariable Long complaintId,
            @Valid @RequestBody ResolveOrderComplaintRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        OrderComplaintResponse response = complaintService.resolveComplaint(complaintId, request, currentUser);
        return ResponseEntity.ok(ApiResponse.success(response, "Cập nhật xử lý khiếu nại thành công"));
    }

    @PostMapping("/{complaintId}/ai-assist")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'SUPPORT')")
    public ResponseEntity<ApiResponse<ComplaintCopilotSuggestionResponse>> getAiCopilotAssist(
            @PathVariable Long complaintId
    ) {
        ComplaintCopilotSuggestionResponse response = complaintCopilotService.analyzeComplaint(complaintId);
        return ResponseEntity.ok(ApiResponse.success(response, "Phân tích AI Copilot hoàn tất"));
    }
}
