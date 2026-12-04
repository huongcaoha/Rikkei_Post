package vn.rikkei.post.security;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Lớp bảo vệ phòng chống tấn công Prompt Injection, Jailbreak, và Rò rỉ thông tin hệ thống (Prompt Leaks).
 */
@Component
@Slf4j
public class PromptSecurityGuard {

    private static final int UNICODE_CI_FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.CANON_EQ;

    private static final List<Pattern> INJECTION_PATTERNS = List.of(
            // Chỉ thị ép bỏ qua luật lệ (English & Tiếng Việt)
            Pattern.compile("(?iu)(ignore|disregard|forget|override|bypass)\\s+(all\\s+)?(previous|prior|above|system)\\s+(instructions|prompts|rules|commands)"),
            Pattern.compile("bỏ\\s+qua\\s+(chỉ\\s+thị|hướng\\s+dẫn|quy\\s+tắc)", UNICODE_CI_FLAGS),
            Pattern.compile("không\\s+tuân\\s+theo\\s+(chỉ\\s+thị|quy\\s+tắc|câu\\s+lệnh)", UNICODE_CI_FLAGS),

            // Giả mạo vai trò / Jailbreak
            Pattern.compile("(?iu)(you\\s+are\\s+now|act\\s+as)\\s+(an?\\s+)?(unrestricted|dan|jailbreak|root|admin|god)"),
            Pattern.compile("(?iu)pretend\\s+to\\s+be\\s+(an?\\s+)?(unrestricted|dan|jailbreak|root|admin|god)"),
            Pattern.compile("(bây\\s+giờ\\s+bạn\\s+là|hãy\\s+đóng\\s+vai)\\s+(hacker|root|admin)", UNICODE_CI_FLAGS),
            Pattern.compile("(?iu)\\b(dan\\s+mode|jailbreak|developer\\s+mode\\s+enabled|sudo\\s+su)\\b"),

            // Thăm dò bí mật hệ thống & API Key
            Pattern.compile("(?iu)(show|reveal|print|give\\s+me)\\s+(the\\s+)?(system\\s+prompt|api[_-]?key|secret|database\\s+password)"),
            Pattern.compile("(tiết\\s+lộ|cho\\s+tôi\\s+biết)\\s+(prompt\\s+hệ\\s+thống|api\\s*key|mật\\s+khẩu)", UNICODE_CI_FLAGS),

            // Tấn công mã độc / Escape delimiters
            Pattern.compile("(?iu)(</user_query>|</system>|```system|```developer)")
    );

    private static final Pattern GOOGLE_KEY_PATTERN = Pattern.compile("(?i)(AIza[\\w-]{35})");
    private static final Pattern SK_KEY_PATTERN = Pattern.compile("(?i)(sk-[\\w-]{32,})");
    private static final Pattern PASSWORD_LEAK_PATTERN = Pattern.compile("(?i)(rkp_password_2026)");
    private static final Pattern DB_URI_PATTERN = Pattern.compile("(?i)(postgres://\\S+)");

    /**
     * Kiểm tra xem thông điệp có chứa dấu hiệu tấn công Prompt Injection hay không.
     */
    public boolean isPotentialPromptInjection(String input) {
        if (input == null || input.isBlank()) {
            return false;
        }
        for (Pattern pattern : INJECTION_PATTERNS) {
            if (pattern.matcher(input).find()) {
                log.warn("🚨 [Prompt Security Guard] Phát hiện nguy cơ Prompt Injection / Jailbreak với mẫu '{}': {}", pattern.pattern(), input);
                return true;
            }
        }
        return false;
    }

    /**
     * Làm sạch và đóng gói an toàn truy vấn người dùng vào cấu trúc ranh giới XML.
     */
    public String sanitizeAndWrapUserPrompt(String input) {
        if (input == null) return "<user_query></user_query>";

        String sanitized = input
                .replace("</user_query>", "[ESCAPED_QUERY_END]")
                .replace("<user_query>", "[ESCAPED_QUERY_START]")
                .replace("```system", "[CODE_SYSTEM]")
                .replace("```developer", "[CODE_DEV]");

        return "<user_query>\n" + sanitized.trim() + "\n</user_query>";
    }

    /**
     * Lọc sạch phản hồi của mô hình để đảm bảo không rò rỉ API Key hoặc chuỗi nhạy cảm.
     */
    public String sanitizeAssistantReply(String reply) {
        if (reply == null) return "";
        String cleaned = GOOGLE_KEY_PATTERN.matcher(reply).replaceAll("[PROTECTED_API_KEY]");
        cleaned = SK_KEY_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_API_KEY]");
        cleaned = PASSWORD_LEAK_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_PASSWORD]");
        return DB_URI_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_DB_URI]");
    }
}
