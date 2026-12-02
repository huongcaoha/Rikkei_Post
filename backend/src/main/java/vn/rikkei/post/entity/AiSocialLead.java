package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "ai_social_leads")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiSocialLead {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String platform; // FACEBOOK, TIKTOK, INSTAGRAM, GOOGLE, THREADS, WEB

    @Column(length = 255)
    private String authorName;

    @Column(length = 500)
    private String postTitle;

    @Column(name = "post_url", length = 1000)
    private String postUrl;

    @Column(name = "source_context", length = 255)
    private String sourceContext;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String inquiryContent;

    @Column(columnDefinition = "TEXT")
    private String aiComment; // Bình luận gợi ý / tự động của AI (nullable nếu chưa tạo hoặc chưa có LLM quota)

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String status = "DISCOVERED"; // DISCOVERED, AI_DRAFTED, REPLIED

    @Column
    @Builder.Default
    private Integer potentialScore = 85;

    @Column(name = "published_at")
    private LocalDateTime publishedAt;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}
