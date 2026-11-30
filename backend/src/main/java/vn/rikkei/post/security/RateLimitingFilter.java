package vn.rikkei.post.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import vn.rikkei.post.dto.common.ApiResponse;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bộ lọc Rate Limiting chống tấn công DDoS, Brute-Force và Scraping theo thuật toán Token Bucket.
 * Phân tách 2 cấp độ giới hạn:
 * 1. High-risk (Auth, AI Chat, Tra cứu vận đơn): 30 req/phút/IP.
 * 2. General API: 180 req/phút/IP.
 */
@Component
@Slf4j
public class RateLimitingFilter extends OncePerRequestFilter {

    private final ObjectMapper objectMapper = new ObjectMapper();

    // Lưu trữ Token Bucket cho từng Client IP
    private final ConcurrentHashMap<String, TokenBucket> clientBuckets = new ConcurrentHashMap<>();

    private static final int SENSITIVE_CAPACITY = 30; // Max 30 req
    private static final double SENSITIVE_REFILL_PER_SEC = 0.5; // 30 req/phút

    private static final int GENERAL_CAPACITY = 180; // Max 180 req
    private static final double GENERAL_REFILL_PER_SEC = 3.0; // 180 req/phút

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        // Bỏ qua WebSocket, actuator health, options preflight và tài nguyên tĩnh
        return "OPTIONS".equalsIgnoreCase(request.getMethod())
                || path.startsWith("/ws-logistics")
                || path.startsWith("/actuator/health")
                || path.startsWith("/actuator/info")
                || path.endsWith(".js")
                || path.endsWith(".css")
                || path.endsWith(".ico")
                || path.endsWith(".png")
                || path.endsWith(".jpg");
    }

    @Override
    protected void doFilterInternal(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String clientIp = resolveClientIp(request);
        String path = request.getRequestURI();

        boolean isSensitive = path.startsWith("/api/v1/auth")
                || path.startsWith("/api/v1/ai")
                || path.startsWith("/api/v1/orders/track");

        String bucketKey = (isSensitive ? "SENSITIVE:" : "GENERAL:") + clientIp;
        int capacity = isSensitive ? SENSITIVE_CAPACITY : GENERAL_CAPACITY;
        double refillRate = isSensitive ? SENSITIVE_REFILL_PER_SEC : GENERAL_REFILL_PER_SEC;

        TokenBucket bucket = clientBuckets.computeIfAbsent(bucketKey, k -> new TokenBucket(capacity, refillRate));

        if (!bucket.tryConsume(1)) {
            log.warn("⚠️ [Rate Limit] IP {} bị chặn do vượt ngưỡng request ({}) trên endpoint {}", clientIp, capacity, path);

            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            response.setHeader("Retry-After", "30");
            response.setHeader("X-RateLimit-Limit", String.valueOf(capacity));
            response.setHeader("X-RateLimit-Remaining", "0");

            ApiResponse<Void> errorResponse = ApiResponse.error("Quá nhiều yêu cầu (HTTP 429 Too Many Requests). Hệ thống phát hiện tần suất truy cập bất thường nhằm phòng chống tấn công DDoS & Brute-force. Vui lòng thử lại sau 30 giây!");
            response.getWriter().write(objectMapper.writeValueAsString(errorResponse));
            return;
        }

        response.setHeader("X-RateLimit-Limit", String.valueOf(capacity));
        response.setHeader("X-RateLimit-Remaining", String.valueOf((int) bucket.getTokens()));

        filterChain.doFilter(request, response);
    }

    /**
     * Trích xuất địa chỉ IP thực tế của Client kể cả khi nằm sau Reverse Proxy / Cloudflare / Load Balancer.
     */
    private String resolveClientIp(HttpServletRequest request) {
        String xfHeader = request.getHeader("X-Forwarded-For");
        if (xfHeader != null && !xfHeader.isBlank()) {
            return xfHeader.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        return request.getRemoteAddr();
    }

    /**
     * Định kỳ dọn dẹp các IP không hoạt động quá 10 phút để tối ưu bộ nhớ RAM.
     */
    @Scheduled(fixedRate = 300000) // Mỗi 5 phút
    public void cleanupInactiveBuckets() {
        long now = System.currentTimeMillis();
        clientBuckets.entrySet().removeIf(entry -> (now - entry.getValue().getLastAccessTime()) > 600000);
    }

    /**
     * Triển khai Token Bucket luồng an toàn (Thread-safe Token Bucket Algorithm).
     */
    private static class TokenBucket {
        private final int capacity;
        private final double refillRatePerSecond;
        private double tokens;
        private long lastRefillTimestamp;
        private long lastAccessTime;

        public TokenBucket(int capacity, double refillRatePerSecond) {
            this.capacity = capacity;
            this.refillRatePerSecond = refillRatePerSecond;
            this.tokens = capacity;
            this.lastRefillTimestamp = System.currentTimeMillis();
            this.lastAccessTime = System.currentTimeMillis();
        }

        public synchronized boolean tryConsume(int amount) {
            refill();
            this.lastAccessTime = System.currentTimeMillis();
            if (tokens >= amount) {
                tokens -= amount;
                return true;
            }
            return false;
        }

        private void refill() {
            long now = System.currentTimeMillis();
            double secondsElapsed = (now - lastRefillTimestamp) / 1000.0;
            if (secondsElapsed > 0) {
                tokens = Math.min(capacity, tokens + (secondsElapsed * refillRatePerSecond));
                lastRefillTimestamp = now;
            }
        }

        public synchronized double getTokens() {
            refill();
            return tokens;
        }

        public long getLastAccessTime() {
            return lastAccessTime;
        }
    }
}
