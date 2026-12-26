package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.auth.AuthResponse;
import vn.rikkei.post.dto.auth.InstantDriverStatusResponse;
import vn.rikkei.post.dto.auth.LoginRequest;
import vn.rikkei.post.dto.auth.RegisterInstantDriverRequest;
import vn.rikkei.post.dto.auth.RegisterRequest;
import vn.rikkei.post.dto.staff.DriverApprovalRequest;
import vn.rikkei.post.dto.staff.EmployeeProfileDto;
import vn.rikkei.post.dto.staff.StaffProfileSummaryDto;
import vn.rikkei.post.entity.EmployeeProfile;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.*;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.service.impl.AuthServiceImpl;
import vn.rikkei.post.service.impl.EmployeeProfileServiceImpl;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmployeeProfileServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private EmployeeProfileRepository employeeProfileRepository;
    @Mock private MerchantWalletRepository merchantWalletRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private JwtTokenProvider tokenProvider;
    @Mock private EmailService emailService;
    @Mock private RestTemplate restTemplate;
    @Mock private RefreshTokenRepository refreshTokenRepository;
    @Mock private UserDeviceTokenRepository userDeviceTokenRepository;
    @Mock private NotificationRepository notificationRepository;
    @Mock private EmployeeFaceProfileRepository faceProfileRepository;
    @Mock private MerchantAddressRepository merchantAddressRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private WalletTransactionRepository walletTransactionRepository;
    @Mock private DriverWalletTopupRepository driverWalletTopupRepository;
    @Mock private AttendanceRecordRepository attendanceRecordRepository;
    @Mock private PayrollRecordRepository payrollRecordRepository;

    private EmployeeProfileServiceImpl profileService;
    private AuthServiceImpl authService;

    private User adminUser;
    private User instantDriverUser;
    private User otherDriverUser;
    private CustomUserDetails adminDetails;
    private CustomUserDetails driverDetails;

    @BeforeEach
    void setUp() {
        profileService = new EmployeeProfileServiceImpl(userRepository, employeeProfileRepository, merchantWalletRepository);
        ReflectionTestUtils.setField(profileService, "refreshTokenRepository", refreshTokenRepository);
        ReflectionTestUtils.setField(profileService, "userDeviceTokenRepository", userDeviceTokenRepository);
        ReflectionTestUtils.setField(profileService, "notificationRepository", notificationRepository);
        ReflectionTestUtils.setField(profileService, "faceProfileRepository", faceProfileRepository);
        ReflectionTestUtils.setField(profileService, "merchantAddressRepository", merchantAddressRepository);
        ReflectionTestUtils.setField(profileService, "orderRepository", orderRepository);
        ReflectionTestUtils.setField(profileService, "walletTransactionRepository", walletTransactionRepository);
        ReflectionTestUtils.setField(profileService, "driverWalletTopupRepository", driverWalletTopupRepository);
        ReflectionTestUtils.setField(profileService, "attendanceRecordRepository", attendanceRecordRepository);
        ReflectionTestUtils.setField(profileService, "payrollRecordRepository", payrollRecordRepository);

        authService = new AuthServiceImpl(
                userRepository, roleRepository, passwordEncoder, authenticationManager,
                tokenProvider, emailService, restTemplate, refreshTokenRepository);
        ReflectionTestUtils.setField(authService, "employeeProfileRepository", employeeProfileRepository);

        Role adminRole = Role.builder().id(1L).roleName("ROLE_ADMIN").build();
        Role instantDriverRole = Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build();

        adminUser = User.builder()
                .id(1L).username("admin_rikkei").fullName("Admin").phoneNumber("0900000000").email("admin@rikkei.vn")
                .isActive(true).approvalStatus("APPROVED").roles(Set.of(adminRole)).build();
        instantDriverUser = User.builder()
                .id(20L).username("driver_instant_1").fullName("Nguyễn Văn Tài").phoneNumber("0901234567")
                .email("driver1@rikkei.vn").isActive(false).approvalStatus("PENDING_APPROVAL")
                .roles(Set.of(instantDriverRole)).build();
        otherDriverUser = User.builder()
                .id(21L).username("driver_instant_2").fullName("Trần Văn B").phoneNumber("0909998888")
                .email("driver2@rikkei.vn").isActive(true).approvalStatus("APPROVED")
                .roles(Set.of(instantDriverRole)).build();

        adminDetails = new CustomUserDetails(adminUser);
        driverDetails = new CustomUserDetails(instantDriverUser);
    }

    @Test
    @DisplayName("Danh sách hồ sơ nhân sự lọc đúng theo approvalStatus và role")
    void getAllStaffProfiles_FiltersCorrectly() {
        when(userRepository.findAll()).thenReturn(List.of(adminUser, instantDriverUser, otherDriverUser));
        EmployeeProfile p20 = EmployeeProfile.builder().id(100L).userId(20L).citizenId("001099000111").vehiclePlate("29A1-12345").build();
        when(employeeProfileRepository.findByUserIdIn(List.of(20L))).thenReturn(List.of(p20));

        List<StaffProfileSummaryDto> pendingDrivers = profileService.getAllStaffProfiles("PENDING_APPROVAL", "ROLE_INSTANT_DRIVER");
        assertEquals(1, pendingDrivers.size());
        assertEquals(20L, pendingDrivers.get(0).getUserId());
        assertEquals("PENDING_APPROVAL", pendingDrivers.get(0).getApprovalStatus());
        assertEquals("29A1-12345", pendingDrivers.get(0).getProfile().getVehiclePlate());
    }

    @Test
    @DisplayName("IDOR & Privilege Guard: tài xế không thể xem/sửa hồ sơ người khác và tự sửa không ghi đè approval fields")
    void profileAccess_EnforcesIdorAndProtectsApprovalFields() {
        // Tài xế 20 xem hồ sơ của tài xế 21 -> 403 AccessDeniedException
        assertThrows(AccessDeniedException.class, () -> profileService.getProfileByUserId(21L, driverDetails));
        assertThrows(AccessDeniedException.class, () -> profileService.upsertProfile(21L, new EmployeeProfileDto(), driverDetails));

        // Tài xế 20 tự sửa hồ sơ của mình -> thành công, nhưng các trường approvalStatus/approvedBy không bị ghi đè
        EmployeeProfile existing = EmployeeProfile.builder()
                .id(100L).userId(20L).citizenId("001099000111").approvedBy(null).rejectionReason("Old note").build();
        when(userRepository.findById(20L)).thenReturn(Optional.of(instantDriverUser));
        when(employeeProfileRepository.findByUserId(20L)).thenReturn(Optional.of(existing));
        when(employeeProfileRepository.save(any(EmployeeProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        EmployeeProfileDto selfReq = EmployeeProfileDto.builder()
                .vehiclePlate("29B1-99999")
                .dateOfBirth(LocalDate.of(1998, 5, 10))
                .approvedBy(999L)
                .approvalStatus("APPROVED")
                .rejectionReason(null)
                .build();

        EmployeeProfileDto updated = profileService.upsertProfile(20L, selfReq, driverDetails);
        assertEquals("29B1-99999", updated.getVehiclePlate());
        assertEquals("PENDING_APPROVAL", updated.getApprovalStatus());
        assertNull(updated.getApprovedBy());
        assertEquals("Old note", updated.getRejectionReason());
    }

    @Test
    @DisplayName("Duyệt tài xế (PENDING_APPROVAL -> APPROVED): kích hoạt tài khoản và tạo ví MerchantWallet")
    void approveDriver_ActivatesAccountAndCreatesWallet() {
        EmployeeProfile existing = EmployeeProfile.builder()
                .id(100L).userId(20L).citizenId("001099000111").rejectionReason("Thiếu ảnh trước").build();
        when(userRepository.findById(20L)).thenReturn(Optional.of(instantDriverUser));
        when(employeeProfileRepository.findByUserId(20L)).thenReturn(Optional.of(existing));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(employeeProfileRepository.save(any(EmployeeProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(merchantWalletRepository.findByMerchantId(20L)).thenReturn(Optional.empty());
        when(merchantWalletRepository.save(any(MerchantWallet.class))).thenAnswer(inv -> inv.getArgument(0));

        DriverApprovalRequest req = DriverApprovalRequest.builder().action("APPROVE").build();
        EmployeeProfileDto res = profileService.approveOrRejectDriver(20L, req, adminDetails);

        assertEquals("APPROVED", res.getApprovalStatus());
        assertTrue(Boolean.TRUE.equals(instantDriverUser.getIsActive()));
        assertEquals(1L, res.getApprovedBy());
        assertNotNull(res.getApprovedAt());
        assertNull(res.getRejectionReason());
        verify(merchantWalletRepository).save(any(MerchantWallet.class));
    }

    @Test
    @DisplayName("Từ chối tài xế (PENDING_APPROVAL -> REJECTED): giữ inactive và lưu rejectionReason")
    void rejectDriver_SetsRejectedAndReason() {
        EmployeeProfile existing = EmployeeProfile.builder().id(100L).userId(20L).build();
        when(userRepository.findById(20L)).thenReturn(Optional.of(instantDriverUser));
        when(employeeProfileRepository.findByUserId(20L)).thenReturn(Optional.of(existing));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(employeeProfileRepository.save(any(EmployeeProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        DriverApprovalRequest req = DriverApprovalRequest.builder()
                .action("REJECT")
                .rejectionReason("Ảnh GPLX bị mờ")
                .build();
        EmployeeProfileDto res = profileService.approveOrRejectDriver(20L, req, adminDetails);

        assertEquals("REJECTED", res.getApprovalStatus());
        assertFalse(Boolean.TRUE.equals(instantDriverUser.getIsActive()));
        assertEquals("Ảnh GPLX bị mờ", res.getRejectionReason());
    }

    @Test
    @DisplayName("Auth Guard: /register chặn ROLE_INSTANT_DRIVER & staff roles; /register-instant-driver tạo PENDING_APPROVAL; login chặn PENDING/REJECTED")
    void authGuards_RegisterInstantDriverAndLoginBlocks() {
        when(userRepository.existsByUsername(anyString())).thenReturn(false);
        when(userRepository.existsByEmail(anyString())).thenReturn(false);
        when(userRepository.existsByPhoneNumber(anyString())).thenReturn(false);

        RegisterRequest badRegDriver = RegisterRequest.builder()
                .username("evil_driver").password("123456").fullName("Evil").phoneNumber("0911111111")
                .email("evil@rikkei.vn").roles(Set.of("ROLE_INSTANT_DRIVER")).build();
        assertThrows(IllegalArgumentException.class, () -> authService.register(badRegDriver));

        RegisterRequest badRegAdmin = RegisterRequest.builder()
                .username("evil_admin").password("123456").fullName("Evil").phoneNumber("0911111112")
                .email("evil2@rikkei.vn").roles(Set.of("ROLE_ADMIN")).build();
        assertThrows(IllegalArgumentException.class, () -> authService.register(badRegAdmin));

        // registerInstantDriver creates inactive PENDING_APPROVAL user + EmployeeProfile
        when(roleRepository.findByRoleName("ROLE_INSTANT_DRIVER"))
                .thenReturn(Optional.of(Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build()));
        when(passwordEncoder.encode("123456")).thenReturn("encoded_pwd");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(55L);
            return u;
        });
        when(employeeProfileRepository.save(any(EmployeeProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        RegisterInstantDriverRequest driverReq = RegisterInstantDriverRequest.builder()
                .username("new_instant").password("123456").fullName("Tài xế Mới")
                .phoneNumber("0977888999").email("newdriver@rikkei.vn")
                .citizenId("001099123456").vehiclePlate("29C1-55555").build();
        AuthResponse regRes = authService.registerInstantDriver(driverReq);
        assertNull(regRes.getAccessToken());
        assertEquals("PENDING_APPROVAL", regRes.getApprovalStatus());
        assertTrue(regRes.getRoles().contains("ROLE_INSTANT_DRIVER"));
        verify(employeeProfileRepository).save(argThat(p -> p.getUserId().equals(55L) && "001099123456".equals(p.getCitizenId())));

        // Login rejected when PENDING_APPROVAL or REJECTED
        when(userRepository.findByUsername("driver_instant_1")).thenReturn(Optional.of(instantDriverUser));
        LoginRequest loginPending = new LoginRequest();
        loginPending.setIdentifier("driver_instant_1");
        loginPending.setPassword("123456");
        IllegalArgumentException pendingEx = assertThrows(IllegalArgumentException.class, () -> authService.login(loginPending));
        assertTrue(pendingEx.getMessage().contains("PENDING_APPROVAL"));

        instantDriverUser.setApprovalStatus("REJECTED");
        IllegalArgumentException rejectedEx = assertThrows(IllegalArgumentException.class, () -> authService.login(loginPending));
        assertTrue(rejectedEx.getMessage().contains("REJECTED"));

        // Status polling endpoint
        when(employeeProfileRepository.findByUserId(20L))
                .thenReturn(Optional.of(EmployeeProfile.builder().userId(20L).rejectionReason("Thiếu CCCD").build()));
        InstantDriverStatusResponse statusRes = authService.getInstantDriverStatus("driver_instant_1");
        assertEquals("REJECTED", statusRes.getApprovalStatus());
        assertEquals("Thiếu CCCD", statusRes.getRejectionReason());
    }

    @Test
    @DisplayName("R1 State Machine: chặn tuyệt đối chuyển đổi từ APPROVED -> REJECTED/APPROVED và REJECTED -> APPROVED/REJECTED (409)")
    void approveOrRejectDriver_RejectsTerminalStateTransitionsWith409() {
        otherDriverUser.setApprovalStatus("APPROVED");
        when(userRepository.findById(21L)).thenReturn(Optional.of(otherDriverUser));

        ResponseStatusException approvedToReject = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(21L, DriverApprovalRequest.builder().action("REJECT").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, approvedToReject.getStatusCode());

        ResponseStatusException approvedToApprove = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(21L, DriverApprovalRequest.builder().action("APPROVE").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, approvedToApprove.getStatusCode());

        instantDriverUser.setApprovalStatus("REJECTED");
        when(userRepository.findById(20L)).thenReturn(Optional.of(instantDriverUser));

        ResponseStatusException rejectedToApprove = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(20L, DriverApprovalRequest.builder().action("APPROVE").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, rejectedToApprove.getStatusCode());

        ResponseStatusException rejectedToReject = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(20L, DriverApprovalRequest.builder().action("REJECT").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, rejectedToReject.getStatusCode());

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("R1 Delete Guard: chặn tự xóa (409), chặn xóa Admin/Manager/Shipper (403) và chặn xóa tài xế có đơn đang chạy (409)")
    void deleteDriverProfile_EnforcesSelfRoleAndActiveOrderGuards() {
        // Self-deletion -> 409 Conflict
        ResponseStatusException selfEx = assertThrows(ResponseStatusException.class,
                () -> profileService.deleteDriverProfile(1L, adminDetails));
        assertEquals(HttpStatus.CONFLICT, selfEx.getStatusCode());

        // Non-driver / Manager role -> 403 AccessDeniedException
        Role branchRole = Role.builder().id(3L).roleName("ROLE_BRANCH_MANAGER").build();
        User branchMgr = User.builder().id(30L).username("branch_mgr").roles(Set.of(branchRole)).build();
        when(userRepository.findById(30L)).thenReturn(Optional.of(branchMgr));
        assertThrows(AccessDeniedException.class, () -> profileService.deleteDriverProfile(30L, adminDetails));

        // Dual role containing protected role -> 403 AccessDeniedException
        Role driverRole = Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build();
        Role adminRole = Role.builder().id(1L).roleName("ROLE_ADMIN").build();
        User dualUser = User.builder().id(31L).username("dual_admin_driver").roles(Set.of(driverRole, adminRole)).build();
        when(userRepository.findById(31L)).thenReturn(Optional.of(dualUser));
        assertThrows(AccessDeniedException.class, () -> profileService.deleteDriverProfile(31L, adminDetails));

        // Active instant order -> 409 Conflict
        when(userRepository.findById(21L)).thenReturn(Optional.of(otherDriverUser));
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(21L), anyList())).thenReturn(true);
        ResponseStatusException activeOrderEx = assertThrows(ResponseStatusException.class,
                () -> profileService.deleteDriverProfile(21L, adminDetails));
        assertEquals(HttpStatus.CONFLICT, activeOrderEx.getStatusCode());
        verify(userRepository, never()).delete(any());
    }

    @Test
    @DisplayName("R1 Delete & Re-register (No history): xóa sạch dữ liệu phụ thuộc + ví 0đ + User và cho phép đăng ký lại")
    void deleteDriverProfile_NoHistory_DeletesCleanlyAndAllowsReregistration() {
        instantDriverUser.setApprovalStatus("REJECTED");
        MerchantWallet zeroWallet = MerchantWallet.builder()
                .id(88L).merchantId(20L).availableBalance(BigDecimal.ZERO).holdingCodBalance(BigDecimal.ZERO).build();

        when(userRepository.findById(20L)).thenReturn(Optional.of(instantDriverUser));
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(20L), anyList())).thenReturn(false);
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(eq(20L), eq("INSTANT"), anyList()))
                .thenReturn(List.of());
        when(orderRepository.existsByInstantDriverIdOrAssignedShipperIdOrMerchantId(20L, 20L, 20L)).thenReturn(false);
        when(walletTransactionRepository.existsByMerchantId(20L)).thenReturn(false);
        when(driverWalletTopupRepository.existsByDriverId(20L)).thenReturn(false);
        when(attendanceRecordRepository.existsByUserId(20L)).thenReturn(false);
        when(payrollRecordRepository.existsByUserId(20L)).thenReturn(false);
        when(merchantWalletRepository.findByMerchantId(20L)).thenReturn(Optional.of(zeroWallet));

        profileService.deleteDriverProfile(20L, adminDetails);

        verify(employeeProfileRepository).deleteByUserId(20L);
        verify(refreshTokenRepository).deleteByUserId(20L);
        verify(userDeviceTokenRepository).deleteByUserId(20L);
        verify(notificationRepository).deleteByUserId(20L);
        verify(faceProfileRepository).deleteByUserId(20L);
        verify(merchantAddressRepository).deleteByMerchantId(20L);
        verify(merchantWalletRepository).delete(zeroWallet);
        verify(userRepository).delete(instantDriverUser);

        // Immediately re-register with exact same phone/email/username
        when(userRepository.existsByUsername("driver_instant_1")).thenReturn(false);
        when(userRepository.existsByEmail("driver1@rikkei.vn")).thenReturn(false);
        when(userRepository.existsByPhoneNumber("0901234567")).thenReturn(false);
        when(roleRepository.findByRoleName("ROLE_INSTANT_DRIVER"))
                .thenReturn(Optional.of(Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build()));
        when(passwordEncoder.encode("123456")).thenReturn("encoded");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(200L);
            return u;
        });

        RegisterInstantDriverRequest reReg = RegisterInstantDriverRequest.builder()
                .username("driver_instant_1").password("123456").fullName("Nguyễn Văn Tài")
                .phoneNumber("0901234567").email("driver1@rikkei.vn")
                .citizenId("001099000111").vehiclePlate("29A1-12345").build();
        AuthResponse res = authService.registerInstantDriver(reReg);
        assertEquals("PENDING_APPROVAL", res.getApprovalStatus());
        assertEquals("driver_instant_1", res.getUsername());
    }

    @Test
    @DisplayName("R1 Delete & Re-register (With history): lưu trữ tài khoản (DELETED), giải phóng phone/email/username để đăng ký lại")
    void deleteDriverProfile_WithHistory_ArchivesUserAndAllowsReregistration() {
        otherDriverUser.setRoles(new HashSet<>(otherDriverUser.getRoles()));
        when(userRepository.findById(21L)).thenReturn(Optional.of(otherDriverUser));
        when(orderRepository.existsByInstantDriverIdAndInstantDispatchStatusIn(eq(21L), anyList())).thenReturn(false);
        when(orderRepository.findByInstantDriverIdAndServiceTypeAndCurrentStatusIn(eq(21L), eq("INSTANT"), anyList()))
                .thenReturn(List.of());
        when(orderRepository.existsByInstantDriverIdOrAssignedShipperIdOrMerchantId(21L, 21L, 21L)).thenReturn(true);
        when(merchantWalletRepository.findByMerchantId(21L)).thenReturn(Optional.empty());

        profileService.deleteDriverProfile(21L, adminDetails);

        verify(userRepository, never()).delete(otherDriverUser);
        verify(userRepository).save(otherDriverUser);
        assertEquals("DELETED", otherDriverUser.getApprovalStatus());
        assertFalse(Boolean.TRUE.equals(otherDriverUser.getIsActive()));
        assertTrue(otherDriverUser.getRoles().isEmpty());
        assertNotEquals("driver_instant_2", otherDriverUser.getUsername());
        assertNotEquals("0909998888", otherDriverUser.getPhoneNumber());
        assertTrue(otherDriverUser.getPhoneNumber().length() <= 15);
        assertNotEquals("driver2@rikkei.vn", otherDriverUser.getEmail());

        // Immediately re-register with exact same phone/email/username after archive
        when(userRepository.existsByUsername("driver_instant_2")).thenReturn(false);
        when(userRepository.existsByEmail("driver2@rikkei.vn")).thenReturn(false);
        when(userRepository.existsByPhoneNumber("0909998888")).thenReturn(false);
        when(roleRepository.findByRoleName("ROLE_INSTANT_DRIVER"))
                .thenReturn(Optional.of(Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build()));
        when(passwordEncoder.encode("123456")).thenReturn("encoded");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) u.setId(201L);
            return u;
        });

        RegisterInstantDriverRequest reReg = RegisterInstantDriverRequest.builder()
                .username("driver_instant_2").password("123456").fullName("Trần Văn B")
                .phoneNumber("0909998888").email("driver2@rikkei.vn")
                .citizenId("001099000222").vehiclePlate("29B1-54321").build();
        AuthResponse reRegRes = authService.registerInstantDriver(reReg);
        assertEquals("PENDING_APPROVAL", reRegRes.getApprovalStatus());
        assertEquals("driver_instant_2", reRegRes.getUsername());
    }

    @Test
    @DisplayName("R1 Boundary: DELETED -> APPROVED/REJECTED bị chặn (409); Manager không thể xóa Admin, Shipper hoặc tài xế khác tỉnh")
    void r1Boundary_DeletedTransitionAndManagerScopeDeleteGuards() {
        // 1. DELETED -> APPROVED / REJECTED => 409 Conflict
        otherDriverUser.setApprovalStatus("DELETED");
        when(userRepository.findById(21L)).thenReturn(Optional.of(otherDriverUser));

        ResponseStatusException delApproveEx = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(21L, DriverApprovalRequest.builder().action("APPROVE").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, delApproveEx.getStatusCode());

        ResponseStatusException delRejectEx = assertThrows(ResponseStatusException.class, () ->
                profileService.approveOrRejectDriver(21L, DriverApprovalRequest.builder().action("REJECT").build(), adminDetails));
        assertEquals(HttpStatus.CONFLICT, delRejectEx.getStatusCode());

        // 2. Branch Manager attempting to delete Admin or Shipper -> 403 AccessDeniedException
        Role branchRole = Role.builder().id(3L).roleName("ROLE_BRANCH_MANAGER").build();
        User branchMgr = User.builder().id(30L).username("branch_hn").managedProvinceId(1)
                .roles(Set.of(branchRole)).build();
        CustomUserDetails branchMgrDetails = new CustomUserDetails(branchMgr);

        when(userRepository.findById(1L)).thenReturn(Optional.of(adminUser));
        assertThrows(AccessDeniedException.class, () -> profileService.deleteDriverProfile(1L, branchMgrDetails));

        Role shipperRole = Role.builder().id(4L).roleName("ROLE_SHIPPER").build();
        User shipperUser = User.builder().id(40L).username("shipper_hn").managedProvinceId(1)
                .roles(Set.of(shipperRole)).build();
        when(userRepository.findById(40L)).thenReturn(Optional.of(shipperUser));
        assertThrows(AccessDeniedException.class, () -> profileService.deleteDriverProfile(40L, branchMgrDetails));

        // 3. Branch Manager (province 1) attempting to delete INSTANT_DRIVER in province 79 -> 403
        User hcmDriver = User.builder().id(41L).username("driver_hcm").managedProvinceId(79)
                .roles(Set.of(Role.builder().id(2L).roleName("ROLE_INSTANT_DRIVER").build())).build();
        when(userRepository.findById(41L)).thenReturn(Optional.of(hcmDriver));
        when(userRepository.findById(30L)).thenReturn(Optional.of(branchMgr));
        assertThrows(AccessDeniedException.class, () -> profileService.deleteDriverProfile(41L, branchMgrDetails));
    }
}
