package vn.rikkei.post.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import vn.rikkei.post.config.SecurityConfig;
import vn.rikkei.post.dto.pricing.SurgeSuggestionResponse;
import vn.rikkei.post.exception.GlobalExceptionHandler;
import vn.rikkei.post.security.CustomUserDetailsService;
import vn.rikkei.post.security.JwtAuthenticationFilter;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.security.RateLimitingFilter;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.service.SurgeAdvisorService;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = InstantPricingController.class)
@ContextConfiguration(classes = {
        InstantPricingController.class,
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        RateLimitingFilter.class,
        JwtAuthenticationFilter.class
})
class InstantPricingControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private InstantPricingService instantPricingService;

    @MockBean
    private SurgeAdvisorService surgeAdvisorService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("1. Non-ADMIN caller (ROLE_MERCHANT) gọi GET /api/v1/pricing/instant/surge-suggestions bị chặn HTTP 403")
    void getSurgeSuggestions_MerchantRoleForbidden403() throws Exception {
        mockMvc.perform(get("/api/v1/pricing/instant/surge-suggestions"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(surgeAdvisorService);
    }

    @Test
    @DisplayName("2. Unauthenticated caller gọi GET /api/v1/pricing/instant/surge-suggestions bị chặn HTTP 403")
    void getSurgeSuggestions_UnauthenticatedForbidden403() throws Exception {
        mockMvc.perform(get("/api/v1/pricing/instant/surge-suggestions"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(surgeAdvisorService);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    @DisplayName("3. ROLE_ADMIN gọi GET /api/v1/pricing/instant/surge-suggestions nhận HTTP 200")
    void getSurgeSuggestions_AdminRoleReturns200() throws Exception {
        SurgeSuggestionResponse suggestion = SurgeSuggestionResponse.builder()
                .shouldEnableSurge(true)
                .shouldDisableSurge(false)
                .recommendedRuleType("PEAK_HOUR")
                .recommendedMultiplier(new BigDecimal("1.30"))
                .summary("Đề xuất bật phụ thu giờ cao điểm x1.30")
                .hotZones(List.of())
                .activePeakRules(List.of())
                .goDispatchAvailable(true)
                .totalWaitingOrders(12)
                .totalOnlineDrivers(3)
                .build();

        when(surgeAdvisorService.evaluateSurgeSuggestions()).thenReturn(suggestion);

        mockMvc.perform(get("/api/v1/pricing/instant/surge-suggestions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.shouldEnableSurge").value(true))
                .andExpect(jsonPath("$.data.recommendedMultiplier").value(1.30));

        verify(surgeAdvisorService).evaluateSurgeSuggestions();
    }
}
