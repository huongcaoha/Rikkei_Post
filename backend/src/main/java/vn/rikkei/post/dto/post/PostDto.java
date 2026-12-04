package vn.rikkei.post.dto.post;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

public class PostDto {

    private PostDto() {
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class CreatePostRequest {
        @NotBlank(message = "Tiêu đề bài viết không được để trống")
        @Size(max = 255, message = "Tiêu đề không được vượt quá 255 ký tự")
        private String title;

        private String slug;

        @Size(max = 1000, message = "Tóm tắt không được vượt quá 1000 ký tự")
        private String summary;

        @NotBlank(message = "Nội dung bài viết không được để trống")
        private String content;

        @NotBlank(message = "Vui lòng tải lên ảnh đại diện cho bài viết")
        private String thumbnailUrl;

        @NotBlank(message = "Vui lòng chọn danh mục bài viết")
        private String category;

        @Builder.Default
        private String status = "DRAFT";

        @Builder.Default
        private Boolean isFeatured = false;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class UpdatePostRequest {
        @NotBlank(message = "Tiêu đề bài viết không được để trống")
        @Size(max = 255, message = "Tiêu đề không được vượt quá 255 ký tự")
        private String title;

        private String slug;

        @Size(max = 1000, message = "Tóm tắt không được vượt quá 1000 ký tự")
        private String summary;

        @NotBlank(message = "Nội dung bài viết không được để trống")
        private String content;

        @NotBlank(message = "Vui lòng tải lên ảnh đại diện cho bài viết")
        private String thumbnailUrl;

        @NotBlank(message = "Vui lòng chọn danh mục bài viết")
        private String category;

        private String status;

        private Boolean isFeatured;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PostResponse {
        private Long id;
        private String title;
        private String slug;
        private String summary;
        private String content;
        private String thumbnailUrl;
        private String category;
        private String categoryName;
        private String status;
        private String authorName;
        private Long authorId;
        private Long viewCount;
        private Boolean isFeatured;
        private LocalDateTime publishedAt;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PostSummaryResponse {
        private Long id;
        private String title;
        private String slug;
        private String summary;
        private String thumbnailUrl;
        private String category;
        private String categoryName;
        private String status;
        private String authorName;
        private Long viewCount;
        private Boolean isFeatured;
        private LocalDateTime publishedAt;
        private LocalDateTime createdAt;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class PostPageResponse {
        private List<PostSummaryResponse> items;
        private long totalElements;
        private int totalPages;
        private int currentPage;
        private int pageSize;
    }
}
