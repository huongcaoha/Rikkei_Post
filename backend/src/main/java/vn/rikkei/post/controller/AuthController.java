package vn.rikkei.post.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.auth.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.service.AuthService;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Đăng nhập thành công"));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(response, "Đăng ký thành công! Mã OTP đã được gửi về email của bạn. Vui lòng nhập mã để kích hoạt tài khoản."));
    }

    @PostMapping("/register-instant-driver")
    public ResponseEntity<ApiResponse<AuthResponse>> registerInstantDriver(@Valid @RequestBody RegisterInstantDriverRequest request) {
        AuthResponse response = authService.registerInstantDriver(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success(response, "Đăng ký tài xế Hỏa tốc thành công! Hồ sơ của bạn đang chờ văn phòng xét duyệt."));
    }

    @GetMapping("/instant-driver/status")
    public ResponseEntity<ApiResponse<InstantDriverStatusResponse>> getInstantDriverStatus(@RequestParam String identifier) {
        InstantDriverStatusResponse response = authService.getInstantDriverStatus(identifier);
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate")
                .header("Pragma", "no-cache")
                .header(org.springframework.http.HttpHeaders.EXPIRES, "0")
                .body(ApiResponse.success(response));
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<ApiResponse<AuthResponse>> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        AuthResponse response = authService.verifyOtp(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Xác thực mã OTP và kích hoạt tài khoản thành công!"));
    }

    @PostMapping("/resend-otp")
    public ResponseEntity<ApiResponse<Void>> resendOtp(@Valid @RequestBody ResendOtpRequest request) {
        authService.resendOtp(request);
        return ResponseEntity.ok(ApiResponse.success(null, "Mã OTP mới đã được gửi lại vào email của bạn!"));
    }

    @PostMapping("/oauth2")
    public ResponseEntity<ApiResponse<AuthResponse>> loginOAuth2(@Valid @RequestBody LoginOAuth2Request request) {
        AuthResponse response = authService.processOAuth2Login(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Đăng nhập qua " + request.getType() + " thành công!"));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refreshToken(@Valid @RequestBody RefreshTokenRequest request) {
        AuthResponse response = authService.refreshToken(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Làm mới phiên đăng nhập thành công"));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(@RequestBody(required = false) RefreshTokenRequest request) {
        authService.logout(request != null ? request.getRefreshToken() : null);
        return ResponseEntity.ok(ApiResponse.success(null, "Đã đăng xuất thành công"));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<AuthResponse>> getCurrentUser(@AuthenticationPrincipal UserDetails userDetails) {
        if (userDetails == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(ApiResponse.error("Chưa xác thực"));
        }
        AuthResponse response = authService.getCurrentUser(userDetails.getUsername());
        return ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate")
                .header("Pragma", "no-cache")
                .header(org.springframework.http.HttpHeaders.EXPIRES, "0")
                .body(ApiResponse.success(response));
    }
}
