package vn.rikkei.post.service;

import vn.rikkei.post.dto.ai.ChatbotToolContext;
import vn.rikkei.post.dto.llm.LlmToolCallResult;
import vn.rikkei.post.dto.llm.LlmToolDefinition;
import vn.rikkei.post.entity.Province;

import java.util.List;
import java.util.Map;
import java.util.Optional;

public interface AiToolsService {

    String executeTrackOrderTool(String trackingCode);

    String executeGetMyOrdersTool(Long userId);

    String executeSearchPolicyAndGuidesTool(String question);

    String executeCalculateShippingFeeTool(int weightGram, String fromProvince, String toProvince, boolean isExpress);

    Map<String, String> getAvailableToolsMetadata();

    List<LlmToolDefinition> getNativeToolDefinitions();

    String executeNativeTool(LlmToolCallResult.ToolInvocation invocation, ChatbotToolContext context);

    String formatToolJsonAsMarkdown(String toolName, String rawJson);

    Optional<Province> resolveProvince(String provinceNameOrCode);

    List<Province> extractOrderedProvinces(String text);
}
