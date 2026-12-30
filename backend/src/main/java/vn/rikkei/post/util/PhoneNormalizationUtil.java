package vn.rikkei.post.util;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Tiện ích chuẩn hóa số điện thoại Việt Nam (0xxxxxxxxx / +84xxxxxxxxx / 84xxxxxxxxx)
 * phục vụ đối chiếu lịch sử giao/hoàn và đánh chỉ mục receiver phone.
 */
public final class PhoneNormalizationUtil {

    private static final Pattern PHONE_STRIP_CHARS = Pattern.compile("[\\s.\\-()]+");
    private static final Pattern PHONE_NUMERIC = Pattern.compile("^\\+?\\d+$");

    private PhoneNormalizationUtil() {
    }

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

    public static String normalizeCanonicalPhone(String rawPhone) {
        Set<String> variants = normalizePhoneVariants(rawPhone);
        return variants.isEmpty() ? null : variants.iterator().next();
    }
}
