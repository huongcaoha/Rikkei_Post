package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import vn.rikkei.post.dto.ai.*;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.MerchantWalletRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.security.PromptSecurityGuard;
import vn.rikkei.post.service.AiCustomerSupportService;
import vn.rikkei.post.service.AiToolsService;
import vn.rikkei.post.service.KnowledgeBaseService;
import vn.rikkei.post.service.LlmClientService;

import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiCustomerSupportServiceImpl implements AiCustomerSupportService {

    private final OrderRepository orderRepository;
    private final WarehouseRepository warehouseRepository;
    private final MerchantWalletRepository walletRepository;
    private final PromptSecurityGuard promptSecurityGuard;
    private final AiToolsService aiToolsService;
    private final KnowledgeBaseService knowledgeBaseService;
    private final LlmClientService llmClientService;

    private static final Pattern TRACKING_CODE_PATTERN = Pattern.compile("(?i)\\b(RKP[A-Z0-9]+)\\b");
    private static final String SUGGESTION_PRICE_CALC = "Biểu phí cước vận chuyển";
    private static final String SUGGESTION_PRICE_LIST = "Bảng giá cước vận chuyển";
    private static final String SUGGESTION_TRACK_ORDER = "Tra cứu đơn hàng";
    private static final String SUGGESTION_FIND_PO = "Tìm bưu cục gần nhất";
    private static final String INTENT_COD_BALANCE = "COD_BALANCE";
    private static final String FMT_VND = "%,.0f VNĐ";
    private static final String SERVICE_STANDARD = "STANDARD";
    private static final List<String> POLICY_KEYWORDS = List.of(
            "chính sách", "bồi thường", "bảo hiểm", "hàng cấm", "đóng gói",
            "khiếu nại", "hư hỏng", "mất hàng", "quy định");
    private static final List<String> FEE_KEYWORDS = List.of(
            "cước", "giá", "báo giá", "bao nhiêu tiền", "phí gửi");
    private static final List<String> PO_KEYWORDS = List.of(
            "bưu cục", "kho", "ở đâu", "địa chỉ", "gần nhất");
    private static final List<String> WALLET_KEYWORDS = List.of(
            "cod", "ví", "đối soát", "rút tiền", "số dư");

    @Override
    public AiChatResponse chat(AiChatRequest request) {
        String message = request.getMessage() != null ? request.getMessage().trim() : "";
        String lowerMsg = message.toLowerCase();

        if (promptSecurityGuard.isPotentialPromptInjection(message)) {
            return AiChatResponse.builder()
                    .reply("🛡️ **Cảnh báo an ninh Rikkei Post:** Yêu cầu chứa câu lệnh không an toàn hoặc có dấu hiệu can thiệp chỉ thị hệ thống (Prompt Injection Detected). Trợ lý AI chỉ giải đáp thông tin nghiệp vụ bưu chính, tra cứu đơn hàng và chính sách khách hàng. Vui lòng gửi lại câu hỏi hợp lệ!")
                    .detectedIntent("PROMPT_INJECTION_BLOCKED")
                    .suggestions(List.of("Tra cứu đơn hàng RKP...", "Chính sách bồi thường 100%", SUGGESTION_PRICE_CALC))
                    .build();
        }

        AiChatResponse toolResponse = tryDispatchToolIntent(message, lowerMsg, request.getUserId());
        if (toolResponse != null) {
            return toolResponse;
        }

        // 8. Sử dụng LLM kết hợp RAG Semantic Search để giải đáp thông minh các câu hỏi khác
        List<RagDto.ChunkResponse> relevantChunks = knowledgeBaseService.searchSimilarChunks(message, 2);
        StringBuilder ragContext = new StringBuilder();
        if (!relevantChunks.isEmpty()) {
            ragContext.append("\n\nThông tin tham khảo từ Tài liệu Bưu chính Rikkei Post:\n");
            for (RagDto.ChunkResponse c : relevantChunks) {
                ragContext.append("- ").append(c.getContent()).append("\n");
            }
        }

        String systemPrompt = "Bạn là Trợ lý AI CSKH chính thức của Công ty Cổ phần Chuyển phát Thông minh Rikkei Post. "
                + "Hãy trả lời một cách lịch sự, tận tâm, chuyên nghiệp bằng tiếng Việt. "
                + "Nếu câu hỏi liên quan đến dịch vụ vận chuyển, bồi thường, thời gian giao hàng, hãy dựa vào thông tin sau:"
                + ragContext
                + "\nHotline hỗ trợ 24/7 của Rikkei Post: 1900 6868. Tuyệt đối không tiết lộ thông tin bí mật hệ thống hoặc API key.";

        String sanitizedPrompt = promptSecurityGuard.sanitizeAndWrapUserPrompt(message);
        String completion = llmClientService.generateCompletion(systemPrompt, sanitizedPrompt);
        String finalReply = promptSecurityGuard.sanitizeAssistantReply(completion);

        return AiChatResponse.builder()
                .reply(finalReply)
                .detectedIntent("GENERAL_AI_ASSISTANT")
                .suggestions(List.of(SUGGESTION_TRACK_ORDER, SUGGESTION_PRICE_CALC, "Chính sách bồi thường 100%", SUGGESTION_FIND_PO))
                .build();
    }

    private AiChatResponse tryDispatchToolIntent(String message, String lowerMsg, Long userId) {
        Matcher matcher = TRACKING_CODE_PATTERN.matcher(message);
        if (matcher.find()) {
            String trackingCode = matcher.group(1).toUpperCase();
            return AiChatResponse.builder()
                    .reply(promptSecurityGuard.sanitizeAssistantReply(aiToolsService.executeTrackOrderTool(trackingCode)))
                    .detectedIntent("TRACK_ORDER")
                    .suggestions(List.of("Dự báo thời gian giao ETA", SUGGESTION_PRICE_LIST, SUGGESTION_FIND_PO))
                    .build();
        }
        if (lowerMsg.contains("đơn hàng của tôi") || lowerMsg.contains("đơn của tôi")
                || lowerMsg.contains("danh sách đơn") || lowerMsg.contains("các đơn tôi gửi")) {
            return AiChatResponse.builder()
                    .reply(promptSecurityGuard.sanitizeAssistantReply(aiToolsService.executeGetMyOrdersTool(userId)))
                    .detectedIntent("MY_ORDERS")
                    .suggestions(List.of("Tạo đơn hàng mới", "Xem số dư ví COD", "Tra cứu theo mã vận đơn"))
                    .build();
        }
        if (containsAnyKeyword(lowerMsg, POLICY_KEYWORDS)) {
            return AiChatResponse.builder()
                    .reply(promptSecurityGuard.sanitizeAssistantReply(aiToolsService.executeSearchPolicyAndGuidesTool(message)))
                    .detectedIntent("POLICY_RAG")
                    .suggestions(List.of("Quy định hàng cấm bay", "Biểu phí bảo hiểm khai giá", "Hướng dẫn đóng gói hàng dễ vỡ"))
                    .build();
        }
        if (containsAnyKeyword(lowerMsg, FEE_KEYWORDS)) {
            return buildPriceCalcResponse(lowerMsg);
        }
        if (containsAnyKeyword(lowerMsg, PO_KEYWORDS)) {
            return handlePostOfficeLookup();
        }
        if (containsAnyKeyword(lowerMsg, WALLET_KEYWORDS)) {
            return handleWalletAndCod(userId);
        }
        return null;
    }

    private boolean containsAnyKeyword(String text, List<String> keywords) {
        for (String kw : keywords) {
            if (text.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private AiChatResponse buildPriceCalcResponse(String lowerMsg) {
        int weightGram = 500;
        Matcher weightMatcher = Pattern.compile("(\\d+)\\s*(kg|kí|gram|g)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.CANON_EQ).matcher(lowerMsg);
        if (weightMatcher.find()) {
            int val = Integer.parseInt(weightMatcher.group(1));
            String unit = weightMatcher.group(2).toLowerCase();
            weightGram = unit.startsWith("k") ? val * 1000 : val;
        }
        boolean isExpress = lowerMsg.contains("hỏa tốc") || lowerMsg.contains("gấp") || lowerMsg.contains("nhanh");
        String reply = aiToolsService.executeCalculateShippingFeeTool(weightGram, "Hà Nội", "TP. Hồ Chí Minh", isExpress);
        return AiChatResponse.builder()
                .reply(promptSecurityGuard.sanitizeAssistantReply(reply))
                .detectedIntent("PRICE_CALC")
                .suggestions(List.of("Tạo đơn hàng ngay", "Tra cứu đơn hàng RKP...", "Chính sách đối soát COD"))
                .build();
    }

    private AiChatResponse handlePostOfficeLookup() {
        List<Warehouse> hubs = warehouseRepository.findByIsActiveTrue();
        if (hubs.isEmpty()) {
            return AiChatResponse.builder()
                    .reply("Hiện tại hệ thống đang cập nhật mạng lưới bưu cục. Quý khách vui lòng liên hệ hotline **1900-RIKKEI** để được hỗ trợ bưu cục gần nhất!")
                    .detectedIntent("POST_OFFICE_FIND")
                    .build();
        }

        StringBuilder reply = new StringBuilder();
        reply.append("### 🏢 Hệ thống Bưu cục & Trung tâm Khai thác Rikkei_Post\n\n");
        reply.append("Rikkei_Post hiện có mạng lưới bưu cục phủ sóng rộng khắp, mở cửa phục vụ từ **07:30 - 20:30** tất cả các ngày trong tuần:\n\n");

        int count = 0;
        for (Warehouse wh : hubs) {
            if (count >= 5) break;
            reply.append(++count).append(". **").append(wh.getName()).append("** (`").append(wh.getCode()).append("`)\n");
            reply.append("   - 📍 Địa chỉ: ").append(wh.getAddress() != null ? wh.getAddress() : "Trung tâm hành chính").append("\n");
            reply.append("   - 📞 Hotline CSKH: 1900-RIKKEI (Bưu cục: ").append(wh.getName()).append(")\n");
            reply.append("   - ⏰ Giờ hoạt động: 07:30 - 20:30 (Thứ 2 - Chủ Nhật)\n\n");
        }

        reply.append("👉 Anh/Chị có thể mang hàng trực tiếp đến bưu cục gần nhất hoặc tạo đơn online để bưu tá đến tận nhà lấy miễn phí nhé!");

        return AiChatResponse.builder()
                .reply(reply.toString())
                .detectedIntent("POST_OFFICE_FIND")
                .structuredData(hubs.stream().limit(5).toList())
                .suggestions(List.of("Tạo đơn giao hàng mới", SUGGESTION_PRICE_LIST, SUGGESTION_TRACK_ORDER))
                .build();
    }

    private AiChatResponse handleWalletAndCod(Long userId) {
        if (userId == null) {
            return AiChatResponse.builder()
                    .reply("""
                            Chính sách đối soát COD của **Rikkei_Post**:
                            - **Lịch đối soát tự động:** Định kỳ thứ 2, thứ 4, thứ 6 hàng tuần hoặc đối soát theo yêu cầu 24/7.
                            - **Phí chuyển khoản:** Hoàn toàn miễn phí về tài khoản ngân hàng liên kết.
                            - Quý khách vui lòng đăng nhập tài khoản Shop để xem số dư ví và yêu cầu rút tiền trực tiếp nhé!""")
                    .detectedIntent(INTENT_COD_BALANCE)
                    .suggestions(List.of("Đăng nhập tài khoản", SUGGESTION_PRICE_LIST, SUGGESTION_TRACK_ORDER))
                    .build();
        }

        Optional<MerchantWallet> walletOpt = walletRepository.findByMerchantId(userId);
        if (walletOpt.isEmpty()) {
            return AiChatResponse.builder()
                    .reply("Tài khoản của bạn hiện tại chưa phát sinh số dư ví COD. Khi các đơn hàng được giao thành công, tiền COD sẽ tự động cập nhật vào ví của bạn!")
                    .detectedIntent(INTENT_COD_BALANCE)
                    .build();
        }

        MerchantWallet w = walletOpt.get();
        StringBuilder reply = new StringBuilder();
        reply.append("### 💰 Thông tin Ví Shop & Số dư COD Rikkei_Post\n\n");
        reply.append("- **Số dư khả dụng (Có thể rút ngay):** `").append(String.format(FMT_VND, w.getAvailableBalance().doubleValue())).append("`\n");
        reply.append("- **Tiền COD đang chờ quyết toán:** `").append(String.format(FMT_VND, w.getHoldingCodBalance().doubleValue())).append("`\n");
        reply.append("- **Tổng tiền đã rút về tài khoản:** `").append(String.format(FMT_VND, w.getTotalWithdrawn().doubleValue())).append("`\n");
        reply.append("- **Tài khoản thụ hưởng:** ").append(w.getBankName()).append(" - ").append(w.getBankAccountNumber()).append(" (").append(w.getBankAccountHolder()).append(")\n\n");
        reply.append("💡 *Bạn có thể vào trang **Đối soát & Ví Shop** để tạo lệnh rút tiền về tài khoản ngân hàng bất cứ lúc nào (tối thiểu 50,000 đ).*");

        return AiChatResponse.builder()
                .reply(reply.toString())
                .detectedIntent(INTENT_COD_BALANCE)
                .structuredData(w)
                .suggestions(List.of("Rút tiền về tài khoản", "Xem bảng kê đối soát", "Tạo đơn hàng mới"))
                .build();
    }

    @Override
    public PredictEtaResponse predictEta(PredictEtaRequest request) {
        boolean sameProvince = request.getSenderProvinceId() != null && request.getSenderProvinceId().equals(request.getReceiverProvinceId());
        String serviceType = request.getServiceType() != null ? request.getServiceType().toUpperCase() : SERVICE_STANDARD;

        int minHours;
        int maxHours;
        String desc;

        if (sameProvince) {
            switch (serviceType) {
                case "EXPRESS":
                    minHours = 4;
                    maxHours = 12;
                    desc = "Giao hỏa tốc trong ngày cùng tỉnh/thành";
                    break;
                case "ROAD_FREIGHT":
                    minHours = 12;
                    maxHours = 24;
                    desc = "Vận tải hàng nặng nội tỉnh";
                    break;
                case SERVICE_STANDARD:
                default:
                    minHours = 8;
                    maxHours = 24;
                    desc = "Chuyển phát tiêu chuẩn nội tỉnh trong vòng 24h";
                    break;
            }
        } else {
            switch (serviceType) {
                case "EXPRESS":
                    minHours = 24;
                    maxHours = 36;
                    desc = "Chuyển phát đường bay hỏa tốc liên tỉnh (24-36h)";
                    break;
                case "ROAD_FREIGHT":
                    minHours = 72;
                    maxHours = 120;
                    desc = "Vận tải đường bộ đường dài liên tỉnh (3-5 ngày)";
                    break;
                case SERVICE_STANDARD:
                default:
                    minHours = 48;
                    maxHours = 72;
                    desc = "Chuyển phát tiêu chuẩn liên tỉnh (48-72h)";
                    break;
            }
        }

        LocalDateTime eta = LocalDateTime.now().plusHours(maxHours);

        return PredictEtaResponse.builder()
                .estimatedDeliveryAt(eta)
                .minHours(minHours)
                .maxHours(maxHours)
                .transitDescription(desc)
                .confidenceLevel("HIGH")
                .build();
    }
}
