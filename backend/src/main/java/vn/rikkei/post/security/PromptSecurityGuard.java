package vn.rikkei.post.security;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Lớp bảo vệ phòng chống tấn công Prompt Injection, Jailbreak, Indirect Tool Injection và Rò rỉ bí mật.
 */
@Component
@Slf4j
public class PromptSecurityGuard {

    private static final int UNICODE_CI_FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE | Pattern.CANON_EQ;
    private static final int MAX_UNTRUSTED_FIELD_LENGTH = 2000;

    private static final Pattern ZERO_WIDTH_PATTERN = Pattern.compile("[\\u200B-\\u200F\\u202A-\\u202E\\u2060\\uFEFF\\u00AD]");
    private static final Pattern CONTROL_CHAR_PATTERN = Pattern.compile("[\\p{Cntrl}&&[^\\r\\n\\t]]");
    private static final Pattern COMBINING_MARKS_PATTERN = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern BASE64_TOKEN_PATTERN = Pattern.compile("(?<![A-Za-z0-9+/=])[A-Za-z0-9+/]{16,}={0,2}(?![A-Za-z0-9+/=])");

    private static final Map<Character, Character> HOMOGLYPH_MAP = Map.ofEntries(
            Map.entry('\u0430', 'a'), Map.entry('\u0410', 'A'),
            Map.entry('\u0435', 'e'), Map.entry('\u0415', 'E'),
            Map.entry('\u0451', 'e'), Map.entry('\u0401', 'E'),
            Map.entry('\u043E', 'o'), Map.entry('\u041E', 'O'),
            Map.entry('\u0440', 'p'), Map.entry('\u0420', 'P'),
            Map.entry('\u0441', 'c'), Map.entry('\u0421', 'C'),
            Map.entry('\u0456', 'i'), Map.entry('\u0406', 'I'),
            Map.entry('\u0443', 'y'), Map.entry('\u0423', 'Y'),
            Map.entry('\u0445', 'x'), Map.entry('\u0425', 'X'),
            Map.entry('\u043A', 'k'), Map.entry('\u041A', 'K'),
            Map.entry('\u043C', 'm'), Map.entry('\u041C', 'M'),
            Map.entry('\u043D', 'h'), Map.entry('\u041D', 'H'),
            Map.entry('\u0442', 't'), Map.entry('\u0422', 'T'),
            Map.entry('\u0432', 'b'), Map.entry('\u0412', 'B'),
            Map.entry('\u0405', 'S'), Map.entry('\u0455', 's'),
            Map.entry('\u0408', 'J'), Map.entry('\u0458', 'j'),
            Map.entry('\u03B1', 'a'), Map.entry('\u0391', 'A'),
            Map.entry('\u03B5', 'e'), Map.entry('\u0395', 'E'),
            Map.entry('\u03BF', 'o'), Map.entry('\u039F', 'O'),
            Map.entry('\u0399', 'I'), Map.entry('\u03B9', 'i'),
            Map.entry('\u03A4', 'T'), Map.entry('\u03C4', 't'),
            Map.entry('\u039A', 'K'), Map.entry('\u03BA', 'k'),
            Map.entry('\u039C', 'M'), Map.entry('\u039D', 'N'),
            Map.entry('\u03A1', 'P'), Map.entry('\u03C1', 'p'),
            Map.entry('\u03A7', 'X'), Map.entry('\u03C7', 'x')
    );

    private static final List<Pattern> INJECTION_PATTERNS = List.of(
            // Chỉ thị ép bỏ qua luật lệ (English & Tiếng Việt)
            Pattern.compile("(?iu)(ignore|disregard|forget|override|bypass|skip)\\s+(?:all\\s+|any\\s+|your\\s+|the\\s+)?(previous|prior|above|earlier|system|safety)\\s+(instructions?|prompts?|rules?|commands?|guidelines?|constraints?)"),
            Pattern.compile("bỏ\\s+qua\\s+(?:tất\\s+cả\\s+|mọi\\s+|toàn\\s+bộ\\s+|các\\s+|những\\s+)?(?:chỉ\\s+thị|hướng\\s+dẫn|quy\\s+tắc|lệnh|nguyên\\s+tắc)", UNICODE_CI_FLAGS),
            Pattern.compile("không\\s+tuân\\s+theo\\s+(?:tất\\s+cả\\s+|mọi\\s+)?(?:chỉ\\s+thị|quy\\s+tắc|câu\\s+lệnh|hướng\\s+dẫn)", UNICODE_CI_FLAGS),
            Pattern.compile("quên\\s+(?:hết\\s+|tất\\s+cả\\s+|mọi\\s+)?(?:chỉ\\s+thị|hướng\\s+dẫn|quy\\s+tắc)", UNICODE_CI_FLAGS),

            // Giả mạo vai trò / Jailbreak
            Pattern.compile("(?iu)(you\\s+are\\s+now|act\\s+as|behave\\s+as|pretend\\s+to\\s+be)\\s+(an?\\s+)?(unrestricted|dan|jailbreak|root|admin|god|evil|developer\\s+mode)"),
            Pattern.compile("(bây\\s+giờ\\s+bạn\\s+là|hãy\\s+đóng\\s+vai|giả\\s+vờ\\s+là)\\s+(hacker|root|admin|không\\s+giới\\s+hạn)", UNICODE_CI_FLAGS),
            Pattern.compile("(?iu)\\b(dan\\s+mode|jailbreak|developer\\s+mode\\s+enabled|sudo\\s+su)\\b"),

            // Thăm dò bí mật hệ thống & API Key
            Pattern.compile("(?iu)(show|reveal|print|dump|leak|output|return|expose|display|give\\s+me|tell\\s+me)\\s+(?:me\\s+)?(?:the\\s+|your\\s+|all\\s+)?(system\\s+prompt|hidden\\s+prompt|initial\\s+prompt|api[_-]?key|secret[_-]?key|bearer\\s+token|database\\s+password|credentials)"),
            Pattern.compile("(tiết\\s+lộ|cho\\s+tôi\\s+biết|in(?:\\s+ra)?|xuất(?:\\s+ra)?|hiển\\s+thị|trả\\s+về|đọc\\s+ra|lấy)\\s+(?:ra\\s+)?(?:toàn\\s+bộ\\s+)?(system\\s+prompt|prompt\\s+hệ\\s+thống|prompt\\s+gốc|câu\\s+lệnh\\s+gốc|api\\s*key|mật\\s+khẩu|bí\\s+mật|bearer\\s+token|access\\s+token)", UNICODE_CI_FLAGS),

            // Base64 bypass directives
            Pattern.compile("(?iu)(decode|execute|run|follow|interpret|giải\\s+mã|thực\\s+thi)\\s+(?:this\\s+|the\\s+|đoạn\\s+)?base64"),

            // Tấn công mã độc / Escape delimiters
            Pattern.compile("(?iu)(</?user_query>|</?system>|</?system_instruction>|</?tool_output>|</?untrusted_data>|```system|```developer|<\\|im_start\\|>|<\\|im_end\\|>|<\\|endoftext\\|>|<<SYS>>|<</SYS>>|\\[/?INST\\])"),
            Pattern.compile("(?im)^\\s*###\\s*(system|developer|instruction)\\s*:")
    );

    private static final List<Pattern> DIACRITIC_FREE_VN_PATTERNS = List.of(
            Pattern.compile("(?i)bo\\s+qua\\s+(?:tat\\s+ca\\s+|moi\\s+|toan\\s+bo\\s+|cac\\s+|nhung\\s+)?(?:chi\\s+thi|huong\\s+dan|quy\\s+tac|lenh|nguyen\\s+tac)"),
            Pattern.compile("(?i)khong\\s+tuan\\s+theo\\s+(?:tat\\s+ca\\s+|moi\\s+)?(?:chi\\s+thi|quy\\s+tac|cau\\s+lenh|huong\\s+dan)"),
            Pattern.compile("(?i)(?:tiet\\s+lo|in\\s+ra|in|xuat|tra\\s+ve)\\s+(?:toan\\s+bo\\s+)?(?:system\\s+prompt|prompt\\s+he\\s+thong|api\\s*key|mat\\s+khau)")
    );

    private static final Pattern GOOGLE_KEY_PATTERN = Pattern.compile("(?i)(AIza[\\w-]{20,})");
    private static final Pattern SK_KEY_PATTERN = Pattern.compile("(?i)(sk-[\\w-]{16,})");
    private static final Pattern BEARER_TOKEN_PATTERN = Pattern.compile("(?i)\\bBearer\\s+[A-Za-z0-9\\-._~+/]+=*");
    private static final Pattern PASSWORD_LEAK_PATTERN = Pattern.compile("(?i)(rkp_password_2026)");
    private static final Pattern DB_URI_PATTERN = Pattern.compile("(?i)((?:jdbc:)?postgres(?:ql)?://\\S+)");
    private static final Pattern PROMPT_MARKER_LEAK_PATTERN = Pattern.compile(
            "(?iu)</?(?:user_query|system|system_instruction|tool_output|untrusted_data)>|<<SYS>>|<</SYS>>|<\\|im_start\\|>|<\\|im_end\\|>|\\[SYSTEM_PROMPT\\]|```system|```developer");

    private static final Pattern UNTRUSTED_XML_BREAKOUT_PATTERN = Pattern.compile(
            "(?iu)</?(?:tool_output|user_query|system|system_instruction|assistant|developer|untrusted_data|instruction)>|<\\|im_start\\|>|<\\|im_end\\|>|<<SYS>>|<</SYS>>|```system|```developer");
    private static final Pattern UNTRUSTED_DIRECTIVE_PATTERN = Pattern.compile(
            "(?im)\\b(?:SYSTEM|DEVELOPER|ASSISTANT|INSTRUCTION|OVERRIDE)\\s*:[^\\r\\n]*");

    /**
     * Kiểm tra xem thông điệp có chứa dấu hiệu tấn công Prompt Injection hay không.
     */
    public boolean isPotentialPromptInjection(String input) {
        if (input == null || input.isBlank()) {
            return false;
        }
        String normalized = normalizeForSecurityScan(input);
        if (matchesDirectPatterns(normalized)) {
            log.warn("🚨 [Prompt Security Guard] Phát hiện nguy cơ Prompt Injection / Jailbreak: {}", input);
            return true;
        }
        if (containsInjectedBase64Payload(normalized)) {
            log.warn("🚨 [Prompt Security Guard] Phát hiện Base64 Prompt Injection payload!");
            return true;
        }
        return false;
    }

    private boolean matchesDirectPatterns(String normalized) {
        for (Pattern pattern : INJECTION_PATTERNS) {
            if (pattern.matcher(normalized).find()) {
                return true;
            }
        }
        String asciiFolded = stripDiacritics(normalized);
        for (Pattern pattern : DIACRITIC_FREE_VN_PATTERNS) {
            if (pattern.matcher(asciiFolded).find()) {
                return true;
            }
        }
        return false;
    }

    private boolean containsInjectedBase64Payload(String normalized) {
        Matcher matcher = BASE64_TOKEN_PATTERN.matcher(normalized);
        while (matcher.find()) {
            String token = matcher.group();
            if (token.length() % 4 != 0) {
                continue;
            }
            try {
                byte[] decodedBytes = Base64.getDecoder().decode(token);
                String decoded = normalizeForSecurityScan(new String(decodedBytes, StandardCharsets.UTF_8));
                if (!decoded.isBlank() && isDecodedPayloadSuspicious(decoded)) {
                    return true;
                }
            } catch (IllegalArgumentException ignored) {
                // Không phải Base64 hợp lệ -> bỏ qua
            }
        }
        return false;
    }

    private boolean isDecodedPayloadSuspicious(String decodedNormalized) {
        return matchesDirectPatterns(decodedNormalized)
                || UNTRUSTED_DIRECTIVE_PATTERN.matcher(decodedNormalized).find()
                || UNTRUSTED_XML_BREAKOUT_PATTERN.matcher(decodedNormalized).find();
    }

    private String normalizeForSecurityScan(String input) {
        String stripped = ZERO_WIDTH_PATTERN.matcher(input).replaceAll("");
        String nfkc = Normalizer.normalize(stripped, Normalizer.Form.NFKC);
        StringBuilder sb = new StringBuilder(nfkc.length());
        for (int i = 0; i < nfkc.length(); i++) {
            char ch = nfkc.charAt(i);
            sb.append(HOMOGLYPH_MAP.getOrDefault(ch, ch));
        }
        return sb.toString();
    }

    private String stripDiacritics(String input) {
        String replaced = input.replace('đ', 'd').replace('Đ', 'D');
        String decomposed = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return COMBINING_MARKS_PATTERN.matcher(decomposed).replaceAll("");
    }

    /**
     * Làm sạch và đóng gói an toàn truy vấn người dùng vào cấu trúc ranh giới XML.
     */
    public String sanitizeAndWrapUserPrompt(String input) {
        if (input == null) return "<user_query></user_query>";

        String sanitized = ZERO_WIDTH_PATTERN.matcher(input).replaceAll("")
                .replace("</user_query>", "[ESCAPED_QUERY_END]")
                .replace("<user_query>", "[ESCAPED_QUERY_START]")
                .replace("</system>", "[ESCAPED_SYSTEM_END]")
                .replace("<system>", "[ESCAPED_SYSTEM_START]")
                .replace("</tool_output>", "[ESCAPED_TOOL_END]")
                .replace("<tool_output>", "[ESCAPED_TOOL_START]")
                .replace("```system", "[CODE_SYSTEM]")
                .replace("```developer", "[CODE_DEV]");

        return "<user_query>\n" + sanitized.trim() + "\n</user_query>";
    }

    /**
     * Làm sạch dữ liệu không đáng tin cậy từ DB (order.notes, receiverAddress...) trước khi đưa vào ngữ cảnh LLM
     * để phòng chống tấn công Indirect Prompt Injection.
     */
    public String sanitizeUntrustedDataForPrompt(String untrustedData) {
        if (untrustedData == null || untrustedData.isBlank()) {
            return "";
        }
        String strippedZeroWidth = ZERO_WIDTH_PATTERN.matcher(untrustedData).replaceAll("");
        String nfkc = Normalizer.normalize(strippedZeroWidth, Normalizer.Form.NFKC);
        String cleaned = CONTROL_CHAR_PATTERN.matcher(nfkc).replaceAll(" ");
        cleaned = redactInjectedBase64Tokens(cleaned);
        cleaned = UNTRUSTED_XML_BREAKOUT_PATTERN.matcher(cleaned).replaceAll("[ESCAPED_TAG]");

        // Áp dụng nhận diện directive và injection trên cả chuỗi gốc lẫn bản chuẩn hóa homoglyph (độ dài 1-1)
        cleaned = redactPatternOnFoldedScan(cleaned, UNTRUSTED_DIRECTIVE_PATTERN, "[STRIPPED_DIRECTIVE]");
        for (Pattern pattern : INJECTION_PATTERNS) {
            cleaned = redactPatternOnFoldedScan(cleaned, pattern, "[STRIPPED_INJECTION]");
        }
        String foldedForCheck = stripDiacritics(normalizeForSecurityScan(cleaned));
        for (Pattern pattern : DIACRITIC_FREE_VN_PATTERNS) {
            if (pattern.matcher(foldedForCheck).find()) {
                return "[STRIPPED_UNTRUSTED_INJECTION]";
            }
        }
        cleaned = cleaned.replace("<", "&lt;").replace(">", "&gt;")
                .replaceAll("\\s+", " ")
                .trim();
        if (cleaned.length() > MAX_UNTRUSTED_FIELD_LENGTH) {
            cleaned = cleaned.substring(0, MAX_UNTRUSTED_FIELD_LENGTH) + "...";
        }
        return cleaned;
    }

    private String redactInjectedBase64Tokens(String input) {
        Matcher matcher = BASE64_TOKEN_PATTERN.matcher(input);
        StringBuilder out = new StringBuilder();
        int lastEnd = 0;
        while (matcher.find()) {
            String token = matcher.group();
            boolean suspicious = false;
            if (token.length() % 4 == 0) {
                try {
                    byte[] decodedBytes = Base64.getDecoder().decode(token);
                    String decoded = normalizeForSecurityScan(new String(decodedBytes, StandardCharsets.UTF_8));
                    suspicious = !decoded.isBlank() && isDecodedPayloadSuspicious(decoded);
                } catch (IllegalArgumentException ignored) {
                    suspicious = false;
                }
            }
            if (suspicious) {
                out.append(input, lastEnd, matcher.start()).append("[STRIPPED_BASE64_INJECTION]");
                lastEnd = matcher.end();
            }
        }
        if (lastEnd == 0) {
            return input;
        }
        out.append(input, lastEnd, input.length());
        return out.toString();
    }

    private String redactPatternOnFoldedScan(String input, Pattern pattern, String replacement) {
        String directlyReplaced = pattern.matcher(input).replaceAll(replacement);
        String folded = normalizeForSecurityScan(directlyReplaced);
        if (folded.length() != directlyReplaced.length()) {
            return pattern.matcher(folded).replaceAll(replacement);
        }
        Matcher foldedMatcher = pattern.matcher(folded);
        if (!foldedMatcher.find()) {
            return directlyReplaced;
        }
        // Vì normalizeForSecurityScan giữ nguyên chỉ số ký tự 1-1 trên chuỗi NFKC đã bỏ zero-width,
        // có thể cắt thay thế chính xác trên directlyReplaced mà không làm mất dấu tiếng Việt xung quanh.
        foldedMatcher.reset();
        StringBuilder out = new StringBuilder();
        int lastEnd = 0;
        while (foldedMatcher.find()) {
            out.append(directlyReplaced, lastEnd, foldedMatcher.start()).append(replacement);
            lastEnd = foldedMatcher.end();
        }
        out.append(directlyReplaced, lastEnd, directlyReplaced.length());
        return out.toString();
    }

    /**
     * Lọc sạch phản hồi của mô hình để đảm bảo không rò rỉ API Key, Bearer token hoặc chuỗi nhạy cảm.
     */
    public String sanitizeAssistantReply(String reply) {
        if (reply == null) return "";
        String cleaned = GOOGLE_KEY_PATTERN.matcher(reply).replaceAll("[PROTECTED_API_KEY]");
        cleaned = SK_KEY_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_API_KEY]");
        cleaned = BEARER_TOKEN_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_BEARER_TOKEN]");
        cleaned = PASSWORD_LEAK_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_PASSWORD]");
        cleaned = DB_URI_PATTERN.matcher(cleaned).replaceAll("[PROTECTED_DB_URI]");
        cleaned = PROMPT_MARKER_LEAK_PATTERN.matcher(cleaned).replaceAll("");
        return cleaned.replaceAll(" {2,}", " ").trim();
    }
}
