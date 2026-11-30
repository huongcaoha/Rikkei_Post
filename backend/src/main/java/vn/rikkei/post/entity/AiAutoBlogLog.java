package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "ai_auto_blog_logs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiAutoBlogLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String triggerType; // SCHEDULED_HOLIDAY, SCHEDULED_NEWS, MANUAL_TRIGGER

    @Column(nullable = false, length = 255)
    private String occasionName;

    @Column
    private Long postId;

    @Column(length = 255)
    private String postTitle;

    @Column(length = 255)
    private String postSlug;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String status = "SUCCESS";

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}
