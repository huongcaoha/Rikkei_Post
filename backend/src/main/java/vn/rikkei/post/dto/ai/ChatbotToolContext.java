package vn.rikkei.post.dto.ai;

/**
 * Ngữ cảnh định danh bất biến phía server (lấy từ JWT Principal) được truyền vào Tool Executor.
 * Không bao giờ cho phép LLM đọc/ghi đè tham số userId qua Function Calling arguments.
 */
public record ChatbotToolContext(Long userId) {

    public boolean isAuthenticated() {
        return userId != null;
    }
}
