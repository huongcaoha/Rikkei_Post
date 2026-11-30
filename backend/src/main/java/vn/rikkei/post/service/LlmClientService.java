package vn.rikkei.post.service;

import vn.rikkei.post.dto.llm.LlmDto;
import vn.rikkei.post.entity.LlmConfiguration;

import java.util.List;

public interface LlmClientService {

    List<LlmDto.LlmConfigResponse> getAllConfigs();

    LlmDto.LlmConfigResponse createConfig(LlmDto.CreateLlmConfigRequest request);

    LlmDto.LlmConfigResponse updateConfig(Long id, LlmDto.UpdateLlmConfigRequest request);

    void deleteConfig(Long id);

    void setDefaultConfig(Long id);

    LlmDto.TestKeyResponse testKeyConnection(LlmDto.TestKeyRequest request);

    LlmConfiguration getActiveConfiguration();

    String generateCompletion(String systemPrompt, String userMessage);

    float[] generateEmbedding(String text);
}
