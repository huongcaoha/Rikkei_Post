package vn.rikkei.post.service;

import java.util.Map;

public interface AiToolsService {

    String executeTrackOrderTool(String trackingCode);

    String executeGetMyOrdersTool(Long userId);

    String executeSearchPolicyAndGuidesTool(String question);

    String executeCalculateShippingFeeTool(int weightGram, String fromProvince, String toProvince, boolean isExpress);

    Map<String, String> getAvailableToolsMetadata();
}
