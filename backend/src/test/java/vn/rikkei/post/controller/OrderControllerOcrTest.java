package vn.rikkei.post.controller;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import vn.rikkei.post.config.SecurityConfig;
import vn.rikkei.post.dto.order.OcrOrderExtractionResponse;
import vn.rikkei.post.exception.GlobalExceptionHandler;
import vn.rikkei.post.security.CustomUserDetailsService;
import vn.rikkei.post.security.JwtAuthenticationFilter;
import vn.rikkei.post.security.JwtTokenProvider;
import vn.rikkei.post.security.RateLimitingFilter;
import vn.rikkei.post.service.OrderOcrService;
import vn.rikkei.post.service.OrderRiskScoringService;
import vn.rikkei.post.service.OrderService;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = OrderController.class)
@ContextConfiguration(classes = {
        OrderController.class,
        SecurityConfig.class,
        GlobalExceptionHandler.class,
        RateLimitingFilter.class,
        JwtAuthenticationFilter.class
})
class OrderControllerOcrTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private OrderService orderService;

    @MockBean
    private OrderRiskScoringService orderRiskScoringService;

    @MockBean
    private OrderOcrService orderOcrService;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private CustomUserDetailsService customUserDetailsService;

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("1. ROLE_MERCHANT upload ảnh multipart hợp lệ nhận HTTP 200 kèm dữ liệu OCR")
    void extractOrderFromImage_MerchantRoleReceives200AndBoundMultipartFile() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "invoice.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
        );

        OcrOrderExtractionResponse extracted = OcrOrderExtractionResponse.builder()
                .receiverName("Trần Minh Anh")
                .receiverPhone("0912345678")
                .receiverAddress("123 Lê Lợi")
                .provinceText("TP Hồ Chí Minh")
                .matchedProvinceId(79)
                .wardText("Bến Thành")
                .matchedWardName("Phường Bến Thành")
                .itemName("Giày sneaker")
                .actualWeightGram(1200)
                .codAmount(BigDecimal.valueOf(450000))
                .confidence(0.95)
                .warnings(List.of())
                .requiresManualReview(false)
                .build();

        when(orderOcrService.extractOrderFromImage(any())).thenReturn(extracted);

        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(file))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.receiverName").value("Trần Minh Anh"))
                .andExpect(jsonPath("$.data.receiverPhone").value("0912345678"))
                .andExpect(jsonPath("$.data.matchedProvinceId").value(79))
                .andExpect(jsonPath("$.data.matchedWardName").value("Phường Bến Thành"))
                .andExpect(jsonPath("$.data.codAmount").value(450000))
                .andExpect(jsonPath("$.data.requiresManualReview").value(false));

        verify(orderOcrService).extractOrderFromImage(any());
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("2. IllegalArgumentException từ OrderOcrService ánh xạ qua GlobalExceptionHandler trả về HTTP 400")
    void extractOrderFromImage_IllegalArgumentMapsToHttp400() throws Exception {
        MockMultipartFile badFile = new MockMultipartFile(
                "file",
                "malware.exe",
                MediaType.APPLICATION_OCTET_STREAM_VALUE,
                "MZ".getBytes()
        );

        when(orderOcrService.extractOrderFromImage(any()))
                .thenThrow(new IllegalArgumentException("Đuôi tệp ảnh không hợp lệ! Chỉ chấp nhận JPG, JPEG, PNG hoặc WEBP."));

        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(badFile))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Đuôi tệp ảnh không hợp lệ! Chỉ chấp nhận JPG, JPEG, PNG hoặc WEBP."));
    }

    @Test
    @WithMockUser(roles = "SHIPPER")
    @DisplayName("3. ROLE_SHIPPER bị chặn bởi @PreAuthorize trả về HTTP 403")
    void extractOrderFromImage_ShipperRoleForbidden403() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "invoice.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
        );

        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(file))
                .andExpect(status().isForbidden());

        verifyNoInteractions(orderOcrService);
    }

    @Test
    @DisplayName("4. Request chưa đăng nhập bị chặn truy cập endpoint /ocr-extract")
    void extractOrderFromImage_UnauthenticatedRejected() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "invoice.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
        );

        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(file))
                .andExpect(status().isForbidden());

        verifyNoInteractions(orderOcrService);
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("5. Thiếu multipart part 'file' trên /ocr-extract trả về HTTP 400 qua GlobalExceptionHandler")
    void extractOrderFromImage_MissingFilePartReturns400() throws Exception {
        mockMvc.perform(multipart("/api/v1/orders/ocr-extract"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Thiếu tệp tin tải lên!"));

        MockMultipartFile wrongPart = new MockMultipartFile(
                "image",
                "invoice.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47}
        );
        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(wrongPart))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Thiếu tệp tin tải lên!"));

        verifyNoInteractions(orderOcrService);
    }

    @Test
    @WithMockUser(roles = "MERCHANT")
    @DisplayName("6. MaxUploadSizeExceededException (>15MB limit) ánh xạ qua GlobalExceptionHandler trả về HTTP 413")
    void extractOrderFromImage_MaxUploadSizeExceededMapsToHttp413() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "huge-invoice.png",
                MediaType.IMAGE_PNG_VALUE,
                new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47}
        );

        when(orderOcrService.extractOrderFromImage(any()))
                .thenThrow(new MaxUploadSizeExceededException(15L * 1024 * 1024));

        mockMvc.perform(multipart("/api/v1/orders/ocr-extract").file(file))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Dung lượng tệp tải lên vượt quá giới hạn cho phép!"));
    }
}
