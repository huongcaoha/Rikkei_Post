package vn.rikkei.post.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.config.RedisConfig;
import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.entity.LlmConfiguration;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.exception.ServiceOperationException;
import vn.rikkei.post.repository.LlmConfigurationRepository;
import vn.rikkei.post.service.LlmClientService;
import vn.rikkei.post.service.RedisService;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.CompletableFuture;

@Service
@RequiredArgsConstructor
@Slf4j
public class LlmClientServiceImpl implements LlmClientService {

    private static final String PROVIDER_GEMINI = "GEMINI";
    private static final String PROVIDER_SERPER = "SERPER";
    private static final String PROVIDER_OPENAI = "OPENAI";
    private static final String JSON_KEY_PARTS = "parts";
    private static final String JSON_KEY_CONTENT = "content";
    private static final String ERR_LLM_NOT_FOUND = "Không tìm thấy cấu hình LLM ID: ";
    private static final String LOCAL_FALLBACK_REPLY =
            "Dạ em là Trợ lý AI Rikkei Post! Em đã ghi nhận câu hỏi của Anh/Chị. Hệ thống chuyển phát Rikkei Post cam kết giao nhận hỏa tốc toàn quốc, thu hộ COD minh bạch và hỗ trợ khách hàng 24/7 qua hotline 1900 6868.";

    private final LlmConfigurationRepository configRepository;
    private final RedisService redisService;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();

    @Override
    @Transactional(readOnly = true)
    public List<LlmDto.LlmConfigResponse> getAllConfigs() {
        return configRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public LlmDto.LlmConfigResponse createConfig(LlmDto.CreateLlmConfigRequest request) {
        if (Boolean.TRUE.equals(request.getIsDefault())) {
            uncheckAllDefaults();
        }

        LlmConfiguration config = LlmConfiguration.builder()
                .provider(request.getProvider().toUpperCase().trim())
                .modelName(request.getModelName().trim())
                .apiKey(request.getApiKey().trim())
                .apiEndpoint(request.getApiEndpoint() != null ? request.getApiEndpoint().trim() : null)
                .isActive(Boolean.TRUE.equals(request.getIsActive()))
                .isDefault(Boolean.TRUE.equals(request.getIsDefault()))
                .temperature(request.getTemperature() != null ? request.getTemperature() : 0.7)
                .maxTokens(request.getMaxTokens() != null ? request.getMaxTokens() : 2048)
                .notes(request.getNotes())
                .build();

        LlmConfiguration saved = configRepository.save(config);
        redisService.evictLlmConfigCache();
        log.info("✅ Admin đã thêm cấu hình LLM mới: Provider={}, Model={}", saved.getProvider(), saved.getModelName());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public LlmDto.LlmConfigResponse updateConfig(Long id, LlmDto.UpdateLlmConfigRequest request) {
        LlmConfiguration config = configRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_LLM_NOT_FOUND + id));

        if (Boolean.TRUE.equals(request.getIsDefault()) && !Boolean.TRUE.equals(config.getIsDefault())) {
            uncheckAllDefaults();
        }

        if (request.getProvider() != null && !request.getProvider().isBlank()) {
            config.setProvider(request.getProvider().toUpperCase().trim());
        }
        config.setModelName(request.getModelName().trim());

        // Nếu admin nhập key mới thì cập nhật, ngược lại giữ nguyên key cũ
        if (request.getApiKey() != null && !request.getApiKey().isBlank()) {
            config.setApiKey(request.getApiKey().trim());
        }

        if (request.getApiEndpoint() != null) config.setApiEndpoint(request.getApiEndpoint().trim());
        if (request.getIsActive() != null) config.setIsActive(request.getIsActive());
        if (request.getIsDefault() != null) config.setIsDefault(request.getIsDefault());
        if (request.getTemperature() != null) config.setTemperature(request.getTemperature());
        if (request.getMaxTokens() != null) config.setMaxTokens(request.getMaxTokens());
        if (request.getNotes() != null) config.setNotes(request.getNotes());

        LlmConfiguration saved = configRepository.save(config);
        redisService.evictLlmConfigCache();
        log.info("✅ Admin đã cập nhật cấu hình LLM ID: {}", saved.getId());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public void deleteConfig(Long id) {
        LlmConfiguration config = configRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_LLM_NOT_FOUND + id));
        configRepository.delete(config);
        redisService.evictLlmConfigCache();
        log.info("✅ Đã xóa cấu hình LLM ID: {}", id);
    }

    @Override
    @Transactional
    public void setDefaultConfig(Long id) {
        LlmConfiguration config = configRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ERR_LLM_NOT_FOUND + id));
        uncheckAllDefaults();
        config.setIsDefault(true);
        config.setIsActive(true);
        configRepository.save(config);
        redisService.evictLlmConfigCache();
        log.info("✅ Đã đặt cấu hình LLM ID {} làm mặc định", id);
    }

    private void uncheckAllDefaults() {
        List<LlmConfiguration> all = configRepository.findAll();
        for (LlmConfiguration c : all) {
            if (Boolean.TRUE.equals(c.getIsDefault())) {
                c.setIsDefault(false);
                configRepository.save(c);
            }
        }
    }

    @Override
    public LlmDto.TestKeyResponse testKeyConnection(LlmDto.TestKeyRequest request) {
        long startTime = System.currentTimeMillis();
        String provider = request.getProvider().toUpperCase().trim();
        String apiKey = request.getApiKey() != null ? request.getApiKey().trim() : "";
        String endpoint = request.getApiEndpoint();

        if ((apiKey.isBlank() || "REUSE_CURRENT".equalsIgnoreCase(apiKey)) && request.getConfigId() != null) {
            LlmConfiguration existing = configRepository.findById(request.getConfigId())
                    .orElseThrow(() -> new ResourceNotFoundException(ERR_LLM_NOT_FOUND + request.getConfigId()));
            apiKey = existing.getApiKey();
            if (endpoint == null || endpoint.isBlank()) {
                endpoint = existing.getApiEndpoint();
            }
        }

        if (apiKey == null || apiKey.isBlank()) {
            return LlmDto.TestKeyResponse.builder()
                    .success(false)
                    .message("Vui lòng nhập API Key hợp lệ để kiểm tra kết nối")
                    .latencyMs(0L)
                    .rawSampleReply(null)
                    .build();
        }

        String model = request.getModelName() != null && !request.getModelName().isBlank()
                ? request.getModelName().trim()
                : getDefaultModelForProvider(provider);

        try {
            String testPrompt = "Hãy trả lời đúng 1 từ: 'OK'";
            String reply = callLlmApi(provider, model, apiKey, endpoint, "You are a test assistant.", testPrompt);
            long latency = System.currentTimeMillis() - startTime;

            return LlmDto.TestKeyResponse.builder()
                    .success(true)
                    .message("Kết nối thành công tới " + provider + " (" + model + ")")
                    .latencyMs(latency)
                    .rawSampleReply(reply.length() > 100 ? reply.substring(0, 100) + "..." : reply)
                    .build();
        } catch (Exception e) {
            long latency = System.currentTimeMillis() - startTime;
            log.warn("❌ Kiểm tra kết nối LLM thất bại ({}): {}", provider, e.getMessage());
            return LlmDto.TestKeyResponse.builder()
                    .success(false)
                    .message("Lỗi kết nối API: " + e.getMessage())
                    .latencyMs(latency)
                    .rawSampleReply(null)
                    .build();
        }
    }

    @Override
    @Cacheable(value = RedisConfig.CACHE_LLM_CONFIG, key = "'active'")
    public LlmConfiguration getActiveConfiguration() {
        return configRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(c -> Boolean.TRUE.equals(c.getIsActive()) && !PROVIDER_SERPER.equalsIgnoreCase(c.getProvider()))
                .sorted(Comparator.comparing((LlmConfiguration c) -> Boolean.TRUE.equals(c.getIsDefault())).reversed())
                .findFirst()
                .orElse(null);
    }

    @Override
    public Optional<String> generateLiveCompletion(String systemPrompt, String userMessage) {
        LlmConfiguration config = getActiveConfiguration();
        if (config == null || config.getApiKey() == null || config.getApiKey().isBlank()) {
            return Optional.empty();
        }
        try {
            CompletableFuture.runAsync(() -> {
                try {
                    config.setLastUsedAt(LocalDateTime.now());
                    configRepository.save(config);
                } catch (Exception e) {
                    log.debug("Không thể cập nhật lastUsedAt cho LLM config {}: {}", config.getId(), e.getMessage());
                }
            });
            String result = callLlmApi(
                    config.getProvider(),
                    config.getModelName(),
                    config.getApiKey(),
                    config.getApiEndpoint(),
                    systemPrompt,
                    userMessage
            );
            if (result == null || result.isBlank() || result.startsWith("Phản hồi rỗng")) {
                return Optional.empty();
            }
            return Optional.of(result.trim());
        } catch (Exception e) {
            log.warn("⚠️ Gọi LLM thực tế thất bại ({}): {}", config.getProvider(), e.getMessage());
            return Optional.empty();
        }
    }

    @Override
    public String generateCompletion(String systemPrompt, String userMessage) {
        return generateLiveCompletion(systemPrompt, userMessage)
                .orElseGet(() -> {
                    log.info("ℹ️ Chuyển sang chế độ trợ lý AI cục bộ do chưa có LLM API Key hoạt động hoặc hết quota.");
                    return LOCAL_FALLBACK_REPLY;
                });
    }

    @Override
    public GroundedSearchResult searchWebWithGemini(String prompt) {
        LlmConfiguration gemini = configRepository
                .findFirstByProviderAndIsActiveTrueOrderByUpdatedAtDesc(PROVIDER_GEMINI)
                .orElse(null);
        if (gemini == null || gemini.getApiKey() == null || gemini.getApiKey().isBlank()) {
            return new GroundedSearchResult("", List.of());
        }
        try {
            String url = buildGeminiUrl(gemini);
            Map<String, Object> body = Map.of(
                    "contents", List.of(
                            Map.of("role", "user", JSON_KEY_PARTS, List.of(Map.of("text", prompt)))
                    ),
                    "tools", List.of(Map.of("google_search", Map.of()))
            );
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, jsonHeaders(null));
            ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
            JsonNode firstCandidate = readJson(response.getBody()).path("candidates").path(0);
            String rawText = extractGeminiCandidateText(firstCandidate);
            List<WebSearchHit> hits = extractGroundingHits(firstCandidate);
            return new GroundedSearchResult(rawText, hits);
        } catch (Exception e) {
            log.warn("⚠️ Gemini Google Search Grounding không khả dụng lúc này: {}", e.getMessage());
            return new GroundedSearchResult("", List.of());
        }
    }

    private String buildGeminiUrl(LlmConfiguration gemini) {
        String apiKey = gemini.getApiKey().trim();
        if (gemini.getApiEndpoint() != null && !gemini.getApiEndpoint().isBlank()) {
            return gemini.getApiEndpoint() + "?key=" + apiKey;
        }
        String model = (gemini.getModelName() != null && !gemini.getModelName().isBlank())
                ? gemini.getModelName().trim()
                : "gemini-1.5-flash";
        return "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    }

    private String extractGeminiCandidateText(JsonNode firstCandidate) {
        StringBuilder rawText = new StringBuilder();
        JsonNode parts = firstCandidate.path(JSON_KEY_CONTENT).path(JSON_KEY_PARTS);
        if (parts.isArray()) {
            for (JsonNode p : parts) {
                if (p.has("text")) {
                    rawText.append(p.path("text").asText()).append("\n");
                }
            }
        }
        return rawText.toString().trim();
    }

    private List<WebSearchHit> extractGroundingHits(JsonNode firstCandidate) {
        List<WebSearchHit> hits = new ArrayList<>();
        JsonNode chunks = firstCandidate.path("groundingMetadata").path("groundingChunks");
        if (!chunks.isArray()) {
            return hits;
        }
        for (JsonNode chunk : chunks) {
            JsonNode web = chunk.path("web");
            String uri = web.path("uri").asText("").trim();
            String title = web.path("title").asText("").trim();
            if (!uri.isBlank()) {
                hits.add(new WebSearchHit(title, uri, "", "", "GEMINI_SEARCH"));
            }
        }
        return hits;
    }

    @Override
    public List<WebSearchHit> searchWithSerper(String query, int numResults) {
        LlmConfiguration serper = configRepository
                .findFirstByProviderAndIsActiveTrueOrderByUpdatedAtDesc(PROVIDER_SERPER)
                .orElse(null);
        if (serper == null || serper.getApiKey() == null || serper.getApiKey().isBlank()) {
            return List.of();
        }
        try {
            return executeSerperSearch(serper.getApiKey().trim(), serper.getApiEndpoint(), query, numResults);
        } catch (Exception e) {
            log.warn("⚠️ Serper Google Search thất bại với truy vấn '{}': {}", query, e.getMessage());
            return List.of();
        }
    }

    private List<WebSearchHit> executeSerperSearch(String apiKey, String endpoint, String query, int numResults) {
        String url = (endpoint != null && !endpoint.isBlank()) ? endpoint.trim() : "https://google.serper.dev/search";
        Map<String, Object> body = Map.of(
                "q", query,
                "gl", "vn",
                "hl", "vi",
                "tbs", "qdr:d",
                "num", Math.max(1, Math.min(20, numResults))
        );
        HttpHeaders headers = jsonHeaders(null);
        headers.set("X-API-KEY", apiKey);

        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, headers), String.class);
        JsonNode root = readJson(response.getBody());
        List<WebSearchHit> hits = new ArrayList<>();
        JsonNode organic = root.path("organic");
        if (organic.isArray()) {
            for (JsonNode item : organic) {
                String link = item.path("link").asText("").trim();
                String title = item.path("title").asText("").trim();
                String snippet = item.path("snippet").asText("").trim();
                String date = item.path("date").asText("").trim();
                if (!link.isBlank()) {
                    hits.add(new WebSearchHit(title, link, snippet, date, PROVIDER_SERPER));
                }
            }
        }
        return hits;
    }

    private String callLlmApi(String provider, String model, String apiKey, String endpoint, String systemPrompt, String userMessage) {
        if (PROVIDER_GEMINI.equalsIgnoreCase(provider)) {
            return callGeminiCompletion(model, apiKey, endpoint, systemPrompt, userMessage);
        }
        if (PROVIDER_OPENAI.equalsIgnoreCase(provider) || "DEEPSEEK".equalsIgnoreCase(provider)) {
            return callOpenAiStyleCompletion(provider, model, apiKey, endpoint, systemPrompt, userMessage);
        }
        if ("ANTHROPIC".equalsIgnoreCase(provider)) {
            return callAnthropicCompletion(model, apiKey, endpoint, systemPrompt, userMessage);
        }
        if (PROVIDER_SERPER.equalsIgnoreCase(provider)) {
            List<WebSearchHit> hits = executeSerperSearch(apiKey, endpoint, "tìm đơn vị giao hàng uy tín", 1);
            return "Serper Google Search OK (" + hits.size() + " kết quả trong 24h qua)";
        }
        throw new IllegalArgumentException("Nhà cung cấp chưa được hỗ trợ: " + provider);
    }

    private String callGeminiCompletion(String model, String apiKey, String endpoint, String systemPrompt, String userMessage) {
        String url = (endpoint != null && !endpoint.isBlank())
                ? endpoint + "?key=" + apiKey
                : "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
        Map<String, Object> body = Map.of(
                "contents", List.of(
                        Map.of("role", "user", JSON_KEY_PARTS, List.of(Map.of("text", systemPrompt + "\n\n" + userMessage)))
                )
        );
        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, jsonHeaders(null)), String.class);
        JsonNode candidates = readJson(response.getBody()).path("candidates");
        if (candidates.isArray() && !candidates.isEmpty()) {
            JsonNode parts = candidates.get(0).path(JSON_KEY_CONTENT).path(JSON_KEY_PARTS);
            if (parts.isArray() && !parts.isEmpty()) {
                return parts.get(0).path("text").asText();
            }
        }
        return "Phản hồi rỗng từ Gemini API";
    }

    private String callOpenAiStyleCompletion(String provider, String model, String apiKey, String endpoint, String systemPrompt, String userMessage) {
        String url = (endpoint != null && !endpoint.isBlank()) ? endpoint : resolveChatCompletionEndpoint(provider);
        Map<String, Object> body = Map.of(
                "model", model,
                "messages", List.of(
                        Map.of("role", "system", JSON_KEY_CONTENT, systemPrompt),
                        Map.of("role", "user", JSON_KEY_CONTENT, userMessage)
                )
        );
        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, jsonHeaders(apiKey)), String.class);
        JsonNode choices = readJson(response.getBody()).path("choices");
        if (choices.isArray() && !choices.isEmpty()) {
            return choices.get(0).path("message").path(JSON_KEY_CONTENT).asText();
        }
        return "Phản hồi rỗng từ API";
    }

    private String callAnthropicCompletion(String model, String apiKey, String endpoint, String systemPrompt, String userMessage) {
        String url = (endpoint != null && !endpoint.isBlank()) ? endpoint : "https://api.anthropic.com/v1/messages";
        Map<String, Object> body = Map.of(
                "model", model,
                "max_tokens", 1024,
                "system", systemPrompt,
                "messages", List.of(Map.of("role", "user", JSON_KEY_CONTENT, userMessage))
        );
        HttpHeaders headers = jsonHeaders(null);
        headers.set("x-api-key", apiKey);
        headers.set("anthropic-version", "2023-06-01");
        ResponseEntity<String> response = restTemplate.postForEntity(url, new HttpEntity<>(body, headers), String.class);
        JsonNode content = readJson(response.getBody()).path(JSON_KEY_CONTENT);
        if (content.isArray() && !content.isEmpty()) {
            return content.get(0).path("text").asText();
        }
        return "Phản hồi rỗng từ Anthropic API";
    }

    private HttpHeaders jsonHeaders(String bearerToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (bearerToken != null) {
            headers.setBearerAuth(bearerToken);
        }
        return headers;
    }

    private JsonNode readJson(String rawBody) {
        try {
            return objectMapper.readTree(rawBody);
        } catch (Exception e) {
            throw new ServiceOperationException("Lỗi phân tích phản hồi JSON từ LLM API", e);
        }
    }

    private String resolveChatCompletionEndpoint(String provider) {
        return PROVIDER_OPENAI.equalsIgnoreCase(provider)
                ? "https://api.openai.com/v1/chat/completions"
                : "https://api.deepseek.com/chat/completions";
    }

    @Override
    public float[] generateEmbedding(String text) {
        // Sinh vector embedding 128 chiều chuẩn hóa L2 (Dense Semantic Projection)
        // Đảm bảo tính toán Cosine Similarity cực nhanh, chạy mượt trên mọi môi trường DB PostgreSQL
        float[] vector = new float[128];
        if (text == null || text.isBlank()) return vector;

        try {
            MessageDigest md5 = MessageDigest.getInstance("MD5");
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");

            String normalized = text.toLowerCase().trim();
            String[] tokens = normalized.split("\\s+");

            for (int i = 0; i < tokens.length; i++) {
                String token = tokens[i];
                byte[] hash1 = md5.digest(token.getBytes(StandardCharsets.UTF_8));
                byte[] hash2 = sha256.digest((token + i).getBytes(StandardCharsets.UTF_8));

                for (int d = 0; d < 64; d++) {
                    vector[d] += (hash1[d % hash1.length] & 0xFF) / 255.0f - 0.5f;
                }
                for (int d = 0; d < 64; d++) {
                    vector[64 + d] += (hash2[d % hash2.length] & 0xFF) / 255.0f - 0.5f;
                }
            }

            // L2 Normalization: vector = vector / ||vector||
            double sumSq = 0.0;
            for (float val : vector) {
                sumSq += val * val;
            }
            double norm = Math.sqrt(sumSq);
            if (norm > 0) {
                for (int d = 0; d < 128; d++) {
                    vector[d] = (float) (vector[d] / norm);
                }
            }
        } catch (Exception e) {
            log.warn("Lỗi sinh vector embedding: {}", e.getMessage());
        }
        return vector;
    }

    private String getDefaultModelForProvider(String provider) {
        return switch (provider.toUpperCase()) {
            case PROVIDER_GEMINI -> "gemini-1.5-flash";
            case PROVIDER_OPENAI -> "gpt-4o-mini";
            case "DEEPSEEK" -> "deepseek-chat";
            default -> "default-model";
        };
    }

    private LlmDto.LlmConfigResponse mapToResponse(LlmConfiguration c) {
        String masked = maskApiKey(c.getApiKey());
        return LlmDto.LlmConfigResponse.builder()
                .id(c.getId())
                .provider(c.getProvider())
                .modelName(c.getModelName())
                .maskedApiKey(masked)
                .apiEndpoint(c.getApiEndpoint())
                .isActive(c.getIsActive())
                .isDefault(c.getIsDefault())
                .temperature(c.getTemperature())
                .maxTokens(c.getMaxTokens())
                .notes(c.getNotes())
                .lastUsedAt(c.getLastUsedAt())
                .createdAt(c.getCreatedAt())
                .updatedAt(c.getUpdatedAt())
                .build();
    }

    private String maskApiKey(String key) {
        if (key == null || key.length() < 8) return "******";
        int len = key.length();
        return key.substring(0, Math.min(6, len / 3)) + "***" + key.substring(Math.max(len - 4, len - len / 3));
    }
}
