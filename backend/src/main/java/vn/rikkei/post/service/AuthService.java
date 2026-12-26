package vn.rikkei.post.service;

import vn.rikkei.post.dto.auth.*;

public interface AuthService {
    AuthResponse login(LoginRequest request);
    AuthResponse register(RegisterRequest request);
    AuthResponse registerInstantDriver(RegisterInstantDriverRequest request);
    InstantDriverStatusResponse getInstantDriverStatus(String identifier);
    AuthResponse verifyOtp(VerifyOtpRequest request);
    void resendOtp(ResendOtpRequest request);
    AuthResponse processOAuth2Login(LoginOAuth2Request request);
    AuthResponse refreshToken(RefreshTokenRequest request);
    void logout(String refreshToken);
    AuthResponse getCurrentUser(String username);
}
