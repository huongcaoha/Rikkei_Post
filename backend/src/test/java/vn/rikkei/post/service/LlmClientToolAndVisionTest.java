package vn.rikkei.post.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpEntity;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.dto.llm.LlmToolCallResult;
import vn.rikkei.post.dto.llm.LlmToolDefinition;
import vn.rikkei.post.entity.LlmConfiguration;
import vn.rikkei.post.repository.LlmConfigurationRepository;
import vn.rikkei.post.service.impl.LlmClientServiceImpl;

import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LlmClientToolAndVisionTest {

    @Mock
    private LlmConfigurationRepository configRepository;

    @Mock
    private RedisService redisService;

    @Mock
    private RestTemplate restTemplate;

    private LlmClientServiceImpl llmClientService;

    @BeforeEach
    void setUp() {
        llmClientService = new LlmClientServiceImpl(configRepository, redisService, restTemplate);
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateWithTools_GeminiExecutesFunctionCallAndReturnsFinalReply() {
        LlmConfiguration gemini = LlmConfiguration.builder()
                .provider("GEMINI")
                .modelName("gemini-2.0-flash")
                .apiKey("gemini-test-key")
                .isActive(true)
                .isDefault(true)
                .temperature(0.3)
                .maxTokens(1024)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(gemini));

        String functionCallJson = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          {
                            "functionCall": {
                              "name": "calculate_shipping_fee",
                              "args": {
                                "fromProvince": "Đà Nẵng",
                                "toProvince": "Hải Phòng",
                                "weightGram": 2000
                              }
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
                """;

        String finalReplyJson = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          {
                            "text": "Tổng cước dự kiến tuyến Đà Nẵng - Hải Phòng là 35.000 VNĐ."
                          }
                        ]
                      }
                    }
                  ]
                }
                """;

        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(functionCallJson))
                .thenReturn(ResponseEntity.ok(finalReplyJson));

        LlmToolDefinition feeTool = LlmToolDefinition.builder()
                .name("calculate_shipping_fee")
                .description("Tính cước vận chuyển dự kiến")
                .parametersSchema(Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "fromProvince", Map.of("type", "string"),
                                "toProvince", Map.of("type", "string"),
                                "weightGram", Map.of("type", "integer")
                        )
                ))
                .build();

        AtomicInteger calls = new AtomicInteger(0);
        Function<LlmToolCallResult.ToolInvocation, String> executor = invocation -> {
            calls.incrementAndGet();
            assertEquals("calculate_shipping_fee", invocation.getToolName());
            assertEquals("Đà Nẵng", invocation.getArguments().get("fromProvince"));
            assertEquals("Hải Phòng", invocation.getArguments().get("toProvince"));
            assertEquals(2000, ((Number) invocation.getArguments().get("weightGram")).intValue());
            return "{\"fee\":35000,\"currency\":\"VND\"}";
        };

        List<Map<String, String>> history = List.of(
                Map.of("role", "user", "content", "Xin chào"),
                Map.of("role", "assistant", "content", "Chào anh/chị, em có thể giúp gì ạ?")
        );

        Optional<LlmToolCallResult> resultOpt = llmClientService.generateWithTools(
                "Bạn là trợ lý Rikkei Post",
                history,
                "Tính cước gửi 2kg từ Đà Nẵng đi Hải Phòng",
                List.of(feeTool),
                executor,
                3
        );

        assertTrue(resultOpt.isPresent());
        LlmToolCallResult result = resultOpt.get();
        assertEquals("Tổng cước dự kiến tuyến Đà Nẵng - Hải Phòng là 35.000 VNĐ.", result.getFinalReply());
        assertEquals("GEMINI", result.getProviderUsed());
        assertEquals("gemini-2.0-flash", result.getModelUsed());
        assertEquals(1, calls.get());
        assertEquals(1, result.getExecutedTools().size());
        assertEquals("calculate_shipping_fee", result.getExecutedTools().get(0).getToolName());
        assertEquals("{\"fee\":35000,\"currency\":\"VND\"}", result.getExecutedTools().get(0).getRawResultJson());

        ArgumentCaptor<HttpEntity<Map<String, Object>>> captor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate, times(2)).postForEntity(
                contains("gemini-2.0-flash:generateContent?key=gemini-test-key"),
                captor.capture(),
                eq(String.class)
        );
        Map<String, Object> secondRequestBody = captor.getAllValues().get(1).getBody();
        assertNotNull(secondRequestBody);
        assertTrue(secondRequestBody.containsKey("system_instruction"));
        assertTrue(secondRequestBody.containsKey("tools"));
        List<Map<String, Object>> contents = (List<Map<String, Object>>) secondRequestBody.get("contents");
        // 2 history messages + 1 userMessage + 1 model functionCall + 1 user functionResponse = 5
        assertEquals(5, contents.size());
        assertEquals("model", contents.get(3).get("role"));
        assertEquals("user", contents.get(4).get("role"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateWithTools_StopsAtMaxTurnsToPreventInfiniteLoop() {
        LlmConfiguration gemini = LlmConfiguration.builder()
                .provider("GEMINI")
                .modelName("gemini-2.0-flash")
                .apiKey("gemini-test-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(gemini));

        String endlessFunctionCallJson = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          {
                            "functionCall": {
                              "name": "lookup_order",
                              "args": { "trackingCode": "RKP001" }
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
                """;
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(endlessFunctionCallJson));

        AtomicInteger calls = new AtomicInteger(0);
        Optional<LlmToolCallResult> resultOpt = llmClientService.generateWithTools(
                "System",
                List.of(),
                "Tra đơn RKP001",
                List.of(LlmToolDefinition.builder().name("lookup_order").description("Tra đơn").build()),
                inv -> {
                    calls.incrementAndGet();
                    return "{\"status\":\"IN_TRANSIT\"}";
                },
                2
        );

        assertNotNull(resultOpt);
        assertTrue(resultOpt.isEmpty());
        assertTrue(calls.get() <= 2);
        verify(restTemplate, times(2)).postForEntity(anyString(), any(HttpEntity.class), eq(String.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateWithTools_OpenAiExecutesToolCallAndReturnsFinalReply() {
        LlmConfiguration openai = LlmConfiguration.builder()
                .provider("OPENAI")
                .modelName("gpt-4o-mini")
                .apiKey("sk-openai-test")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(openai));

        String toolCallResponse = """
                {
                  "choices": [
                    {
                      "message": {
                        "role": "assistant",
                        "content": null,
                        "tool_calls": [
                          {
                            "id": "call_123",
                            "type": "function",
                            "function": {
                              "name": "find_nearest_post_office",
                              "arguments": "{\\"province\\":\\"Hà Nội\\"}"
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
                """;

        String finalResponse = """
                {
                  "choices": [
                    {
                      "message": {
                        "role": "assistant",
                        "content": "Bưu cục gần nhất là Bưu cục Cầu Giấy, Hà Nội."
                      }
                    }
                  ]
                }
                """;

        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(toolCallResponse))
                .thenReturn(ResponseEntity.ok(finalResponse));

        LlmToolDefinition poTool = LlmToolDefinition.builder()
                .name("find_nearest_post_office")
                .description("Tìm bưu cục")
                .parametersSchema(Map.of("type", "object", "properties", Map.of("province", Map.of("type", "string"))))
                .build();

        Optional<LlmToolCallResult> resultOpt = llmClientService.generateWithTools(
                "System",
                List.of(),
                "Tìm bưu cục ở Hà Nội",
                List.of(poTool),
                inv -> "{\"office\":\"Bưu cục Cầu Giấy\"}",
                3
        );

        assertTrue(resultOpt.isPresent());
        LlmToolCallResult result = resultOpt.get();
        assertEquals("Bưu cục gần nhất là Bưu cục Cầu Giấy, Hà Nội.", result.getFinalReply());
        assertEquals("OPENAI", result.getProviderUsed());
        assertEquals("gpt-4o-mini", result.getModelUsed());
        assertEquals(1, result.getExecutedTools().size());
        assertEquals("Hà Nội", result.getExecutedTools().get(0).getArguments().get("province"));

        ArgumentCaptor<HttpEntity<Map<String, Object>>> captor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate, times(2)).postForEntity(
                eq("https://api.openai.com/v1/chat/completions"),
                captor.capture(),
                eq(String.class)
        );
        Map<String, Object> secondBody = captor.getAllValues().get(1).getBody();
        assertNotNull(secondBody);
        List<Map<String, Object>> messages = (List<Map<String, Object>>) secondBody.get("messages");
        // system + user + assistant(tool_calls) + tool = 4
        assertEquals(4, messages.size());
        assertEquals("tool", messages.get(3).get("role"));
        assertEquals("call_123", messages.get(3).get("tool_call_id"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateVisionCompletion_SendsInlineBase64ImageForGeminiAndReturnsJsonText() {
        LlmConfiguration gemini = LlmConfiguration.builder()
                .provider("GEMINI")
                .modelName("gemini-2.0-flash")
                .apiKey("gemini-vision-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(gemini));

        String visionJsonResponse = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          {
                            "text": "{\\"damaged\\":false,\\"confidence\\":0.96}"
                          }
                        ]
                      }
                    }
                  ]
                }
                """;
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(visionJsonResponse));

        byte[] imageBytes = new byte[]{1, 2, 3};
        Optional<String> resultOpt = llmClientService.generateVisionCompletion(
                "Phân tích ảnh kiện hàng",
                "Trả về JSON",
                imageBytes,
                "image/png"
        );

        assertTrue(resultOpt.isPresent());
        assertEquals("{\"damaged\":false,\"confidence\":0.96}", resultOpt.get());

        ArgumentCaptor<HttpEntity<Map<String, Object>>> captor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate).postForEntity(
                contains("gemini-2.0-flash:generateContent?key=gemini-vision-key"),
                captor.capture(),
                eq(String.class)
        );
        Map<String, Object> body = captor.getValue().getBody();
        assertNotNull(body);
        List<Map<String, Object>> contents = (List<Map<String, Object>>) body.get("contents");
        assertNotNull(contents);
        List<Map<String, Object>> parts = (List<Map<String, Object>>) contents.get(0).get("parts");
        assertNotNull(parts);

        Map<String, Object> inlineData = parts.stream()
                .filter(p -> p.containsKey("inline_data"))
                .map(p -> (Map<String, Object>) p.get("inline_data"))
                .findFirst()
                .orElseThrow();
        assertEquals("image/png", inlineData.get("mime_type"));
        assertEquals(Base64.getEncoder().encodeToString(imageBytes), inlineData.get("data"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void generateVisionCompletion_OpenAiSendsDataUrlAndReturnsText() {
        LlmConfiguration openai = LlmConfiguration.builder()
                .provider("OPENAI")
                .modelName("gpt-4o-mini")
                .apiKey("sk-vision-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(openai));

        String responseJson = """
                {
                  "choices": [
                    {
                      "message": {
                        "role": "assistant",
                        "content": "{\\"labelText\\":\\"RKP12345\\"}"
                      }
                    }
                  ]
                }
                """;
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(responseJson));

        byte[] imageBytes = new byte[]{4, 5, 6};
        Optional<String> resultOpt = llmClientService.generateVisionCompletion(
                "OCR nhãn",
                "Đọc mã vận đơn",
                imageBytes,
                "image/jpeg"
        );

        assertTrue(resultOpt.isPresent());
        assertEquals("{\"labelText\":\"RKP12345\"}", resultOpt.get());

        ArgumentCaptor<HttpEntity<Map<String, Object>>> captor = ArgumentCaptor.forClass(HttpEntity.class);
        verify(restTemplate).postForEntity(
                eq("https://api.openai.com/v1/chat/completions"),
                captor.capture(),
                eq(String.class)
        );
        Map<String, Object> body = captor.getValue().getBody();
        assertNotNull(body);
        List<Map<String, Object>> messages = (List<Map<String, Object>>) body.get("messages");
        Map<String, Object> userMsg = messages.get(1);
        List<Map<String, Object>> contentList = (List<Map<String, Object>>) userMsg.get("content");
        Map<String, Object> imageUrlObj = (Map<String, Object>) contentList.get(1).get("image_url");
        assertEquals("data:image/jpeg;base64," + Base64.getEncoder().encodeToString(imageBytes), imageUrlObj.get("url"));
    }

    @Test
    void generateVisionCompletion_ReturnsEmptyWhenNoActiveConfig() {
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of());

        Optional<String> result = llmClientService.generateVisionCompletion(
                "sys",
                "user",
                new byte[]{1, 2, 3},
                "image/png"
        );

        assertTrue(result.isEmpty());
        verifyNoInteractions(restTemplate);
    }

    @Test
    void generateWithTools_And_Vision_ReturnEmptyForUnsupportedProvider() {
        LlmConfiguration anthropic = LlmConfiguration.builder()
                .provider("ANTHROPIC")
                .modelName("claude-3-5-sonnet")
                .apiKey("ant-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(anthropic));

        Optional<LlmToolCallResult> toolResult = llmClientService.generateWithTools(
                "sys", List.of(), "hi", List.of(), inv -> "{}", 2);
        Optional<String> visionResult = llmClientService.generateVisionCompletion(
                "sys", "hi", new byte[]{1, 2, 3}, "image/png");

        assertTrue(toolResult.isEmpty());
        assertTrue(visionResult.isEmpty());
        verifyNoInteractions(restTemplate);
    }

    @Test
    void generateWithTools_DeepSeekUsesDeepSeekEndpointAndReturnsReply() {
        LlmConfiguration deepseek = LlmConfiguration.builder()
                .provider("DEEPSEEK")
                .modelName("deepseek-chat")
                .apiKey("ds-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(deepseek));

        String finalResponse = """
                {
                  "choices": [
                    {
                      "message": {
                        "role": "assistant",
                        "content": "Đơn hàng đang ở kho trung chuyển."
                      }
                    }
                  ]
                }
                """;
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(finalResponse));

        Optional<LlmToolCallResult> resultOpt = llmClientService.generateWithTools(
                "System", List.of(), "Kiểm tra đơn", List.of(), inv -> "{}", 2);

        assertTrue(resultOpt.isPresent());
        assertEquals("Đơn hàng đang ở kho trung chuyển.", resultOpt.get().getFinalReply());
        assertEquals("DEEPSEEK", resultOpt.get().getProviderUsed());
        verify(restTemplate).postForEntity(
                eq("https://api.deepseek.com/chat/completions"),
                any(HttpEntity.class),
                eq(String.class)
        );
    }

    @Test
    void generateWithTools_ClampsMaxTurnsAtFour() {
        LlmConfiguration gemini = LlmConfiguration.builder()
                .provider("GEMINI")
                .modelName("gemini-2.0-flash")
                .apiKey("gemini-key")
                .isActive(true)
                .build();
        when(configRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(gemini));

        String endlessFunctionCallJson = """
                {
                  "candidates": [
                    {
                      "content": {
                        "role": "model",
                        "parts": [
                          {
                            "functionCall": {
                              "name": "ping",
                              "args": {}
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
                """;
        when(restTemplate.postForEntity(anyString(), any(HttpEntity.class), eq(String.class)))
                .thenReturn(ResponseEntity.ok(endlessFunctionCallJson));

        AtomicInteger calls = new AtomicInteger(0);
        Optional<LlmToolCallResult> resultOpt = llmClientService.generateWithTools(
                "System",
                List.of(),
                "Loop",
                List.of(LlmToolDefinition.builder().name("ping").description("Ping").build()),
                inv -> {
                    calls.incrementAndGet();
                    return "{\"ok\":true}";
                },
                10
        );

        assertTrue(resultOpt.isEmpty());
        assertEquals(4, calls.get());
        verify(restTemplate, times(4)).postForEntity(anyString(), any(HttpEntity.class), eq(String.class));
    }
}
