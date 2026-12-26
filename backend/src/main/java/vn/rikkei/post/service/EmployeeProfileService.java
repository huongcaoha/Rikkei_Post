package vn.rikkei.post.service;

import vn.rikkei.post.dto.staff.DriverApprovalRequest;
import vn.rikkei.post.dto.staff.EmployeeProfileDto;
import vn.rikkei.post.dto.staff.StaffProfileSummaryDto;
import vn.rikkei.post.security.CustomUserDetails;

import java.util.List;

public interface EmployeeProfileService {

    List<StaffProfileSummaryDto> getAllStaffProfiles(String approvalStatus, String role);

    EmployeeProfileDto getProfileByUserId(Long userId, CustomUserDetails currentUser);

    EmployeeProfileDto getMyProfile(CustomUserDetails currentUser);

    EmployeeProfileDto upsertProfile(Long userId, EmployeeProfileDto request, CustomUserDetails currentUser);

    EmployeeProfileDto approveOrRejectDriver(Long userId, DriverApprovalRequest request, CustomUserDetails currentUser);

    void deleteDriverProfile(Long userId, CustomUserDetails currentUser);
}
