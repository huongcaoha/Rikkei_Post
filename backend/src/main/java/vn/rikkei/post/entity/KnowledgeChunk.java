package vn.rikkei.post.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Table(name = "knowledge_chunks", indexes = {
        @Index(name = "idx_chunk_doc_id", columnList = "documentId")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class KnowledgeChunk {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long documentId;

    @Column(nullable = false)
    private Integer chunkIndex;

    @Column(length = 255)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(columnDefinition = "TEXT")
    private String embeddingJson; // Vector embedding lưu trữ dưới dạng mảng JSON [0.123, -0.456, ...]

    @Column
    private Integer tokenCount;

    @CreationTimestamp
    @Column(updatable = false)
    private LocalDateTime createdAt;
}
