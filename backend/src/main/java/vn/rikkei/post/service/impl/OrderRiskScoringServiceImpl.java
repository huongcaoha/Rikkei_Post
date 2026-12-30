package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.rikkei.post.dto.order.OrderRiskAssessmentRequest;
import vn.rikkei.post.dto.order.OrderRiskAssessmentResponse;
import vn.rikkei.post.repository.OrderRepository;
import vn.rikkei.post.service.OrderRiskScoringService;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderRiskScoringServiceImpl implements OrderRiskScoringService {

    private static final BigDecimal COD_TIER_LOW = new BigDecimal("500000");
    private static final BigDecimal COD_TIER_MID = new BigDecimal("1500000");
    private static final BigDecimal COD_TIER_HIGH = new BigDecimal("3000000");

    private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern PHONE_STRIP_CHARS = Pattern.compile("[\\s.\\-()]+");
    private static final Pattern PHONE_NUMERIC = Pattern.compile("^\\+?\\d+$");

    private static final Pattern HIGH_DISPUTE_CATEGORY_VI_PATTERN = Pattern.compile(
            "(?<!\\p{L})(giày|quần\\s+áo|áo|váy|mỹ\\s+phẩm|nước\\s+hoa|điện\\s+thoại|tai\\s+nghe|đồng\\s+hồ|giá\\s+trị\\s+cao)(?!\\p{L})",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern HIGH_DISPUTE_CATEGORY_ASCII_PATTERN = Pattern.compile(
            "(?<!\\p{L})(giay|quan\\s+ao|ao|vay|my\\s+pham|nuoc\\s+hoa|dien\\s+thoai|tai\\s+nghe|dong\\s+ho|gia\\s+tri\\s+cao)(?!\\p{L})",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private final OrderRepository orderRepository;

    private record ReceiverHistoryStats(
            long totalOrders,
            long deliveredOrders,
            long returnedOrders,
            long failedAttemptsSum,
            long activeFailedOrders) {
        static final ReceiverHistoryStats EMPTY = new ReceiverHistoryStats(0L, 0L, 0L, 0L, 0L);
    }

    @Override
    @Transactional(readOnly = true)
    public OrderRiskAssessmentResponse assessRisk(OrderRiskAssessmentRequest request) {
        OrderRiskAssessmentRequest safeReq = request != null ? request : OrderRiskAssessmentRequest.builder().build();

        Set<String> normalizedPhones = normalizePhoneVariants(safeReq.getReceiverPhone());
        ReceiverHistoryStats stats = fetchReceiverHistoryStats(normalizedPhones);

        double score = 0.0;
        boolean threeStrikeFlagged = false;
        boolean trustedCustomerBonusApplied = false;

        if (stats.totalOrders() >= 1L) {
            double badRatio = Math.min(1.0,
                    Math.max(0.0, (double) (stats.returnedOrders() + stats.activeFailedOrders()) / (double) stats.totalOrders()));
            score += badRatio * 45.0;

            if (stats.returnedOrders() >= 2L || stats.failedAttemptsSum() >= 3L) {
                threeStrikeFlagged = true;
                score += 20.0;
            }

            if (stats.deliveredOrders() >= 3L
                    && stats.returnedOrders() == 0L
                    && stats.activeFailedOrders() == 0L
                    && !threeStrikeFlagged) {
                trustedCustomerBonusApplied = true;
                score -= 10.0;
            }
        }

        BigDecimal codAmount = safePositiveDecimal(safeReq.getCodAmount());
        int codPoints = computeCodPoints(codAmount);
        score += codPoints;

        boolean highDisputeCategory = isHighDisputeCategory(safeReq.getItemName());
        if (highDisputeCategory) {
            score += 12.0;
        }

        int finalScore = (int) Math.max(0L, Math.min(100L, Math.round(score)));
        String riskLevel = classifyRiskLevel(finalScore);
        boolean suggestRequireOtp = finalScore >= 55;

        List<String> recommendedActions = buildRecommendedActions(
                riskLevel, threeStrikeFlagged, suggestRequireOtp, codAmount, trustedCustomerBonusApplied);
        String explanation = buildExplanation(
                !normalizedPhones.isEmpty(), stats, threeStrikeFlagged, trustedCustomerBonusApplied,
                codAmount, codPoints, highDisputeCategory);

        return OrderRiskAssessmentResponse.builder()
                .riskScore(finalScore)
                .riskLevel(riskLevel)
                .threeStrikeFlagged(threeStrikeFlagged)
                .historicalTotalOrders(stats.totalOrders())
                .historicalReturnCount(stats.returnedOrders())
                .historicalFailedAttempts(stats.failedAttemptsSum())
                .recommendedActions(recommendedActions)
                .suggestRequireOtp(suggestRequireOtp)
                .explanation(explanation)
                .build();
    }

    private ReceiverHistoryStats fetchReceiverHistoryStats(Set<String> normalizedPhones) {
        if (orderRepository == null || normalizedPhones.isEmpty()) {
            return ReceiverHistoryStats.EMPTY;
        }
        try {
            List<Object[]> rows = orderRepository.findReceiverRiskStatsByNormalizedPhones(normalizedPhones);
            if (rows == null || rows.isEmpty() || rows.get(0) == null) {
                return ReceiverHistoryStats.EMPTY;
            }
            Object[] row = rows.get(0);
            long total = row.length > 0 ? toNonNegativeLong(row[0]) : 0L;
            long delivered = row.length > 1 ? toNonNegativeLong(row[1]) : 0L;
            long returned = row.length > 2 ? toNonNegativeLong(row[2]) : 0L;
            long failedAttempts = row.length > 3 ? toNonNegativeLong(row[3]) : 0L;
            long activeFailed = row.length > 4 ? toNonNegativeLong(row[4]) : 0L;
            return new ReceiverHistoryStats(total, delivered, returned, failedAttempts, activeFailed);
        } catch (Exception ex) {
            log.warn("Không thể truy vấn thống kê rủi ro SĐT người nhận, chuyển về chế độ an toàn: {}", ex.getMessage());
            return ReceiverHistoryStats.EMPTY;
        }
    }

    /**
     * Chuẩn hóa SĐT Việt Nam sang tập biến thể 0xxxxxxxxx / +84xxxxxxxxx / 84xxxxxxxxx
     * để đối chiếu nhất quán lịch sử giao/hoàn mà không lưu hay trả về dữ liệu định danh của shop khác.
     */
    public static Set<String> normalizePhoneVariants(String rawPhone) {
        if (rawPhone == null || rawPhone.isBlank()) {
            return Set.of();
        }
        String cleaned = PHONE_STRIP_CHARS.matcher(rawPhone.trim()).replaceAll("");
        if (cleaned.isEmpty() || !PHONE_NUMERIC.matcher(cleaned).matches()) {
            return Set.of();
        }

        String core;
        if (cleaned.startsWith("+84")) {
            core = cleaned.substring(3);
            while (core.startsWith("0") && core.length() > 8) {
                core = core.substring(1);
            }
        } else if (cleaned.startsWith("+")) {
            String digits = cleaned.substring(1);
            if (digits.length() < 8 || digits.length() > 15) {
                return Set.of();
            }
            return new LinkedHashSet<>(List.of(cleaned, digits));
        } else if (cleaned.startsWith("84") && cleaned.length() >= 10) {
            core = cleaned.substring(2);
            if (core.startsWith("0") && core.length() > 8) {
                core = core.substring(1);
            }
        } else if (cleaned.startsWith("0")) {
            core = cleaned.substring(1);
        } else {
            core = cleaned;
        }

        if (core.length() < 8 || core.length() > 14) {
            return Set.of();
        }

        Set<String> variants = new LinkedHashSet<>();
        variants.add("0" + core);
        variants.add("+84" + core);
        variants.add("84" + core);
        return variants;
    }

    private int computeCodPoints(BigDecimal codAmount) {
        if (codAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return 0;
        }
        if (codAmount.compareTo(COD_TIER_HIGH) >= 0) {
            return 28;
        }
        if (codAmount.compareTo(COD_TIER_MID) >= 0) {
            return 18;
        }
        if (codAmount.compareTo(COD_TIER_LOW) >= 0) {
            return 8;
        }
        return 0;
    }

    private boolean isHighDisputeCategory(String itemName) {
        if (itemName == null || itemName.isBlank()) {
            return false;
        }
        String trimmed = itemName.trim().toLowerCase(Locale.ROOT);
        if (HIGH_DISPUTE_CATEGORY_VI_PATTERN.matcher(trimmed).find()) {
            return true;
        }
        String normalized = Normalizer.normalize(trimmed, Normalizer.Form.NFD);
        String ascii = COMBINING_MARKS.matcher(normalized)
                .replaceAll("")
                .replace('\u0111', 'd')
                .replace('\u0110', 'D');
        return HIGH_DISPUTE_CATEGORY_ASCII_PATTERN.matcher(ascii).find();
    }

    private String classifyRiskLevel(int score) {
        if (score >= 75) {
            return "CRITICAL";
        }
        if (score >= 55) {
            return "HIGH";
        }
        if (score >= 30) {
            return "MEDIUM";
        }
        return "LOW";
    }

    private List<String> buildRecommendedActions(
            String riskLevel,
            boolean threeStrikeFlagged,
            boolean suggestRequireOtp,
            BigDecimal codAmount,
            boolean trustedCustomerBonusApplied) {
        List<String> actions = new ArrayList<>();
        if (threeStrikeFlagged || "CRITICAL".equals(riskLevel) || "HIGH".equals(riskLevel)) {
            actions.add("Gọi điện xác nhận trước với người nhận về thời gian giao, địa chỉ và số tiền thu hộ");
        }
        if (suggestRequireOtp) {
            actions.add("Bật xác thực OTP 6 số khi giao để chống bom hàng và xác nhận chính chủ nhận bưu gửi");
        }
        if (threeStrikeFlagged || "CRITICAL".equals(riskLevel)) {
            actions.add("Cân nhắc yêu cầu khách đặt cọc hoặc thanh toán chuyển khoản trước một phần giá trị COD");
        }
        if ("MEDIUM".equals(riskLevel)) {
            if (codAmount.compareTo(BigDecimal.ZERO) > 0) {
                actions.add("Gọi điện hoặc nhắn tin xác nhận trước với người nhận về số tiền COD trước khi điều phối");
            }
            actions.add("Theo dõi sát tiến độ phát lần 1 để xử lý kịp thời nếu người nhận hẹn lại lịch");
        }
        if (actions.isEmpty()) {
            if (trustedCustomerBonusApplied) {
                actions.add("Người nhận có lịch sử nhận hàng uy tín — áp dụng quy trình giao chuẩn");
            } else {
                actions.add("Đơn hàng có mức rủi ro thấp — thực hiện quy trình giao nhận tiêu chuẩn");
            }
        }
        return actions;
    }

    private String buildExplanation(
            boolean hasValidPhone,
            ReceiverHistoryStats stats,
            boolean threeStrikeFlagged,
            boolean trustedCustomerBonusApplied,
            BigDecimal codAmount,
            int codPoints,
            boolean highDisputeCategory) {
        List<String> parts = new ArrayList<>();
        if (!hasValidPhone) {
            parts.add("SĐT người nhận chưa đầy đủ hoặc không hợp lệ — chưa tra cứu lịch sử hệ thống");
        } else if (stats.totalOrders() == 0L) {
            parts.add("Chưa ghi nhận lịch sử hoàn/thất bại của SĐT người nhận trên toàn hệ thống");
        } else {
            parts.add(String.format(
                    "Lịch sử ẩn danh SĐT người nhận: %d đơn tổng, %d đơn giao thành công, %d đơn hoàn, %d lần giao thất bại",
                    stats.totalOrders(), stats.deliveredOrders(), stats.returnedOrders(), stats.failedAttemptsSum()));
            if (threeStrikeFlagged) {
                parts.add("Kích hoạt cảnh báo 3-Strike (+20 điểm) do có >= 2 đơn hoàn hoặc >= 3 lần giao thất bại");
            } else if (trustedCustomerBonusApplied) {
                parts.add("Điểm tin cậy (-10 điểm) do đã giao thành công >= 3 đơn và không có đơn hoàn");
            }
        }

        if (codAmount.compareTo(BigDecimal.ZERO) <= 0) {
            parts.add("Đơn thanh toán trước (COD = 0 đ, không cộng rủi ro COD)");
        } else if (codPoints > 0) {
            parts.add(String.format("Thu hộ COD %,d đ (+%d điểm)", codAmount.longValue(), codPoints));
        } else {
            parts.add(String.format("Thu hộ COD mức thấp %,d đ (+0 điểm)", codAmount.longValue()));
        }

        if (highDisputeCategory) {
            parts.add("Mặt hàng thuộc nhóm nhạy cảm / dễ phát sinh hoàn trả (+12 điểm)");
        }

        return String.join(". ", parts) + ".";
    }

    private BigDecimal safePositiveDecimal(BigDecimal value) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO;
        }
        return value;
    }

    private long toNonNegativeLong(Object value) {
        if (value instanceof Number num) {
            return Math.max(0L, num.longValue());
        }
        return 0L;
    }
}
