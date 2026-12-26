package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.staff.DriverApprovalRequest;
import vn.rikkei.post.dto.staff.EmployeeProfileDto;
import vn.rikkei.post.dto.staff.StaffProfileSummaryDto;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.EmployeeProfileService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/staff")
@RequiredArgsConstructor
public class EmployeeProfileController {

    private final EmployeeProfileService employeeProfileService;

    @GetMapping("/profiles")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER')")
    public ResponseEntity<ApiResponse<List<StaffProfileSummaryDto>>> getStaffProfiles(
            @RequestParam(required = false) String approvalStatus,
            @RequestParam(required = false) String role
    ) {
        List<StaffProfileSummaryDto> list = employeeProfileService.getAllStaffProfiles(approvalStatus, role);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/me/profile")
    public ResponseEntity<ApiResponse<EmployeeProfileDto>> getMyProfile(
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        EmployeeProfileDto dto = employeeProfileService.getMyProfile(currentUser);
        return ResponseEntity.ok(ApiResponse.success(dto));
    }

    @GetMapping("/{userId}/profile")
    public ResponseEntity<ApiResponse<EmployeeProfileDto>> getProfileByUserId(
            @PathVariable Long userId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        EmployeeProfileDto dto = employeeProfileService.getProfileByUserId(userId, currentUser);
        return ResponseEntity.ok(ApiResponse.success(dto));
    }

    @PutMapping("/{userId}/profile")
    public ResponseEntity<ApiResponse<EmployeeProfileDto>> upsertProfile(
            @PathVariable Long userId,
            @RequestBody EmployeeProfileDto request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        EmployeeProfileDto dto = employeeProfileService.upsertProfile(userId, request, currentUser);
        return ResponseEntity.ok(ApiResponse.success(dto, "Cập nhật hồ sơ nhân sự thành công"));
    }

    @PatchMapping("/{userId}/approval")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER')")
    public ResponseEntity<ApiResponse<EmployeeProfileDto>> approveOrRejectDriver(
            @PathVariable Long userId,
            @RequestBody DriverApprovalRequest request,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        EmployeeProfileDto dto = employeeProfileService.approveOrRejectDriver(userId, request, currentUser);
        return ResponseEntity.ok(ApiResponse.success(dto, "Cập nhật trạng thái xét duyệt tài xế thành công"));
    }

    @DeleteMapping("/{userId}/profile")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER')")
    public ResponseEntity<ApiResponse<Void>> deleteDriverProfile(
            @PathVariable Long userId,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        employeeProfileService.deleteDriverProfile(userId, currentUser);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã xóa hồ sơ tài xế thành công"));
    }
}
