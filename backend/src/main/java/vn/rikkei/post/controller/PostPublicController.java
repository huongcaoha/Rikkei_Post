package vn.rikkei.post.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.rikkei.post.dto.common.ApiResponse;
import vn.rikkei.post.dto.post.PostDto;
import vn.rikkei.post.service.PostService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/posts/public")
@RequiredArgsConstructor
public class PostPublicController {

    private final PostService postService;

    @GetMapping
    public ResponseEntity<ApiResponse<PostDto.PostPageResponse>> getPublicPosts(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size
    ) {
        PostDto.PostPageResponse response = postService.getPublicPosts(category, keyword, page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/{slug}")
    public ResponseEntity<ApiResponse<PostDto.PostResponse>> getPublicPostBySlug(@PathVariable String slug) {
        PostDto.PostResponse response = postService.getPublicPostBySlug(slug);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/featured")
    public ResponseEntity<ApiResponse<List<PostDto.PostSummaryResponse>>> getFeaturedPosts() {
        List<PostDto.PostSummaryResponse> list = postService.getFeaturedPosts();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/policy")
    public ResponseEntity<ApiResponse<List<PostDto.PostSummaryResponse>>> getPolicyPosts() {
        List<PostDto.PostSummaryResponse> list = postService.getPolicyPosts();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/latest")
    public ResponseEntity<ApiResponse<List<PostDto.PostSummaryResponse>>> getLatestNews() {
        List<PostDto.PostSummaryResponse> list = postService.getLatestNews();
        return ResponseEntity.ok(ApiResponse.success(list));
    }
}
