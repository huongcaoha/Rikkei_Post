package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "posts", indexes = {
        @Index(name = "idx_post_slug", columnList = "slug", unique = true),
        @Index(name = "idx_post_status_cat", columnList = "status, category"),
        @Index(name = "idx_post_published_at", columnList = "published_at")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Post {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(nullable = false, unique = true, length = 255)
    private String slug;

    @Column(length = 1000)
    private String summary;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String content;

    @Column(name = "thumbnail_url", length = 500)
    private String thumbnailUrl;

    /**
     * Phân loại bài viết:
     * NEWS: Tin tức & Sự kiện công ty
     * POLICY: Chính sách & Quy định bưu chính
     * PROMOTION: Khuyến mãi & Ưu đãi khách hàng
     * GUIDE: Cẩm nang gửi hàng & Logistics
     */
    @Column(nullable = false, length = 50)
    private String category;

    /**
     * Trạng thái bài viết:
     * DRAFT: Bản nháp
     * PUBLISHED: Đã xuất bản lên trang chủ
     * ARCHIVED: Lưu trữ ẩn
     */
    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "DRAFT";

    @Column(name = "author_name", length = 100)
    private String authorName;

    @Column(name = "author_id")
    private Long authorId;

    @Column(name = "view_count", nullable = false)
    @Builder.Default
    private Long viewCount = 0L;

    @Column(name = "is_featured", nullable = false)
    @Builder.Default
    private Boolean isFeatured = false;

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
        if (this.viewCount == null) {
            this.viewCount = 0L;
        }
        if (this.isFeatured == null) {
            this.isFeatured = false;
        }
        if ("PUBLISHED".equalsIgnoreCase(this.status) && this.publishedAt == null) {
            this.publishedAt = LocalDateTime.now();
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
        if ("PUBLISHED".equalsIgnoreCase(this.status) && this.publishedAt == null) {
            this.publishedAt = LocalDateTime.now();
        }
    }
}
