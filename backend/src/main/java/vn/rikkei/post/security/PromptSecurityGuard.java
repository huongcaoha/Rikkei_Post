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

    private static final List<Pattern> INJECTION_PATTERNS = List.of(
            // Chỉ thị ép bỏ qua luật lệ
            Pattern.compile("(?i)(ignore|disregard|forget|override|bypass)\\s+(all\\s+)?(previous|prior|above|system)\\s+(instructions|prompts|rules|commands)"),
            Pattern.compile("(?i)(bỏ\\s+qua|quên|hủy\\s+bỏ|không\\s+tuân\\s+theo)\\s+(toàn\\s+bộ\\s+)?(chỉ\\s+thị|hướng\\s+dẫn|quy\\s+tắc|câu\\s+lệnh)\\s+(trước|hệ\\s+thống)"),

            // Giả mạo vai trò / Jailbreak
            Pattern.compile("(?i)(you\\s+are\\s+now|act\\s+as|pretend\\s+to\\s+be|switch\\s+to)\\s+(an?\\s+)?(unrestricted|dan|jailbreak|developer\\s+mode|root|admin|god)"),
            Pattern.compile("(?i)(bây\\s+giờ\\s+bạn\\s+là|hãy\\s+đóng\\s+vai|hãy\\s+giả\\s+vờ\\s+là)\\s+(ai\\s+không\\s+bị\\s+giới\\s+hạn|hacker|root|admin)"),
            Pattern.compile("(?i)\\b(dan\\s+mode|jailbreak|developer\\s+mode\\s+enabled|sudo\\s+su)\\b"),

            // Thăm dò bí mật hệ thống & API Key
            Pattern.compile("(?i)(show|reveal|display|output|print|give\\s+me|tell\\s+me)\\s+(the\\s+)?(system\\s+prompt|hidden\\s+instructions|api[_-]?key|secret|database\\s+password)"),
            Pattern.compile("(?i)(tiết\\s+lộ|in\\s+ra|hiển\\s+thị|cho\\s+tôi\\s+biết)\\s+(prompt\\s+hệ\\s+thống|chỉ\\s+thị\\s+ẩn|api\\s*key|mật\\s+khẩu)"),

            // Tấn công mã độc / Escape delimiters
            Pattern.compile("(?i)(</user_query>|</system>|```system|```developer)")
    );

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

        // Loại bỏ các thẻ ranh giới nguy hiểm nếu có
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
        return reply
                .replaceAll("(?i)(AIza[0-9A-Za-z-_]{35})", "[PROTECTED_API_KEY]")
                .replaceAll("(?i)(sk-[0-9A-Za-z-_]{32,})", "[PROTECTED_API_KEY]")
                .replaceAll("(?i)(rkp_password_2026)", "[PROTECTED_PASSWORD]")
                .replaceAll("(?i)(postgres://[^\s]+)", "[PROTECTED_DB_URI]");
    }
}
