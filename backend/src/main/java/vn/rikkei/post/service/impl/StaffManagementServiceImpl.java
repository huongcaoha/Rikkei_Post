package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.staff.CreateStaffRequest;
import vn.rikkei.post.dto.staff.StaffUserResponse;
import vn.rikkei.post.dto.staff.UpdateStaffRequest;
import vn.rikkei.post.entity.Province;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.ProvinceRepository;
import vn.rikkei.post.repository.RoleRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.StaffManagementService;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class StaffManagementServiceImpl implements StaffManagementService {

    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";
    private static final String ROLE_SHIPPER = "ROLE_SHIPPER";
    private static final String ROLE_WAREHOUSE_STAFF = "ROLE_WAREHOUSE_STAFF";
    private static final String ROLE_TRUCK_DRIVER = "ROLE_TRUCK_DRIVER";
    private static final String ROLE_MERCHANT = "ROLE_MERCHANT";
    private static final String ERR_STAFF_NOT_FOUND = "Không tìm thấy nhân viên với ID: ";

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final ProvinceRepository provinceRepository;
    private final WarehouseRepository warehouseRepository;
    private final PasswordEncoder passwordEncoder;
    private final vn.rikkei.post.repository.EmployeeFaceProfileRepository faceProfileRepository;

    @Override
    public List<String> getAssignableRoles(CustomUserDetails currentUser) {
        if (hasRole(currentUser, ROLE_ADMIN)) {
            List<String> dbRoles = roleRepository.findAll().stream()
                    .map(Role::getRoleName)
                    .sorted()
                    .toList();
            if (!dbRoles.isEmpty()) {
                return dbRoles;
            }
            return List.of(ROLE_ADMIN, "ROLE_INVENTORY_MANAGER", "ROLE_ACCOUNTANT", ROLE_BRANCH_MANAGER,
                    ROLE_POST_OFFICE_MANAGER, ROLE_SHIPPER, ROLE_WAREHOUSE_STAFF, ROLE_TRUCK_DRIVER, ROLE_MERCHANT);
        } else if (hasRole(currentUser, ROLE_BRANCH_MANAGER)) {
            return List.of(ROLE_POST_OFFICE_MANAGER, ROLE_SHIPPER, ROLE_WAREHOUSE_STAFF, ROLE_TRUCK_DRIVER);
        } else if (hasRole(currentUser, ROLE_POST_OFFICE_MANAGER)) {
            return List.of(ROLE_SHIPPER, ROLE_WAREHOUSE_STAFF, ROLE_TRUCK_DRIVER);
        }
        return Collections.emptyList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<StaffUserResponse> getStaffList(CustomUserDetails currentUser, String roleFilter, Integer provinceFilter, Long postOfficeFilter) {
        List<User> users = userRepository.findAll();

        List<User> staffUsers = users.stream()
                .filter(u -> u.getRoles().stream().anyMatch(r ->
                        !r.getRoleName().equals(ROLE_MERCHANT) || u.getRoles().size() > 1 || r.getRoleName().equals(ROLE_ADMIN)
                ))
                .toList();

        boolean isAdmin = hasRole(currentUser, ROLE_ADMIN);
        boolean isBranchManager = hasRole(currentUser, ROLE_BRANCH_MANAGER);
        boolean isPostOfficeManager = hasRole(currentUser, ROLE_POST_OFFICE_MANAGER);

        if (isBranchManager && !isAdmin) {
            Integer managedProvId = getManagedProvinceId(currentUser);
            if (managedProvId != null) {
                staffUsers = staffUsers.stream()
                        .filter(u -> managedProvId.equals(u.getManagedProvinceId()))
                        .toList();
            }
        } else if (isPostOfficeManager && !isAdmin) {
            Long assignedPoId = getAssignedPostOfficeId(currentUser);
            if (assignedPoId != null) {
                staffUsers = staffUsers.stream()
                        .filter(u -> assignedPoId.equals(u.getAssignedPostOfficeId()))
                        .toList();
            }
        }

        if (roleFilter != null && !roleFilter.isBlank() && !roleFilter.equals("ALL")) {
            staffUsers = staffUsers.stream()
                    .filter(u -> u.getRoles().stream().anyMatch(r -> r.getRoleName().equalsIgnoreCase(roleFilter)))
                    .toList();
        }
        if (provinceFilter != null) {
            staffUsers = staffUsers.stream()
                    .filter(u -> provinceFilter.equals(u.getManagedProvinceId()))
                    .toList();
        }
        if (postOfficeFilter != null) {
            staffUsers = staffUsers.stream()
                    .filter(u -> postOfficeFilter.equals(u.getAssignedPostOfficeId()))
                    .toList();
        }

        return staffUsers.stream().map(this::mapToResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public StaffUserResponse getStaffById(Long id, CustomUserDetails currentUser) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_STAFF_NOT_FOUND + id));
        checkAccessPermission(user, currentUser);
        return mapToResponse(user);
    }

    @Override
    @Transactional
    public StaffUserResponse createStaff(CreateStaffRequest request, CustomUserDetails currentUser) {
        boolean isAdmin = hasRole(currentUser, ROLE_ADMIN);
        boolean isBranchManager = hasRole(currentUser, ROLE_BRANCH_MANAGER);
        boolean isPostOfficeManager = hasRole(currentUser, ROLE_POST_OFFICE_MANAGER);

        List<String> effectiveRoles = request.getRoles();
        if (effectiveRoles == null || effectiveRoles.isEmpty()) {
            throw new IllegalArgumentException("Phải chọn ít nhất một vai trò (Role)");
        }

        validateAssignableRolePermissions(effectiveRoles, isAdmin, isBranchManager, isPostOfficeManager);
        Set<Role> roles = resolveOrCreateRoles(effectiveRoles);

        Integer managedProvId = (isBranchManager && !isAdmin)
                ? getManagedProvinceId(currentUser)
                : request.getManagedProvinceId();
        Long assignedPoId = resolveAssignedPostOfficeId(request.getAssignedPostOfficeId(), roles, isAdmin, isPostOfficeManager, currentUser);

        String provName = managedProvId != null
                ? provinceRepository.findById(managedProvId).map(Province::getName).orElse(null)
                : null;
        String poName = assignedPoId != null
                ? warehouseRepository.findById(assignedPoId).map(Warehouse::getName).orElse(null)
                : null;

        Optional<User> existingUserOpt = userRepository.findByUsername(request.getUsername());
        User userToSave = existingUserOpt
                .map(existing -> upgradeMerchantToStaff(existing, request, roles, managedProvId, provName, assignedPoId, poName))
                .orElseGet(() -> buildNewStaffUser(request, roles, managedProvId, provName, assignedPoId, poName));

        User saved = userRepository.save(userToSave);
        log.info("Đã tạo/phân quyền nhân viên: {} ({}) bởi user: {}", saved.getFullName(), saved.getUsername(), currentUser.getUsername());
        return mapToResponse(saved);
    }

    private void validateAssignableRolePermissions(
            List<String> effectiveRoles,
            boolean isAdmin,
            boolean isBranchManager,
            boolean isPostOfficeManager
    ) {
        for (String rName : effectiveRoles) {
            if (ROLE_ADMIN.equalsIgnoreCase(rName) && !isAdmin) {
                throw new IllegalArgumentException("Không được phép tạo tài khoản với quyền Quản trị viên (ROLE_ADMIN)!");
            }
            if (isBranchManager && !isAdmin && ROLE_BRANCH_MANAGER.equalsIgnoreCase(rName)) {
                throw new IllegalArgumentException("Quản lý chi nhánh không được phép tạo tài khoản Quản lý chi nhánh khác!");
            }
            if (isPostOfficeManager && !isAdmin
                    && (ROLE_BRANCH_MANAGER.equalsIgnoreCase(rName) || ROLE_POST_OFFICE_MANAGER.equalsIgnoreCase(rName))) {
                throw new IllegalArgumentException("Quản lý bưu cục chỉ được tạo nhân viên bưu tá (Shipper) hoặc nhân viên kho!");
            }
        }
    }

    private Set<Role> resolveOrCreateRoles(List<String> effectiveRoles) {
        Set<Role> roles = new HashSet<>();
        for (String roleName : effectiveRoles) {
            Role role = roleRepository.findByRoleName(roleName.toUpperCase())
                    .orElseGet(() -> roleRepository.save(Role.builder()
                            .roleName(roleName.toUpperCase())
                            .description("Vai trò " + roleName)
                            .build()));
            roles.add(role);
        }
        return roles;
    }

    private Long resolveAssignedPostOfficeId(
            Long requestPoId,
            Set<Role> roles,
            boolean isAdmin,
            boolean isPostOfficeManager,
            CustomUserDetails currentUser
    ) {
        if (roles.stream().anyMatch(r -> ROLE_BRANCH_MANAGER.equalsIgnoreCase(r.getRoleName()))) {
            return null;
        }
        return (isPostOfficeManager && !isAdmin) ? getAssignedPostOfficeId(currentUser) : requestPoId;
    }

    private User upgradeMerchantToStaff(
            User existing,
            CreateStaffRequest request,
            Set<Role> roles,
            Integer managedProvId,
            String provName,
            Long assignedPoId,
            String poName
    ) {
        boolean isStaffAlready = existing.getRoles().stream()
                .anyMatch(r -> !r.getRoleName().equals(ROLE_MERCHANT));
        if (isStaffAlready) {
            throw new IllegalArgumentException("Tên đăng nhập '" + request.getUsername() + "' đã tồn tại trong danh sách nhân sự!");
        }
        if (request.getPhoneNumber() != null && !request.getPhoneNumber().equals(existing.getPhoneNumber())
                && userRepository.existsByPhoneNumber(request.getPhoneNumber())) {
            throw new IllegalArgumentException("Số điện thoại '" + request.getPhoneNumber() + "' đã được sử dụng bởi tài khoản khác!");
        }
        if (request.getEmail() != null && !request.getEmail().equalsIgnoreCase(existing.getEmail())
                && userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email '" + request.getEmail() + "' đã được sử dụng bởi tài khoản khác!");
        }
        existing.setFullName(request.getFullName());
        if (request.getPhoneNumber() != null && !request.getPhoneNumber().isBlank()) {
            existing.setPhoneNumber(request.getPhoneNumber());
        }
        if (request.getEmail() != null && !request.getEmail().isBlank()) {
            existing.setEmail(request.getEmail());
        }
        if (request.getPassword() != null && !request.getPassword().isBlank()) {
            existing.setPassword(passwordEncoder.encode(request.getPassword()));
        }
        existing.getRoles().addAll(roles);
        existing.setManagedProvinceId(managedProvId);
        existing.setManagedProvinceName(provName);
        existing.setAssignedPostOfficeId(assignedPoId);
        existing.setPostOfficeName(poName);
        existing.setIsActive(true);
        return existing;
    }

    private User buildNewStaffUser(
            CreateStaffRequest request,
            Set<Role> roles,
            Integer managedProvId,
            String provName,
            Long assignedPoId,
            String poName
    ) {
        if (userRepository.existsByPhoneNumber(request.getPhoneNumber())) {
            throw new IllegalArgumentException("Số điện thoại '" + request.getPhoneNumber() + "' đã được sử dụng!");
        }
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email '" + request.getEmail() + "' đã được sử dụng!");
        }
        return User.builder()
                .username(request.getUsername())
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName())
                .phoneNumber(request.getPhoneNumber())
                .email(request.getEmail())
                .roles(roles)
                .managedProvinceId(managedProvId)
                .managedProvinceName(provName)
                .assignedPostOfficeId(assignedPoId)
                .postOfficeName(poName)
                .isActive(true)
                .build();
    }

    @Override
    @Transactional
    public StaffUserResponse updateStaff(Long id, UpdateStaffRequest request, CustomUserDetails currentUser) {
        if (!hasRole(currentUser, ROLE_ADMIN)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Từ chối quyền hạn: Quản lý chi nhánh và Quản lý bưu cục chỉ có quyền tạo tài khoản nhân viên mới, không có quyền chỉnh sửa thông tin của các tài khoản khác!");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_STAFF_NOT_FOUND + id));

        checkAccessPermission(user, currentUser);
        applyBasicStaffUpdates(user, request);
        applyStaffRoleUpdates(user, request.getRoles(), currentUser);

        if (request.getManagedProvinceId() != null) {
            user.setManagedProvinceId(request.getManagedProvinceId());
            user.setManagedProvinceName(provinceRepository.findById(request.getManagedProvinceId())
                    .map(Province::getName).orElse(null));
        }

        boolean isBranchManagerRole = user.getRoles().stream()
                .anyMatch(r -> ROLE_BRANCH_MANAGER.equalsIgnoreCase(r.getRoleName()));

        if (isBranchManagerRole) {
            user.setAssignedPostOfficeId(null);
            user.setPostOfficeName(null);
        } else if (request.getAssignedPostOfficeId() != null) {
            user.setAssignedPostOfficeId(request.getAssignedPostOfficeId());
            user.setPostOfficeName(warehouseRepository.findById(request.getAssignedPostOfficeId())
                    .map(Warehouse::getName).orElse(null));
        }

        User saved = userRepository.save(user);
        return mapToResponse(saved);
    }

    private void applyBasicStaffUpdates(User user, UpdateStaffRequest request) {
        if (request.getFullName() != null) user.setFullName(request.getFullName());
        if (request.getPhoneNumber() != null) user.setPhoneNumber(request.getPhoneNumber());
        if (request.getEmail() != null) user.setEmail(request.getEmail());
        if (request.getIsActive() != null) user.setIsActive(request.getIsActive());

        String pwd = request.getEffectivePassword();
        if (pwd != null && !pwd.isBlank()) {
            user.setPassword(passwordEncoder.encode(pwd));
        }
    }

    private void applyStaffRoleUpdates(User user, List<String> reqRoles, CustomUserDetails currentUser) {
        if (reqRoles == null || reqRoles.isEmpty()) {
            return;
        }
        boolean isAdmin = hasRole(currentUser, ROLE_ADMIN);
        boolean isBranchManager = hasRole(currentUser, ROLE_BRANCH_MANAGER);
        for (String rName : reqRoles) {
            if (ROLE_ADMIN.equalsIgnoreCase(rName) && !isAdmin) {
                throw new IllegalArgumentException("Không được gán quyền ROLE_ADMIN!");
            }
            if (isBranchManager && !isAdmin && ROLE_BRANCH_MANAGER.equalsIgnoreCase(rName)) {
                throw new IllegalArgumentException("Không được cấp quyền Quản lý chi nhánh!");
            }
        }

        Set<Role> newRoles = new HashSet<>();
        for (String rName : reqRoles) {
            roleRepository.findByRoleName(rName.toUpperCase()).ifPresent(newRoles::add);
        }
        user.setRoles(newRoles);
    }

    @Override
    @Transactional
    public StaffUserResponse toggleStaffStatus(Long id, CustomUserDetails currentUser) {
        if (!hasRole(currentUser, ROLE_ADMIN)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Từ chối quyền hạn: Quản lý chi nhánh và Quản lý bưu cục chỉ có quyền tạo tài khoản nhân viên mới, không có quyền khóa/mở khóa tài khoản!");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_STAFF_NOT_FOUND + id));
        checkAccessPermission(user, currentUser);

        user.setIsActive(!Boolean.TRUE.equals(user.getIsActive()));
        User saved = userRepository.save(user);
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteStaff(Long id, CustomUserDetails currentUser) {
        if (!hasRole(currentUser, ROLE_ADMIN)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Từ chối quyền hạn: Quản lý chi nhánh và Quản lý bưu cục chỉ có quyền tạo tài khoản nhân viên mới, không có quyền xóa tài khoản!");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(ERR_STAFF_NOT_FOUND + id));
        checkAccessPermission(user, currentUser);
        userRepository.delete(user);
    }

    private void checkAccessPermission(User target, CustomUserDetails currentUser) {
        if (hasRole(currentUser, ROLE_ADMIN)) {
            return;
        }
        if (hasRole(currentUser, ROLE_BRANCH_MANAGER)) {
            Integer managedProvId = getManagedProvinceId(currentUser);
            if (managedProvId == null || !managedProvId.equals(target.getManagedProvinceId())) {
                throw new SecurityException("Bạn không có quyền quản trị nhân viên ngoài phạm vi chi nhánh tỉnh của mình!");
            }
            return;
        }
        if (hasRole(currentUser, ROLE_POST_OFFICE_MANAGER)) {
            Long assignedPoId = getAssignedPostOfficeId(currentUser);
            if (assignedPoId == null || !assignedPoId.equals(target.getAssignedPostOfficeId())) {
                throw new SecurityException("Bạn không có quyền quản trị nhân viên ngoài bưu cục của mình!");
            }
            return;
        }
        throw new SecurityException("Bạn không có quyền quản trị nhân viên!");
    }

    private boolean hasRole(CustomUserDetails userDetails, String roleName) {
        if (userDetails == null || userDetails.getAuthorities() == null) return false;
        return userDetails.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equalsIgnoreCase(roleName));
    }

    private Integer getManagedProvinceId(CustomUserDetails userDetails) {
        if (userDetails == null) return null;
        return userRepository.findById(userDetails.getId())
                .map(User::getManagedProvinceId)
                .orElse(null);
    }

    private Long getAssignedPostOfficeId(CustomUserDetails userDetails) {
        if (userDetails == null) return null;
        return userRepository.findById(userDetails.getId())
                .map(User::getAssignedPostOfficeId)
                .orElse(null);
    }

    private StaffUserResponse mapToResponse(User user) {
        var faceOpt = faceProfileRepository.findByUserId(user.getId());
        boolean isFaceEnrolled = faceOpt.isPresent() && faceOpt.get().getFacePhotoUrl() != null && !faceOpt.get().getFacePhotoUrl().isBlank();
        String facePhotoUrl = isFaceEnrolled ? faceOpt.get().getFacePhotoUrl() : null;

        return StaffUserResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .phoneNumber(user.getPhoneNumber())
                .email(user.getEmail())
                .roles(user.getRoles().stream().map(Role::getRoleName).toList())
                .managedProvinceId(user.getManagedProvinceId())
                .managedProvinceName(user.getManagedProvinceName())
                .assignedPostOfficeId(user.getAssignedPostOfficeId())
                .postOfficeName(user.getPostOfficeName())
                .isActive(user.getIsActive())
                .isFaceEnrolled(isFaceEnrolled)
                .facePhotoUrl(facePhotoUrl)
                .createdAt(user.getCreatedAt())
                .build();
    }
}
