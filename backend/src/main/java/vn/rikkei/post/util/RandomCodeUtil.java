package vn.rikkei.post.util;

import java.security.SecureRandom;

/**
 * Tiện ích sinh mã số ngẫu nhiên an toàn bằng SecureRandom (dùng chung toàn hệ thống).
 */
public final class RandomCodeUtil {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private RandomCodeUtil() {
    }

    public static int nextInt(int bound) {
        return SECURE_RANDOM.nextInt(bound);
    }

    public static int nextInt(int minInclusive, int maxExclusive) {
        return minInclusive + SECURE_RANDOM.nextInt(maxExclusive - minInclusive);
    }

    public static String nextFourDigits() {
        return String.format("%04d", SECURE_RANDOM.nextInt(10000));
    }

    public static String nextSixDigitPin() {
        return String.valueOf(100000 + SECURE_RANDOM.nextInt(900000));
    }
}
