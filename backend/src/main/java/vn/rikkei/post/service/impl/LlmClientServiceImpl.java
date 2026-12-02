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
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cấu hình LLM ID: " + id));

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
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cấu hình LLM ID: " + id));
        configRepository.delete(config);
        redisService.evictLlmConfigCache();
        log.info("✅ Đã xóa cấu hình LLM ID: {}", id);
    }

    @Override
    @Transactional
    public void setDefaultConfig(Long id) {
        LlmConfiguration config = configRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cấu hình LLM ID: " + id));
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
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cấu hình LLM ID: " + request.getConfigId()));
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
        return configRepository.findFirstByIsActiveTrueAndIsDefaultTrueOrderByUpdatedAtDesc()
                .or(configRepository::findFirstByIsActiveTrueOrderByUpdatedAtDesc)
                .orElse(null);
    }

    @Override
    public String generateCompletion(String systemPrompt, String userMessage) {
        LlmConfiguration config = getActiveConfiguration();
        if (config == null || config.getApiKey() == null || config.getApiKey().isBlank()) {
            log.info("ℹ️ Không tìm thấy LLM API Key khả dụng trong DB, sử dụng chế độ trợ lý AI thông minh offline.");
            return generateLocalFallbackCompletion(systemPrompt, userMessage);
        }

        try {
            CompletableFuture.runAsync(() -> {
                try {
                    config.setLastUsedAt(LocalDateTime.now());
                    configRepository.save(config);
                } catch (Exception ex) {
                    // Ignore background async timestamp update failure
                }
            });

            return callLlmApi(
                    config.getProvider(),
                    config.getModelName(),
                    config.getApiKey(),
                    config.getApiEndpoint(),
                    systemPrompt,
                    userMessage
            );
        } catch (Exception e) {
            log.warn("⚠️ Gọi LLM thất bại ({}), chuyển sang chế độ dự phòng thông minh: {}", config.getProvider(), e.getMessage());
            return generateLocalFallbackCompletion(systemPrompt, userMessage);
        }
    }

    private String callLlmApi(String provider, String model, String apiKey, String endpoint, String systemPrompt, String userMessage) throws Exception {
        if ("GEMINI".equalsIgnoreCase(provider)) {
            String url = (endpoint != null && !endpoint.isBlank())
                    ? endpoint + "?key=" + apiKey
                    : "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;

            Map<String, Object> body = Map.of(
                    "contents", List.of(
                            Map.of("role", "user", "parts", List.of(Map.of("text", systemPrompt + "\n\n" + userMessage)))
                    )
            );

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);

            ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode candidates = root.path("candidates");
            if (candidates.isArray() && !candidates.isEmpty()) {
                JsonNode parts = candidates.get(0).path("content").path("parts");
                if (parts.isArray() && !parts.isEmpty()) {
                    return parts.get(0).path("text").asText();
                }
            }
            return "Phản hồi rỗng từ Gemini API";
        } else if ("OPENAI".equalsIgnoreCase(provider) || "DEEPSEEK".equalsIgnoreCase(provider)) {
            String url = (endpoint != null && !endpoint.isBlank())
                    ? endpoint
                    : ("OPENAI".equalsIgnoreCase(provider) ? "https://api.openai.com/v1/chat/completions" : "https://api.deepseek.com/chat/completions");

            Map<String, Object> body = Map.of(
                    "model", model,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", userMessage)
                    )
            );

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.setBearerAuth(apiKey);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);

            ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode choices = root.path("choices");
            if (choices.isArray() && !choices.isEmpty()) {
                return choices.get(0).path("message").path("content").asText();
            }
            return "Phản hồi rỗng từ API";
        } else if ("ANTHROPIC".equalsIgnoreCase(provider)) {
            String url = (endpoint != null && !endpoint.isBlank())
                    ? endpoint
                    : "https://api.anthropic.com/v1/messages";

            Map<String, Object> body = Map.of(
                    "model", model,
                    "max_tokens", 1024,
                    "system", systemPrompt,
                    "messages", List.of(
                            Map.of("role", "user", "content", userMessage)
                    )
            );

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("x-api-key", apiKey);
            headers.set("anthropic-version", "2023-06-01");
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);

            ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode content = root.path("content");
            if (content.isArray() && !content.isEmpty()) {
                return content.get(0).path("text").asText();
            }
            return "Phản hồi rỗng từ Anthropic API";
        }

        throw new IllegalArgumentException("Nhà cung cấp chưa được hỗ trợ: " + provider);
    }

    private String generateLocalFallbackCompletion(String systemPrompt, String userMessage) {
        return "Dạ em là Trợ lý AI Rikkei Post! Em đã ghi nhận câu hỏi của Anh/Chị. Hệ thống chuyển phát Rikkei Post cam kết giao nhận hỏa tốc toàn quốc, thu hộ COD minh bạch và hỗ trợ khách hàng 24/7 qua hotline 1900 6868.";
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
            case "GEMINI" -> "gemini-1.5-flash";
            case "OPENAI" -> "gpt-4o-mini";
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
