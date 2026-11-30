package vn.rikkei.post.dto.llm;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.time.LocalDateTime;

public class LlmDto {

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreateLlmConfigRequest {
        @NotBlank(message = "Nhà cung cấp không được để trống (GEMINI, OPENAI, etc.)")
        private String provider;

        @NotBlank(message = "Tên model không được để trống (VD: gemini-1.5-flash, gpt-4o)")
        private String modelName;

        @NotBlank(message = "API Key không được để trống")
        private String apiKey;

        private String apiEndpoint;

        @Builder.Default
        private Boolean isActive = true;

        @Builder.Default
        private Boolean isDefault = false;

        @Builder.Default
        private Double temperature = 0.7;

        @Builder.Default
        private Integer maxTokens = 2048;

        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UpdateLlmConfigRequest {
        @NotBlank(message = "Nhà cung cấp không được để trống")
        private String provider;

        @NotBlank(message = "Tên model không được để trống")
        private String modelName;

        private String apiKey; // Có thể để trống nếu không đổi key

        private String apiEndpoint;
        private Boolean isActive;
        private Boolean isDefault;
        private Double temperature;
        private Integer maxTokens;
        private String notes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class LlmConfigResponse {
        private Long id;
        private String provider;
        private String modelName;
        private String maskedApiKey; // VD: AIzaSy***kL89
        private String apiEndpoint;
        private Boolean isActive;
        private Boolean isDefault;
        private Double temperature;
        private Integer maxTokens;
        private String notes;
        private LocalDateTime lastUsedAt;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TestKeyRequest {
        @NotBlank(message = "Provider không được để trống")
        private String provider;

        @NotBlank(message = "API Key không được để trống")
        private String apiKey;

        private String modelName;
        private String apiEndpoint;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TestKeyResponse {
        private Boolean success;
        private String message;
        private Long latencyMs;
        private String rawSampleReply;
    }
}
