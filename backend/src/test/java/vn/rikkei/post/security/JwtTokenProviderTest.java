package vn.rikkei.post.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class JwtTokenProviderTest {

    private static final String DEFAULT_BASE64_SECRET =
            "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";

    private JwtTokenProvider buildProvider(String secret) {
        JwtTokenProvider provider = new JwtTokenProvider();
        ReflectionTestUtils.setField(provider, "jwtSecret", secret);
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", 86_400_000L);
        return provider;
    }

    private User sampleAdminUser() {
        return User.builder()
                .id(1L)
                .username("admin_rikkei")
                .fullName("Nguyễn Công Hưởng (Admin)")
                .roles(Set.of(Role.builder().roleName("ROLE_ADMIN").build()))
                .build();
    }

    @Test
    @DisplayName("1. Secret Base64 chuẩn mặc định giữ nguyên tương thích byte giải mã")
    void strictBase64Secret_DecodesAndValidates() {
        JwtTokenProvider provider = buildProvider(DEFAULT_BASE64_SECRET);
        byte[] expected = Base64.getDecoder().decode(DEFAULT_BASE64_SECRET);
        assertArrayEquals(expected, JwtTokenProvider.decodeJwtSecret(DEFAULT_BASE64_SECRET));

        String token = provider.generateTokenForUser(sampleAdminUser());
        assertTrue(provider.validateToken(token));
        assertEquals("admin_rikkei", provider.getUsernameFromToken(token));
    }

    @Test
    @DisplayName("2. Secret chứa ký tự '_' hoặc '-' (không phải Base64 chuẩn) không còn lỗi Illegal base64 character")
    void secretWithUnderscore_FallsBackToUtf8WithoutError() {
        String customSecret = "rikkei_post_jwt_secret_key_production_2026_!@#";
        JwtTokenProvider provider = buildProvider(customSecret);

        assertArrayEquals(
                customSecret.getBytes(StandardCharsets.UTF_8),
                JwtTokenProvider.decodeJwtSecret(customSecret)
        );

        String token = provider.generateTokenForUser(sampleAdminUser());
        assertTrue(provider.validateToken(token));
        assertEquals("admin_rikkei", provider.getUsernameFromToken(token));
    }

    @Test
    @DisplayName("3. Secret ngắn (< 32 bytes) được băm SHA-256 cố định 32 bytes, không lỗi WeakKeyException")
    void shortSecretWithUnderscore_HashesTo256BitsAndValidates() throws Exception {
        String shortSecret = "short_secret_2026";
        JwtTokenProvider provider = buildProvider(shortSecret);

        byte[] expected = MessageDigest.getInstance("SHA-256")
                .digest(shortSecret.getBytes(StandardCharsets.UTF_8));
        byte[] actual = JwtTokenProvider.decodeJwtSecret(shortSecret);
        assertEquals(32, actual.length);
        assertArrayEquals(expected, actual);

        String token = provider.generateTokenForUser(sampleAdminUser());
        assertTrue(provider.validateToken(token));
        assertEquals("admin_rikkei", provider.getUsernameFromToken(token));
    }
}
