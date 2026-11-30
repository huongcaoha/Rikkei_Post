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
    private String platform; // FACEBOOK, GOOGLE, TIKTOK, INSTAGRAM

    @Column(length = 255)
    private String authorName;

    @Column(length = 255)
    private String postTitle;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String inquiryContent;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String aiComment;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String status = "REPLIED"; // REPLIED, LEAD_ENGAGED, CONVERTED

    @Column
    @Builder.Default
    private Integer potentialScore = 90;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}
