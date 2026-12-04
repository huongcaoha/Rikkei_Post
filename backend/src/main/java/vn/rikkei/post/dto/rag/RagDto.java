package vn.rikkei.post.dto.rag;

import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class RagDto {

    private RagDto() {
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class DocumentResponse {
        private Long id;
        private String fileName;
        private String title;
        private String documentType;
        private Long fileSize;
        private Integer chunkCount;
        private String status;
        private String uploadedBy;
        private LocalDateTime createdAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ChunkResponse {
        private Long id;
        private Long documentId;
        private Integer chunkIndex;
        private String title;
        private String content;
        private Double similarityScore; // 0.0 - 1.0 (Cosine similarity)
        private Integer tokenCount;
        private LocalDateTime createdAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QueryTestRequest {
        private String query;
        @Builder.Default
        private Integer topK = 3;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class QueryTestResponse {
        private String query;
        private List<ChunkResponse> relevantChunks;
        private String generatedAnswer;
        private Long searchTimeMs;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BulkDeleteChunksRequest {
        private List<Long> chunkIds;
    }
}
