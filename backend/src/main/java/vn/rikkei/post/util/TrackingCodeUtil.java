package vn.rikkei.post.util;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chuẩn hóa mã vận đơn / mã bao tải khi nhận từ QR URL, JSON hoặc chuỗi thô.
 */
public final class TrackingCodeUtil {

    private static final Pattern KNOWN_CODE_PATTERN =
            Pattern.compile("\\b((?:RKP|BAG|DSP|MNF)[A-Z0-9_-]{3,})\\b", Pattern.CASE_INSENSITIVE);

    private TrackingCodeUtil() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return "";
        }

        Matcher matcher = KNOWN_CODE_PATTERN.matcher(trimmed);
        if (matcher.find()) {
            return matcher.group(1).toUpperCase();
        }

        if (trimmed.toLowerCase().startsWith("http://") || trimmed.toLowerCase().startsWith("https://")) {
            String noQuery = trimmed.split("[?#]", 2)[0].replaceAll("/+$", "");
            int lastSlash = noQuery.lastIndexOf('/');
            if (lastSlash >= 0 && lastSlash + 1 < noQuery.length()) {
                return noQuery.substring(lastSlash + 1).trim().toUpperCase();
            }
        }

        return trimmed.toUpperCase();
    }
}
