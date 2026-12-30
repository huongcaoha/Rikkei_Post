package vn.rikkei.post.dto.llm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Kết quả trả về từ vòng lặp Native Function/Tool Calling của LLM.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LlmToolCallResult {
    private String finalReply;

    @Builder.Default
    private List<ExecutedToolCall> executedTools = new ArrayList<>();

    private String providerUsed;
    private String modelUsed;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ExecutedToolCall {
        private String toolName;
        private Map<String, Object> arguments;
        private String rawResultJson;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToolInvocation {
        private String toolName;
        private Map<String, Object> arguments;
    }
}
