package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.auth.*;
import vn.rikkei.post.entity.EmployeeProfile;
import vn.rikkei.post.entity.RefreshToken;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.EmployeeProfileRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.RefreshTokenRepository;
import vn.rikkei.post.repository.RoleRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.service.AuthService;
import vn.rikkei.post.service.EmailService;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.util.DriverCancelLimitUtils;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthServiceImpl implements AuthService {

    private static final long REFRESH_TOKEN_DAYS = 30L;

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider tokenProvider;
    private final EmailService emailService;
    private final RestTemplate restTemplate;
    private final RefreshTokenRepository refreshTokenRepository;

    @Autowired(required = false)
    private EmployeeProfileRepository employeeProfileRepository;

    @Autowired(required = false)
    private OrderRepository orderRepository;

    @Autowired(required = false)
    private InstantPricingService instantPricingService;

    @Value("${oauth2.github.client-id:Ov23li7ujz4ZyEXugVa5}")
    private String githubClientId;

    @Value("${oauth2.github.client-secret:ecec2d3dcd5b47b3fdacbbad929cf6b9b4560f03}")
    private String githubClientSecret;

    private static final SecureRandom RANDOM = new SecureRandom();

    @Override
    public AuthResponse login(LoginRequest request) {
        // Kiểm tra xem tài khoản có bị vô hiệu hóa / chưa kích hoạt OTP hay không trước khi xác thực
        User userOpt = userRepository.findByUsername(request.getIdentifier())
                .or(() -> userRepository.findByEmail(request.getIdentifier()))
                .or(() -> userRepository.findByPhoneNumber(request.getIdentifier()))
                .orElse(null);

        if (userOpt != null && "PENDING_APPROVAL".equalsIgnoreCase(userOpt.getApprovalStatus())) {
            throw new IllegalArgumentException("Tài khoản tài xế hỏa tốc đang chờ văn phòng xét duyệt (PENDING_APPROVAL).");
        }
        if (userOpt != null && "REJECTED".equalsIgnoreCase(userOpt.getApprovalStatus())) {
            throw new IllegalArgumentException("Hồ sơ tài xế hỏa tốc đã bị từ chối (REJECTED).");
        }

        if (userOpt != null && Boolean.FALSE.equals(userOpt.getIsActive())) {
            throw new IllegalArgumentException("Tài khoản chưa được kích hoạt qua mã xác thực OTP. Vui lòng kiểm tra email và nhập mã OTP để kích hoạt tài khoản!");
        }

        try {
            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.getIdentifier(), request.getPassword())
            );

            SecurityContextHolder.getContext().setAuthentication(authentication);
            String jwt = tokenProvider.generateToken(authentication);

            CustomUserDetails userDetails = (CustomUserDetails) authentication.getPrincipal();
            Set<String> roles = userDetails.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .collect(Collectors.toSet());

            User syncUser = userOpt != null ? userOpt : userRepository.findById(userDetails.getId()).orElse(null);
            LocalDate today = LocalDate.now();
            LocalDateTime now = LocalDateTime.now();
            if (syncUser != null && DriverCancelLimitUtils.syncDailyWindowIfExpired(syncUser, today, now)) {
                userRepository.save(syncUser);
            }

            String approvalStatus = syncUser != null && syncUser.getApprovalStatus() != null
                    ? syncUser.getApprovalStatus()
                    : "APPROVED";

            return AuthResponse.builder()
                    .accessToken(jwt)
                    .refreshToken(issueRefreshToken(userDetails.getId()))
                    .tokenType("Bearer")
                    .userId(userDetails.getId())
                    .username(userDetails.getUsername())
                    .fullName(userDetails.getFullName())
                    .phoneNumber(userDetails.getPhoneNumber())
                    .email(userDetails.getEmail())
                    .managedProvinceId(userDetails.getManagedProvinceId())
                    .managedProvinceName(userDetails.getManagedProvinceName())
                    .assignedPostOfficeId(userDetails.getAssignedPostOfficeId())
                    .postOfficeName(userDetails.getPostOfficeName())
                    .approvalStatus(approvalStatus)
                    .roles(roles)
                    .driverDailyCancelCount(DriverCancelLimitUtils.getEffectiveDailyCancelCount(syncUser, today, now))
                    .driverDailyCancelLimit(DriverCancelLimitUtils.MAX_DAILY_DRIVER_CANCELS)
                    .driverCancelLockedUntil(DriverCancelLimitUtils.isDriverLocked(syncUser, now) ? syncUser.getDriverCancelLockedUntil() : null)
                    .build();
        } catch (DisabledException ex) {
            throw new IllegalArgumentException("Tài khoản chưa được kích hoạt qua mã xác thực OTP. Vui lòng kiểm tra email để kích hoạt!");
        } catch (BadCredentialsException ex) {
            throw new IllegalArgumentException("Thông tin đăng nhập hoặc mật khẩu không chính xác!");
        }
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new IllegalArgumentException("Username đã được sử dụng!");
        }
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email đã được sử dụng!");
        }
        if (userRepository.existsByPhoneNumber(request.getPhoneNumber())) {
            throw new IllegalArgumentException("Số điện thoại đã được sử dụng!");
        }

        Set<Role> roles = new HashSet<>();
        if (request.getRoles() != null && !request.getRoles().isEmpty()) {
            for (String roleName : request.getRoles()) {
                if (roleName == null || !"ROLE_MERCHANT".equalsIgnoreCase(roleName.trim())) {
                    throw new IllegalArgumentException("Cổng đăng ký công khai chỉ hỗ trợ tài khoản Chủ Shop (ROLE_MERCHANT). Tài xế hỏa tốc vui lòng đăng ký tại mục dành riêng cho tài xế.");
                }
            }
            Role merchantRole = roleRepository.findByRoleName("ROLE_MERCHANT")
                    .orElseGet(() -> roleRepository.save(Role.builder()
                            .roleName("ROLE_MERCHANT")
                            .description("Khách hàng / Chủ Shop tạo đơn")
                            .build()));
            roles.add(merchantRole);
        }

        // Mặc định gán ROLE_MERCHANT nếu chưa có role nào
        if (roles.isEmpty()) {
            Role defaultRole = roleRepository.findByRoleName("ROLE_MERCHANT")
                    .orElseGet(() -> roleRepository.save(Role.builder()
                            .roleName("ROLE_MERCHANT")
                            .description("Khách hàng / Chủ Shop tạo đơn")
                            .build()));
            roles.add(defaultRole);
        }

        // Tạo mã OTP ngẫu nhiên 6 chữ số
        String otpCode = String.format("%06d", RANDOM.nextInt(1000000));

        // Lưu tài khoản vào database với is_active = false và lưu mã otp
        User user = User.builder()
                .username(request.getUsername())
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName())
                .phoneNumber(request.getPhoneNumber())
                .email(request.getEmail())
                .isActive(false)
                .approvalStatus("APPROVED")
                .otp(otpCode)
                .roles(roles)
                .build();

        user = userRepository.save(user);

        // Gửi mã OTP 6 chữ số qua email của người dùng
        try {
            emailService.sendRegistrationOtpEmail(user.getEmail(), user.getFullName(), otpCode);
            log.info("Đã gửi mã OTP kích hoạt tài khoản ({}) tới email: {}", otpCode, user.getEmail());
        } catch (Exception e) {
            log.error("Không thể gửi email OTP xác thực tới {}: {}", user.getEmail(), e.getMessage());
        }

        Set<String> roleNames = roles.stream().map(Role::getRoleName).collect(Collectors.toSet());

        // Chưa kích hoạt nên accessToken = null
        return AuthResponse.builder()
                .accessToken(null)
                .tokenType("Bearer")
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .phoneNumber(user.getPhoneNumber())
                .email(user.getEmail())
                .approvalStatus(user.getApprovalStatus())
                .roles(roleNames)
                .build();
    }

    @Override
    @Transactional
    public AuthResponse registerInstantDriver(RegisterInstantDriverRequest request) {
        String phone = request.getPhoneNumber().trim();
        String resolvedUsername = (request.getUsername() != null && !request.getUsername().trim().isEmpty())
                ? request.getUsername().trim()
                : phone;
        if (userRepository.existsByUsername(resolvedUsername)) {
            throw new IllegalArgumentException("Số điện thoại / Username đã được sử dụng!");
        }
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new IllegalArgumentException("Email đã được sử dụng!");
        }
        if (userRepository.existsByPhoneNumber(phone)) {
            throw new IllegalArgumentException("Số điện thoại đã được sử dụng!");
        }

        Role driverRole = roleRepository.findByRoleName("ROLE_INSTANT_DRIVER")
                .orElseGet(() -> roleRepository.save(Role.builder()
                        .roleName("ROLE_INSTANT_DRIVER")
                        .description("Tài xế giao hàng Hỏa tốc (Instant Delivery)")
                        .build()));

        User user = User.builder()
                .username(resolvedUsername)
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .phoneNumber(phone)
                .email(request.getEmail().trim())
                .isActive(false)
                .approvalStatus("PENDING_APPROVAL")
                .roles(new HashSet<>(Set.of(driverRole)))
                .build();
        user = userRepository.save(user);

        if (employeeProfileRepository != null) {
            EmployeeProfile profile = EmployeeProfile.builder()
                    .userId(user.getId())
                    .citizenId(request.getCitizenId() != null ? request.getCitizenId().trim() : null)
                    .dateOfBirth(request.getDateOfBirth())
                    .permanentAddress(request.getPermanentAddress())
                    .emergencyContactName(request.getEmergencyContactName())
                    .emergencyContactPhone(request.getEmergencyContactPhone())
                    .driverLicenseNumber(request.getDriverLicenseNumber())
                    .driverLicenseClass(request.getDriverLicenseClass())
                    .vehiclePlate(request.getVehiclePlate())
                    .vehicleBrand(request.getVehicleBrand())
                    .idCardFrontUrl(request.getIdCardFrontUrl())
                    .idCardBackUrl(request.getIdCardBackUrl())
                    .driverLicenseUrl(request.getDriverLicenseUrl())
                    .criminalRecordUrl(request.getCriminalRecordUrl())
                    .build();
            employeeProfileRepository.save(profile);
        }

        return AuthResponse.builder()
                .accessToken(null)
                .tokenType("Bearer")
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .phoneNumber(user.getPhoneNumber())
                .email(user.getEmail())
                .approvalStatus("PENDING_APPROVAL")
                .roles(Set.of("ROLE_INSTANT_DRIVER"))
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public InstantDriverStatusResponse getInstantDriverStatus(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new IllegalArgumentException("Vui lòng nhập username, email hoặc số điện thoại!");
        }
        String key = identifier.trim();
        User user = userRepository.findByUsername(key)
                .or(() -> userRepository.findByEmail(key))
                .or(() -> userRepository.findByPhoneNumber(key))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy hồ sơ tài xế: " + identifier));

        String rejectionReason = null;
        if (employeeProfileRepository != null) {
            rejectionReason = employeeProfileRepository.findByUserId(user.getId())
                    .map(EmployeeProfile::getRejectionReason)
                    .orElse(null);
        }

        return InstantDriverStatusResponse.builder()
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .approvalStatus(user.getApprovalStatus() != null ? user.getApprovalStatus() : "APPROVED")
                .rejectionReason(rejectionReason)
                .isActive(user.getIsActive())
                .build();
    }

    @Override
    @Transactional
    public AuthResponse verifyOtp(VerifyOtpRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản với email: " + request.getEmail()));

        if (Boolean.TRUE.equals(user.getIsActive())) {
            // Đã kích hoạt trước đó, sinh token đăng nhập luôn
            String jwt = tokenProvider.generateTokenForUser(user);
            Set<String> roles = user.getRoles().stream().map(Role::getRoleName).collect(Collectors.toSet());
            return buildUserAuthResponse(user, jwt, issueRefreshToken(user.getId()), roles);
        }

        if (user.getOtp() == null || !user.getOtp().trim().equals(request.getOtp().trim())) {
            throw new IllegalArgumentException("Mã OTP không chính xác. Vui lòng kiểm tra lại trong email của bạn!");
        }

        // Kích hoạt tài khoản thành công
        user.setIsActive(true);
        user.setOtp(null);
        userRepository.save(user);

        log.info("Tài khoản {} ({}) đã kích hoạt thành công qua mã OTP!", user.getUsername(), user.getEmail());

        // Gửi email chào mừng chính thức
        try {
            emailService.sendWelcomeEmail(user.getEmail(), user.getFullName(), user.getUsername());
        } catch (Exception e) {
            log.warn("Lỗi khi gửi email chào mừng: {}", e.getMessage());
        }

        // Sinh JWT token đăng nhập
        String jwt = tokenProvider.generateTokenForUser(user);
        Set<String> roles = user.getRoles().stream().map(Role::getRoleName).collect(Collectors.toSet());

        return buildUserAuthResponse(user, jwt, issueRefreshToken(user.getId()), roles);
    }

    @Override
    @Transactional
    public void resendOtp(ResendOtpRequest request) {
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản với email: " + request.getEmail()));

        if (Boolean.TRUE.equals(user.getIsActive())) {
            throw new IllegalArgumentException("Tài khoản này đã được kích hoạt trước đó, không cần gửi lại OTP!");
        }

        String newOtp = String.format("%06d", RANDOM.nextInt(1000000));
        user.setOtp(newOtp);
        userRepository.save(user);

        emailService.sendRegistrationOtpEmail(user.getEmail(), user.getFullName(), newOtp);
        log.info("Đã gửi lại mã OTP ({}) tới email: {}", newOtp, user.getEmail());
    }

    @Override
    @Transactional
    public AuthResponse processOAuth2Login(LoginOAuth2Request request) {
        String type = request.getType() != null ? request.getType().toLowerCase() : "";
        Map<String, Object> userInfo = fetchOAuth2UserInfo(type, request.getAccessToken());
        if (userInfo == null) {
            throw new IllegalArgumentException("Không thể lấy thông tin người dùng từ " + type);
        }

        String email = resolveOAuth2Email(type, userInfo);
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Tài khoản " + type + " của bạn không có Email công khai. Vui lòng cập nhật email hoặc đăng nhập bằng tài khoản thông thường.");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> {
                    log.warn("OAuth2 Login từ chối: Email [{}] chưa đăng ký trong hệ thống", email);
                    return new IllegalArgumentException("Tài khoản với email [" + email + "] chưa được đăng ký trong hệ thống Rikkei Post! Vui lòng thực hiện đăng ký tài khoản trước.");
                });

        if (Boolean.FALSE.equals(user.getIsActive())) {
            log.warn("OAuth2 Login từ chối: Tài khoản [{}] chưa kích hoạt OTP", email);
            throw new IllegalArgumentException("Tài khoản với email [" + email + "] chưa được kích hoạt qua mã xác thực OTP. Vui lòng kiểm tra email và nhập mã OTP kích hoạt!");
        }

        log.info("OAuth2 đăng nhập thành công cho người dùng: {} qua {}", user.getEmail(), type);

        String jwt = tokenProvider.generateTokenForUser(user);
        Set<String> roles = user.getRoles().stream().map(Role::getRoleName).collect(Collectors.toSet());

        return buildUserAuthResponse(user, jwt, issueRefreshToken(user.getId()), roles);
    }

    private Map<String, Object> handleGoogleLogin(String token) {
        String url = "https://www.googleapis.com/oauth2/v3/userinfo";
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<String> entity = new HttpEntity<>("", headers);

        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url, HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
        return response.getBody();
    }

    private Map<String, Object> handleFacebookLogin(String token) {
        String url = "https://graph.facebook.com/me?fields=id,name,email,picture&access_token=" + token;
        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url, HttpMethod.GET, null, new ParameterizedTypeReference<>() {});
        return response.getBody();
    }

    private Map<String, Object> fetchOAuth2UserInfo(String type, String token) {
        try {
            return switch (type.toLowerCase()) {
                case "google" -> handleGoogleLogin(token);
                case "facebook" -> handleFacebookLogin(token);
                case "github" -> handleGithubLogin(token);
                default -> throw new IllegalArgumentException("Nhà cung cấp OAuth2 không được hỗ trợ: " + type);
            };
        } catch (Exception e) {
            log.error("Lỗi xác thực OAuth2 từ {}: {}", type, e.getMessage());
            throw new IllegalArgumentException("Lỗi xác thực với " + type + ": " + e.getMessage());
        }
    }

    private String resolveOAuth2Email(String type, Map<String, Object> userInfo) {
        String email = (String) userInfo.get("email");
        if (email != null && !email.trim().isEmpty()) {
            return email;
        }
        if ("github".equalsIgnoreCase(type)) {
            String login = (String) userInfo.get("login");
            return login != null ? login + "@github.com" : null;
        }
        if ("facebook".equalsIgnoreCase(type)) {
            String id = (String) userInfo.get("id");
            return id != null ? id + "@facebook.com" : null;
        }
        return null;
    }

    private Map<String, Object> handleGithubLogin(String codeOrToken) {
        String accessToken = (!codeOrToken.startsWith("gh") && codeOrToken.length() < 40)
                ? exchangeGithubCodeForToken(codeOrToken)
                : codeOrToken;

        String url = "https://api.github.com/user";
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(accessToken);
        HttpEntity<String> entity = new HttpEntity<>("", headers);

        ResponseEntity<Map<String, Object>> response = restTemplate.exchange(
                url, HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
        Map<String, Object> body = response.getBody();
        enrichGithubPrimaryEmailIfMissing(body, entity);
        return body;
    }

    private String exchangeGithubCodeForToken(String code) {
        String tokenUrl = "https://github.com/login/oauth/access_token";
        Map<String, String> request = Map.of(
                "client_id", githubClientId,
                "client_secret", githubClientSecret,
                "code", code
        );
        HttpHeaders tokenHeaders = new HttpHeaders();
        tokenHeaders.set("Accept", "application/json");
        tokenHeaders.setContentType(MediaType.APPLICATION_JSON);

        ResponseEntity<Map<String, Object>> tokenResponse = restTemplate.exchange(
                tokenUrl, HttpMethod.POST, new HttpEntity<>(request, tokenHeaders), new ParameterizedTypeReference<>() {});
        Map<String, Object> tokenBody = tokenResponse.getBody();
        if (tokenBody != null && tokenBody.containsKey("access_token")) {
            return (String) tokenBody.get("access_token");
        }
        throw new IllegalArgumentException("Không thể lấy access token từ GitHub authorization code");
    }

    private void enrichGithubPrimaryEmailIfMissing(Map<String, Object> body, HttpEntity<String> entity) {
        if (body == null || (body.get("email") != null && !((String) body.get("email")).isEmpty())) {
            return;
        }
        try {
            ResponseEntity<List<Map<String, Object>>> emailsResponse = restTemplate.exchange(
                    "https://api.github.com/user/emails", HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
            List<Map<String, Object>> emails = emailsResponse.getBody();
            if (emails == null) {
                return;
            }
            emails.stream()
                    .filter(emailItem -> Boolean.TRUE.equals(emailItem.get("primary")))
                    .findFirst()
                    .ifPresent(primary -> body.put("email", primary.get("email")));
        } catch (Exception e) {
            log.warn("Không thể lấy email phụ từ GitHub: {}", e.getMessage());
        }
    }

    @Override
    @Transactional
    public AuthResponse refreshToken(RefreshTokenRequest request) {
        if (request == null || request.getRefreshToken() == null || request.getRefreshToken().isBlank()) {
            throw new IllegalArgumentException("Refresh token không hợp lệ!");
        }
        RefreshToken existing = refreshTokenRepository.findByToken(request.getRefreshToken().trim())
                .orElseThrow(() -> new IllegalArgumentException("Phiên đăng nhập không tồn tại. Vui lòng đăng nhập lại!"));

        if (existing.isRevoked() || existing.getExpiryDate().isBefore(LocalDateTime.now())) {
            throw new IllegalArgumentException("Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại!");
        }

        User user = userRepository.findById(existing.getUserId())
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy user ID: " + existing.getUserId()));
        if (Boolean.FALSE.equals(user.getIsActive())) {
            throw new IllegalArgumentException("Tài khoản đã bị khóa hoặc chưa kích hoạt!");
        }

        // Quay vòng refresh token để đảm bảo an toàn thiết bị di động
        existing.setRevoked(true);
        refreshTokenRepository.save(existing);

        String newAccess = tokenProvider.generateTokenForUser(user);
        String newRefresh = issueRefreshToken(user.getId());
        Set<String> roles = user.getRoles().stream().map(Role::getRoleName).collect(Collectors.toSet());
        return buildUserAuthResponse(user, newAccess, newRefresh, roles);
    }

    @Override
    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByToken(refreshToken.trim()).ifPresent(rt -> {
            rt.setRevoked(true);
            refreshTokenRepository.save(rt);
        });
    }

    private String issueRefreshToken(Long userId) {
        if (refreshTokenRepository == null || userId == null) {
            return null;
        }
        String tokenStr = UUID.randomUUID() + "-" + UUID.randomUUID();
        RefreshToken rt = RefreshToken.builder()
                .userId(userId)
                .token(tokenStr)
                .expiryDate(LocalDateTime.now().plusDays(REFRESH_TOKEN_DAYS))
                .revoked(false)
                .build();
        refreshTokenRepository.save(rt);
        return tokenStr;
    }

    private AuthResponse buildUserAuthResponse(User user, String accessToken, String refreshToken, Set<String> roles) {
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        Double avgRating = null;
        Long ratingCount = null;
        Integer maxActiveOrders = null;
        if (roles != null && roles.contains("ROLE_INSTANT_DRIVER")) {
            avgRating = 5.0;
            ratingCount = 0L;
            maxActiveOrders = resolveMaxActiveOrders();
            if (orderRepository != null && user.getId() != null) {
                List<Object[]> rows = orderRepository.getInstantDriverRatingStats(List.of(user.getId()));
                if (rows != null && !rows.isEmpty() && rows.get(0) != null && rows.get(0).length >= 3) {
                    double raw = rows.get(0)[1] != null ? ((Number) rows.get(0)[1]).doubleValue() : 5.0;
                    avgRating = Math.round(raw * 100.0) / 100.0;
                    ratingCount = rows.get(0)[2] != null ? ((Number) rows.get(0)[2]).longValue() : 0L;
                }
            }
        }
        return AuthResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .tokenType("Bearer")
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .phoneNumber(user.getPhoneNumber())
                .email(user.getEmail())
                .managedProvinceId(user.getManagedProvinceId())
                .managedProvinceName(user.getManagedProvinceName())
                .assignedPostOfficeId(user.getAssignedPostOfficeId())
                .postOfficeName(user.getPostOfficeName())
                .approvalStatus(user.getApprovalStatus() != null ? user.getApprovalStatus() : "APPROVED")
                .avatarUrl(user.getAvatarUrl())
                .roles(roles)
                .driverDailyCancelCount(DriverCancelLimitUtils.getEffectiveDailyCancelCount(user, today, now))
                .driverDailyCancelLimit(DriverCancelLimitUtils.MAX_DAILY_DRIVER_CANCELS)
                .driverCancelLockedUntil(DriverCancelLimitUtils.isDriverLocked(user, now) ? user.getDriverCancelLockedUntil() : null)
                .driverAverageRating(avgRating)
                .driverRatingCount(ratingCount)
                .maxActiveInstantOrdersPerDriver(maxActiveOrders)
                .build();
    }

    private int resolveMaxActiveOrders() {
        if (instantPricingService != null) {
            var cfg = instantPricingService.getActiveConfig();
            if (cfg != null && cfg.getMaxActiveInstantOrdersPerDriver() != null && cfg.getMaxActiveInstantOrdersPerDriver() >= 1) {
                return cfg.getMaxActiveInstantOrdersPerDriver();
            }
        }
        return 1;
    }

    @Override
    @Transactional
    public AuthResponse getCurrentUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy user: " + username));

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        if (DriverCancelLimitUtils.syncDailyWindowIfExpired(user, today, now)) {
            userRepository.save(user);
        }

        Set<String> roles = user.getRoles().stream().map(Role::getRoleName).collect(Collectors.toSet());
        return buildUserAuthResponse(user, null, null, roles);
    }
}
