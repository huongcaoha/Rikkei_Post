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
import vn.rikkei.post.dto.complaint.ComplaintCopilotSuggestionResponse;
import vn.rikkei.post.exception.GlobalExceptionHandler;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.security.CustomUserDetailsService;
import vn.rikkei.post.security.JwtAuthenticationFilter;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.security.RateLimitingFilter;
import vn.rikkei.post.service.ComplaintCopilotService;
import vn.rikkei.post.service.OrderComplaintService;

import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = OrderComplaintController.class)
@ContextConfiguration(classes = {
        OrderComplaintController.class,
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        RateLimitingFilter.class,
        JwtAuthenticationFilter.class
})
class OrderComplaintControllerCopilotTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private OrderComplaintService orderComplaintService;

    @MockBean
    private ComplaintCopilotService complaintCopilotService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    @WithMockUser(roles = "SUPPORT")
    @DisplayName("1. ROLE_SUPPORT gọi AI Copilot trả về HTTP 200 cùng gợi ý phân tích")
    void getAiCopilotAssist_SupportRoleReceives200() throws Exception {
        ComplaintCopilotSuggestionResponse suggestion = ComplaintCopilotSuggestionResponse.builder()
                .complaintId(42L)
                .trackingCode("RKP999")
                .timelineSummary("Đã giao thành công tại Hà Nội.")
                .keyFindings(List.of("Đơn có khai giá 1.200.000đ"))
                .recommendedStatus("INVESTIGATING")
                .suggestedAction("Xác minh ảnh POD với bưu tá.")
                .draftResolutionNote("CSKH đã tiếp nhận khiếu nại đơn #RKP999.")
                .matchedPolicies(List.of(
                        ComplaintCopilotSuggestionResponse.PolicyReferenceDto.builder()
                                .title("Chính sách bồi thường 2026")
                                .excerpt("Bồi thường tối đa 50.000.000 VNĐ")
                                .similarityScore(0.91)
                                .build()
                ))
                .aiPowered(true)
                .build();

        when(complaintCopilotService.analyzeComplaint(42L)).thenReturn(suggestion);

        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.complaintId").value(42))
                .andExpect(jsonPath("$.data.trackingCode").value("RKP999"))
                .andExpect(jsonPath("$.data.recommendedStatus").value("INVESTIGATING"))
                .andExpect(jsonPath("$.data.aiPowered").value(true))
                .andExpect(jsonPath("$.data.matchedPolicies[0].title").value("Chính sách bồi thường 2026"));

        verify(complaintCopilotService).analyzeComplaint(42L);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    @DisplayName("2. ROLE_ADMIN, ROLE_BRANCH_MANAGER và ROLE_POST_OFFICE_MANAGER được phép gọi AI Copilot (HTTP 200)")
    void getAiCopilotAssist_AdminRoleReceives200() throws Exception {
        ComplaintCopilotSuggestionResponse suggestion = ComplaintCopilotSuggestionResponse.builder()
                .complaintId(42L)
                .trackingCode("RKP999")
                .recommendedStatus("INVESTIGATING")
                .aiPowered(false)
                .build();
        when(complaintCopilotService.analyzeComplaint(42L)).thenReturn(suggestion);

        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(complaintCopilotService).analyzeComplaint(42L);
    }

    @Test
    @WithMockUser(roles = "BRANCH_MANAGER")
    @DisplayName("3. ROLE_BRANCH_MANAGER được phép gọi AI Copilot (HTTP 200)")
    void getAiCopilotAssist_BranchManagerRoleReceives200() throws Exception {
        when(complaintCopilotService.analyzeComplaint(42L))
                .thenReturn(ComplaintCopilotSuggestionResponse.builder().complaintId(42L).recommendedStatus("INVESTIGATING").build());

        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "POST_OFFICE_MANAGER")
    @DisplayName("4. ROLE_POST_OFFICE_MANAGER được phép gọi AI Copilot (HTTP 200)")
    void getAiCopilotAssist_PostOfficeManagerRoleReceives200() throws Exception {
        when(complaintCopilotService.analyzeComplaint(42L))
                .thenReturn(ComplaintCopilotSuggestionResponse.builder().complaintId(42L).recommendedStatus("INVESTIGATING").build());

        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("5. ROLE_MERCHANT bị chặn bởi @PreAuthorize trả về HTTP 403")
    void getAiCopilotAssist_MerchantRoleForbidden403() throws Exception {
        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(complaintCopilotService);
    }

    @Test
    @WithMockUser(roles = "SHIPPER")
    @DisplayName("6. ROLE_SHIPPER bị chặn bởi @PreAuthorize trả về HTTP 403")
    void getAiCopilotAssist_ShipperRoleForbidden403() throws Exception {
        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(complaintCopilotService);
    }

    @Test
    @WithMockUser(roles = "SUPPORT")
    @DisplayName("7. Không tìm thấy complaintId trả về HTTP 404 qua GlobalExceptionHandler")
    void getAiCopilotAssist_NotFoundReturns404() throws Exception {
        when(complaintCopilotService.analyzeComplaint(999L))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy khiếu nại ID: 999"));

        mockMvc.perform(post("/api/v1/complaints/999/ai-assist"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("8. Request chưa xác thực bị từ chối")
    void getAiCopilotAssist_UnauthenticatedRejected() throws Exception {
        mockMvc.perform(post("/api/v1/complaints/42/ai-assist"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(complaintCopilotService);
    }
}
