package vn.rikkei.post.dto.llm;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.Map;

/**
 * Định nghĩa một hàm/công cụ (Function/Tool) để khai báo với LLM khi gọi Native Tool Calling.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LlmToolDefinition {
    private String name;
    private String description;
    private Map<String, Object> parametersSchema;
}
