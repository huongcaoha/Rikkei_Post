package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "llm_configurations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LlmConfiguration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String provider; // GEMINI, OPENAI, ANTHROPIC, DEEPSEEK

    @Column(nullable = false, length = 100)
    private String modelName; // gemini-1.5-flash, gpt-4o, etc.

    @Column(nullable = false, length = 1000)
    private String apiKey;

    @Column(length = 255)
    private String apiEndpoint; // Optional custom URL proxy

    @Column(nullable = false)
    @Builder.Default
    private Boolean isActive = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isDefault = false;

    @Column
    @Builder.Default
    private Double temperature = 0.7;

    @Column
    @Builder.Default
    private Integer maxTokens = 2048;

    @Column(length = 500)
    private String notes;

    @Column
    private LocalDateTime lastUsedAt;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    private LocalDateTime updatedAt;
}
