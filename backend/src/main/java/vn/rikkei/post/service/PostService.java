package vn.rikkei.post.service;

import vn.rikkei.post.dto.post.PostDto;

import java.time.LocalDate;
import java.util.List;

public interface PostService {

    PostDto.PostResponse createPost(PostDto.CreatePostRequest request, Long userId, String userName);

    PostDto.PostResponse updatePost(Long id, PostDto.UpdatePostRequest request, Long userId);

    void deletePost(Long id);

    PostDto.PostResponse getPostById(Long id);

    PostDto.PostPageResponse getAdminPosts(String status, String category, String keyword, int page, int size);

    PostDto.PostPageResponse getAdminPosts(String status, String category, String keyword, LocalDate startDate, LocalDate endDate, int page, int size);

    PostDto.PostPageResponse getPublicPosts(String category, String keyword, int page, int size);

    PostDto.PostResponse getPublicPostBySlug(String slug);

    List<PostDto.PostSummaryResponse> getFeaturedPosts();

    List<PostDto.PostSummaryResponse> getPolicyPosts();

    List<PostDto.PostSummaryResponse> getLatestNews();
}
