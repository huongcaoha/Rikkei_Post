package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.tms.CreateManifestRequest;
import vn.rikkei.post.dto.tms.LoadBagToManifestRequest;
import vn.rikkei.post.dto.tms.ManifestResponse;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.ShipmentManifestService;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/tms/manifests")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER', 'TRUCK_DRIVER')")
public class ShipmentManifestController {

    private static final Set<String> MANAGER_OR_STAFF_ROLES = Set.of(
            "ROLE_ADMIN", "ROLE_BRANCH_MANAGER", "ROLE_POST_OFFICE_MANAGER", "ROLE_WAREHOUSE_STAFF", "ROLE_DISPATCHER"
    );

    private final ShipmentManifestService manifestService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<ManifestResponse>>> getAllManifests(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        List<ManifestResponse> list = manifestService.getAllManifests();
        if (isDriverOnly(userDetails)) {
            list = list.stream().filter(m -> belongsToDriver(m, userDetails)).toList();
        }
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/hub/{hubId}")
    public ResponseEntity<ApiResponse<List<ManifestResponse>>> getManifestsByHub(
            @PathVariable Long hubId,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        List<ManifestResponse> list = manifestService.getManifestsByHub(hubId);
        if (isDriverOnly(userDetails)) {
            list = list.stream().filter(m -> belongsToDriver(m, userDetails)).toList();
        }
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ManifestResponse>> getManifestById(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        ManifestResponse res = manifestService.getManifestById(id);
        if (isDriverOnly(userDetails) && !belongsToDriver(res, userDetails)) {
            throw new AccessDeniedException("Bạn không có quyền xem bảng kê chuyến xe của tài xế khác!");
        }
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @GetMapping("/code/{code}")
    public ResponseEntity<ApiResponse<ManifestResponse>> getManifestByCode(
            @PathVariable String code,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        ManifestResponse res = manifestService.getManifestByCode(code);
        if (isDriverOnly(userDetails) && !belongsToDriver(res, userDetails)) {
            throw new AccessDeniedException("Bạn không có quyền xem bảng kê chuyến xe của tài xế khác!");
        }
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> createManifest(
            @Valid @RequestBody CreateManifestRequest request
    ) {
        ManifestResponse res = manifestService.createManifest(request);
        return ResponseEntity.ok(ApiResponse.success(res, "Khởi tạo bảng kê chuyến xe tải thành công"));
    }

    @PostMapping("/{id}/load-bag")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> loadBag(
            @PathVariable Long id,
            @Valid @RequestBody LoadBagToManifestRequest request
    ) {
        ManifestResponse res = manifestService.loadBagToManifest(id, request);
        return ResponseEntity.ok(ApiResponse.success(res, "Đã nạp bao tải lên chuyến xe"));
    }

    @DeleteMapping("/{id}/bags/{bagCode}")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> removeBag(
            @PathVariable Long id,
            @PathVariable String bagCode
    ) {
        ManifestResponse res = manifestService.removeBagFromManifest(id, bagCode);
        return ResponseEntity.ok(ApiResponse.success(res, "Đã dỡ bao tải khỏi chuyến xe"));
    }

    @PostMapping("/{id}/dispatch")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> dispatch(
            @PathVariable Long id
    ) {
        ManifestResponse res = manifestService.dispatchManifest(id);
        return ResponseEntity.ok(ApiResponse.success(res, "Đã khai xuất bến chuyến xe tải thành công"));
    }

    @PostMapping("/{id}/arrive")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> arrive(
            @PathVariable Long id
    ) {
        ManifestResponse res = manifestService.arriveManifest(id);
        return ResponseEntity.ok(ApiResponse.success(res, "Đã xác nhận chuyến xe cập bến Hub"));
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'BRANCH_MANAGER', 'POST_OFFICE_MANAGER', 'WAREHOUSE_STAFF', 'DISPATCHER')")
    public ResponseEntity<ApiResponse<ManifestResponse>> complete(
            @PathVariable Long id
    ) {
        ManifestResponse res = manifestService.completeManifest(id);
        return ResponseEntity.ok(ApiResponse.success(res, "Hoàn tất chuyến xe tải"));
    }

    private boolean isDriverOnly(CustomUserDetails userDetails) {
        if (userDetails == null) {
            return false;
        }
        boolean hasDriver = userDetails.getAuthorities().stream()
                .anyMatch(a -> "ROLE_TRUCK_DRIVER".equalsIgnoreCase(a.getAuthority()));
        boolean hasManagerOrStaff = userDetails.getAuthorities().stream()
                .anyMatch(a -> MANAGER_OR_STAFF_ROLES.contains(a.getAuthority().toUpperCase()));
        return hasDriver && !hasManagerOrStaff;
    }

    private boolean belongsToDriver(ManifestResponse manifest, CustomUserDetails driver) {
        if (manifest == null || driver == null) {
            return false;
        }
        String phone = driver.getPhoneNumber();
        if (phone != null && !phone.isBlank() && manifest.getDriverPhone() != null
                && phone.trim().equalsIgnoreCase(manifest.getDriverPhone().trim())) {
            return true;
        }
        String fullName = driver.getFullName();
        return fullName != null && !fullName.isBlank() && manifest.getDriverName() != null
                && fullName.trim().equalsIgnoreCase(manifest.getDriverName().trim());
    }
}
