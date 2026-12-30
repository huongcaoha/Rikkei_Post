package vn.rikkei.post.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.ai.ChatbotToolContext;
import vn.rikkei.post.dto.ai.PredictEtaRequest;
import vn.rikkei.post.dto.ai.PredictEtaResponse;
import vn.rikkei.post.dto.llm.LlmToolCallResult;
import vn.rikkei.post.dto.llm.LlmToolDefinition;
import vn.rikkei.post.dto.pricing.CalculatePriceRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteRequest;
import vn.rikkei.post.dto.pricing.InstantQuoteResponse;
import vn.rikkei.post.dto.pricing.PriceEstimateResponse;
import vn.rikkei.post.dto.rag.RagDto;
import vn.rikkei.post.entity.MerchantWallet;
import vn.rikkei.post.entity.Order;
import vn.rikkei.post.entity.Province;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.MerchantWalletRepository;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.repository.ProvinceRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.security.PromptSecurityGuard;
import vn.rikkei.post.service.AiToolsService;
import vn.rikkei.post.service.EtaPredictionService;
import vn.rikkei.post.service.InstantPricingService;
import vn.rikkei.post.service.KnowledgeBaseService;
import vn.rikkei.post.service.PricingService;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiToolsServiceImpl implements AiToolsService {

    public static final String TOOL_TRACK_ORDER = "track_order";
    public static final String TOOL_CALCULATE_FEE = "calculate_shipping_fee";
    public static final String TOOL_PREDICT_ETA = "predict_delivery_eta";
    public static final String TOOL_FIND_POST_OFFICE = "find_post_office";
    public static final String TOOL_MY_ORDERS_OR_COD = "get_my_orders_or_cod_balance";
    public static final String TOOL_SEARCH_POLICY = "search_policy_knowledge";

    private static final String SERVICE_STANDARD = "STANDARD";
    private static final String SERVICE_EXPRESS = "EXPRESS";
    private static final String SERVICE_ROAD_FREIGHT = "ROAD_FREIGHT";
    private static final String SERVICE_INSTANT = "INSTANT";
    private static final String GUEST_AUTH_MESSAGE =
            "Anh/Chị chưa đăng nhập tài khoản. Vui lòng đăng nhập để xem đơn hàng cá nhân hoặc số dư ví COD, hoặc cung cấp mã vận đơn RKP để em tra cứu nhé!";
    private static final DateTimeFormatter DATE_TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");

    private static final Map<String, String> PROVINCE_ALIASES = Map.ofEntries(
            Map.entry("hn", "ha noi"),
            Map.entry("ha noi", "ha noi"),
            Map.entry("hcm", "ho chi minh"),
            Map.entry("tphcm", "ho chi minh"),
            Map.entry("tp hcm", "ho chi minh"),
            Map.entry("sg", "ho chi minh"),
            Map.entry("sgn", "ho chi minh"),
            Map.entry("sai gon", "ho chi minh"),
            Map.entry("hp", "hai phong"),
            Map.entry("hai phong", "hai phong"),
            Map.entry("dna", "da nang"),
            Map.entry("dn", "da nang"),
            Map.entry("da nang", "da nang"),
            Map.entry("ct", "can tho"),
            Map.entry("can tho", "can tho"),
            Map.entry("thua thien hue", "hue"),
            Map.entry("hue", "hue")
    );

    private static final Map<String, String> FREE_TEXT_PROVINCE_ALIASES = Map.of(
            "tphcm", "ho chi minh",
            "tp hcm", "ho chi minh",
            "hcm", "ho chi minh",
            "sai gon", "ho chi minh",
            "thua thien hue", "hue"
    );

    private final OrderRepository orderRepository;
    private final KnowledgeBaseService knowledgeBaseService;
    private final PricingService pricingService;
    private final InstantPricingService instantPricingService;
    private final ProvinceRepository provinceRepository;
    private final EtaPredictionService etaPredictionService;
    private final WarehouseRepository warehouseRepository;
    private final MerchantWalletRepository merchantWalletRepository;
    private final PromptSecurityGuard promptSecurityGuard;

    private final ObjectMapper objectMapper = new ObjectMapper()
            .findAndRegisterModules()
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    @Override
    public List<LlmToolDefinition> getNativeToolDefinitions() {
        return List.of(
                LlmToolDefinition.builder()
                        .name(TOOL_TRACK_ORDER)
                        .description("Tra cứu trạng thái, hành trình, người nhận (đã che SĐT), tiền thu hộ COD và bưu tá giao hàng theo mã vận đơn RKP.")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "trackingCode", Map.of(
                                                "type", "string",
                                                "description", "Mã vận đơn bắt đầu bằng RKP (ví dụ: RKP123456)"
                                        )
                                ),
                                "required", List.of("trackingCode")
                        ))
                        .build(),
                LlmToolDefinition.builder()
                        .name(TOOL_CALCULATE_FEE)
                        .description("Tính cước phí vận chuyển chính xác từ bảng giá hệ thống theo tỉnh/thành gửi, tỉnh/thành nhận, trọng lượng (gram), dịch vụ (STANDARD, EXPRESS, ROAD_FREIGHT, INSTANT), khoảng cách km (nếu là INSTANT), COD và giá trị hàng.")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "fromProvince", Map.of("type", "string", "description", "Tên hoặc mã tỉnh/thành gửi (vd: Đà Nẵng, Hà Nội)"),
                                        "toProvince", Map.of("type", "string", "description", "Tên hoặc mã tỉnh/thành nhận (vd: Hải Phòng, TP. Hồ Chí Minh)"),
                                        "weightGram", Map.of("type", "integer", "description", "Khối lượng hàng hóa tính bằng gram (vd: 2000 cho 2kg)"),
                                        "serviceType", Map.of("type", "string", "description", "Loại dịch vụ: STANDARD, EXPRESS, ROAD_FREIGHT hoặc INSTANT"),
                                        "distanceKm", Map.of("type", "number", "description", "Khoảng cách km (bắt buộc nếu dùng dịch vụ INSTANT)"),
                                        "codAmount", Map.of("type", "number", "description", "Tiền thu hộ COD (VNĐ)"),
                                        "itemValue", Map.of("type", "number", "description", "Giá trị khai giá hàng hóa (VNĐ)"),
                                        "pickupType", Map.of("type", "string", "description", "DROP_OFF hoặc DOOR_PICKUP")
                                ),
                                "required", List.of("fromProvince", "toProvince", "weightGram")
                        ))
                        .build(),
                LlmToolDefinition.builder()
                        .name(TOOL_PREDICT_ETA)
                        .description("Dự báo thời gian giao hàng dự kiến (ETA) theo tỉnh gửi, tỉnh nhận, loại dịch vụ và thời tiết.")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "fromProvince", Map.of("type", "string", "description", "Tỉnh/thành gửi"),
                                        "toProvince", Map.of("type", "string", "description", "Tỉnh/thành nhận"),
                                        "serviceType", Map.of("type", "string", "description", "STANDARD, EXPRESS, ROAD_FREIGHT hoặc INSTANT"),
                                        "distanceKm", Map.of("type", "number", "description", "Khoảng cách km (nếu có)"),
                                        "weatherCondition", Map.of("type", "string", "description", "CLEAR, RAIN, HEAVY_RAIN hoặc STORM")
                                ),
                                "required", List.of("fromProvince", "toProvince")
                        ))
                        .build(),
                LlmToolDefinition.builder()
                        .name(TOOL_FIND_POST_OFFICE)
                        .description("Tìm kiếm danh sách bưu cục và trung tâm khai thác đang hoạt động của Rikkei Post theo tỉnh/thành hoặc từ khóa.")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "provinceOrKeyword", Map.of("type", "string", "description", "Tên tỉnh/thành hoặc tên/địa chỉ bưu cục cần tìm")
                                )
                        ))
                        .build(),
                LlmToolDefinition.builder()
                        .name(TOOL_MY_ORDERS_OR_COD)
                        .description("Lấy danh sách 5 đơn hàng gần nhất hoặc số dư ví COD của chính khách hàng đang đăng nhập (tự động xác thực qua phiên đăng nhập).")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "infoType", Map.of("type", "string", "description", "ORDERS, COD_BALANCE hoặc ALL")
                                )
                        ))
                        .build(),
                LlmToolDefinition.builder()
                        .name(TOOL_SEARCH_POLICY)
                        .description("Tra cứu chính sách bồi thường, bảo hiểm, hàng cấm, quy định đóng gói và hướng dẫn từ tài liệu Rikkei Post.")
                        .parametersSchema(Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "question", Map.of("type", "string", "description", "Nội dung câu hỏi cần tra cứu")
                                ),
                                "required", List.of("question")
                        ))
                        .build()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public String executeNativeTool(LlmToolCallResult.ToolInvocation invocation, ChatbotToolContext context) {
        if (invocation == null || invocation.getToolName() == null) {
            return toJson(Map.of("error", "Tool invocation không hợp lệ"));
        }
        String toolName = invocation.getToolName().trim();
        Map<String, Object> args = invocation.getArguments() != null ? invocation.getArguments() : Map.of();

        return switch (toolName) {
            case TOOL_TRACK_ORDER -> toJson(buildTrackOrderPayload(getStringArg(args, "trackingCode", "tracking_code", "code")));
            case TOOL_CALCULATE_FEE -> toJson(buildCalculateFeePayload(args, context));
            case TOOL_PREDICT_ETA -> toJson(buildPredictEtaPayload(args));
            case TOOL_FIND_POST_OFFICE -> toJson(buildFindPostOfficePayload(getStringArg(args, "provinceOrKeyword", "province", "keyword", "query")));
            case TOOL_MY_ORDERS_OR_COD -> toJson(buildMyOrdersOrCodPayload(context, getStringArg(args, "infoType", "type")));
            case TOOL_SEARCH_POLICY -> toJson(buildSearchPolicyPayload(getStringArg(args, "question", "query", "keyword")));
            default -> toJson(Map.of("error", "Không hỗ trợ công cụ: " + toolName));
        };
    }

    @Override
    @Transactional(readOnly = true)
    public String executeTrackOrderTool(String trackingCode) {
        return formatTrackOrderMarkdown(buildTrackOrderPayload(trackingCode));
    }

    @Override
    @Transactional(readOnly = true)
    public String executeGetMyOrdersTool(Long userId) {
        return formatMyOrdersOrWalletMarkdown(buildMyOrdersOrCodPayload(new ChatbotToolContext(userId), "ORDERS"), "ORDERS");
    }

    @Override
    @Transactional(readOnly = true)
    public String executeSearchPolicyAndGuidesTool(String question) {
        return formatPolicyMarkdown(buildSearchPolicyPayload(question));
    }

    @Override
    public String executeCalculateShippingFeeTool(int weightGram, String fromProvince, String toProvince, boolean isExpress) {
        Map<String, Object> args = new LinkedHashMap<>();
        if (fromProvince != null) args.put("fromProvince", fromProvince);
        if (toProvince != null) args.put("toProvince", toProvince);
        args.put("weightGram", Math.max(100, weightGram));
        args.put("serviceType", isExpress ? SERVICE_EXPRESS : SERVICE_STANDARD);

        return formatPricingMarkdown(buildCalculateFeePayload(args, new ChatbotToolContext(null)));
    }

    @Override
    public String formatToolJsonAsMarkdown(String toolName, String rawJson) {
        Map<String, Object> payload = parseJsonMap(rawJson);
        return switch (toolName) {
            case TOOL_TRACK_ORDER -> formatTrackOrderMarkdown(payload);
            case TOOL_CALCULATE_FEE -> formatPricingMarkdown(payload);
            case TOOL_PREDICT_ETA -> formatEtaMarkdown(payload);
            case TOOL_FIND_POST_OFFICE -> formatPostOfficeMarkdown(payload);
            case TOOL_MY_ORDERS_OR_COD -> formatMyOrdersOrWalletMarkdown(payload, String.valueOf(payload.getOrDefault("infoType", "ALL")));
            case TOOL_SEARCH_POLICY -> formatPolicyMarkdown(payload);
            default -> rawJson != null ? rawJson : "";
        };
    }

    @Override
    public Map<String, String> getAvailableToolsMetadata() {
        return Map.of(
                TOOL_TRACK_ORDER, "Tra cứu chi tiết đơn hàng theo mã vận đơn RKP",
                TOOL_CALCULATE_FEE, "Tính cước phí vận chuyển chính xác từ PricingService / InstantPricingService",
                TOOL_PREDICT_ETA, "Dự báo thời gian giao hàng dự kiến qua EtaPredictionService",
                TOOL_FIND_POST_OFFICE, "Tìm bưu cục và trung tâm khai thác đang hoạt động",
                TOOL_MY_ORDERS_OR_COD, "Lấy đơn hàng cá nhân & số dư ví COD của tài khoản đang đăng nhập",
                TOOL_SEARCH_POLICY, "Tra cứu chính sách bồi thường, bảo hiểm, hàng cấm qua RAG Vector Store"
        );
    }

    @Override
    public Optional<Province> resolveProvince(String provinceNameOrCode) {
        if (provinceNameOrCode == null || provinceNameOrCode.isBlank()) {
            return Optional.empty();
        }
        List<Province> provinces = loadProvincesSafe();
        if (provinces.isEmpty()) {
            return Optional.empty();
        }
        String rawTrimmed = provinceNameOrCode.trim();
        String normalized = normalizeProvinceText(rawTrimmed);
        String aliased = PROVINCE_ALIASES.getOrDefault(normalized, normalized);

        // 1. Khớp chính xác theo tên chuẩn hóa (hoặc alias)
        for (Province p : provinces) {
            String pNorm = normalizeProvinceText(p.getName());
            if (pNorm.equals(normalized) || pNorm.equals(aliased)) {
                return Optional.of(p);
            }
        }
        // 2. Khớp chính xác theo mã tỉnh (HN, HP, DNA, SGN...)
        for (Province p : provinces) {
            if (p.getCode() != null && p.getCode().trim().equalsIgnoreCase(rawTrimmed)) {
                return Optional.of(p);
            }
        }
        // 3. Khớp tiền tố/chứa nếu đủ dài (>= 4 ký tự) và ưu tiên tên khớp dài nhất
        if (aliased.length() >= 4) {
            return provinces.stream()
                    .filter(p -> {
                        String pNorm = normalizeProvinceText(p.getName());
                        return pNorm.contains(aliased) || aliased.contains(pNorm);
                    })
                    .max(Comparator.comparingInt(p -> normalizeProvinceText(p.getName()).length()));
        }
        return Optional.empty();
    }

    @Override
    public List<Province> extractOrderedProvinces(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        List<Province> provinces = loadProvincesSafe();
        if (provinces.isEmpty()) {
            return List.of();
        }
        String normalizedText = normalizeSearchSentence(text);

        List<SpanMatch> candidates = new ArrayList<>();

        Map<String, Province> byNormalizedName = new LinkedHashMap<>();
        for (Province p : provinces) {
            String shortNorm = normalizeProvinceText(p.getName());
            if (shortNorm.length() >= 3) {
                byNormalizedName.put(shortNorm, p);
                candidates.addAll(findTermMatches(normalizedText, shortNorm, p));
            }
            String fullNorm = normalizeSearchSentence(p.getName());
            if (fullNorm.length() >= 3 && !fullNorm.equals(shortNorm)) {
                candidates.addAll(findTermMatches(normalizedText, fullNorm, p));
            }
        }
        for (Map.Entry<String, String> aliasEntry : FREE_TEXT_PROVINCE_ALIASES.entrySet()) {
            Province resolved = byNormalizedName.get(aliasEntry.getValue());
            if (resolved != null) {
                candidates.addAll(findTermMatches(normalizedText, aliasEntry.getKey(), resolved));
            }
        }

        if (candidates.isEmpty()) {
            return List.of();
        }
        // Ưu tiên đoạn khớp dài hơn khi bị chồng lấn, sau đó sắp xếp theo vị trí xuất hiện trong câu
        candidates.sort(Comparator.comparingInt((SpanMatch s) -> s.end() - s.start()).reversed()
                .thenComparingInt(SpanMatch::start));

        List<SpanMatch> selected = new ArrayList<>();
        for (SpanMatch cand : candidates) {
            boolean overlaps = selected.stream()
                    .anyMatch(s -> cand.start() < s.end() && cand.end() > s.start());
            if (!overlaps) {
                selected.add(cand);
            }
        }
        selected.sort(Comparator.comparingInt(SpanMatch::start));

        // Kiểm tra đảo ngược giới từ: "gửi đến <B> từ <A>"
        if (selected.size() >= 2) {
            SpanMatch first = selected.get(0);
            SpanMatch second = selected.get(1);
            String beforeFirst = normalizedText.substring(Math.max(0, first.start() - 12), first.start());
            String beforeSecond = normalizedText.substring(Math.max(0, second.start() - 10), second.start());
            if (beforeFirst.matches(".*\\b(den|toi|ve|ra|vao)\\s+$")
                    && beforeSecond.matches(".*\\btu\\s+$")) {
                selected.set(0, second);
                selected.set(1, first);
            }
        }

        List<Province> ordered = new ArrayList<>();
        for (SpanMatch span : selected) {
            ordered.add(span.province());
        }
        return ordered;
    }

    private Map<String, Object> buildTrackOrderPayload(String trackingCode) {
        if (trackingCode == null || trackingCode.isBlank()) {
            return Map.of("found", false, "message", "Vui lòng cung cấp mã vận đơn hợp lệ (Ví dụ: RKP12345678).");
        }
        String normalizedCode = trackingCode.trim().toUpperCase(Locale.ROOT);
        Optional<Order> orderOpt = orderRepository.findByTrackingCode(normalizedCode);
        if (orderOpt.isEmpty()) {
            return Map.of(
                    "found", false,
                    "trackingCode", normalizedCode,
                    "message", "Không tìm thấy đơn hàng với mã vận đơn: " + normalizedCode + " trên hệ thống Rikkei Post."
            );
        }

        Order o = orderOpt.get();
        String etaText = o.getEstimatedDeliveryAt() != null
                ? o.getEstimatedDeliveryAt().format(DATE_TIME_FMT)
                : "Dự kiến giao trong 24h - 48h";

        // Che giấu hoàn toàn deliveryOtp, riskScore, riskLevel, requireOtp và làm sạch các trường dữ liệu người dùng nhập (Indirect Injection Defense)
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("found", true);
        payload.put("trackingCode", o.getTrackingCode());
        payload.put("status", o.getCurrentStatus());
        payload.put("statusLabel", getStatusVietnamese(o.getCurrentStatus()));
        payload.put("serviceType", o.getServiceType() != null ? o.getServiceType() : SERVICE_STANDARD);
        payload.put("itemName", sanitizeText(o.getItemName(), "Bưu kiện"));
        payload.put("actualWeightGram", o.getActualWeightGram() != null ? o.getActualWeightGram() : 0);
        payload.put("receiverName", sanitizeText(o.getReceiverName(), "Khách hàng"));
        payload.put("receiverPhoneMasked", maskPhone(o.getReceiverPhone()));
        payload.put("receiverAddress", sanitizeText(o.getReceiverAddress(), ""));
        payload.put("codAmount", o.getCodAmount() != null ? o.getCodAmount() : BigDecimal.ZERO);
        payload.put("totalFee", o.getTotalFee() != null ? o.getTotalFee() : BigDecimal.ZERO);
        payload.put("estimatedDeliveryText", etaText);
        if (o.getAssignedShipperName() != null && !o.getAssignedShipperName().isBlank()) {
            payload.put("assignedShipperName", sanitizeText(o.getAssignedShipperName(), ""));
            payload.put("assignedShipperPhone", maskPhone(o.getAssignedShipperPhone()));
        }
        String sanitizedNotes = promptSecurityGuard.sanitizeUntrustedDataForPrompt(o.getNotes());
        if (!sanitizedNotes.isBlank()) {
            payload.put("notes", sanitizedNotes);
        }
        return payload;
    }

    private Map<String, Object> buildCalculateFeePayload(Map<String, Object> args, ChatbotToolContext context) {
        String fromArg = getStringArg(args, "fromProvince", "senderProvince", "from_province");
        String toArg = getStringArg(args, "toProvince", "receiverProvince", "to_province");
        Optional<Province> fromOpt = resolveProvince(fromArg);
        Optional<Province> toOpt = resolveProvince(toArg);

        if (fromOpt.isEmpty() || toOpt.isEmpty()) {
            return Map.of(
                    "success", false,
                    "error", "Không thể xác định tỉnh/thành gửi hoặc nhận. Vui lòng cung cấp tên tỉnh/thành hợp lệ tại Việt Nam (ví dụ: Đà Nẵng, Hải Phòng, Hà Nội, TP. Hồ Chí Minh)."
            );
        }

        Province fromProv = fromOpt.get();
        Province toProv = toOpt.get();
        int weightGram = Math.max(100, getIntArg(args, 500, "weightGram", "weight_gram", "weight"));
        String requestedService = normalizeServiceType(getStringArg(args, "serviceType", "service_type"));
        Double distanceKm = getDoubleArg(args, "distanceKm", "distance_km");
        BigDecimal codAmount = getBigDecimalArg(args, BigDecimal.ZERO, "codAmount", "cod_amount");
        BigDecimal itemValue = getBigDecimalArg(args, BigDecimal.ZERO, "itemValue", "item_value");
        String pickupType = getStringArg(args, "pickupType", "pickup_type");
        if (pickupType == null || pickupType.isBlank()) {
            pickupType = "DROP_OFF";
        } else {
            pickupType = pickupType.trim().toUpperCase(Locale.ROOT);
        }

        if (SERVICE_INSTANT.equals(requestedService) && distanceKm != null && distanceKm > 0) {
            InstantQuoteResponse instantQuote = instantPricingService.calculateInstantQuote(
                    InstantQuoteRequest.builder()
                            .distanceKm(distanceKm)
                            .provinceName(fromProv.getName())
                            .codAmount(codAmount)
                            .itemValue(itemValue)
                            .build()
            );
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("success", true);
            result.put("serviceType", SERVICE_INSTANT);
            result.put("fromProvinceId", fromProv.getId());
            result.put("fromProvince", fromProv.getName());
            result.put("toProvinceId", toProv.getId());
            result.put("toProvince", toProv.getName());
            result.put("actualWeightGram", weightGram);
            result.put("distanceKm", instantQuote.getDistanceKm());
            result.put("baseAmount", instantQuote.getBaseAmount());
            result.put("surgeAmount", instantQuote.getSurgeAmount());
            result.put("surgeRuleSummary", instantQuote.getSurgeRuleSummary());
            result.put("shippingFee", instantQuote.getShippingFee());
            result.put("codFee", instantQuote.getCodFee());
            result.put("insuranceFee", instantQuote.getInsuranceFee());
            result.put("totalFee", instantQuote.getTotalFee());
            result.put("estimatedDeliveryText", "Giao hỏa tốc nội thành 1 – 3 giờ");
            return result;
        }

        String standardServiceType = SERVICE_INSTANT.equals(requestedService) ? SERVICE_EXPRESS : requestedService;
        PriceEstimateResponse estimate = pricingService.calculatePrice(
                CalculatePriceRequest.builder()
                        .senderProvinceId(fromProv.getId())
                        .receiverProvinceId(toProv.getId())
                        .actualWeightGram(weightGram)
                        .serviceType(standardServiceType)
                        .pickupType(pickupType)
                        .codAmount(codAmount)
                        .itemValue(itemValue)
                        .merchantId(context != null ? context.userId() : null)
                        .build()
        );

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("serviceType", standardServiceType);
        result.put("fromProvinceId", fromProv.getId());
        result.put("fromProvince", fromProv.getName());
        result.put("toProvinceId", toProv.getId());
        result.put("toProvince", toProv.getName());
        result.put("actualWeightGram", estimate.getActualWeightGram());
        result.put("volumetricWeightGram", estimate.getVolumetricWeightGram());
        result.put("billableWeightGram", estimate.getBillableWeightGram());
        result.put("zoneType", estimate.getZoneType());
        result.put("zoneLabel", estimate.getZoneLabel());
        result.put("shippingFee", estimate.getShippingFee());
        result.put("insuranceFee", estimate.getInsuranceFee());
        result.put("codFee", estimate.getCodFee());
        result.put("pickupType", estimate.getPickupType());
        result.put("pickupFee", estimate.getPickupFee());
        result.put("totalFee", estimate.getTotalFee());
        result.put("estimatedDeliveryText", estimate.getEstimatedDeliveryText());
        return result;
    }

    private Map<String, Object> buildPredictEtaPayload(Map<String, Object> args) {
        Optional<Province> fromOpt = resolveProvince(getStringArg(args, "fromProvince", "senderProvince", "from_province"));
        Optional<Province> toOpt = resolveProvince(getStringArg(args, "toProvince", "receiverProvince", "to_province"));
        if (fromOpt.isEmpty() || toOpt.isEmpty()) {
            return Map.of(
                    "success", false,
                    "error", "Vui lòng cung cấp rõ tỉnh/thành gửi và tỉnh/thành nhận để dự báo ETA."
            );
        }

        Province fromProv = fromOpt.get();
        Province toProv = toOpt.get();
        String serviceType = normalizeServiceType(getStringArg(args, "serviceType", "service_type"));
        Double distanceKm = getDoubleArg(args, "distanceKm", "distance_km");
        String weather = getStringArg(args, "weatherCondition", "weather_condition");

        PredictEtaResponse eta = etaPredictionService.predictEta(
                PredictEtaRequest.builder()
                        .senderProvinceId(fromProv.getId())
                        .receiverProvinceId(toProv.getId())
                        .serviceType(serviceType)
                        .distanceKm(distanceKm)
                        .weatherCondition(weather)
                        .build()
        );

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("fromProvinceId", fromProv.getId());
        result.put("fromProvince", fromProv.getName());
        result.put("toProvinceId", toProv.getId());
        result.put("toProvince", toProv.getName());
        result.put("serviceType", serviceType);
        result.put("minHours", eta.getMinHours());
        result.put("maxHours", eta.getMaxHours());
        result.put("transitDescription", eta.getTransitDescription());
        result.put("estimatedDeliveryAt", eta.getEstimatedDeliveryAt());
        result.put("confidenceLevel", eta.getConfidenceLevel());
        result.put("basisSummary", eta.getBasisSummary());
        result.put("osrmDistanceKm", eta.getOsrmDistanceKm());
        result.put("weatherFactor", eta.getWeatherFactor());
        result.put("appliedFactors", eta.getAppliedFactors());
        return result;
    }

    private Map<String, Object> buildFindPostOfficePayload(String provinceOrKeyword) {
        List<Warehouse> matched = List.of();
        if (provinceOrKeyword != null && !provinceOrKeyword.isBlank()) {
            Optional<Province> provinceOpt = resolveProvince(provinceOrKeyword)
                    .or(() -> extractOrderedProvinces(provinceOrKeyword).stream().findFirst());
            if (provinceOpt.isPresent()) {
                matched = warehouseRepository.findByProvinceIdAndIsActiveTrue(provinceOpt.get().getId());
            }
            if (matched.isEmpty()) {
                String normKw = normalizeSearchSentence(provinceOrKeyword);
                matched = warehouseRepository.findByIsActiveTrue().stream()
                        .filter(wh -> matchesWarehouseKeyword(wh, normKw))
                        .toList();
            }
        } else {
            matched = warehouseRepository.findByIsActiveTrue();
        }

        List<Map<String, Object>> offices = matched.stream()
                .limit(5)
                .map(this::toSanitizedPostOfficeMap)
                .toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("found", !offices.isEmpty());
        result.put("query", provinceOrKeyword != null ? provinceOrKeyword.trim() : "");
        result.put("count", offices.size());
        result.put("postOffices", offices);
        if (offices.isEmpty()) {
            result.put("message", "Hiện chưa tìm thấy bưu cục phù hợp trong khu vực yêu cầu. Quý khách vui lòng liên hệ hotline 1900 6868.");
        }
        return result;
    }

    private Map<String, Object> buildMyOrdersOrCodPayload(ChatbotToolContext context, String infoTypeRaw) {
        Long authenticatedUserId = context != null ? context.userId() : null;
        if (authenticatedUserId == null) {
            return Map.of(
                    "authorized", false,
                    "loginRequired", true,
                    "message", GUEST_AUTH_MESSAGE
            );
        }

        String infoType = infoTypeRaw != null ? infoTypeRaw.trim().toUpperCase(Locale.ROOT) : "ALL";
        boolean includeOrders = !"COD_BALANCE".equals(infoType);
        boolean includeWallet = !"ORDERS".equals(infoType);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("authorized", true);
        payload.put("infoType", infoType);

        if (includeOrders) {
            PageRequest pageRequest = PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt"));
            List<Order> orders = orderRepository.findByMerchantId(authenticatedUserId, pageRequest).getContent();
            List<Map<String, Object>> orderList = new ArrayList<>();
            for (Order o : orders) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("trackingCode", o.getTrackingCode());
                item.put("status", o.getCurrentStatus());
                item.put("statusLabel", getStatusVietnamese(o.getCurrentStatus()));
                item.put("receiverName", sanitizeText(o.getReceiverName(), "Khách hàng"));
                item.put("receiverPhoneMasked", maskPhone(o.getReceiverPhone()));
                item.put("receiverAddress", sanitizeText(o.getReceiverAddress(), ""));
                item.put("codAmount", o.getCodAmount() != null ? o.getCodAmount() : BigDecimal.ZERO);
                String notes = promptSecurityGuard.sanitizeUntrustedDataForPrompt(o.getNotes());
                if (!notes.isBlank()) {
                    item.put("notes", notes);
                }
                orderList.add(item);
            }
            payload.put("orders", orderList);
        }

        if (includeWallet) {
            Optional<MerchantWallet> walletOpt = merchantWalletRepository.findByMerchantId(authenticatedUserId);
            if (walletOpt.isPresent()) {
                MerchantWallet w = walletOpt.get();
                Map<String, Object> walletMap = new LinkedHashMap<>();
                walletMap.put("availableBalance", w.getAvailableBalance());
                walletMap.put("holdingCodBalance", w.getHoldingCodBalance());
                walletMap.put("totalWithdrawn", w.getTotalWithdrawn());
                walletMap.put("bankName", sanitizeText(w.getBankName(), ""));
                walletMap.put("bankAccountNumber", sanitizeText(w.getBankAccountNumber(), ""));
                walletMap.put("bankAccountHolder", sanitizeText(w.getBankAccountHolder(), ""));
                payload.put("wallet", walletMap);
            } else {
                payload.put("wallet", null);
                payload.put("walletMessage", "Tài khoản của bạn hiện tại chưa phát sinh số dư ví COD.");
            }
        }
        return payload;
    }

    private Map<String, Object> buildSearchPolicyPayload(String question) {
        if (question == null || question.isBlank()) {
            return Map.of("found", false, "message", "Vui lòng nhập nội dung cần tra cứu chính sách.");
        }
        List<RagDto.ChunkResponse> chunks = knowledgeBaseService.searchSimilarChunks(question, 3);
        if (chunks.isEmpty()) {
            return Map.of(
                    "found", false,
                    "message", "Theo quy định chuyển phát của Rikkei Post, mọi bưu gửi đều được đảm bảo an toàn tuyệt đối. Để biết thêm chi tiết, xin vui lòng liên hệ hotline CSKH 1900 6868."
            );
        }
        List<Map<String, Object>> list = new ArrayList<>();
        for (RagDto.ChunkResponse c : chunks) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("title", sanitizeText(c.getTitle(), "Chính sách Rikkei Post"));
            item.put("similarityPercent", (int) (c.getSimilarityScore() * 100));
            item.put("content", sanitizeText(c.getContent(), ""));
            list.add(item);
        }
        return Map.of("found", true, "chunks", list);
    }

    private Map<String, Object> toSanitizedPostOfficeMap(Warehouse wh) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", wh.getId());
        map.put("code", wh.getCode());
        map.put("name", sanitizeText(wh.getName(), "Bưu cục Rikkei Post"));
        map.put("type", wh.getType());
        map.put("provinceId", wh.getProvinceId());
        map.put("address", sanitizeText(wh.getAddress(), "Trung tâm hành chính"));
        map.put("latitude", wh.getLatitude());
        map.put("longitude", wh.getLongitude());
        map.put("operatingHours", "07:30 - 20:30");
        return map;
    }

    private boolean matchesWarehouseKeyword(Warehouse wh, String normKw) {
        if (normKw.isBlank()) {
            return true;
        }
        String nameNorm = normalizeSearchSentence(wh.getName());
        String addrNorm = normalizeSearchSentence(wh.getAddress());
        String codeNorm = normalizeSearchSentence(wh.getCode());
        return nameNorm.contains(normKw) || addrNorm.contains(normKw) || codeNorm.contains(normKw);
    }

    private List<Province> loadProvincesSafe() {
        List<Province> all = provinceRepository.findAll();
        return all != null ? all : List.of();
    }

    private record SpanMatch(int start, int end, Province province) {}

    private List<SpanMatch> findTermMatches(String normalizedSentence, String term, Province province) {
        if (term == null || term.isBlank()) {
            return List.of();
        }
        Pattern p = Pattern.compile("(?<![a-z0-9])" + Pattern.quote(term) + "(?![a-z0-9])");
        Matcher m = p.matcher(normalizedSentence);
        List<SpanMatch> results = new ArrayList<>();
        while (m.find()) {
            results.add(new SpanMatch(m.start(), m.end(), province));
        }
        return results;
    }

    private String normalizeProvinceText(String raw) {
        String cleaned = normalizeSearchSentence(raw);
        return cleaned.replaceFirst("^(thanh pho|tinh|tp)\\s+", "").trim();
    }

    private String normalizeSearchSentence(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String folded = raw.trim().toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replace('Đ', 'd');
        String decomposed = Normalizer.normalize(folded, Normalizer.Form.NFD);
        String withoutMarks = COMBINING_MARKS.matcher(decomposed).replaceAll("");
        return withoutMarks.replaceAll("[.,_/\\-]+", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private String normalizeServiceType(String raw) {
        if (raw == null || raw.isBlank()) {
            return SERVICE_STANDARD;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (SERVICE_EXPRESS.equals(upper) || SERVICE_ROAD_FREIGHT.equals(upper)
                || SERVICE_INSTANT.equals(upper) || SERVICE_STANDARD.equals(upper)) {
            return upper;
        }
        return SERVICE_STANDARD;
    }

    private String sanitizeText(String raw, String fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String cleaned = promptSecurityGuard.sanitizeUntrustedDataForPrompt(raw);
        return cleaned.isBlank() ? fallback : cleaned;
    }

    private String getStringArg(Map<String, Object> args, String... keys) {
        for (String key : keys) {
            Object val = args.get(key);
            if (val != null) {
                String s = String.valueOf(val).trim();
                if (!s.isEmpty() && !"null".equalsIgnoreCase(s)) {
                    return s;
                }
            }
        }
        return null;
    }

    private int getIntArg(Map<String, Object> args, int defaultValue, String... keys) {
        for (String key : keys) {
            Object val = args.get(key);
            if (val instanceof Number num) {
                return num.intValue();
            }
            if (val instanceof String s && !s.isBlank()) {
                try {
                    return (int) Math.round(Double.parseDouble(s.trim()));
                } catch (NumberFormatException ignored) {
                    // continue
                }
            }
        }
        return defaultValue;
    }

    private Double getDoubleArg(Map<String, Object> args, String... keys) {
        for (String key : keys) {
            Object val = args.get(key);
            if (val instanceof Number num) {
                return num.doubleValue();
            }
            if (val instanceof String s && !s.isBlank()) {
                try {
                    return Double.parseDouble(s.trim());
                } catch (NumberFormatException ignored) {
                    // continue
                }
            }
        }
        return null;
    }

    private BigDecimal getBigDecimalArg(Map<String, Object> args, BigDecimal defaultValue, String... keys) {
        for (String key : keys) {
            Object val = args.get(key);
            if (val instanceof BigDecimal bd) {
                return bd;
            }
            if (val instanceof Number num) {
                return BigDecimal.valueOf(num.doubleValue());
            }
            if (val instanceof String s && !s.isBlank()) {
                try {
                    return new BigDecimal(s.trim());
                } catch (NumberFormatException ignored) {
                    // continue
                }
            }
        }
        return defaultValue;
    }

    private Map<String, Object> parseJsonMap(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private String formatTrackOrderMarkdown(Map<String, Object> p) {
        if (!Boolean.TRUE.equals(p.get("found"))) {
            return String.valueOf(p.getOrDefault("message", "Không tìm thấy đơn hàng."));
        }
        StringBuilder sb = new StringBuilder();
        sb.append("### 📦 KẾT QUẢ TRA CỨU ĐƠN HÀNG: `").append(p.get("trackingCode")).append("`\n\n");
        sb.append("- **Trạng thái:** `").append(p.get("statusLabel")).append("`\n");
        sb.append("- **Hàng hóa:** ").append(p.get("itemName"))
                .append(" (").append(p.get("actualWeightGram")).append(" gram)\n");
        sb.append("- **Người nhận:** ").append(p.get("receiverName"))
                .append(" (SĐT: ").append(p.get("receiverPhoneMasked")).append(")\n");
        sb.append("- **Địa chỉ phát:** ").append(p.get("receiverAddress")).append("\n");
        sb.append("- **Tiền thu hộ COD:** `").append(formatVnd(p.get("codAmount"))).append("`\n");
        sb.append("- **Dự kiến phát hàng (ETA):** ⏱️ **").append(p.get("estimatedDeliveryText")).append("**\n");
        if (p.get("assignedShipperName") != null && !String.valueOf(p.get("assignedShipperName")).isBlank()) {
            sb.append("- **Bưu tá phát hàng:** 🚴 ").append(p.get("assignedShipperName"))
                    .append(" (SĐT: ").append(p.getOrDefault("assignedShipperPhone", "Đang cập nhật")).append(")\n");
        }
        return sb.toString().trim();
    }

    private String formatPricingMarkdown(Map<String, Object> p) {
        if (!Boolean.TRUE.equals(p.get("success"))) {
            return String.valueOf(p.getOrDefault("error",
                    "Vui lòng cung cấp đầy đủ tỉnh/thành gửi và tỉnh/thành nhận hợp lệ để tính cước."));
        }
        if (SERVICE_INSTANT.equals(p.get("serviceType"))) {
            return String.format("""
                    ### ⚡ DỰ TÍNH CƯỚC GIAO HÀNG HỎA TỐC (INSTANT):
                    - **Khu vực:** %s
                    - **Khoảng cách:** %.2f km
                    - **Cước cơ sở:** %s
                    - **Phụ phí giờ cao điểm/thời tiết:** %s
                    - **Tổng cước tạm tính:** **%s**""",
                    p.get("fromProvince"),
                    ((Number) p.get("distanceKm")).doubleValue(),
                    formatVnd(p.get("baseAmount")),
                    formatVnd(p.get("surgeAmount")),
                    formatVnd(p.get("totalFee"))
            );
        }
        return String.format("""
                ### 💰 DỰ TÍNH CƯỚC PHÍ VẬN CHUYỂN RIKKEI POST:
                - **Tuyến đường:** %s ➔ %s (%s)
                - **Khối lượng tính cước:** %,d gram
                - **Dịch vụ:** %s
                - **Cước vận chuyển chính:** %s
                - **Phí bảo hiểm / COD / Lấy hàng:** %s / %s / %s
                - **Tổng cước dự kiến:** **%s**
                - **Thời gian giao dự kiến:** %s""",
                p.get("fromProvince"),
                p.get("toProvince"),
                p.get("zoneLabel"),
                ((Number) p.get("billableWeightGram")).intValue(),
                p.get("serviceType"),
                formatVnd(p.get("shippingFee")),
                formatVnd(p.get("insuranceFee")),
                formatVnd(p.get("codFee")),
                formatVnd(p.get("pickupFee")),
                formatVnd(p.get("totalFee")),
                p.get("estimatedDeliveryText")
        );
    }

    private String formatEtaMarkdown(Map<String, Object> p) {
        if (!Boolean.TRUE.equals(p.get("success"))) {
            return String.valueOf(p.getOrDefault("error", "Không thể dự báo thời gian giao hàng."));
        }
        return String.format("""
                ### ⏱️ DỰ BÁO THỜI GIAN GIAO HÀNG (ETA):
                - **Tuyến đường:** %s ➔ %s (%s)
                - **Thời gian dự kiến:** **%s** (%s – %s giờ)
                - **Độ tin cậy:** `%s`
                - **Cơ sở phân tích:** %s""",
                p.get("fromProvince"),
                p.get("toProvince"),
                p.get("serviceType"),
                p.get("transitDescription"),
                p.get("minHours"),
                p.get("maxHours"),
                p.get("confidenceLevel"),
                p.get("basisSummary")
        );
    }

    @SuppressWarnings("unchecked")
    private String formatMyOrdersOrWalletMarkdown(Map<String, Object> p, String infoType) {
        if (!Boolean.TRUE.equals(p.get("authorized"))) {
            return String.valueOf(p.getOrDefault("message", GUEST_AUTH_MESSAGE));
        }
        StringBuilder sb = new StringBuilder();
        if (!"COD_BALANCE".equals(infoType) && p.get("orders") instanceof List<?> rawOrders) {
            List<Map<String, Object>> orders = (List<Map<String, Object>>) rawOrders;
            if (orders.isEmpty()) {
                sb.append("Anh/Chị chưa có đơn hàng nào trên hệ thống Rikkei Post. Hãy nhấn nút 'Tạo đơn hàng mới' để trải nghiệm dịch vụ giao nhận của chúng em nhé!\n\n");
            } else {
                sb.append("### 📋 DANH SÁCH 5 ĐƠN HÀNG GẦN NHẤT CỦA BẠN:\n\n");
                for (Map<String, Object> o : orders) {
                    sb.append("- Mã: `").append(o.get("trackingCode")).append("` | Trạng thái: **")
                            .append(o.get("statusLabel")).append("** | Đến: ").append(o.get("receiverName"))
                            .append(" | COD: `").append(formatVnd(o.get("codAmount"))).append("`\n");
                }
                sb.append("\n*Anh/Chị có thể gửi mã vận đơn cụ thể để em kiểm tra hành trình chi tiết từng đơn nhé!*\n\n");
            }
        }
        if (!"ORDERS".equals(infoType)) {
            if (p.get("wallet") instanceof Map<?, ?> rawWallet) {
                Map<String, Object> w = (Map<String, Object>) rawWallet;
                sb.append("### 💰 Thông tin Ví Shop & Số dư COD Rikkei Post\n\n");
                sb.append("- **Số dư khả dụng (Có thể rút ngay):** `").append(formatVnd(w.get("availableBalance"))).append("`\n");
                sb.append("- **Tiền COD đang chờ quyết toán:** `").append(formatVnd(w.get("holdingCodBalance"))).append("`\n");
                sb.append("- **Tổng tiền đã rút về tài khoản:** `").append(formatVnd(w.get("totalWithdrawn"))).append("`\n");
                sb.append("- **Tài khoản thụ hưởng:** ").append(w.get("bankName")).append(" - ")
                        .append(w.get("bankAccountNumber")).append(" (").append(w.get("bankAccountHolder")).append(")\n");
            } else {
                sb.append(p.getOrDefault("walletMessage", "Tài khoản của bạn hiện tại chưa phát sinh số dư ví COD."));
            }
        }
        return sb.toString().trim();
    }

    @SuppressWarnings("unchecked")
    private String formatPostOfficeMarkdown(Map<String, Object> p) {
        if (!Boolean.TRUE.equals(p.get("found")) || !(p.get("postOffices") instanceof List<?> rawList) || rawList.isEmpty()) {
            return String.valueOf(p.getOrDefault("message",
                    "Hiện chưa tìm thấy bưu cục phù hợp. Quý khách vui lòng liên hệ hotline 1900 6868."));
        }
        List<Map<String, Object>> offices = (List<Map<String, Object>>) rawList;
        StringBuilder sb = new StringBuilder();
        sb.append("### 🏢 Hệ thống Bưu cục & Trung tâm Khai thác Rikkei Post\n\n");
        int idx = 0;
        for (Map<String, Object> wh : offices) {
            sb.append(++idx).append(". **").append(wh.get("name")).append("** (`").append(wh.get("code")).append("`)\n");
            sb.append("   - 📍 Địa chỉ: ").append(wh.get("address")).append("\n");
            sb.append("   - ⏰ Giờ hoạt động: ").append(wh.getOrDefault("operatingHours", "07:30 - 20:30")).append("\n\n");
        }
        return sb.toString().trim();
    }

    @SuppressWarnings("unchecked")
    private String formatPolicyMarkdown(Map<String, Object> p) {
        if (!Boolean.TRUE.equals(p.get("found")) || !(p.get("chunks") instanceof List<?> rawChunks) || rawChunks.isEmpty()) {
            return String.valueOf(p.getOrDefault("message",
                    "Theo quy định chuyển phát của Rikkei Post, mọi bưu gửi đều được đảm bảo an toàn tuyệt đối. Xin vui lòng liên hệ hotline 1900 6868."));
        }
        List<Map<String, Object>> chunks = (List<Map<String, Object>>) rawChunks;
        StringBuilder sb = new StringBuilder();
        sb.append("### 📜 THÔNG TIN TỪ TÀI LIỆU CHÍNH SÁCH RIKKEI POST (RAG KNOWLEDGE BASE):\n\n");
        for (Map<String, Object> c : chunks) {
            sb.append("#### • ").append(c.get("title")).append(" (Độ tương quan: ")
                    .append(c.get("similarityPercent")).append("%):\n");
            sb.append(c.get("content")).append("\n\n");
        }
        return sb.toString().trim();
    }

    private String formatVnd(Object amount) {
        if (amount instanceof Number num) {
            return String.format("%,.0f VNĐ", num.doubleValue());
        }
        return "0 VNĐ";
    }

    private String toJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            log.warn("Không thể serialize tool output sang JSON: {}", e.getMessage());
            return "{\"error\":\"Serialization failed\"}";
        }
    }

    private String getStatusVietnamese(String status) {
        if (status == null) return "Không xác định";
        return switch (status) {
            case "PENDING_PICKUP" -> "Chờ bưu tá lấy hàng";
            case "PICKED_UP" -> "Bưu tá đã lấy hàng thành công";
            case "IN_TRANSIT" -> "Đang vận chuyển luân chuyển kho";
            case "ARRIVED_POST_OFFICE" -> "Đã đến bưu cục phát";
            case "OUT_FOR_DELIVERY" -> "Đang giao hàng tới người nhận";
            case "DELIVERED" -> "Giao hàng thành công";
            case "DELIVERY_FAILED" -> "Giao hàng thất bại / Chờ giao lại";
            case "RETURNING" -> "Đang chuyển hoàn người gửi";
            case "RETURNED" -> "Đã hoàn hàng về shop";
            default -> status;
        };
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return "090***";
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 3);
    }
}
