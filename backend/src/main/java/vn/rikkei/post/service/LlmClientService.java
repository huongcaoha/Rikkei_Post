package vn.rikkei.post.service;

import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.entity.LlmConfiguration;

import java.util.List;
import java.util.Optional;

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
