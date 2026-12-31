package vn.rikkei.post.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import vn.rikkei.post.config.SecurityConfig;
import vn.rikkei.post.dto.auth.AuthResponse;
import vn.rikkei.post.exception.GlobalExceptionHandler;
import vn.rikkei.post.security.CustomUserDetailsService;
import vn.rikkei.post.security.JwtAuthenticationFilter;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.security.RateLimitingFilter;
import vn.rikkei.post.service.AuthService;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AuthController.class)
@ContextConfiguration(classes = {
        AuthController.class,
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        RateLimitingFilter.class,
        JwtAuthenticationFilter.class
})
@TestPropertySource(properties = {
        "app.cors.allowed-origins=https://portal.custom-logistics.vn",
        "app.public-base-url=https://rikkei-avatar.online"
})
class CorsOriginSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AuthService authService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    @DisplayName("1. POST /api/v1/auth/login từ https://rikkei-avatar.online được CORS cho phép và tới AuthController")
    void login_FromRikkeiAvatarOrigin_Returns200WithCorsHeaders() throws Exception {
        when(authService.login(any())).thenReturn(AuthResponse.builder()
                .accessToken("mock-jwt-token")
                .username("admin_rikkei")
                .fullName("Admin")
                .build());

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("Origin", "https://rikkei-avatar.online")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"admin_rikkei\",\"password\":\"Password@123\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://rikkei-avatar.online"))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("mock-jwt-token"));

        verify(authService).login(any());
    }

    @Test
    @DisplayName("2. Preflight OPTIONS từ subdomain www.rikkei-avatar.online được cho phép")
    void preflight_FromWwwSubdomain_Returns200WithCorsHeaders() throws Exception {
        mockMvc.perform(options("/api/v1/auth/login")
                        .header("Origin", "https://www.rikkei-avatar.online")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://www.rikkei-avatar.online"));
    }

    @Test
    @DisplayName("3. Origin tùy chỉnh trong app.cors.allowed-origins được phép, origin lạ bị chặn 403")
    void login_CustomAllowedOriginAllowedAndUntrustedOriginBlocked() throws Exception {
        when(authService.login(any())).thenReturn(AuthResponse.builder()
                .accessToken("custom-jwt")
                .username("admin_rikkei")
                .build());

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("Origin", "https://portal.custom-logistics.vn")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"admin_rikkei\",\"password\":\"Password@123\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://portal.custom-logistics.vn"));

        mockMvc.perform(post("/api/v1/auth/login")
                        .header("Origin", "https://evil.example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"admin_rikkei\",\"password\":\"Password@123\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("4. Origin không hợp lệ bị chặn trước khi vào AuthController")
    void login_UntrustedOrigin_DoesNotInvokeController() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .header("Origin", "https://attacker.invalid")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"identifier\":\"admin_rikkei\",\"password\":\"Password@123\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(authService);
    }
}
