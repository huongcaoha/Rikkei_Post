package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.staff.DriverApprovalRequest;
import vn.rikkei.post.dto.staff.EmployeeProfileDto;
import vn.rikkei.post.dto.staff.StaffProfileSummaryDto;
import vn.rikkei.post.entity.EmployeeFaceProfile;
import vn.rikkei.post.entity.EmployeeProfile;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.EmployeeProfileService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmployeeProfileServiceImpl implements EmployeeProfileService {

    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_MERCHANT = "ROLE_MERCHANT";
    private static final String ROLE_INSTANT_DRIVER = "ROLE_INSTANT_DRIVER";
    private static final Set<String> PROTECTED_STAFF_ROLES = Set.of(
            ROLE_ADMIN, ROLE_BRANCH_MANAGER, ROLE_POST_OFFICE_MANAGER,
            "ROLE_ACCOUNTANT", "ROLE_INVENTORY_MANAGER"
    );

    private static final String STATUS_PENDING_APPROVAL = "PENDING_APPROVAL";
    private static final String STATUS_APPROVED = "APPROVED";
    private static final String STATUS_REJECTED = "REJECTED";
    private static final String STATUS_DELETED = "DELETED";

    private final UserRepository userRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final MerchantWalletRepository merchantWalletRepository;

    @Autowired(required = false)
    private RefreshTokenRepository refreshTokenRepository;
    @Autowired(required = false)
    private UserDeviceTokenRepository userDeviceTokenRepository;
    @Autowired(required = false)
    private NotificationRepository notificationRepository;
    @Autowired(required = false)
    private EmployeeFaceProfileRepository faceProfileRepository;
    @Autowired(required = false)
    private MerchantAddressRepository merchantAddressRepository;
    @Autowired(required = false)
    private OrderRepository orderRepository;
    @Autowired(required = false)
    private WalletTransactionRepository walletTransactionRepository;
    @Autowired(required = false)
    private DriverWalletTopupRepository driverWalletTopupRepository;
    @Autowired(required = false)
    private AttendanceRecordRepository attendanceRecordRepository;
    @Autowired(required = false)
    private PayrollRecordRepository payrollRecordRepository;
    @Autowired(required = false)
    private EmployeeFaceProfileRepository employeeFaceProfileRepository;

    @Override
    @Transactional(readOnly = true)
    public List<StaffProfileSummaryDto> getAllStaffProfiles(String approvalStatus, String role) {
        List<User> users = userRepository.findAll();
        List<User> staffUsers = users.stream()
                .filter(u -> !STATUS_DELETED.equalsIgnoreCase(u.getApprovalStatus()))
                .filter(u -> u.getRoles() != null && u.getRoles().stream().anyMatch(r ->
                        !ROLE_MERCHANT.equalsIgnoreCase(r.getRoleName()) || u.getRoles().size() > 1))
                .filter(u -> {
                    if (approvalStatus == null || approvalStatus.isBlank() || "ALL".equalsIgnoreCase(approvalStatus)) {
                        return true;
                    }
                    String effectiveStatus = u.getApprovalStatus() != null ? u.getApprovalStatus() : STATUS_APPROVED;
                    return approvalStatus.trim().equalsIgnoreCase(effectiveStatus);
                })
                .filter(u -> {
                    if (role == null || role.isBlank() || "ALL".equalsIgnoreCase(role)) {
                        return true;
                    }
                    return u.getRoles().stream().anyMatch(r -> role.trim().equalsIgnoreCase(r.getRoleName()));
                })
                .toList();

        List<Long> userIds = staffUsers.stream().map(User::getId).toList();
        Map<Long, EmployeeProfile> profileMap = userIds.isEmpty()
                ? Collections.emptyMap()
                : employeeProfileRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(EmployeeProfile::getUserId, p -> p, (a, b) -> a));

        return staffUsers.stream()
                .map(u -> {
                    EmployeeProfile p = profileMap.get(u.getId());
                    return StaffProfileSummaryDto.builder()
                            .userId(u.getId())
                            .username(u.getUsername())
                            .fullName(u.getFullName())
                            .phoneNumber(u.getPhoneNumber())
                            .email(u.getEmail())
                            .roles(u.getRoles().stream().map(Role::getRoleName).sorted().toList())
                            .managedProvinceId(u.getManagedProvinceId())
                            .managedProvinceName(u.getManagedProvinceName())
                            .assignedPostOfficeId(u.getAssignedPostOfficeId())
                            .postOfficeName(u.getPostOfficeName())
                            .isActive(u.getIsActive())
                            .approvalStatus(u.getApprovalStatus() != null ? u.getApprovalStatus() : STATUS_APPROVED)
                            .profile(mapToDto(u, p))
                            .createdAt(u.getCreatedAt())
                            .build();
                })
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public EmployeeProfileDto getProfileByUserId(Long userId, CustomUserDetails currentUser) {
        enforceProfileReadOrWriteAccess(userId, currentUser);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng ID: " + userId));
        EmployeeProfile profile = employeeProfileRepository.findByUserId(userId).orElse(null);
        return mapToDto(user, profile);
    }

    @Override
    @Transactional(readOnly = true)
    public EmployeeProfileDto getMyProfile(CustomUserDetails currentUser) {
        if (currentUser == null) {
            throw new AccessDeniedException("Chưa xác thực người dùng");
        }
        return getProfileByUserId(currentUser.getId(), currentUser);
    }

    @Override
    @Transactional
    public EmployeeProfileDto upsertProfile(Long userId, EmployeeProfileDto request, CustomUserDetails currentUser) {
        enforceProfileReadOrWriteAccess(userId, currentUser);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng ID: " + userId));

        EmployeeProfile profile = employeeProfileRepository.findByUserId(userId)
                .orElseGet(() -> EmployeeProfile.builder().userId(userId).build());

        if (request != null) {
            if (request.getCitizenId() != null) profile.setCitizenId(request.getCitizenId().trim());
            if (request.getDateOfBirth() != null) profile.setDateOfBirth(request.getDateOfBirth());
            if (request.getPermanentAddress() != null) profile.setPermanentAddress(request.getPermanentAddress().trim());
            if (request.getEmergencyContactName() != null) profile.setEmergencyContactName(request.getEmergencyContactName().trim());
            if (request.getEmergencyContactPhone() != null) profile.setEmergencyContactPhone(request.getEmergencyContactPhone().trim());
            if (request.getDriverLicenseNumber() != null) profile.setDriverLicenseNumber(request.getDriverLicenseNumber().trim());
            if (request.getDriverLicenseClass() != null) profile.setDriverLicenseClass(request.getDriverLicenseClass().trim());
            if (request.getVehiclePlate() != null) profile.setVehiclePlate(request.getVehiclePlate().trim());
            if (request.getVehicleBrand() != null) profile.setVehicleBrand(request.getVehicleBrand().trim());
            if (request.getIdCardFrontUrl() != null) profile.setIdCardFrontUrl(request.getIdCardFrontUrl().trim());
            if (request.getIdCardBackUrl() != null) profile.setIdCardBackUrl(request.getIdCardBackUrl().trim());
            if (request.getDriverLicenseUrl() != null) profile.setDriverLicenseUrl(request.getDriverLicenseUrl().trim());
            if (request.getCriminalRecordUrl() != null) profile.setCriminalRecordUrl(request.getCriminalRecordUrl().trim());
        }

        // Self-update (non-manager) strictly never overwrites approvedBy, approvedAt, rejectionReason, or approvalStatus.
        EmployeeProfile saved = employeeProfileRepository.save(profile);
        return mapToDto(user, saved);
    }

    @Override
    @Transactional
    public EmployeeProfileDto approveOrRejectDriver(Long userId, DriverApprovalRequest request, CustomUserDetails currentUser) {
        if (!isManager(currentUser)) {
            throw new AccessDeniedException("Chỉ Quản trị viên hoặc Quản lý chi nhánh/bưu cục mới có quyền xét duyệt tài xế!");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài xế ID: " + userId));

        String currentStatus = user.getApprovalStatus() != null
                ? user.getApprovalStatus().trim().toUpperCase()
                : STATUS_APPROVED;
        if (!STATUS_PENDING_APPROVAL.equals(currentStatus)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Hồ sơ tài xế hiện đang ở trạng thái [" + currentStatus + "]. Chỉ hồ sơ [PENDING_APPROVAL] mới được phép duyệt hoặc từ chối!"
            );
        }

        String rawDecision = null;
        if (request != null) {
            rawDecision = request.getAction() != null && !request.getAction().isBlank()
                    ? request.getAction()
                    : request.getStatus();
        }
        if (rawDecision == null || rawDecision.isBlank()) {
            throw new IllegalArgumentException("Thiếu hành động xét duyệt (APPROVE hoặc REJECT)!");
        }

        String normalized = rawDecision.trim().toUpperCase();
        boolean isApprove = "APPROVE".equals(normalized) || STATUS_APPROVED.equals(normalized);
        boolean isReject = "REJECT".equals(normalized) || STATUS_REJECTED.equals(normalized);

        if (!isApprove && !isReject) {
            throw new IllegalArgumentException("Hành động xét duyệt không hợp lệ: " + rawDecision);
        }

        EmployeeProfile profile = employeeProfileRepository.findByUserId(userId)
                .orElseGet(() -> EmployeeProfile.builder().userId(userId).build());

        Long approverId = currentUser != null ? currentUser.getId() : null;
        LocalDateTime now = LocalDateTime.now();

        if (isApprove) {
            user.setApprovalStatus(STATUS_APPROVED);
            user.setIsActive(true);
            profile.setApprovedBy(approverId);
            profile.setApprovedAt(now);
            profile.setRejectionReason(null);
            userRepository.save(user);
            EmployeeProfile savedProfile = employeeProfileRepository.save(profile);
            ensureWalletExists(user);
            log.info("Đã duyệt tài xế ID={} ({}) bởi quản lý ID={}", userId, user.getUsername(), approverId);
            return mapToDto(user, savedProfile);
        } else {
            String reason = (request != null && request.getRejectionReason() != null && !request.getRejectionReason().isBlank())
                    ? request.getRejectionReason().trim()
                    : "Hồ sơ không đạt yêu cầu xét duyệt của văn phòng.";
            user.setApprovalStatus(STATUS_REJECTED);
            user.setIsActive(false);
            profile.setApprovedBy(approverId);
            profile.setApprovedAt(now);
            profile.setRejectionReason(reason);
            userRepository.save(user);
            EmployeeProfile savedProfile = employeeProfileRepository.save(profile);
            log.info("Đã từ chối tài xế ID={} ({}) bởi quản lý ID={}, lý do: {}", userId, user.getUsername(), approverId, reason);
            return mapToDto(user, savedProfile);
        }
    }

    @Override
    @Transactional
    public void deleteDriverProfile(Long userId, CustomUserDetails currentUser) {
        if (!isManager(currentUser)) {
            throw new AccessDeniedException("Chỉ Quản trị viên hoặc Quản lý chi nhánh/bưu cục mới có quyền xóa hồ sơ tài xế!");
        }
        if (currentUser != null && Objects.equals(userId, currentUser.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Không thể tự xóa hồ sơ của chính mình!");
        }

        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài xế ID: " + userId));

        boolean isInstantDriver = target.getRoles() != null && target.getRoles().stream()
                .anyMatch(r -> ROLE_INSTANT_DRIVER.equalsIgnoreCase(r.getRoleName()));
        boolean hasProtectedRole = target.getRoles() != null && target.getRoles().stream()
                .anyMatch(r -> r.getRoleName() != null && PROTECTED_STAFF_ROLES.contains(r.getRoleName().trim().toUpperCase()));
        if (!isInstantDriver || hasProtectedRole) {
            throw new AccessDeniedException("Chỉ được phép xóa hồ sơ tài xế Hỏa tốc (ROLE_INSTANT_DRIVER), không được xóa tài khoản quản trị hoặc quản lý!");
        }

        if (!hasAuthority(currentUser, ROLE_ADMIN)) {
            enforceNonAdminManagerScope(target, currentUser);
        }

        if (orderRepository != null) {
            boolean hasActiveDispatch = orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(
                    userId, List.of("ASSIGNED", "PICKED_UP", "RETURNING"));
            List<vn.rikkei.post.entity.Order> activeStatusOrders = orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(
                    userId, "INSTANT", List.of("PICKED_UP", "DELIVERING", "RETURNING"));
            if (hasActiveDispatch || (activeStatusOrders != null && !activeStatusOrders.isEmpty())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Không thể xóa hồ sơ tài xế đang có đơn hàng chưa hoàn tất!");
            }
        }

        cleanupUserArtifacts(userId);

        boolean hasHistoricalOrders = orderRepository != null
                && orderRepository.existsByInstantDriverIdOrAssignedShipperIdOrMerchantId(userId, userId, userId);
        boolean hasWalletTx = walletTransactionRepository != null && walletTransactionRepository.existsByMerchantId(userId);
        boolean hasTopups = driverWalletTopupRepository != null && driverWalletTopupRepository.existsByDriverId(userId);
        boolean hasAttendance = attendanceRecordRepository != null && attendanceRecordRepository.existsByUserId(userId);
        boolean hasPayroll = payrollRecordRepository != null && payrollRecordRepository.existsByUserId(userId);

        Optional<MerchantWallet> walletOpt = merchantWalletRepository.findByMerchantId(userId);
        boolean hasNonZeroWallet = walletOpt.isPresent() && (
                (walletOpt.get().getAvailableBalance() != null && walletOpt.get().getAvailableBalance().compareTo(BigDecimal.ZERO) > 0)
                        || (walletOpt.get().getHoldingCodBalance() != null && walletOpt.get().getHoldingCodBalance().compareTo(BigDecimal.ZERO) > 0));

        if (!hasHistoricalOrders && !hasWalletTx && !hasTopups && !hasAttendance && !hasPayroll && !hasNonZeroWallet) {
            walletOpt.ifPresent(merchantWalletRepository::delete);
            userRepository.delete(target);
            log.info("Đã xóa hoàn toàn hồ sơ & tài khoản tài xế ID={} bởi quản lý ID={}", userId, currentUser != null ? currentUser.getId() : null);
        } else {
            archiveDeletedUser(target, userId);
            log.info("Đã lưu trữ (archive) tài khoản tài xế ID={} để bảo toàn lịch sử đơn/tài chính, giải phóng thông tin đăng ký lại.", userId);
        }
    }

    private void enforceNonAdminManagerScope(User target, CustomUserDetails currentUser) {
        if (hasAuthority(currentUser, ROLE_BRANCH_MANAGER) && target.getManagedProvinceId() != null) {
            Integer mgrProv = userRepository.findById(currentUser.getId()).map(User::getManagedProvinceId).orElse(null);
            if (mgrProv != null && !mgrProv.equals(target.getManagedProvinceId())) {
                throw new AccessDeniedException("Bạn không có quyền xóa hồ sơ tài xế ngoài phạm vi chi nhánh tỉnh của mình!");
            }
        }
        if (hasAuthority(currentUser, ROLE_POST_OFFICE_MANAGER) && target.getAssignedPostOfficeId() != null) {
            Long mgrPo = userRepository.findById(currentUser.getId()).map(User::getAssignedPostOfficeId).orElse(null);
            if (mgrPo != null && !mgrPo.equals(target.getAssignedPostOfficeId())) {
                throw new AccessDeniedException("Bạn không có quyền xóa hồ sơ tài xế ngoài bưu cục của mình!");
            }
        }
    }

    private void cleanupUserArtifacts(Long userId) {
        if (employeeProfileRepository != null) employeeProfileRepository.deleteByUserId(userId);
        if (refreshTokenRepository != null) refreshTokenRepository.deleteByUserId(userId);
        if (userDeviceTokenRepository != null) userDeviceTokenRepository.deleteByUserId(userId);
        if (notificationRepository != null) notificationRepository.deleteByUserId(userId);
        if (faceProfileRepository != null) faceProfileRepository.deleteByUserId(userId);
        if (merchantAddressRepository != null) merchantAddressRepository.deleteByMerchantId(userId);
    }

    private void archiveDeletedUser(User target, Long userId) {
        long nowMs = System.currentTimeMillis();
        String archivedUsername = "del_" + userId + "_" + (nowMs % 1000000L);
        String archivedPhone = "D" + userId + "_" + (nowMs % 100000L);
        if (archivedPhone.length() > 15) {
            archivedPhone = archivedPhone.substring(0, 15);
        }
        target.setUsername(archivedUsername);
        target.setPhoneNumber(archivedPhone);
        target.setEmail("deleted_" + userId + "_" + nowMs + "@deleted.local");
        target.setIsActive(false);
        target.setApprovalStatus(STATUS_DELETED);
        target.setRoles(new HashSet<>());
        userRepository.save(target);
    }

    private boolean hasAuthority(CustomUserDetails userDetails, String roleName) {
        return userDetails != null && userDetails.getAuthorities() != null
                && userDetails.getAuthorities().stream().anyMatch(a -> roleName.equalsIgnoreCase(a.getAuthority()));
    }

    private void ensureWalletExists(User user) {
        if (merchantWalletRepository.findByMerchantId(user.getId()).isPresent()) {
            return;
        }
        MerchantWallet wallet = MerchantWallet.builder()
                .merchantId(user.getId())
                .availableBalance(BigDecimal.ZERO)
                .holdingCodBalance(BigDecimal.ZERO)
                .totalWithdrawn(BigDecimal.ZERO)
                .bankName("Ví nội bộ Rikkei Post")
                .bankAccountNumber(user.getPhoneNumber() != null ? user.getPhoneNumber() : "RKP" + user.getId())
                .bankAccountHolder(user.getFullName() != null ? user.getFullName() : "TÀI XẾ #" + user.getId())
                .build();
        merchantWalletRepository.save(wallet);
    }

    private void enforceProfileReadOrWriteAccess(Long targetUserId, CustomUserDetails currentUser) {
        if (currentUser == null) {
            throw new AccessDeniedException("Chưa xác thực người dùng");
        }
        if (isManager(currentUser) || Objects.equals(currentUser.getId(), targetUserId)) {
            return;
        }
        throw new AccessDeniedException("Bạn không có quyền xem hoặc chỉnh sửa hồ sơ nhân sự của người khác!");
    }

    private boolean isManager(CustomUserDetails userDetails) {
        if (userDetails == null || userDetails.getAuthorities() == null) {
            return false;
        }
        return userDetails.getAuthorities().stream().anyMatch(a ->
                ROLE_ADMIN.equalsIgnoreCase(a.getAuthority()) ||
                ROLE_BRANCH_MANAGER.equalsIgnoreCase(a.getAuthority()) ||
                ROLE_POST_OFFICE_MANAGER.equalsIgnoreCase(a.getAuthority()));
    }

    private EmployeeProfileDto mapToDto(User user, EmployeeProfile profile) {
        String effectiveStatus = user.getApprovalStatus() != null ? user.getApprovalStatus() : STATUS_APPROVED;
        String avatarUrl = user.getAvatarUrl();
        if ((avatarUrl == null || avatarUrl.isBlank()) && employeeFaceProfileRepository != null) {
            avatarUrl = employeeFaceProfileRepository.findByUserId(user.getId())
                    .map(EmployeeFaceProfile::getFacePhotoUrl)
                    .orElse(null);
        }
        if (profile == null) {
            return EmployeeProfileDto.builder()
                    .userId(user.getId())
                    .username(user.getUsername())
                    .fullName(user.getFullName())
                    .phoneNumber(user.getPhoneNumber())
                    .email(user.getEmail())
                    .avatarUrl(avatarUrl)
                    .approvalStatus(effectiveStatus)
                    .build();
        }
        return EmployeeProfileDto.builder()
                .id(profile.getId())
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .phoneNumber(user.getPhoneNumber())
                .email(user.getEmail())
                .avatarUrl(avatarUrl)
                .approvalStatus(effectiveStatus)
                .citizenId(profile.getCitizenId())
                .dateOfBirth(profile.getDateOfBirth())
                .permanentAddress(profile.getPermanentAddress())
                .emergencyContactName(profile.getEmergencyContactName())
                .emergencyContactPhone(profile.getEmergencyContactPhone())
                .driverLicenseNumber(profile.getDriverLicenseNumber())
                .driverLicenseClass(profile.getDriverLicenseClass())
                .vehiclePlate(profile.getVehiclePlate())
                .vehicleBrand(profile.getVehicleBrand())
                .idCardFrontUrl(profile.getIdCardFrontUrl())
                .idCardBackUrl(profile.getIdCardBackUrl())
                .driverLicenseUrl(profile.getDriverLicenseUrl())
                .criminalRecordUrl(profile.getCriminalRecordUrl())
                .approvedBy(profile.getApprovedBy())
                .approvedAt(profile.getApprovedAt())
                .rejectionReason(profile.getRejectionReason())
                .createdAt(profile.getCreatedAt())
                .updatedAt(profile.getUpdatedAt())
                .build();
    }
}
