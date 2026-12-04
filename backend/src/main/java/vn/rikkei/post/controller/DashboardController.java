package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.dashboard.RoleOverviewResponse;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.RoleOverviewService;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final RoleOverviewService roleOverviewService;

    @GetMapping("/overview")
    public ResponseEntity<ApiResponse<RoleOverviewResponse>> getRoleOverview(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @AuthenticationPrincipal CustomUserDetails currentUser
    ) {
        RoleOverviewResponse res = roleOverviewService.getOverview(currentUser, startDate, endDate);
        return ResponseEntity.ok(ApiResponse.ok("Lấy tổng quan quản trị theo vai trò thành công", res));
    }
}
