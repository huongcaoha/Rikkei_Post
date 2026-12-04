package vn.rikkei.post.exception;

/**
 * Ngoại lệ nghiệp vụ dùng chung khi thao tác IO/Storage/AI/Backup gặp sự cố.
 */
public class ServiceOperationException extends RuntimeException {

    public ServiceOperationException(String message) {
        super(message);
    }

    public ServiceOperationException(String message, Throwable cause) {
        super(message, cause);
    }
}
