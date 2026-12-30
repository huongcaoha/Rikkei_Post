package vn.rikkei.post.service;

import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.dto.llm.LlmToolCallResult;
import vn.rikkei.post.dto.llm.LlmToolDefinition;
import vn.rikkei.post.entity.LlmConfiguration;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

public interface LlmClientService {

    List<LlmDto.LlmConfigResponse> getAllConfigs();

    LlmDto.LlmConfigResponse createConfig(LlmDto.CreateLlmConfigRequest request);

    LlmDto.LlmConfigResponse updateConfig(Long id, LlmDto.UpdateLlmConfigRequest request);

    void deleteConfig(Long id);

    void setDefaultConfig(Long id);

    LlmDto.TestKeyResponse testKeyConnection(LlmDto.TestKeyRequest request);

    LlmConfiguration getActiveConfiguration();

    String generateCompletion(String systemPrompt, String userMessage);

    /**
     * Gọi LLM thực tế và trả về Empty nếu chưa có API Key khả dụng hoặc hết quota/lỗi mạng
     * (không trả về câu trả lời fallback cứng).
     */
    Optional<String> generateLiveCompletion(String systemPrompt, String userMessage);

    /**
     * Gọi LLM hỗ trợ Native Function/Tool Calling theo vòng lặp tối đa {@code maxTurns} (tối đa 4 lượt).
     */
    Optional<LlmToolCallResult> generateWithTools(
            String systemPrompt,
            List<Map<String, String>> history,
            String userMessage,
            List<LlmToolDefinition> tools,
            Function<LlmToolCallResult.ToolInvocation, String> toolExecutor,
            int maxTurns
    );

    /**
     * Gọi LLM Vision phân tích ảnh trực tiếp (Gemini inline_data hoặc OpenAI image_url data URI).
     */
    Optional<String> generateVisionCompletion(
            String systemPrompt,
            String userPrompt,
            byte[] imageBytes,
            String mimeType
    );

    /**
     * Tìm kiếm web thực tế bằng Gemini Google Search Grounding (khi có Gemini API Key hoạt động).
     */
    GroundedSearchResult searchWebWithGemini(String prompt);

    /**
     * Tìm kiếm bài viết thực tế trong 24h qua qua Serper Google Search API (khi có SERPER key hoạt động).
     */
    List<WebSearchHit> searchWithSerper(String query, int numResults);

    float[] generateEmbedding(String text);

    record WebSearchHit(String title, String link, String snippet, String dateText, String source) {}

    record GroundedSearchResult(String rawText, List<WebSearchHit> groundedHits) {}
}
